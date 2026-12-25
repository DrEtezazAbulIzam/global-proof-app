import { useEffect, useRef, useState } from 'react';
import { AppBar, Box, Button, CircularProgress, Dialog, IconButton, Toolbar, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/CloseRounded';
import ShareIcon from '@mui/icons-material/IosShareRounded';
import type { Session } from '../App';
import { exportMarkedPdf } from '../exportPdf';
import { useI18n } from '../i18n';
import PdfPage from './PdfPage';
import { BRAND, FS } from '../theme';

/** The original file with the errors marked on it: look at every page first, then save or share it. */
export default function MarkedPreview({ session, open, onClose }: { session: Session; open: boolean; onClose: () => void }) {
  const { c } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(360);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setW(Math.min(900, (box.current?.clientWidth ?? 360) - 24)), 50);
    return () => clearTimeout(t);
  }, [open]);
  const shown = session.findings.filter((f) => session.status[f.id] !== 'rejected');
  const pages = Array.from({ length: session.doc.pages }, (_, i) => i + 1);
  return (
    <Dialog fullScreen open={open} onClose={onClose} data-testid="marked-preview">
      <AppBar position="sticky" elevation={0} sx={{ bgcolor: BRAND.violetDeep, pt: 'max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px))' }}>
        <Toolbar sx={{ gap: 1 }}>
          <IconButton color="inherit" onClick={onClose} aria-label={c.app.close}><CloseIcon /></IconButton>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800 }} noWrap>{c.app.markedTitle}</Typography>
            <Typography variant="caption" sx={{ opacity: 0.8 }} noWrap component="div">{session.fileName}</Typography>
          </Box>
        </Toolbar>
      </AppBar>
      <Box ref={box} sx={{ bgcolor: '#EFE8F5', flex: 1, overflowY: 'auto', py: 2, pb: 'calc(24px + env(safe-area-inset-bottom, 0px))' }}>
        <Typography color="text.secondary" sx={{ textAlign: 'center', mb: 2, px: 2, fontSize: FS.text }}>{c.app.markedHint}</Typography>
        {err && <Typography color="error" sx={{ textAlign: 'center', mb: 2 }}>{err}</Typography>}
        {open && pages.map((p) => (
          <PdfPage key={p} pdf={session.pdf} page={p} width={w} findings={shown} selected={null} onSelect={() => {}} />
        ))}
      </Box>
      {/* the one action, always in reach */}
      <Box sx={{ px: 2, pt: 1.5, pb: 'calc(12px + env(safe-area-inset-bottom, 0px))', bgcolor: 'background.paper', borderTop: '1px solid #B8A3CF' }}>
          <Button variant="contained" color="secondary" startIcon={busy ? <CircularProgress size={16} /> : <ShareIcon />} disabled={busy}
            data-testid="save-marked" fullWidth size="large" sx={{ borderRadius: 99, fontWeight: 800 }}
            onClick={async () => {
              setBusy(true); setErr(null);
              try { await exportMarkedPdf(session); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
            }}>{c.app.saveShare}</Button>
      </Box>
    </Dialog>
  );
}
