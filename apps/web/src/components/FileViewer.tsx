import { useEffect, useRef, useState } from 'react';
import { AppBar, Box, Button, CircularProgress, Dialog, FormControlLabel, IconButton, Switch, Toolbar, Typography } from '@mui/material';
import DownloadIcon from '@mui/icons-material/DownloadRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import type { PdfDocument } from '../engine';
import type { Finding } from '@global-proof/core';
import { useI18n } from '../i18n';
import PdfPage from './PdfPage';
import { BRAND } from '../theme';

/** The file itself, every page, to read before or after checking. */
/** `findings`: after a check, the errors are marked on the pages. */
export default function FileViewer({ pdf, fileName, open, onClose, findings = [], edits, onDownload }: {
  pdf: PdfDocument | null; fileName: string; open: boolean; onClose: () => void; findings?: Finding[];
  edits?: Record<string, string>;
  /** download the file with the corrections written on it (the levels shown) */
  onDownload?: (levels: number[]) => Promise<void>;
}) {
  const [sel, setSel] = useState<string | null>(null);
  // after a check: levels 1-2 corrected on the page; level 3 (style and structure) only when asked for
  const [withStyle, setWithStyle] = useState(false);
  const [busy, setBusy] = useState(false);
  const hasStyle = findings.some((x) => x.level >= 2);
  const shown = findings.filter((x) => x.level === 1 || withStyle);
  const { c } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(360);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setW(Math.min(900, (box.current?.clientWidth ?? 360) - 16)), 50);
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
            <Typography variant="caption" dir="ltr" sx={{ opacity: 0.85, display: 'block', wordBreak: 'normal', overflowWrap: 'break-word', lineHeight: 1.5 }}>{fileName}</Typography>
          </Box>
        </Toolbar>
      </AppBar>
      <Box ref={box} sx={{ bgcolor: '#EFE8F5', flex: 1, overflowY: 'auto', py: 2, pb: 2 }}>
        {open && pdf && pages.map((p) => (
          <PdfPage key={p} pdf={pdf} page={p} width={w} findings={shown.filter((x) => x.location?.page === p)} selected={sel} onSelect={setSel}
            showFix={findings.length > 0} edits={edits} />
        ))}
      </Box>
      {/* closing within thumb's reach, at the bottom */}
      <Box sx={{ p: 1.5, pb: 'calc(12px + env(safe-area-inset-bottom, 0px))', bgcolor: 'background.paper', borderTop: '1.5px solid #B8A3CF', display: 'grid', gap: 1 }}>
        {hasStyle && (
          <FormControlLabel sx={{ m: 0 }} control={<Switch checked={withStyle} onChange={(e) => setWithStyle(e.target.checked)} data-testid="viewer-style" />}
            label={<Typography sx={{ fontWeight: 700 }}>{c.app.viewerShowStyle}</Typography>} />
        )}
        {onDownload && findings.length > 0 && (
          <Button fullWidth size="large" variant="outlined" startIcon={busy ? <CircularProgress size={18} /> : <DownloadIcon />} disabled={busy} data-testid="download-corrected"
            onClick={async () => { setBusy(true); try { await onDownload(withStyle ? [1, 2, 3] : [1]); } finally { setBusy(false); } }}
            sx={{ borderRadius: '14px', fontWeight: 800, borderWidth: 1.5, borderColor: '#B8A3CF' }}>{c.app.downloadCorrected}</Button>
        )}
        <Button fullWidth size="large" variant="contained" onClick={onClose} startIcon={<CloseIcon />} data-testid="file-viewer-close-bottom"
          sx={{ borderRadius: '14px', fontWeight: 800, bgcolor: '#E4F23A', color: '#1E1230', boxShadow: 'none', '&:hover': { bgcolor: '#D6E42C', boxShadow: 'none' } }}>{c.app.close}</Button>
      </Box>
    </Dialog>
  );
}
