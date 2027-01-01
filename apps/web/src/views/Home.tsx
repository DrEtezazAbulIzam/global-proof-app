import LevelIcon from '../components/LevelIcon';
import FileViewer from '../components/FileViewer';
import { useBackStep } from '../back';
import { openPdf, type PdfDocument } from '../engine';
import PdfIcon from '@mui/icons-material/PictureAsPdfRounded';
import WordIcon from '@mui/icons-material/DescriptionRounded';
import { ACCEPT, WordError, isPdf, isWord, wordToPdf } from '../word';
import VisibilityIcon from '@mui/icons-material/VisibilityRounded';
import SwapIcon from '@mui/icons-material/SwapHorizRounded';
import { useEffect, useRef, useState } from 'react';
import CircularProgress from '@mui/material/CircularProgress';
import {
  Alert, Box, Button, Card, CardContent, Chip, Container, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControl, FormControlLabel, IconButton, InputLabel, MenuItem, Select, Stack, Switch, Typography, alpha,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFileRounded';
import TuneIcon from '@mui/icons-material/TuneRounded';
import CheckIcon from '@mui/icons-material/CheckRounded';
import OfflineIcon from '@mui/icons-material/BoltRounded';
import CloudIcon from '@mui/icons-material/AutoAwesomeRounded';
import InfoIcon from '@mui/icons-material/InfoOutlined';
import { go as goTo } from '../route';
import type { CheckOptions, Dialect, Level } from '@global-proof/core';
import { useI18n } from '../i18n';
import { BRAND, FS } from '../theme';
import { load, save } from '../storage';
import Serial from '../components/Serial';
import { estimateSeconds } from '../eta';
import { durationText } from './Checking';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';

/** One step: choose the PDF and the check starts. Options keep sensible defaults behind "Settings". */
const LEVEL_COL: Record<number, string> = { 1: '#311B42', 2: '#703E98', 3: '#0091FF', 4: '#0E8A7E' };

/** how several files are checked: one after another, in this order, with these notifications */
export interface QueueOptions { order: 'picked' | 'short' | 'long'; notify: 'each' | 'end'; after: 'library' | 'last' }
/** a Word file is converted to PDF on the server first (`converting`); `file` is then that PDF, under the original name */
interface Picked { file: File; size: number; word?: boolean; converting?: boolean; pdf: PdfDocument | null; error?: string }

export default function Home({ onStart }: { onStart: (files: { file: File; pages: number }[], o: CheckOptions, q: QueueOptions) => void }) {
  const { c, f } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [open, setOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  // the editing depth (Einsohn; Editors Canada): light by default; medium and heavy need the internet
  const [depth, setDepth] = useState<1 | 2 | 3>(() => load('depth', 1 as 1 | 2 | 3));
  const [dialect, setDialect] = useState<Dialect | 'auto'>(() => load('dialectChoice', 'auto' as Dialect | 'auto'));
  const [medical, setMedical] = useState<boolean>(() => load('medical', true));
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener('online', on); window.addEventListener('offline', on);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, []);

  // the chosen files wait here, with their names, until the person confirms (no check starts by mistake)
  const [picked, setPicked] = useState<Picked[] | null>(null);
  const [viewing, setViewing] = useState(false);
  // a choice cancelled (Cancel, or Back) while its files are still opening: the opening stops, the choice stays gone
  const pickRun = useRef(0);
  const clearPicked = () => { pickRun.current++; setPicked(null); };
  // Back with files chosen: back to choosing (nothing starts, nothing is lost but the choice)
  useBackStep(!!picked, clearPicked);
  const [queue, setQueue] = useState<QueueOptions>(() => load('queueOptions', { order: 'picked', notify: 'end', after: 'library' } as QueueOptions));
  const setQ = (q: Partial<QueueOptions>) => { const n = { ...queue, ...q }; setQueue(n); save('queueOptions', n); };
  const go = async (list?: FileList | File[] | null) => {
    const files = [...(list ?? [])].filter((f) => isPdf(f) || isWord(f));
    if (!files.length) return;
    const me = ++pickRun.current;
    let items: Picked[] = files.map((file) => ({ file, size: file.size, word: !isPdf(file) && isWord(file), pdf: null }));
    setPicked(items);
    // a choice cancelled meanwhile (Back) is not brought back
    const put = (i: number, one: Partial<Picked>) => {
      if (me !== pickRun.current) return;
      items = items.map((x, k) => (k === i ? { ...x, ...one } : x)); setPicked(items);
    };
    const wordError = { offline: c.app.wordOffline, signin: c.app.wordSignIn, too_large: c.app.wordTooLarge, unavailable: c.app.wordUnavailable, failed: c.app.wordFailed };
    for (const [i, src] of files.entries()) {
      if (me !== pickRun.current) return;
      let file = src;
      if (items[i].word) {
        put(i, { converting: true });
        try { file = await wordToPdf(src); }
        catch (e) { put(i, { converting: false, error: wordError[e instanceof WordError ? e.code : 'failed'] }); continue; }
        put(i, { converting: false, file });
      }
      try { put(i, { pdf: await openPdf(new Uint8Array(await file.arrayBuffer())) }); }
      catch { put(i, { error: c.app.fileUnreadable }); }
    }
  };
  const ready = picked?.filter((x) => x.pdf) ?? [];
  const loading = !!picked?.some((x) => !x.pdf && !x.error);
  const pages = ready.reduce((a, x) => a + (x.pdf?.numPages ?? 0), 0);
  const est = pages ? estimateSeconds(pages, depth, online) : 0;
  const estText = durationText(c, f, est);
  const confirm = () => {
    if (!ready.length || loading) return;
    onStart(ready.map((x) => ({ file: x.file, pages: x.pdf!.numPages })), { dialect: dialect as Dialect, levels: [1, 2], depth, domains: medical ? ['medical'] : [] }, queue);
  };
  // "style and structure" is one choice: it asks for both server analyses
  // the levels add up: a deeper level includes the ones before it; tapping the deepest chosen one again steps back
  const toggleLevel = (l: Level) => {
    const d = (l === depth && l > 1 ? l - 1 : l) as 1 | 2 | 3;
    setDepth(d); save('depth', d);
  };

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
        </Container>
      </Box>

      <Container maxWidth="sm" sx={{ mt: { xs: -8, md: -9 }, pb: 6 }}>
        <Card className="tq-accent">
          <CardContent sx={{ p: { xs: 2, md: 4 } }}>
            {picked ? (
              <Box data-testid="picked" sx={{ border: '2px solid #B8A3CF', borderRadius: '20px', p: { xs: 1.5, sm: 2 }, bgcolor: alpha(BRAND.violetMid, 0.05) }}>
                <Typography sx={{ fontWeight: 800, mb: 1.5 }}>{picked.length > 1 ? c.app.filesChosen : c.app.confirmFileTitle}</Typography>
                <Stack spacing={1.25}>
                  {picked.map((x, i) => (
                    <Stack key={i} direction="row" spacing={1.5} sx={{ alignItems: 'flex-start', ...(picked.length > 1 ? { p: 1, borderRadius: '14px', bgcolor: '#fff', border: '1px solid #DCCFE8' } : {}) }}
                      data-testid={picked.length > 1 ? 'picked-row' : undefined}>
                      {picked.length > 1 && <Serial n={i + 1} />}
                      <Box sx={{ width: picked.length > 1 ? 40 : 52, height: picked.length > 1 ? 40 : 52, borderRadius: '14px', display: 'grid', placeItems: 'center', bgcolor: BRAND.lime, color: BRAND.ink, flexShrink: 0 }}>
                        {x.word ? <WordIcon /> : <PdfIcon />}
                      </Box>
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography dir="ltr" data-testid="picked-name" sx={{ fontWeight: 700, wordBreak: 'normal', overflowWrap: 'break-word', lineHeight: 1.6, textAlign: 'start' }}>{x.file.name}</Typography>
                        {x.pdf && <Typography sx={{ fontSize: FS.text }}>{c.report.pages}: <Box component="span" sx={{ fontWeight: 800, color: '#0E8A7E' }}>{x.pdf.numPages}</Box></Typography>}
                        <Typography sx={{ fontSize: FS.text }}>{c.app.fileSize}: <Box component="span" sx={{ fontWeight: 800, color: '#D9730D' }}>{(x.size / 1048576).toFixed(1)} MB</Box></Typography>
                        {x.converting && <Typography sx={{ fontSize: FS.text, mt: 1, color: '#0091FF', fontWeight: 700 }} data-testid="converting">{c.app.wordConverting}</Typography>}
                        {!x.pdf && !x.error && <CircularProgress size={18} sx={{ mt: 1 }} />}
                        {x.error && <Alert severity="error" sx={{ mt: 1 }}>{x.error}</Alert>}
                      </Box>
                      {picked.length > 1 && (
                        <IconButton size="small" color="error" aria-label={c.app.removeFile} data-testid="remove-picked"
                          onClick={() => setPicked((xs) => { const n = xs!.filter((_, k) => k !== i); return n.length ? n : null; })}><DeleteIcon /></IconButton>
                      )}
                    </Stack>
                  ))}
                </Stack>
                {picked.length > 1 && <Typography sx={{ fontSize: FS.text, mt: 1.5 }}>{c.app.totalPages}: <Box component="span" sx={{ fontWeight: 800, color: '#0E8A7E' }}>{pages}</Box></Typography>}
                {!!pages && <Typography sx={{ fontSize: FS.text, mt: picked.length > 1 ? 0.25 : 1 }} data-testid="estimate">{c.app.estTime}: <Box component="span" sx={{ fontWeight: 800, color: '#0091FF' }}>{estText}</Box></Typography>}
                {picked.length > 1 && (
                  <Stack spacing={1.5} sx={{ mt: 2 }} data-testid="queue-options">
                    {([['order', c.app.qOrder, [['picked', c.app.qOrderPicked], ['short', c.app.qOrderShort], ['long', c.app.qOrderLong]]],
                      ['notify', c.app.qNotify, [['each', c.app.qNotifyEach], ['end', c.app.qNotifyEnd]]],
                      ['after', c.app.qAfter, [['library', c.app.qAfterLibrary], ['last', c.app.qAfterLast]]]] as [keyof QueueOptions, string, [string, string][]][]).map(([k, label, opts]) => (
                      <FormControl key={k} fullWidth size="small">
                        <InputLabel id={`q-${k}`}>{label}</InputLabel>
                        <Select labelId={`q-${k}`} label={label} value={queue[k]} data-testid={`q-${k}`} onChange={(e) => setQ({ [k]: e.target.value } as Partial<QueueOptions>)}>
                          {opts.map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
                        </Select>
                      </FormControl>
                    ))}
                  </Stack>
                )}
                <Stack spacing={1} sx={{ mt: 2 }}>
                  <Button variant="contained" size="large" disabled={!ready.length || loading} onClick={confirm} data-testid="confirm-file"
                    startIcon={<CheckIcon />} sx={{ borderRadius: '14px', fontWeight: 800 }}>{picked.length > 1 ? f(c.app.checkFiles, { n: ready.length }) : c.app.confirmAndCheck}</Button>
                  <Stack spacing={1}>
                    {picked.length === 1 && <Button fullWidth variant="outlined" disabled={!picked[0].pdf} onClick={() => setViewing(true)} data-testid="open-picked"
                      startIcon={<VisibilityIcon />} sx={{ borderRadius: '14px' }}>{c.app.openTheFile}</Button>}
                    <Button fullWidth variant="outlined" color="inherit" onClick={() => input.current?.click()} data-testid="change-file"
                      startIcon={<SwapIcon />} sx={{ borderRadius: '14px' }}>{picked.length > 1 ? c.app.addFiles : c.app.changeFile}</Button>
                  </Stack>
                  <Button color="error" onClick={clearPicked} data-testid="cancel-file">{c.app.cancel}</Button>
                </Stack>
                <input ref={input} type="file" accept={ACCEPT} multiple hidden data-testid="file-input"
                  onChange={(e) => { go(e.target.files); e.target.value = ''; }} />
                {picked.length === 1 && <FileViewer pdf={picked[0].pdf} fileName={picked[0].file.name} open={viewing} onClose={() => setViewing(false)} />}
              </Box>
            ) : (
            <Box
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); go(e.dataTransfer.files); }}
              onClick={() => input.current?.click()}
              role="button" tabIndex={0} data-testid="drop"
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') input.current?.click(); }}
              sx={(t) => ({
                border: `2px dashed ${drag ? t.palette.primary.main : alpha(t.palette.primary.main, 0.35)}`,
                bgcolor: drag ? alpha(t.palette.primary.main, 0.08) : alpha(t.palette.primary.main, 0.03),
                borderRadius: '20px', py: { xs: 4, md: 6 }, px: 2, textAlign: 'center', cursor: 'pointer',
                transition: 'all .15s ease', '&:hover': { bgcolor: alpha(t.palette.primary.main, 0.07) },
              })}>
              <input ref={input} type="file" accept={ACCEPT} multiple hidden data-testid="file-input"
                onChange={(e) => { go(e.target.files); e.target.value = ''; }} />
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
                const on = l <= depth;
                const col = LEVEL_COL[l];
                const needsNet = l > 1;
                return (
                  <Box key={l} component="button" type="button" onClick={() => toggleLevel(l)} data-testid={`home-level-${l}`} aria-pressed={on}
                    sx={{
                      display: 'flex', alignItems: 'center', gap: 1, p: 1.2, borderRadius: '16px', cursor: 'pointer', font: 'inherit',
                      textAlign: 'start', color: 'text.primary', border: `2px solid ${on ? col : alpha(col, 0.3)}`,
                      bgcolor: on ? alpha(col, 0.1) : 'transparent', opacity: needsNet && !online ? 0.55 : 1, transition: 'all .15s',
                    }}>
                    <Box sx={{ width: 28, height: 28, borderRadius: '14px', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 15, flexShrink: 0,
                      bgcolor: on ? col : alpha(col, 0.15), color: on ? '#fff' : col }}>
                      {on ? <CheckIcon sx={{ fontSize: 17 }} /> : <LevelIcon level={l} size={16} />}
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      {/* the depth's name is the title: light, medium, heavy */}
                      <Typography sx={{ fontWeight: 800, fontSize: 18, color: col, lineHeight: 1.4 }}>{c.level[l].name}</Typography>
                      <Typography sx={{ fontSize: FS.tiny, color: 'text.secondary', lineHeight: 1.5 }}>{c.level[l].desc}</Typography>
                      <Typography sx={{ fontSize: FS.tiny, color: needsNet ? 'primary.main' : '#0E8A7E', fontWeight: 700, lineHeight: 1.5 }}>
                        {needsNet ? c.app.needsInternet : c.app.worksOffline}
                      </Typography>
                    </Box>
                  </Box>
                );
              })}
            </Box>
            {!online && depth > 1 && <Alert severity="warning" sx={{ mt: 1.5 }}>{c.app.noInternet}</Alert>}

            <Stack direction="row" spacing={1} sx={{ mt: 2.5, alignItems: 'center', justifyContent: 'flex-end' }}>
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
          <Typography variant="body2" sx={{ display: "block", lineHeight: 1.8 }}>{c.app.levelsNote}</Typography>
          <Button size="small" startIcon={<InfoIcon />} sx={{ mt: 1, px: 0 }} onClick={() => { setOpen(false); goTo('/standards'); }} data-testid="standards-link">{c.std.title}</Button>
          {!online && depth > 1 && <Alert severity="warning" sx={{ mt: 1.5 }}>{c.app.noInternet}</Alert>}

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
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 2.5 }}>
          <Button variant="contained" onClick={() => setOpen(false)}>{c.app.done}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
