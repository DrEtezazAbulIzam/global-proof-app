import LevelIcon from '../components/LevelIcon';
import ReportIcon from '@mui/icons-material/AssignmentRounded';
import DownloadIcon from '@mui/icons-material/FileDownloadRounded';
import { exportMarkedPdf } from '../exportPdf';
import FileViewer from '../components/FileViewer';
import VisibilityIcon from '@mui/icons-material/VisibilityRounded';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, ButtonBase, Card, CardContent, CircularProgress, Collapse, Container, Divider, IconButton, Menu, MenuItem, Stack, Typography, alpha,
} from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForwardRounded';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import RemoveIcon from '@mui/icons-material/RemoveRounded';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import InsightsIcon from '@mui/icons-material/InsightsRounded';
import DescriptionIcon from '@mui/icons-material/DescriptionRounded';
import TaskAltIcon from '@mui/icons-material/TaskAltRounded';
import CheckIcon from '@mui/icons-material/CheckRounded';
import BlockIcon from '@mui/icons-material/BlockRounded';
import { categoryOf, qualityScore, type Level } from '@global-proof/core';
import { useScoring } from '../scoring';
import type { Session } from '../App';
import FindingCard from '../components/FindingCard';
import FindingRow from '../components/FindingRow';
import LevelInfo from '../components/LevelInfo';
import Stats, { computeStats } from '../components/Stats';
import { useI18n } from '../i18n';
import { load, save } from '../storage';
import ScoreIcon from '@mui/icons-material/WorkspacePremiumRounded';
import PagesIcon from '@mui/icons-material/AutoStoriesRounded';
import WordsIcon from '@mui/icons-material/NotesRounded';
import VerifiedIcon from '@mui/icons-material/VerifiedRounded';
import TimerIcon from '@mui/icons-material/TimerOutlined';
import { duration } from '../duration';
import { BOTTOM_NAV_HEIGHT, useBottomNav } from '../components/BottomNav';
import { BRAND, FS } from '../theme';
import { checkedLevels, depthOf, chosenIds, isExcluded, kindsOf, levelSel, pool, setAuto, toggleFinding, toggleKind } from '../selection';
import { typeColor } from '../theme';

interface Props {
  session: Session;
  onChange: (s: Session) => void;
  onReport: () => void;
  firstView?: 'file' | 'plain' | null;
  onFirstViewShown?: () => void;
  onNew: () => void;
  /** start levels 3-4 again after they could not run */
  onRetryServer?: () => void;
  /** a higher level for this same file (nothing uploaded again) */
  onAddLevel?: (to: 2 | 3) => void;
  adding?: boolean;
}

const LEVEL_COLOR: Record<number, string> = { 1: BRAND.violet, 2: BRAND.violetMid, 3: '#B57BD8', 4: '#8A9A00' };

/**
 * Results on one screen: the total, then each level with its own counter (how many errors go into the
 * report), the errors under it when opened, and the details of an error right under that error.
 */
