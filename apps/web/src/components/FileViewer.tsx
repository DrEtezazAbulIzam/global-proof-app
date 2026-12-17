import { useEffect, useRef, useState } from 'react';
import { AppBar, Box, Dialog, IconButton, Toolbar, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/CloseRounded';
import type { PdfDocument } from '../engine';
import { useI18n } from '../i18n';
import PdfPage from './PdfPage';
import { BRAND } from '../theme';

/** The file itself, every page, to read before or after checking. */
export default function FileViewer({ pdf, fileName, open, onClose }: { pdf: PdfDocument | null; fileName: string; open: boolean; onClose: () => void }) {
  const { c } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(360);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setW(Math.min(900, (box.current?.clientWidth ?? 360) - 24)), 50);
    return () => clearTimeout(t);
  }, [open]);
  const pages = pdf ? Array.from({ length: pdf.numPages }, (_, i) => i + 1) : [];
  return (
    <Dialog fullScreen open={open} onClose={onClose} data-testid="file-viewer">
      <AppBar position="sticky" elevation={0} sx={{ bgcolor: BRAND.violetDeep, pt: 'max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px))' }}>
        <Toolbar sx={{ gap: 1 }}>
          <IconButton color="inherit" onClick={onClose} aria-label={c.app.close} data-testid="file-viewer-close"><CloseIcon /></IconButton>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800 }}>{c.app.theFile}</Typography>
            <Typography variant="caption" dir="ltr" sx={{ opacity: 0.85, display: 'block', wordBreak: 'break-all', lineHeight: 1.5 }}>{fileName}</Typography>
          </Box>
        </Toolbar>
      </AppBar>
      <Box ref={box} sx={{ bgcolor: '#EFE8F5', flex: 1, overflowY: 'auto', py: 2, pb: 'calc(24px + env(safe-area-inset-bottom, 0px))' }}>
        {open && pdf && pages.map((p) => (
          <PdfPage key={p} pdf={pdf} page={p} width={w} findings={[]} selected={null} onSelect={() => {}} />
        ))}
      </Box>
    </Dialog>
  );
}
