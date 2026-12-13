import { useEffect, useRef } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useI18n } from '../i18n';

/** Draw a signature with mouse / finger, or upload an image. Value is a PNG data URL. */
export default function SignaturePad({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { c } = useI18n();
  const cv = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const canvas = cv.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (value) {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(canvas.width / img.width, canvas.height / img.height);
        ctx.drawImage(img, (canvas.width - img.width * s) / 2, (canvas.height - img.height * s) / 2, img.width * s, img.height * s);
      };
      img.src = value;
    }
  }, [value]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * e.currentTarget.width, y: ((e.clientY - r.top) / r.height) * e.currentTarget.height };
  };

  return (
    <Box>
      <Typography variant="subtitle2" color="text.secondary" gutterBottom>{c.app.signature}</Typography>
      <Box sx={{ position: 'relative', border: 1, borderColor: 'divider', borderRadius: 2, bgcolor: '#fff', touchAction: 'none' }}>
        <canvas ref={cv} width={600} height={200} style={{ width: '100%', height: 130, display: 'block', cursor: 'crosshair' }}
          onPointerDown={(e) => {
            drawing.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            const ctx = e.currentTarget.getContext('2d')!;
            const p = pos(e);
            ctx.beginPath(); ctx.moveTo(p.x, p.y);
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            const ctx = e.currentTarget.getContext('2d')!;
            const p = pos(e);
            ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#14112B';
            ctx.lineTo(p.x, p.y); ctx.stroke();
          }}
          onPointerUp={(e) => { drawing.current = false; onChange(e.currentTarget.toDataURL('image/png')); }} />
        {!value && (
          <Typography sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#B0AACB', pointerEvents: 'none' }}>
            {c.app.drawSignature}
          </Typography>
        )}
      </Box>
      <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
        <Button size="small" onClick={() => onChange(null)}>{c.app.clear}</Button>
        <Button size="small" onClick={() => file.current?.click()}>{c.app.uploadImage}</Button>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const rd = new FileReader();
          rd.onload = () => onChange(String(rd.result));
          rd.readAsDataURL(f);
        }} />
      </Stack>
    </Box>
  );
}
