import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Box } from '@mui/material';

const A4 = 794; // A4 width in CSS pixels

/**
 * Shows the report exactly as the exported page (A4 width), scaled down to fit a phone screen:
 * nothing wraps differently on screen and in the file, and there is no sideways scrolling.
 * When printing, the scale is removed.
 */
export default function FitA4({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [h, setH] = useState<number | undefined>(undefined);
  const [rtl, setRtl] = useState(false);
  useEffect(() => {
    const measure = () => {
      const w = outer.current?.clientWidth ?? A4;
      const sc = Math.min(1, w / A4);
      setScale(sc);
      // right-to-left pages: the wide box sits against the right edge, so it is scaled from there
      setRtl(!!outer.current && getComputedStyle(outer.current).direction === 'rtl');
      setH((inner.current?.scrollHeight ?? 0) * sc);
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
  return (
    <Box ref={outer} className="fit-a4" sx={{ width: '100%', height: scale < 1 ? h : 'auto', overflow: 'hidden',
      '@media print': { height: 'auto !important', overflow: 'visible' } }}>
      <Box ref={inner}
        // inline on purpose: the right-to-left style plugin would flip 'right' into 'left' again
        style={{ transformOrigin: rtl ? 'top right' : 'top left' }} sx={{ width: scale < 1 ? A4 : '100%', transform: scale < 1 ? `scale(${scale})` : 'none',
        '@media print': { width: '100% !important', transform: 'none !important' } }}>
        {children}
      </Box>
    </Box>
  );
}