export default function Review({ session, onChange, onReport, onNew, onRetryServer, onAddLevel, adding, firstView, onFirstViewShown }: Props) {
  const { c, f, dir, lang } = useI18n();
  const [showStats, setShowStats] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportMenu, setExportMenu] = useState<HTMLElement | null>(null);
  const hasSuggestions = session.findings.some((x) => x.level >= 2 && session.status[x.id] !== 'rejected' && !x.params?.optIn);
  const exportArticle = async (suggestions: boolean) => {
    setExportMenu(null); setExporting(true);
    try { await exportMarkedPdf(session, { suggestions }); } finally { setExporting(false); }
  };
  // opened from the library on the file itself ('plain') or on the file with its corrections ('file')
  const [viewFile, setViewFile] = useState(!!firstView);
  const [plain, setPlain] = useState(firstView === 'plain');
  useEffect(() => { if (firstView) onFirstViewShown?.(); }, [firstView, onFirstViewShown]);
  const phoneNav = useBottomNav();
  const levels = checkedLevels(session);
  const stats = useMemo(() => computeStats(session), [session]);
  // errors and suggestions apart: a suggestion (optional comma, another preposition) is not counted as an error
  // errors are levels 1-2; style and structure (level 3) are suggestions, counted apart
  // notes the reviewer adds by hand (section numbers…) are not errors: not in "of N"
  const total = levels.filter((l) => l === 1).reduce((n, l) => n + pool(session, l).filter((x) => !x.params?.optIn).length, 0);
  const suggestions = levels.reduce((n, l) => n + pool(session, l).filter((x) => x.severity === 'neutral').length, 0);
  // errors (light) and suggestions (medium, heavy) are counted apart: one number mixing both is confusing
  const inReport = levels.filter((l) => l === 1).reduce((n, l) => n + chosenIds(session, l).size, 0);
  const sugInReport = levels.filter((l) => l > 1).reduce((n, l) => n + chosenIds(session, l).size, 0);
  const sugTotal = levels.filter((l) => l > 1).reduce((n, l) => n + pool(session, l).length, 0);
  const { scoring } = useScoring();
  const score = useMemo(() => qualityScore(session.findings.filter((x) => session.status[x.id] !== 'rejected' && !isExcluded(session, x)), session.doc.words,
    scoring), [session, scoring]);
  const Next = dir === 'rtl' ? ArrowBackIcon : ArrowForwardIcon;

  return (
    <Container maxWidth="sm" className="tq-page" sx={{ pt: { xs: 3, md: 5 }, pb: 16 }}>
      {/* the result, in one sentence */}
      <Card className="tq-accent" sx={{ mb: 3 }}>
        <CardContent sx={{ textAlign: 'center', p: { xs: 2, md: 4 } }}>
          {/* the file itself: tap to read it */}
          <ButtonBase onClick={() => setViewFile(true)} data-testid="open-checked-file" aria-label={c.app.openTheFile}
            sx={{ width: 72, height: 72, borderRadius: '22px', mx: 'auto', mb: 1, display: 'grid', placeItems: 'center', bgcolor: BRAND.lime, color: BRAND.ink,
              boxShadow: '0 6px 16px -8px rgba(49,27,66,.6)' }}>
            {total ? <DescriptionIcon sx={{ fontSize: 38 }} /> : <TaskAltIcon sx={{ fontSize: 38 }} />}
          </ButtonBase>
          <Button size="small" startIcon={<VisibilityIcon />} onClick={() => setViewFile(true)} sx={{ mb: 0.5, fontWeight: 800 }}>{c.app.openTheFile}</Button>
          <Typography dir="ltr" color="text.secondary" sx={{ mb: 1, wordBreak: 'normal', overflowWrap: 'break-word', lineHeight: 1.6 }}>{session.fileName}</Typography>
          <FileViewer pdf={session.pdf} fileName={session.fileName} open={viewFile} onClose={() => { setViewFile(false); setPlain(false); }}
            findings={plain ? [] : session.findings.filter((x) => session.status[x.id] !== 'rejected')} edits={plain ? {} : session.edits}
            onDownload={(levels) => exportMarkedPdf(session, { suggestions: levels.length > 1 })} />
          {/* one big number, then three small facts side by side */}
          <Typography data-testid="summary" aria-label={total ? f(c.app.foundErrors, { n: total }) : c.app.noErrorsFound}
            sx={{ fontSize: total ? 56 : 24, fontWeight: 800, lineHeight: 1.1 }}>
            {total ? total : c.app.noErrorsFound}
          </Typography>
          {total > 0 && <Typography color="text.secondary" sx={{ fontWeight: 600 }}>{c.app.totalErrors}</Typography>}
          {/* each fact on its own line, each in its own colour */}
          <Stack spacing={1} sx={{ mt: 2.5, textAlign: 'start' }}>
            {([
              [c.report.qualityScore, String(score.score), '#703E98', <ScoreIcon key="s" />],
              [c.report.pages, String(session.doc.pages), '#0E8A7E', <PagesIcon key="p" />],
              [c.report.words, session.doc.words.toLocaleString(lang === 'ar' ? 'ar-SY-u-nu-latn' : lang === 'tr' ? 'tr-TR' : 'en-GB'), '#D9730D', <WordsIcon key="w" />],
              // one time for the whole check (device and server together)
              ...(session.timing ? [[c.app.checkTime, duration({ c, f }, session.timing.check + (session.timing.server ?? 0)), '#0091FF', <TimerIcon key="t" />] as const] : []),
            ] as const).map(([label, value, col, icon]) => (
              <Box key={label} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 1.5, py: 1.1, borderRadius: '16px',
                border: `1.5px solid ${alpha(col, 0.55)}`, bgcolor: alpha(col, 0.08) }}>
                <Box sx={{ width: 36, height: 36, borderRadius: '12px', display: 'grid', placeItems: 'center', bgcolor: col, color: '#fff', '& svg': { fontSize: 20 } }}>{icon}</Box>
                <Typography sx={{ flex: 1, fontWeight: 600 }}>{label}</Typography>
                <Typography sx={{ fontSize: 20, fontWeight: 800, color: col }}>{value}</Typography>
              </Box>
            ))}
          </Stack>
          {session.textlessPages.length > 0 && (
            <Alert severity="info" sx={{ mt: 2, textAlign: 'start' }} data-testid="textless">
              {f(c.app.textlessPages, { pages: session.textlessPages.join(lang === 'ar' ? '، ' : ', ') })}
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* each level: its counter, and its errors when opened */}
      <Stack spacing={1.5}>
        {levels.map((l) => <LevelSection key={l} level={l} session={session} onChange={onChange} />)}
        {/* a higher level for this same file: no new upload, the choices above stay */}
        {onAddLevel && depthOf(session.options) < 3 && !(session.server?.status === 'queued' || session.server?.status === 'running') && (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} data-testid="add-level">
            {depthOf(session.options) < 2 && (
              <Button variant="outlined" size="large" fullWidth startIcon={<AddIcon />} disabled={adding} onClick={() => onAddLevel(2)} data-testid="add-level-2"
                sx={{ borderWidth: 2, borderStyle: 'dashed', fontWeight: 800 }}>{f(c.app.addLevel, { level: c.level[2].name })}</Button>
            )}
            <Button variant="outlined" size="large" fullWidth startIcon={<AddIcon />} disabled={adding} onClick={() => onAddLevel(3)} data-testid="add-level-3"
              sx={{ borderWidth: 2, borderStyle: 'dashed', fontWeight: 800 }}>{f(c.app.addLevel, { level: c.level[3].name })}</Button>
          </Stack>
        )}
      </Stack>

      {/* the total that goes into the report */}
      <Stack direction="row" spacing={1.2} sx={{ alignItems: 'center', mt: 2, p: 2, borderRadius: '18px',
        bgcolor: alpha(BRAND.lime, 0.45), border: `1px solid ${alpha('#9AA800', 0.35)}` }}>
        <TaskAltIcon sx={{ color: BRAND.violet }} />
        <Box>
          <Typography sx={{ fontWeight: 800, fontSize: 16.5, display: 'block' }} data-testid="total-in-report">
            {c.app.errorsInReport} <b style={{ color: '#D32F2F' }}>{inReport}</b> {c.app.ofCount} <b style={{ color: BRAND.violet }}>{total}</b>
          </Typography>
          {sugTotal > 0 && (
            <Typography sx={{ fontWeight: 800, fontSize: 16.5, display: 'block', mt: 0.5 }} data-testid="suggestions-in-report">
              {c.app.suggestionsInReport} <b style={{ color: '#0E8A7E' }}>{sugInReport}</b> {c.app.ofCount} <b style={{ color: '#0091FF' }}>{sugTotal}</b>
            </Typography>
          )}
        </Box>
      </Stack>


      <Card sx={{ mt: 3 }}>
        <CardContent sx={{ py: '10px !important' }}>
          <Button fullWidth color="inherit" onClick={() => setShowStats((v) => !v)} startIcon={<InsightsIcon color="primary" />}
            endIcon={<ExpandIcon sx={{ transform: showStats ? 'rotate(180deg)' : 'none', transition: 'transform .3s' }} />}
            sx={{ justifyContent: 'space-between', '& .MuiButton-endIcon': { marginInlineStart: 'auto' } }}>
            {c.app.detailedStats}
          </Button>
          <Collapse in={showStats} timeout={350} unmountOnExit>
            <Box sx={{ pt: 2 }}><Stats session={session} stats={stats} progress /></Box>
          </Collapse>
        </CardContent>
      </Card>

      <Stack direction="row" spacing={1} sx={{ justifyContent: 'center', mt: 2 }}>
        <Button startIcon={<AddIcon />} onClick={onNew}>{c.app.newFile}</Button>
      </Stack>

      {/* the one next step */}
      <Box className="no-print" sx={{
        position: 'fixed', insetInline: 0, zIndex: 10, px: 2, pt: 1.5,
        // on phones it sits just above the bottom navigation
        bottom: phoneNav ? `calc(${BOTTOM_NAV_HEIGHT}px + env(safe-area-inset-bottom, 0px))` : 0,
        pb: phoneNav ? 1.5 : 'calc(12px + env(safe-area-inset-bottom))',
        bgcolor: (t) => alpha(t.palette.background.paper, 0.92), backdropFilter: 'blur(12px)',
        borderTop: 1, borderColor: 'divider', boxShadow: '0 -10px 30px -18px rgba(49,27,66,.45)',
      }}>
        <Container maxWidth="sm" disableGutters>
          {/* the two things to take away: the report, and the article with its errors marked */}
          <Stack direction="row" spacing={1}>
            <Button fullWidth variant="contained" color="secondary" startIcon={<ReportIcon />} onClick={onReport} data-testid="to-report"
              sx={{ height: 'auto', minHeight: 54, py: 0.75, borderRadius: '14px', fontSize: { xs: '0.842rem', sm: '1rem' }, lineHeight: 1.25, px: 1.25, '& .MuiButton-startIcon': { mr: 0.75, ml: 0 } }}>
              {c.app.barReport} ({inReport})
            </Button>
            <Button fullWidth variant="contained" startIcon={<DownloadIcon />} data-testid="export-article"
              sx={{ height: 'auto', minHeight: 54, py: 0.75, borderRadius: '14px', fontSize: { xs: '0.842rem', sm: '1rem' }, lineHeight: 1.25, px: 1.25, '& .MuiButton-startIcon': { mr: 0.75, ml: 0 } }} disabled={exporting}
              onClick={(e) => { if (hasSuggestions) setExportMenu(e.currentTarget); else void exportArticle(false); }}>
              {c.app.barArticle}
            </Button>
          </Stack>
          {/* with suggestions to offer, the article comes with the errors only, or with the suggestions too */}
          <Menu anchorEl={exportMenu} open={!!exportMenu} onClose={() => setExportMenu(null)}
            anchorOrigin={{ vertical: 'top', horizontal: 'center' }} transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            slotProps={{ paper: { sx: { borderRadius: '14px', border: '1.5px solid #B8A3CF' } } }}>
            <MenuItem data-testid="export-errors" sx={{ minHeight: 52, fontWeight: 700 }} onClick={() => void exportArticle(false)}>1. {c.app.articleErrorsOnly}</MenuItem>
            <MenuItem data-testid="export-suggestions" sx={{ minHeight: 52, fontWeight: 700 }} onClick={() => void exportArticle(true)}>2. {c.app.articleWithSuggestions}</MenuItem>
          </Menu>
        </Container>
      </Box>
    </Container>
  );
}

