import { useEffect, useRef, useState } from 'react';
import { Box, Typography, alpha } from '@mui/material';
import { categoryOf, type Finding } from '@global-proof/core';
import type { PdfDocument } from '../engine';
import { typeColor } from '../theme';
import { useI18n } from '../i18n';

interface Props {
  pdf: PdfDocument;
  page: number;
  width: number;
  findings: Finding[];
  selected: string | null;
  onSelect: (id: string) => void;
  /** write each correction above its words (the file opened after a check) */
  showFix?: boolean;
  edits?: Record<string, string>;
}

/** One PDF page, rendered only when it scrolls into view, with error marks on top. */
export default function PdfPage({ pdf, page, width, findings, selected, onSelect, showFix, edits }: Props) {
  const { c, f } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let alive = true;
    pdf.getPage(page).then((p) => {
      const vp = p.getViewport({ scale: 1 });
      if (alive) setSize({ w: vp.width, h: vp.height });
    });
    return () => { alive = false; };
  }, [pdf, page]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setVisible(true); }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !size || !canvas.current) return;
    let task: { cancel: () => void; promise: Promise<void> } | undefined;
    let alive = true;
    pdf.getPage(page).then((p) => {
      if (!alive || !canvas.current) return;
      const scale = width / size.w;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = p.getViewport({ scale: scale * dpr });
      const cv = canvas.current;
      cv.width = Math.floor(vp.width);
      cv.height = Math.floor(vp.height);
      task = p.render({ canvas: cv, viewport: vp } as never) as unknown as { cancel: () => void; promise: Promise<void> };
      task.promise.catch(() => { /* cancelled */ });
    });
    return () => { alive = false; task?.cancel(); };
  }, [visible, size, width, pdf, page]);

  const scale = size ? width / size.w : 1;
  const height = size ? size.h * scale : width * 1.414;

  return (
    // the page is always laid out left to right: the canvas text and the error boxes use PDF coordinates
    <Box ref={box} dir="ltr" sx={{ position: 'relative', mx: 'auto', mb: 3, width }} data-page={page}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>{f(c.app.page, { n: page })}</Typography>
      <Box sx={{ position: 'relative', width, height, bgcolor: '#fff', borderRadius: 1, overflow: 'hidden',
        boxShadow: '0 4px 24px rgba(49,27,66,.14)' }}>
        <canvas ref={canvas} dir="ltr" style={{ width, height, display: 'block' }} />
        {findings.flatMap((fi) => (fi.location?.rects ?? []).filter((r) => r.page === page).map((r, k) => {
          const col = typeColor(categoryOf(fi));
          const sel = fi.id === selected;
          return (
            <Box key={`${fi.id}-${k}`} onClick={() => onSelect(fi.id)} data-finding={fi.id}
              title={fi.problem}
              // inline style: not mirrored by the right-to-left stylesheet
              style={{ left: r.x0 * scale - 2, top: r.y0 * scale - 1, width: Math.max(6, (r.x1 - r.x0) * scale + 4), height: (r.y1 - r.y0) * scale + 3 }}
              sx={{
                position: 'absolute', cursor: 'pointer',
                bgcolor: alpha(col, sel ? 0.28 : 0.1),
                borderBottom: `${sel ? 3 : 2}px solid ${col}`,
                outline: sel ? `2px solid ${alpha(col, 0.6)}` : 'none',
                borderRadius: '3px',
                transition: 'background-color .15s',
                '&:hover': { bgcolor: alpha(col, 0.22) },
              }}>
              {showFix && fi.level === 1 && (
                <>
                  {/* the wrong words struck through, the correction above them */}
                  <Box component="span" style={{ position: 'absolute', left: 0, right: 0, top: '50%', borderTop: '1.5px solid #D81E26' }} />
                  {k === 0 && (
                    <Box component="span" dir="ltr" style={{ position: 'absolute', left: 0, bottom: '100%', fontSize: Math.max(9, (r.y1 - r.y0) * scale * 0.8) }}
                      sx={{ bgcolor: 'rgba(255,255,255,.94)', color: '#0D7F40', fontWeight: 800, whiteSpace: 'nowrap', px: '2px', lineHeight: 1.15,
                        borderRadius: '3px', boxShadow: '0 0 0 1px rgba(13,127,64,.35)', pointerEvents: 'none' }}>
                      {(edits?.[fi.id] ?? fi.suggestions[0]) || '✕'}
                    </Box>
                  )}
                </>
              )}
            </Box>
          );
        }))}
      </Box>
    </Box>
  );
}
