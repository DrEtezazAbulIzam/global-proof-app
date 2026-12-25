import { useEffect, useRef, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogTitle, Stack, Typography } from '@mui/material';
import EditIcon from '@mui/icons-material/EditRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import UploadIcon from '@mui/icons-material/FileUploadOutlined';
import DoneIcon from '@mui/icons-material/CheckRounded';
import ClearIcon from '@mui/icons-material/BackspaceOutlined';
import { useI18n } from '../i18n';

/**
 * Draw a signature with mouse / finger, or upload an image. Value is a PNG data URL.
 * A saved signature is shown locked: a stray touch draws nothing and nothing is erased by mistake;
 * "Edit signature" unlocks it, and deleting it asks first.
 */
export default function SignaturePad({ value, onChange, label = true }: { value: string | null; onChange: (v: string | null) => void; label?: boolean }) {
  const { c } = useI18n();
  const cv = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const file = useRef<HTMLInputElement>(null);
  // drawing is allowed only while editing; with no signature yet, the pad is ready to draw
  const [editing, setEditing] = useState(!value);
  const [asking, setAsking] = useState(false);
  const canDraw = editing || !value;
  // a signature that arrives from the account (not drawn here) is shown locked
  const touched = useRef(false);
  useEffect(() => { if (value && !touched.current) setEditing(false); }, [value]);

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
      {label && <Typography variant="subtitle2" color="text.secondary" gutterBottom>{c.app.signature}</Typography>}
      <Box data-testid="signature-pad" data-locked={canDraw ? 'false' : 'true'} sx={{ position: 'relative', border: canDraw ? '2px dashed #6B3FA0' : '1.5px solid #B8A3CF', borderRadius: '14px', overflow: 'hidden', bgcolor: '#fff', touchAction: canDraw ? 'none' : 'auto' }}>
        <canvas ref={cv} width={600} height={200} style={{ width: '100%', height: 130, display: 'block', cursor: canDraw ? 'crosshair' : 'default', pointerEvents: canDraw ? 'auto' : 'none' }}
          onPointerDown={(e) => {
            if (!canDraw) return;
            touched.current = true;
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
          onPointerUp={(e) => { if (!drawing.current) return; drawing.current = false; onChange(e.currentTarget.toDataURL('image/png')); }} />
        {!value && (
          <Typography sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#B0AACB', pointerEvents: 'none' }}>
            {c.app.drawSignature}
          </Typography>
        )}
      </Box>
      <Stack direction="row" sx={{ mt: 1, flexWrap: 'wrap', gap: 1 }}>
        {canDraw ? (
          <>
            <Button size="small" variant="outlined" startIcon={<ClearIcon />} onClick={() => { touched.current = true; onChange(null); }} data-testid="signature-clear">{c.app.clear}</Button>
            <Button size="small" variant="outlined" startIcon={<UploadIcon />} onClick={() => { touched.current = true; file.current?.click(); }} data-testid="signature-upload">{c.app.uploadImage}</Button>
            {value && <Button size="small" variant="contained" startIcon={<DoneIcon />} onClick={() => { touched.current = false; setEditing(false); }} data-testid="signature-done">{c.app.signatureDone}</Button>}
          </>
        ) : (
          <>
            <Button size="small" variant="contained" startIcon={<EditIcon />} onClick={() => { touched.current = true; setEditing(true); }} data-testid="signature-edit">{c.app.editSignature}</Button>
            <Button size="small" variant="outlined" color="error" startIcon={<DeleteIcon />} onClick={() => setAsking(true)} data-testid="signature-delete">{c.app.deleteSignature}</Button>
          </>
        )}
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const rd = new FileReader();
          // uploaded photos are shrunk to the pad size so the account stores a small PNG
          rd.onload = () => {
            const img = new Image();
            img.onload = () => {
              const k = Math.min(1, 600 / img.width, 200 / img.height);
              const cvs = document.createElement('canvas');
              cvs.width = Math.max(1, Math.round(img.width * k)); cvs.height = Math.max(1, Math.round(img.height * k));
              cvs.getContext('2d')!.drawImage(img, 0, 0, cvs.width, cvs.height);
              onChange(cvs.toDataURL('image/png'));
              touched.current = false; setEditing(false);
            };
            img.src = String(rd.result);
          };
          rd.readAsDataURL(f);
        }} />
      </Stack>
      <Dialog open={asking} onClose={() => setAsking(false)}>
        <DialogTitle>{c.app.deleteSignatureQ}</DialogTitle>
        <DialogActions>
          <Button onClick={() => setAsking(false)}>{c.app.cancel}</Button>
          <Button color="error" variant="contained" data-testid="signature-delete-confirm"
            onClick={() => { setAsking(false); onChange(null); setEditing(true); }}>{c.app.deleteAction}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