function LevelSection({ level, session, onChange }: { level: Level; session: Session; onChange: (s: Session) => void }) {
  const { c, f } = useI18n();
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const [limit, setLimit] = useState(30);
  const all = session.findings.filter((x) => x.level === level).sort((a, b) => a.start - b.start);
  const usable = pool(session, level);
  const ids = chosenIds(session, level);
  const sel = levelSel(session, level);
  const notes = usable.filter((x) => x.params?.optIn).length;
  const count = sel.mode === 'auto' ? Math.min(sel.count, usable.length - notes) : ids.size;
  // a level still running on the server (heavy, or a level added after the check)
  const pending = level >= 2 && (session.server?.status === 'queued' || session.server?.status === 'running');
  const col = LEVEL_COLOR[level];
  const n = usable.length;
  const nErr = usable.length - notes;
  const nSug = n - nErr;
  const modelErr = level >= 2 ? usable.filter((x) => x.severity !== 'neutral' && !x.params?.optIn).length : 0;

  const setStatus = (idList: string[], s: 'pending' | 'rejected') => {
    const next = { ...session.status };
    idList.forEach((id) => { next[id] = s; });
    onChange({ ...session, status: next });
  };
  const kinds = kindsOf(session, level);
  const kindLabel = (k: string) => (c.cat as Record<string, string>)[k] ?? k;
  const step = (d: number) => onChange({ ...session, selection: setAuto(session, level, count + d) });

  return (
    <Card className={open ? 'tq-accent' : undefined} data-testid={`level-block-${level}`}>
      {/* name on its own line, the count on the next, then how many go into the report: nothing squeezed */}
      <Box sx={{ p: { xs: 1.75, sm: 2 } }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Box sx={{ width: 40, height: 40, borderRadius: '12px', bgcolor: alpha(col, 0.12), color: col, display: 'grid', placeItems: 'center', fontWeight: 800, flexShrink: 0 }}><LevelIcon level={level} size={22} /></Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800, fontSize: 19, color: col, lineHeight: 1.4 }}>{c.level[level].name}</Typography>
          </Box>
          <LevelInfo level={level} />
          {pending && <CircularProgress size={24} />}
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {pending ? `${c.app.levels34Pending}${session.server && session.server.total > 1 ? ` (${session.server.progress}/${session.server.total})` : ''}`
            : n ? <>{level >= 2 ? <>
              {/* medium and up: the errors the model found inside sentences, and the rewordings, each on its own line */}
              {modelErr > 0 && <Box component="span" sx={{ display: 'block', mb: 0.5 }} data-testid={`model-errors-${level}`}>{c.app.modelErrors}: <Box component="span" sx={{ color: '#C62828', fontWeight: 800, fontSize: 16 }}>{modelErr}</Box></Box>}
              {c.app.suggestionsCount}: <Box component="span" sx={{ color: '#D9730D', fontWeight: 800, fontSize: 16 }}>{nErr - modelErr}</Box>
            </> : <>{c.app.errorsFoundLabel}: <Box component="span" sx={{ color: '#D9730D', fontWeight: 800, fontSize: 16 }}>{nErr}</Box></>}
{notes > 0 && <Box component="span" sx={{ display: 'block', mt: 0.5 }} data-testid="notes-count">{c.app.notesCount}: <Box component="span" sx={{ color: '#0E8A7E', fontWeight: 800, fontSize: 16 }}>{notes}</Box></Box>}
</> : level >= 2 ? c.app.noSuggestionsLevel : c.app.noErrorsLevel}
        </Typography>
        {/* how many of this kind go into the report: right here, no extra window */}
        {!pending && n > 0 && (
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mt: 1.2 }}>
            <Typography variant="body2" sx={{ fontWeight: 700, flex: 1 }}>{c.app.inReport}</Typography>
            <Stack direction="row" sx={{ alignItems: 'center', border: 1, borderColor: 'divider', borderRadius: 99, bgcolor: 'background.paper' }}>
              <IconButton size="small" aria-label="-" data-testid={`minus-${level}`} disabled={count <= 0} onClick={() => step(-1)}><RemoveIcon fontSize="small" /></IconButton>
              <Typography data-testid={`count-${level}`} sx={{ minWidth: 30, textAlign: 'center', fontWeight: 800, fontSize: 17, color: col }}>{count}</Typography>
              <IconButton size="small" aria-label="+" data-testid={`plus-${level}`} disabled={count >= n} onClick={() => step(1)}><AddIcon fontSize="small" /></IconButton>
            </Stack>
          </Stack>
        )}
      </Box>

      {n > 0 && !pending && (
        <>
          <Divider />
          <ButtonBase onClick={() => setOpen((o) => !o)} data-testid={`open-level-${level}`}
            sx={{ width: '100%', py: 1.2, gap: 0.5, color: 'primary.main', fontWeight: 700, fontFamily: 'inherit', fontSize: FS.text }}>
            {open ? c.app.hideErrors : c.app.showErrors}
            <ExpandIcon sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .3s' }} />
          </ButtonBase>
        </>
      )}

      <Collapse in={open} timeout={350} unmountOnExit>
        <Divider />
        {/* error types: tap one to leave the whole type out of the report */}
        {kinds.length > 1 && (
          <Box sx={{ px: { xs: 1.5, sm: 2 }, py: 1.8, bgcolor: (t) => alpha(t.palette.primary.main, 0.03) }}>
            <Typography sx={{ fontWeight: 800, fontSize: FS.text, mb: 1.2 }}>{c.app.errorTypes}</Typography>
            <Stack spacing={1}>
              {kinds.map(({ kind, n: k }) => {
                const off = (session.excluded?.[level] ?? []).includes(kind);
                const col = kind === 'spacing' || kind === 'repetition' ? typeColor('linguistic/punctuation') : kind === 'consistency' ? typeColor('style/inconsistent') : typeColor(kind);
                return (
                  <ButtonBase key={kind} data-testid={`kind-${level}-${kind}`} aria-pressed={!off}
                    onClick={() => onChange({ ...session, excluded: toggleKind(session, level, kind) })}
                    sx={{ width: '100%', justifyContent: 'flex-start', gap: 1, px: 1.6, py: 1, borderRadius: '14px', fontFamily: 'inherit', fontWeight: 700, fontSize: FS.text,
                      border: 1.5, borderColor: off ? 'divider' : col, bgcolor: off ? 'transparent' : alpha(col, 0.1),
                      color: off ? 'text.disabled' : 'text.primary', textDecoration: off ? 'line-through' : 'none', transition: 'all .2s' }}>
                    {off ? <BlockIcon sx={{ fontSize: 16 }} /> : <CheckIcon sx={{ fontSize: 16, color: col }} />}
                    <Box component="span" sx={{ flex: 1, textAlign: 'start' }}>{kindLabel(kind)}</Box>
                    <Box component="span" sx={{ fontWeight: 800, color: off ? 'text.disabled' : col, fontSize: 16 }}>{k}</Box>
                  </ButtonBase>
                );
              })}
            </Stack>
          </Box>
        )}
        <Divider />
        {all.slice(0, limit).map((fi, i) => (
          <Box key={fi.id}>
            {i > 0 && <Divider />}
            <Box sx={{ px: 0.5, bgcolor: detail === fi.id ? (t) => alpha(t.palette.primary.main, 0.05) : undefined }}>
              <FindingRow finding={fi} inReport={ids.has(fi.id)} dismissed={session.status[fi.id] === 'rejected' || isExcluded(session, fi)} edit={session.edits[fi.id]}
                open={detail === fi.id}
                onToggle={() => onChange({ ...session, selection: toggleFinding(session, level, fi.id) })}
                onOpen={() => setDetail((d) => (d === fi.id ? null : fi.id))} />
            </Box>
            {/* the details open right under the error */}
            <Collapse in={detail === fi.id} timeout={300} unmountOnExit>
              <Box sx={{ px: { xs: 1, sm: 1.5 }, pb: 2, bgcolor: (t) => alpha(t.palette.primary.main, 0.05) }}>
                <FindingCard finding={fi} inReport={ids.has(fi.id)} dismissed={session.status[fi.id] === 'rejected'} edit={session.edits[fi.id]}
                  onToggleReport={() => onChange({ ...session, selection: toggleFinding(session, level, fi.id) })}
                  onDismiss={(d) => setStatus([fi.id], d ? 'rejected' : 'pending')}
                  onEdit={(t) => onChange({ ...session, edits: { ...session.edits, [fi.id]: t } })}
                  note={session.notes?.[fi.id]} onNote={(t) => onChange({ ...session, notes: { ...(session.notes ?? {}), [fi.id]: t } })}
                  onIgnoreAll={() => setStatus(session.findings.filter((x) => x.code === fi.code && x.problem.toLowerCase() === fi.problem.toLowerCase()).map((x) => x.id), 'rejected')}
                  onAddWord={fi.mqm === 'linguistic/spelling' && categoryOf(fi) === 'spelling' ? () => {
                    const dict = load<string[]>('dictionary', []);
                    if (!dict.includes(fi.problem)) save('dictionary', [...dict, fi.problem]);
                    setStatus(session.findings.filter((x) => x.mqm === 'linguistic/spelling' && x.problem === fi.problem).map((x) => x.id), 'rejected');
                  } : undefined} />
                {fi.location && <PageView session={session} page={fi.location.page} id={fi.id} />}
              </Box>
            </Collapse>
          </Box>
        ))}
        {all.length > limit && (
          <Box sx={{ p: 1.5 }}>
            <Button fullWidth variant="outlined" onClick={() => setLimit((k) => k + 30)}>{f(c.app.showMore, { n: all.length - limit })}</Button>
          </Box>
        )}
      </Collapse>
    </Card>
  );
}

