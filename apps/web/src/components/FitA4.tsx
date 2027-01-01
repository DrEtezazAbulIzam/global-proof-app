import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Box, Dialog, IconButton, Stack, Typography } from '@mui/material';
import ZoomInIcon from '@mui/icons-material/ZoomInRounded';
import ZoomOutIcon from '@mui/icons-material/ZoomOutRounded';
import FitIcon from '@mui/icons-material/FitScreenRounded';
import FullIcon from '@mui/icons-material/OpenInFullRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';

const A4 = 794; // A4 width in CSS pixels
const MAX = 4;

/**
 * Shows the report exactly as the exported page (A4 width), scaled down to fit a phone screen:
 * nothing wraps differently on screen and in the file. When printing, the scale is removed.
 * `zoomable`: zoom with two fingers (pinch), a double tap, or the buttons, and open the page full screen.
 */
export default function FitA4({ children, zoomable }: { children: ReactNode; zoomable?: boolean }) {
  // 0: closed; otherwise the full-screen view, opened at this zoom
  const [full, setFull] = useState(0);
  if (!zoomable) return <Page>{children}</Page>;
  return (
    <Box>
      {/* zooming in the page itself opens the full-screen view: a zoomed page inside the screen got stuck at its bottom */}
      <Page zoomable onFull={(z) => setFull(z)}>{children}</Page>
      <Dialog fullScreen open={full > 0} onClose={() => setFull(0)} data-testid="report-full"
        slotProps={{ paper: { sx: { bgcolor: '#E9E4EF' } } }}>
        <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
          <Page zoomable fill initialZoom={full} onClose={() => setFull(0)}>{children}</Page>
        </Box>
      </Dialog>
    </Box>
  );
}

