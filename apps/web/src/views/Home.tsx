import LevelIcon from '../components/LevelIcon';
import FileViewer from '../components/FileViewer';
import { openPdf, type PdfDocument } from '../engine';
import PdfIcon from '@mui/icons-material/PictureAsPdfRounded';
import VisibilityIcon from '@mui/icons-material/VisibilityRounded';
import SwapIcon from '@mui/icons-material/SwapHorizRounded';
import { useEffect, useRef, useState } from 'react';
import CircularProgress from '@mui/material/CircularProgress';
import {
  Alert, Box, Button, Card, CardContent, Chip, Container, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControl, FormControlLabel, InputLabel, MenuItem, Select, Stack, Switch, Typography, alpha,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFileRounded';
import LockIcon from '@mui/icons-material/LockOutlined';
import TuneIcon from '@mui/icons-material/TuneRounded';
import CheckIcon from '@mui/icons-material/CheckRounded';
import OfflineIcon from '@mui/icons-material/BoltRounded';
import CloudIcon from '@mui/icons-material/AutoAwesomeRounded';
import InfoIcon from '@mui/icons-material/InfoOutlined';
import { go as goTo } from '../route';
import type { CheckOptions, Dialect, Level } from '@global-proof/core';
import { useI18n } from '../i18n';
import { BRAND } from '../theme';
import { load, save } from '../storage';

/** One step: choose the PDF and the check starts. Options keep sensible defaults behind "Settings". */
const LEVEL_COL: Record<number, string> = { 1: '#311B42', 2: '#703E98', 3: '#0091FF', 4: '#0E8A7E' };

export default function Home({ onStart }: { onStart: (file: File, o: CheckOptions) => void }) {
  const { c, f } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [open, setOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [levels, setLevels] = useState<Level[]>(() => {
    const l = load('levels', [1, 2, 3, 4] as Level[]);
    return l.includes(3) || l.includes(4) ? [...new Set([...l, 3, 4])].sort() as Level[] : l;
  });
  const [dialect, setDialect] = useState<Dialect | 'auto'>(() => load('dialectChoice', 'auto' as Dialect | 'auto'));
  const [medical, setMedical] = useState<boolean>(() => load('medical', true));
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener('online', on); window.addEventListener('offline', on);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, []);

  // the chosen file waits here, with its name, until the person confirms it (no check starts by mistake)
  const [picked, setPicked] = useState<{ file: File; pdf: PdfDocument | null; error?: string } | null>(null);
  const [viewing, setViewing] = useState(false);
  const go = async (f?: File | null) => {
    if (!f || !(f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))) return;
    setPicked({ file: f, pdf: null });
    try { setPicked({ file: f, pdf: await openPdf(new Uint8Array(await f.arrayBuffer())) }); }
    catch { setPicked({ file: f, pdf: null, error: c.app.fileUnreadable }); }
  };
  const confirm = () => {
    if (!picked || picked.error) return;
    onStart(picked.file, { dialect: dialect as Dialect, levels, domains: medical ? ['medical'] : [] });
  };
  // "style and structure" is one choice: it asks for both server analyses
  const toggleLevel = (l: Level) => setLevels((ls) => {
    const group: Level[] = l === 3 ? [3, 4] : [l];
    const n = ls.includes(l) ? ls.filter((x) => !group.includes(x)) : [...ls, ...group].sort() as Level[];
    if (!n.length) return ls;
    save('levels', n);
    return n;
  });

  return (
    <Box className="tq-page">
      <Box sx={{
        background: `radial-gradient(900px 420px at 50% -20%, #4A2A63 0%, ${BRAND.violet} 60%, ${BRAND.violetDeep} 100%)`,
        color: '#fff', pt: { xs: 5, md: 8 }, pb: { xs: 11, md: 13 },
      }}>
        <Container maxWidth="sm" sx={{ textAlign: 'center' }}>
          <Typography variant="h3" component="h1" sx={{ fontSize: { xs: 26, sm: 34, md: 40 }, lineHeight: 1.6, mb: 1.5 }}>
            {c.app.homeTitle}
          </Typography>
          <Typography sx={{ opacity: 0.88, fontSize: { xs: 15.5, md: 17 }, lineHeight: 1.9 }}>{c.app.homeHint}</Typography>
        </Container>
      </Box>

      <Container maxWidth="sm" sx={{ mt: { xs: -8, md: -9 }, pb: 6 }}>
        <Card className="tq-accent">
          <CardContent sx={{ p: { xs: 2.5, md: 4 } }}>
            {picked ? (
              <Box data-testid="picked" sx={{ border: '2px solid #B8A3CF', borderRadius: '20px', p: 2, bgcolor: alpha(BRAND.violetMid, 0.05) }}>
                <Typography sx={{ fontWeight: 800, mb: 1.5 }}>{c.app.confirmFileTitle}</Typography>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
                  <Box sx={{ width: 52, height: 52, borderRadius: '14px', display: 'grid', placeItems: 'center', bgcolor: BRAND.lime, color: BRAND.ink, flexShrink: 0 }}>
                    <PdfIcon />
                  </Box>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography dir="ltr" data-testid="picked-name" sx={{ fontWeight: 700, wordBreak: 'break-all', lineHeight: 1.6, textAlign: 'start' }}>{picked.file.name}</Typography>
                    {picked.pdf && <Typography sx={{ fontSize: 14 }}>{c.report.pages}: <Box component="span" sx={{ fontWeight: 800, color: '#0E8A7E' }}>{picked.pdf.numPages}</Box></Typography>}
                    <Typography sx={{ fontSize: 14 }}>{c.app.fileSize}: <Box component="span" sx={{ fontWeight: 800, color: '#D9730D' }}>{(picked.file.size / 1048576).toFixed(1)} MB</Box></Typography>
                    {!picked.pdf && !picked.error && <CircularProgress size={18} sx={{ mt: 1 }} />}
                    {picked.error && <Alert severity="error" sx={{ mt: 1 }}>{picked.error}</Alert>}
                  </Box>
                </Stack>
                <Stack spacing={1} sx={{ mt: 2 }}>
                  <Button variant="contained" size="large" disabled={!picked.pdf} onClick={confirm} data-testid="confirm-file"
                    startIcon={<CheckIcon />} sx={{ borderRadius: 99, fontWeight: 800 }}>{c.app.confirmAndCheck}</Button>
                  <Stack spacing={1}>
                    <Button fullWidth variant="outlined" disabled={!picked.pdf} onClick={() => setViewing(true)} data-testid="open-picked"
                      startIcon={<VisibilityIcon />} sx={{ borderRadius: 99 }}>{c.app.openTheFile}</Button>
                    <Button fullWidth variant="outlined" color="inherit" onClick={() => input.current?.click()} data-testid="change-file"
                      startIcon={<SwapIcon />} sx={{ borderRadius: 99 }}>{c.app.changeFile}</Button>
                  </Stack>
                  <Button color="error" onClick={() => setPicked(null)} data-testid="cancel-file">{c.app.cancel}</Button>
                </Stack>
                <input ref={input} type="file" accept="application/pdf,.pdf" hidden data-testid="file-input"
                  onChange={(e) => { go(e.target.files?.[0]); e.target.value = ''; }} />
                <FileViewer pdf={picked.pdf} fileName={picked.file.name} open={viewing} onClose={() => setViewing(false)} />
              </Box>
            ) : (
            <Box
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); go(e.dataTransfer.files?.[0]); }}
              onClick={() => input.current?.click()}
              role="button" tabIndex={0} data-testid="drop"
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') input.current?.click(); }}
              sx={(t) => ({
                border: `2px dashed ${drag ? t.palette.primary.main : alpha(t.palette.primary.main, 0.35)}`,
                bgcolor: drag ? alpha(t.palette.primary.main, 0.08) : alpha(t.palette.primary.main, 0.03),
                borderRadius: '20px', py: { xs: 5, md: 6 }, px: 2, textAlign: 'center', cursor: 'pointer',
                transition: 'all .15s ease', '&:hover': { bgcolor: alpha(t.palette.primary.main, 0.07) },
              })}>
              <input ref={input} type="file" accept="application/pdf,.pdf" hidden data-testid="file-input"
                onChange={(e) => { go(e.target.files?.[0]); e.target.value = ''; }} />
              <Box sx={{ width: 72, height: 72, borderRadius: '22px', mx: 'auto', mb: 2, display: 'grid', placeItems: 'center',
                bgcolor: BRAND.lime, color: BRAND.ink }}>
                <UploadFileIcon sx={{ fontSize: 38 }} />
              </Box>
              <Button variant="contained" size="large" sx={{ px: 5, fontSize: 17 }} data-testid="start">{c.app.chooseFile}</Button>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, display: { xs: 'none', md: 'block' } }}>
                {c.app.dropHere}
              </Typography>
            </Box>
            )}

            {/* the levels for this file, chosen right here before each check */}
            <Typography sx={{ fontWeight: 800, mt: 2.5, mb: 1 }}>{c.app.levelsForFile}</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr', gap: 1 }} data-testid="home-levels">
              {([1, 2, 3] as Level[]).map((l) => {
                const on = levels.includes(l);
                const col = LEVEL_COL[l];
                const needsNet = l > 2;
                return (
                  <Box key={l} component="button" type="button" onClick={() => toggleLevel(l)} data-testid={`home-level-${l}`} aria-pressed={on}
                    sx={{
                      display: 'flex', alignItems: 'center', gap: 1, p: 1.2, borderRadius: '16px', cursor: 'pointer', font: 'inherit',
                      textAlign: 'start', color: 'text.primary', border: `2px solid ${on ? col : alpha(col, 0.3)}`,
                      bgcolor: on ? alpha(col, 0.1) : 'transparent', opacity: needsNet && !online ? 0.55 : 1, transition: 'all .15s',
                    }}>
                    <Box sx={{ width: 28, height: 28, borderRadius: 99, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 13, flexShrink: 0,
                      bgcolor: on ? col : alpha(col, 0.15), color: on ? '#fff' : col }}>
                      {on ? <CheckIcon sx={{ fontSize: 17 }} /> : <LevelIcon level={l} size={16} />}
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 800, fontSize: 18, color: col, lineHeight: 1.35 }}>{f(c.app.levelN, { n: l })}</Typography>
                      <Typography sx={{ fontWeight: 700, fontSize: 14, lineHeight: 1.45 }}>{c.level[l].name}</Typography>
                      <Typography sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.5 }}>{c.level[l].desc}</Typography>
                      <Typography sx={{ fontSize: 11.5, color: needsNet ? 'primary.main' : '#0E8A7E', fontWeight: 700, lineHeight: 1.5 }}>
                        {needsNet ? c.app.needsInternet : c.app.worksOffline}
                      </Typography>
                    </Box>
                  </Box>
                );
              })}
            </Box>
            {!online && levels.some((l) => l > 2) && <Alert severity="warning" sx={{ mt: 1.5 }}>{c.app.noInternet}</Alert>}

            <Stack direction="row" spacing={1} sx={{ mt: 2.5, alignItems: 'center' }}>
              <Stack direction="row" spacing={0.8} sx={{ flex: 1, alignItems: 'center', color: 'text.secondary', minWidth: 0 }}>
                <LockIcon sx={{ fontSize: 18 }} />
                <Typography variant="caption" sx={{ lineHeight: 1.5 }}>{c.app.privacy}</Typography>
              </Stack>
              <Button size="small" startIcon={<TuneIcon />} onClick={() => setOpen(true)} data-testid="settings">{c.app.settings}</Button>
            </Stack>
          </CardContent>
        </Card>
      </Container>

      {/* settings: levels, English variety, medical words — defaults work for most people */}
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>{c.app.settings}</DialogTitle>
        <DialogContent>
          {/* what is checked is chosen on the home page, under the file */}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.7 }}>{c.app.levelsNote}</Typography>
          <Button size="small" startIcon={<InfoIcon />} sx={{ mt: 1, px: 0 }} onClick={() => { setOpen(false); goTo('/standards'); }} data-testid="standards-link">{c.std.title}</Button>
          {!online && levels.some((l) => l > 2) && <Alert severity="warning" sx={{ mt: 1.5 }}>{c.app.noInternet}</Alert>}

          <FormControl fullWidth size="small" sx={{ mt: 3 }}>
            <InputLabel id="dialect">{c.app.dialect}</InputLabel>
            <Select labelId="dialect" label={c.app.dialect} value={dialect}
              onChange={(e) => { setDialect(e.target.value as Dialect | 'auto'); save('dialectChoice', e.target.value); }}>
              <MenuItem value="auto">{c.app.dialectAuto}</MenuItem>
              {(['us', 'uk', 'ca', 'au'] as Dialect[]).map((d) => <MenuItem key={d} value={d}>{c.dialect[d]}</MenuItem>)}
            </Select>
          </FormControl>
          <FormControlLabel sx={{ mt: 1.5 }} label={c.app.medical}
            control={<Switch checked={medical} onChange={(e) => { setMedical(e.target.checked); save('medical', e.target.checked); }} />} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button variant="contained" onClick={() => setOpen(false)}>{c.app.done}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