/** A small window of the page, centred on the error: only that window is drawn, so phones with many
 * cards open never run out of canvas memory (a whole page per card left the pages blank on Android). */
function PageView({ session, page, id }: { session: Session; page: number; id: string }) {
  const { c, f } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(0);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const H = 260;
  const finding = session.findings.find((x) => x.id === id);
  const rects = (finding?.location?.rects ?? []).filter((r) => r.page === page);
  useEffect(() => { if (box.current) setW(box.current.clientWidth); }, []);
  useEffect(() => {
    let alive = true;
    session.pdf.getPage(page).then((p) => {
      const vp = p.getViewport({ scale: 1 });
      if (alive) setSize({ w: vp.width, h: vp.height });
    }).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [session.pdf, page]);
  // the page is shown at least 720 px wide, so the words are readable; the window sits on the error
  const scale = size ? Math.max(w, 720) / size.w : 1;
  const pw = size ? size.w * scale : 0, ph = size ? size.h * scale : 0;
  const cx = rects.length ? (Math.min(...rects.map((r) => r.x0)) + Math.max(...rects.map((r) => r.x1))) / 2 * scale : pw / 2;
  const cy = rects.length ? (Math.min(...rects.map((r) => r.y0)) + Math.max(...rects.map((r) => r.y1))) / 2 * scale : H / 2;
  const ox = Math.max(0, Math.min(cx - w / 2, pw - w));
  const oy = Math.max(0, Math.min(cy - H / 2, ph - H));
  useEffect(() => {
    if (!size || !w || !canvas.current) return;
    let task: { cancel: () => void; promise: Promise<void> } | undefined;
    let alive = true;
    const cv = canvas.current;
    session.pdf.getPage(page).then((p) => {
      if (!alive) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = p.getViewport({ scale: scale * dpr, offsetX: -ox * dpr, offsetY: -oy * dpr });
      cv.width = Math.floor(w * dpr);
      cv.height = Math.floor(H * dpr);
      task = p.render({ canvas: cv, viewport: vp } as never) as unknown as { cancel: () => void; promise: Promise<void> };
      task.promise.catch((e: { name?: string }) => { if (alive && e?.name !== 'RenderingCancelledException') setFailed(true); });
    }).catch(() => alive && setFailed(true));
    // the canvas memory is given back as soon as the card closes
    return () => { alive = false; task?.cancel(); cv.width = 0; cv.height = 0; };
  }, [size, w, scale, ox, oy, session.pdf, page]);
  const col = finding ? typeColor(categoryOf(finding)) : '#000';
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="caption" color="text.secondary">{f(c.app.pageN, { n: page })}</Typography>
      <Box ref={box} dir="ltr" data-testid="page-window"
        sx={{ position: 'relative', overflow: 'hidden', height: H, borderRadius: '12px', border: 1, borderColor: 'divider', mt: 0.5, bgcolor: '#fff' }}>
        {!failed && <canvas ref={canvas} style={{ width: w, height: H, display: 'block' }} />}
        {rects.map((r, k) => (
          <Box key={k} data-finding={id}
            // inline style: not mirrored by the right-to-left stylesheet
            style={{ position: 'absolute', left: r.x0 * scale - ox - 2, top: r.y0 * scale - oy - 1,
              width: Math.max(6, (r.x1 - r.x0) * scale + 4), height: (r.y1 - r.y0) * scale + 3 }}
            sx={{ bgcolor: alpha(col, 0.22), borderBottom: `3px solid ${col}`, outline: `2px solid ${alpha(col, 0.6)}`, borderRadius: '3px', pointerEvents: 'none' }} />
        ))}
      </Box>
    </Box>
  );
}