function Page({ children, zoomable, fill, initialZoom = 1, onFull, onClose }: {
  children: ReactNode; zoomable?: boolean; fill?: boolean; initialZoom?: number; onFull?: (zoom: number) => void; onClose?: () => void;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const sizer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [h, setH] = useState<number | undefined>(undefined);
  const [rtl, setRtl] = useState(false);
  // zoom over the fitted size (1 = the whole width of the page on screen)
  const [zoom, setZoomRaw] = useState(initialZoom);
  // in the page itself (not full screen), any zoom opens the full-screen view at that zoom
  const setZoom = (v: number | ((z: number) => number)) => {
    const z = typeof v === 'function' ? v(zoomRef.current) : v;
    if (onFull && z > 1) { onFull(z); return; }
    setZoomRaw(z);
  };
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  useEffect(() => {
    const measure = () => {
      // the width inside its padding (clientWidth counts the padding too: the full-screen page was cut at the side)
      const o = outer.current;
      const cs = o ? getComputedStyle(o) : null;
      const w = o && cs ? o.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) : A4;
      setScale(Math.min(1, w / A4));
      // right-to-left pages: the wide box sits against the right edge, so it is scaled from there
      setRtl(!!outer.current && getComputedStyle(outer.current).direction === 'rtl');
      setH(inner.current?.scrollHeight ?? 0); // the page's own height (a transform does not change it)
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (outer.current) ro.observe(outer.current);
    if (inner.current) ro.observe(inner.current);
    // the page grows after it is first shown (rows, the signature and logo images, fonts): its content is watched
    // too, or the box keeps the first, shorter height and the end of the page (the name, the signature) is cut off
    const watch = () => { for (const c of Array.from(inner.current?.children ?? [])) ro.observe(c); };
    watch();
    const mo = new MutationObserver(() => { watch(); measure(); });
    if (inner.current) mo.observe(inner.current, { childList: true, subtree: true, characterData: true });
    const imgs = () => inner.current?.querySelectorAll('img').forEach((im) => { if (!im.complete) im.addEventListener('load', measure, { once: true }); });
    imgs();
    document.fonts?.ready.then(measure).catch(() => {});
    return () => { ro.disconnect(); mo.disconnect(); };
  }, []);
  // the page direction can be set after this mounts (language), and its height can change: checked after every render
  useEffect(() => {
    const r = !!outer.current && getComputedStyle(outer.current).direction === 'rtl';
    if (r !== rtl) setRtl(r);
    const nh = inner.current?.scrollHeight;
    if (nh !== undefined && nh !== h) setH(nh);
  });

  // two fingers: the page follows the fingers at once (no re-render while moving), kept under the pinch point
  useEffect(() => {
    const el = outer.current;
    if (!zoomable || !el) return;
    let g: { d0: number; z0: number; z: number; px: number; py: number; sx: number; sy: number } | null = null;
    let lastTap = 0;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const apply = (z: number) => {
      const k = scale * z;
      if (sizer.current) { sizer.current.style.width = `${A4 * k}px`; sizer.current.style.height = `${(h ?? 0) * k}px`; }
      if (inner.current) inner.current.style.transform = `scale(${k})`;
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const r = el.getBoundingClientRect();
        const px = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, py = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
        g = { d0: dist(e.touches), z0: zoomRef.current, z: zoomRef.current, px, py, sx: el.scrollLeft, sy: el.scrollTop };
        el.style.overflow = 'auto';
      } else if (e.touches.length === 1) {
        // double tap: twice the size, or back to the whole page
        const now = Date.now();
        if (now - lastTap < 300) { setZoom(zoomRef.current > 1 ? 1 : 2); lastTap = 0; } else lastTap = now;
      }
    };
    const move = (e: TouchEvent) => {
      if (!g || e.touches.length !== 2) return;
      const z = Math.min(MAX, Math.max(1, (g.z0 * dist(e.touches)) / g.d0));
      const f = z / g.z;
      apply(z);
      // keep the point under the fingers in place (right to left: scrollLeft counts from the right edge, below 0)
      if (getComputedStyle(el).direction === 'rtl') {
        const pr = el.clientWidth - g.px;
        el.scrollLeft = -((-el.scrollLeft + pr) * f - pr);
      } else el.scrollLeft = (el.scrollLeft + g.px) * f - g.px;
      el.scrollTop = (el.scrollTop + g.py) * f - g.py;
      g.z = z;
    };
    const end = () => {
      if (!g) return;
      const z = Math.round(g.z * 10) / 10; g = null;
      // in the page itself: put it back as it was, the full-screen view opens at this zoom
      if (onFull && z > 1) { apply(1); el.scrollTop = 0; el.scrollLeft = 0; }
      setZoom(z);
    };
    // passive: scrolling with one finger is never held back waiting for this code (it froze the page on Android);
    // the browser's own pinch is already off here (touch-action), so nothing needs preventing
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end);
    };
  }, [zoomable, scale, h]);

  const k = scale * zoom;
  const scaled = k !== 1;
  const page = (
    <Box ref={outer} className="fit-a4" sx={{ width: '100%', overflow: zoom > 1 || fill ? 'auto' : 'hidden', touchAction: zoomable ? 'pan-x pan-y' : undefined,
      WebkitOverflowScrolling: 'touch', overscrollBehavior: fill ? 'contain' : 'auto', ...(fill ? { flex: 1, minHeight: 0, p: 1, pb: 'calc(8px + env(safe-area-inset-bottom, 0px))' } : zoom > 1 ? { maxHeight: '80vh' } : {}),
      '@media print': { height: 'auto !important', maxHeight: 'none !important', overflow: 'visible' } }}>
      {/* the sizer takes the scaled page's size, so a zoomed page scrolls across its whole width and height */}
      <Box ref={sizer} style={{ width: scaled ? A4 * k : '100%', height: scaled && h !== undefined ? h * k : 'auto' }}
        sx={{ '@media print': { width: '100% !important', height: 'auto !important' } }}>
        <Box ref={inner}
          // inline on purpose: the right-to-left style plugin would flip 'right' into 'left' again
          style={{ transformOrigin: rtl ? 'top right' : 'top left', transform: scaled ? `scale(${k})` : 'none', width: scaled ? A4 : '100%' }}
          sx={{ '@media print': { width: '100% !important', transform: 'none !important' } }}>
          {children}
        </Box>
      </Box>
    </Box>
  );
  if (!zoomable) return page;
  const btn = { width: 46, height: 46, bgcolor: '#fff', color: '#2B1840', border: '1.5px solid #B8A3CF', '&:hover': { bgcolor: '#F3EDF8' },
    '&.Mui-disabled': { bgcolor: '#fff', color: '#9C8BB0' } };
  return (
    <>
      <Stack direction="row" spacing={1} data-testid="zoom"
        sx={{ justifyContent: 'center', alignItems: 'center', flexShrink: 0, '@media print': { display: 'none' },
          // full screen: a solid bar kept clear of the phone's status bar, with a safe margin above
          ...(fill ? { bgcolor: '#311B42', px: 1.5, pb: 1.25, boxShadow: '0 2px 10px rgba(0,0,0,.25)',
            pt: 'calc(max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px)) + 14px)' } : { mb: 1 }) }}>
        <IconButton size="small" sx={btn} onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))} disabled={zoom <= 1} data-testid="zoom-out"><ZoomOutIcon /></IconButton>
        <Typography sx={{ fontWeight: 800, fontSize: 17, minWidth: 60, textAlign: 'center', color: fill ? '#fff' : 'text.primary' }} data-testid="zoom-level">{Math.round(zoom * 100)}%</Typography>
        <IconButton size="small" sx={btn} onClick={() => setZoom((z) => Math.min(MAX, z + 0.5))} disabled={zoom >= MAX} data-testid="zoom-in"><ZoomInIcon /></IconButton>
        <IconButton size="small" sx={btn} onClick={() => setZoom(1)} disabled={zoom === 1} data-testid="zoom-fit"><FitIcon /></IconButton>
        {onFull && <IconButton size="small" sx={btn} onClick={() => onFull(1)} data-testid="zoom-full"><FullIcon /></IconButton>}
        {onClose && <IconButton size="small" sx={{ ...btn, bgcolor: '#E4F23A', borderColor: '#E4F23A', '&:hover': { bgcolor: '#D6E42C' } }} onClick={onClose} data-testid="zoom-close"><CloseIcon /></IconButton>}
      </Stack>
      {page}
    </>
  );
}
