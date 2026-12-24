import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Box, IconButton, Stack, Typography } from '@mui/material';
import ZoomInIcon from '@mui/icons-material/ZoomInRounded';
import ZoomOutIcon from '@mui/icons-material/ZoomOutRounded';
import FitIcon from '@mui/icons-material/FitScreenRounded';

const A4 = 794; // A4 width in CSS pixels

/**
 * Shows the report exactly as the exported page (A4 width), scaled down to fit a phone screen:
 * nothing wraps differently on screen and in the file, and there is no sideways scrolling.
 * When printing, the scale is removed.
 */
export default function FitA4({ children, zoomable }: { children: ReactNode; zoomable?: boolean }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [h, setH] = useState<number | undefined>(undefined);
  const [rtl, setRtl] = useState(false);
  // zoom over the fitted size (1 = the whole width of the page on screen), for reading small print on a phone
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const measure = () => {
      const w = outer.current?.clientWidth ?? A4;
      const sc = Math.min(1, w / A4);
      setScale(sc);
      // right-to-left pages: the wide box sits against the right edge, so it is scaled from there
      setRtl(!!outer.current && getComputedStyle(outer.current).direction === 'rtl');
      setH(inner.current?.scrollHeight ?? 0); // the page's own height (a transform does not change it)
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (outer.current) ro.observe(outer.current);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);
  // the page direction can be set after this mounts (language): checked after every render
  useEffect(() => {
    const r = !!outer.current && getComputedStyle(outer.current).direction === 'rtl';
    if (r !== rtl) setRtl(r);
  });
  const k = scale * zoom;
  const scaled = k !== 1;
  // the sizer takes the scaled page's size, so a zoomed page scrolls across its whole width and height
  const page = (
    <Box ref={outer} className="fit-a4" sx={{ width: '100%', overflow: zoom > 1 ? 'auto' : 'hidden', maxHeight: zoom > 1 ? '80vh' : undefined,
      '@media print': { height: 'auto !important', maxHeight: 'none !important', overflow: 'visible' } }}>
      <Box sx={{ width: scaled ? A4 * k : '100%', height: scaled && h !== undefined ? h * k : 'auto',
        '@media print': { width: '100% !important', height: 'auto !important' } }}>
        <Box ref={inner}
          // inline on purpose: the right-to-left style plugin would flip 'right' into 'left' again
          style={{ transformOrigin: rtl ? 'top right' : 'top left' }} sx={{ width: scaled ? A4 : '100%', transform: scaled ? `scale(${k})` : 'none',
          '@media print': { width: '100% !important', transform: 'none !important' } }}>
          {children}
        </Box>
      </Box>
    </Box>
  );
  if (!zoomable) return page;
  return (
    <Box>
      <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'center', alignItems: 'center', mb: 1, '@media print': { display: 'none' } }} data-testid="zoom">
        <IconButton size="small" onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))} disabled={zoom <= 1} data-testid="zoom-out"><ZoomOutIcon /></IconButton>
        <Typography sx={{ fontWeight: 800, minWidth: 52, textAlign: 'center' }} data-testid="zoom-level">{Math.round(zoom * 100)}%</Typography>
        <IconButton size="small" onClick={() => setZoom((z) => Math.min(3, z + 0.5))} disabled={zoom >= 3} data-testid="zoom-in"><ZoomInIcon /></IconButton>
        <IconButton size="small" onClick={() => setZoom(1)} disabled={zoom === 1} data-testid="zoom-fit"><FitIcon /></IconButton>
      </Stack>
      {page}
    </Box>
  );
}
