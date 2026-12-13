import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box, Button, ButtonBase, Card, CardContent, Collapse, Container, Dialog, IconButton, Stack, Typography, alpha,
  useMediaQuery, useTheme,
} from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForwardRounded';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import AddIcon from '@mui/icons-material/AddRounded';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import InsightsIcon from '@mui/icons-material/InsightsRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import RemoveIcon from '@mui/icons-material/RemoveRounded';
import type { Level } from '@tadqeeq/core';
import type { Session } from '../App';
import FindingCard from '../components/FindingCard';
import PdfPage from '../components/PdfPage';
import Stats, { computeStats } from '../components/Stats';
import { useI18n } from '../i18n';
import { load, save } from '../storage';
import { exportMarkedPdf } from '../exportPdf';
import { BRAND } from '../theme';
import {
  checkedLevels, chosenIds, levelSel, pool, selectAll, setAuto, toggleFinding,
} from '../selection';

interface Props {
  session: Session;
  onChange: (s: Session) => void;
  onReport: () => void;
  onNew: () => void;
}

const LEVEL_COLOR: Record<number, string> = { 1: BRAND.violet, 2: BRAND.violetMid, 3: '#B57BD8', 4: '#8A9A00' };
const PAGE_SIZE = 15;

export default function Review({ session, onChange, onReport, onNew }: Props) {
  const { c, f, dir } = useI18n();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('md'));
  const levels = useMemo(() => checkedLevels(session), [session]);
  const [open, setOpen] = useState<Level | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [pageDialog, setPageDialog] = useState<{ page: number; id: string } | null>(null);
  const [showStats, setShowStats] = useState(false);
  const pagesBox = useRef<HTMLDivElement>(null);
  const [pageWidth, setPageWidth] = useState(600);
  const stats = useMemo(() => computeStats(session), [session]);
  const Next = dir === 'rtl' ? ArrowBackIcon : ArrowForwardIcon;
  const Back = dir === 'rtl' ? ArrowForwardIcon : ArrowBackIcon;

  useEffect(() => {
    const el = pagesBox.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPageWidth(Math.min(820, el.clientWidth - 8)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [wide]);

  const { findings, status } = session;
  const setStatus = (ids: string[], s: 'pending' | 'rejected') => {
    const next = { ...status };
    ids.forEach((id) => { next[id] = s; });
    onChange({ ...session, status: next });
  };

  const select = (id: string) => {
    setSelected(id);
    if (wide) document.querySelector(`[data-finding="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const totalInReport = levels.reduce((n, l) => n + chosenIds(session, l).size, 0);

  const levelsList = (
    <Stack spacing={2}>
      {levels.map((l) => (
        <LevelBlock key={l} level={l} session={session} open={open === l}
          onToggle={() => setOpen((o) => (o === l ? null : l))}
          onChange={onChange} selected={selected} onSelect={select}
          onShowPage={(page, id) => { if (wide) select(id); else { setSelected(id); setPageDialog({ page, id }); } }}
          setStatus={setStatus} />
      ))}

      {/* detailed statistics */}
      <Card>
        <CardContent sx={{ py: '12px !important' }}>
          <Button fullWidth color="inherit" onClick={() => setShowStats((v) => !v)}
            startIcon={<InsightsIcon color="primary" />}
            endIcon={<ExpandIcon sx={{ transform: showStats ? 'rotate(180deg)' : 'none', transition: 'transform .3s' }} />}
            sx={{ justifyContent: 'space-between', fontSize: 15.5, '& .MuiButton-endIcon': { marginInlineStart: 'auto' } }}>
            {c.app.detailedStats}
          </Button>
          <Collapse in={showStats} timeout={350} unmountOnExit>
            <Box sx={{ pt: 2 }}><Stats session={session} stats={stats} progress /></Box>
          </Collapse>
        </CardContent>
      </Card>
    </Stack>
  );

  return (
    <Box className="tq-page" sx={{ pb: { xs: 13, md: 6 } }}>
      <Container maxWidth="xl" sx={{ pt: { xs: 2.5, md: 4 } }}>
        {/* header */}
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 3 }}>
          <IconButton onClick={onNew} aria-label={c.app.newDocument} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}><AddIcon /></IconButton>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography noWrap dir="ltr" sx={{ fontWeight: 800, fontSize: { xs: 17, md: 20 }, textAlign: 'start' }}>{session.fileName}</Typography>
            <Typography variant="body2" color="text.secondary">
              {f(c.app.findings, { n: findings.length })} · {c.report.pages}: {session.doc.pages} · {c.report.words}: {session.doc.words}
            </Typography>
          </Box>
          {wide && (
            <Stack direction="row" spacing={1}>
              <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => exportMarkedPdf(session)}>{c.app.exportMarked}</Button>
              <Button variant="contained" color="secondary" endIcon={<Next />} onClick={onReport} data-testid="to-report">
                {c.app.previewReport} ({totalInReport})
              </Button>
            </Stack>
          )}
        </Stack>

        {wide ? (
          <Stack direction="row" spacing={4} sx={{ alignItems: 'flex-start' }}>
            <Box sx={{ width: 500, flexShrink: 0 }}>{levelsList}</Box>
            <Box ref={pagesBox} sx={{ flex: 1, minWidth: 0, position: 'sticky', top: 88, maxHeight: 'calc(100vh - 104px)', overflowY: 'auto', borderRadius: 4 }}>
              {Array.from({ length: session.doc.pages }, (_, i) => i + 1).map((p) => (
                <PdfPage key={p} pdf={session.pdf} page={p} width={pageWidth}
                  findings={findings.filter((x) => status[x.id] !== 'rejected' && (open === null || x.level === open))}
                  selected={selected} onSelect={(id) => {
                    const fi = findings.find((x) => x.id === id);
                    if (fi) {
                      setOpen(fi.level); setSelected(id);
                      setTimeout(() => document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 400);
                    }
                  }} />
              ))}
            </Box>
          </Stack>
        ) : levelsList}
      </Container>

      {/* phone: one clear next step */}
      {!wide && (
        <Box className="no-print" sx={{
          position: 'fixed', insetInline: 0, bottom: 0, zIndex: 10, px: 2, pt: 1.5, pb: 'calc(12px + env(safe-area-inset-bottom))',
          bgcolor: (t) => alpha(t.palette.background.paper, 0.92), backdropFilter: 'blur(12px)',
          borderTop: 1, borderColor: 'divider', boxShadow: '0 -10px 30px -18px rgba(49,27,66,.45)',
        }}>
          <Stack direction="row" spacing={1.2}>
            <IconButton onClick={onNew} aria-label={c.app.back} sx={{ border: 1, borderColor: 'divider', flexShrink: 0 }}><Back /></IconButton>
            <IconButton onClick={() => exportMarkedPdf(session)} aria-label={c.app.exportMarked} sx={{ border: 1, borderColor: 'divider', flexShrink: 0 }}><DownloadIcon /></IconButton>
            <Button fullWidth variant="contained" color="secondary" size="large" endIcon={<Next />} onClick={onReport} data-testid="to-report">
              {c.app.previewReport} ({totalInReport})
            </Button>
          </Stack>
        </Box>
      )}

      {/* phone: the page with the error */}
      <Dialog fullScreen open={!!pageDialog} onClose={() => setPageDialog(null)}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', p: 1, borderBottom: 1, borderColor: 'divider' }}>
          <IconButton onClick={() => setPageDialog(null)} aria-label={c.app.back}><CloseIcon /></IconButton>
          <Typography sx={{ fontWeight: 800 }}>{pageDialog && f(c.app.pageN, { n: pageDialog.page })}</Typography>
        </Stack>
        <Box sx={{ p: 1, overflow: 'auto' }}>
          {pageDialog && <PageInDialog session={session} page={pageDialog.page} id={pageDialog.id} />}
        </Box>
      </Dialog>
    </Box>
  );
}

function PageInDialog({ session, page, id }: { session: Session; page: number; id: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(360);
  useEffect(() => { if (box.current) setW(box.current.clientWidth); }, []);
  useEffect(() => {
    const t = setTimeout(() => document.querySelector(`[data-finding="${id}"]`)?.scrollIntoView({ block: 'center', inline: 'center' }), 900);
    return () => clearTimeout(t);
  }, [id]);
  return (
    <Box ref={box} sx={{ overflowX: 'auto' }}>
      {/* zoomed so the text is readable on a phone; scroll sideways if needed */}
      <PdfPage pdf={session.pdf} page={page} width={Math.max(w, 760)}
        findings={session.findings.filter((x) => x.id === id)} selected={id} onSelect={() => {}} />
    </Box>
  );
}

function LevelBlock({ level, session, open, onToggle, onChange, selected, onSelect, onShowPage, setStatus }: {
  level: Level; session: Session; open: boolean; onToggle: () => void; onChange: (s: Session) => void;
  selected: string | null; onSelect: (id: string) => void; onShowPage: (page: number, id: string) => void;
  setStatus: (ids: string[], s: 'pending' | 'rejected') => void;
}) {
  const { c, f } = useI18n();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const all = session.findings.filter((x) => x.level === level).sort((a, b) => a.start - b.start);
  const usable = pool(session, level);
  const ids = chosenIds(session, level);
  const sel = levelSel(session, level);
  const dismissed = all.length - usable.length;
  const col = LEVEL_COLOR[level];
  const empty = all.length === 0;

  const seg = (active: boolean) => ({
    flex: 1, py: 1, borderRadius: 99, fontWeight: 800, fontSize: 14, fontFamily: 'inherit',
    bgcolor: active ? 'background.paper' : 'transparent', color: active ? 'primary.main' : 'text.secondary',
    boxShadow: active ? '0 4px 14px -6px rgba(49,27,66,.35)' : 'none', transition: 'all .2s',
  });

  return (
    <Card className={open ? 'tq-accent' : undefined} data-testid={`level-block-${level}`}>
      <ButtonBase onClick={empty ? undefined : onToggle} disabled={empty} data-testid={`open-level-${level}`}
        sx={{ width: '100%', textAlign: 'start', display: 'block' }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', p: { xs: 2, sm: 2.5 } }}>
          <Box sx={{ width: 42, height: 42, borderRadius: '13px', bgcolor: alpha(col, 0.12), color: col, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 18, flexShrink: 0 }}>
            {level}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800, fontSize: 16.5, lineHeight: 1.5 }}>{c.level[level].name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {empty ? c.app.noErrorsLevel : f(c.app.errorsN, { n: usable.length })}
              {dismissed > 0 && ` · ${f(c.app.dismissedN, { n: dismissed })}`}
            </Typography>
          </Box>
          {!empty && (
            <Box sx={{ px: 1.3, py: 0.5, borderRadius: 99, fontWeight: 800, fontSize: 13, whiteSpace: 'nowrap',
              bgcolor: ids.size ? alpha(BRAND.lime, 0.65) : 'action.hover', color: BRAND.ink }}>
              {f(c.app.inReportN, { n: ids.size })}
            </Box>
          )}
          {!empty && <ExpandIcon sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .3s', color: 'text.secondary' }} />}
        </Stack>
      </ButtonBase>

      <Collapse in={open} timeout={350} unmountOnExit>
        <Box sx={{ px: { xs: 2, sm: 2.5 }, pb: 2.5 }}>
          {/* what goes into the report */}
          <Box sx={{ p: 1.5, borderRadius: '16px', bgcolor: (t) => alpha(t.palette.primary.main, t.palette.mode === 'dark' ? 0.12 : 0.05), mb: 2 }}>
            <Stack direction="row" sx={{ p: 0.5, borderRadius: 99, bgcolor: (t) => alpha(t.palette.primary.main, 0.08), mb: 1.5 }}>
              <ButtonBase sx={seg(sel.mode === 'auto')} data-testid={`auto-${level}`}
                onClick={() => onChange({ ...session, selection: setAuto(session, level, sel.count || Math.min(5, usable.length)) })}>
                {c.app.autoMode}
              </ButtonBase>
              <ButtonBase sx={seg(sel.mode === 'manual')} data-testid={`manual-${level}`}
                onClick={() => onChange({ ...session, selection: { ...session.selection, [level]: { mode: 'manual', count: sel.count, picked: [...ids] } } })}>
                {c.app.manualMode}
              </ButtonBase>
            </Stack>
            {sel.mode === 'auto' ? (
              <Stack direction="row" spacing={1.2} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
                <Typography sx={{ fontWeight: 700 }}>{c.app.showInReport}</Typography>
                <Stack direction="row" sx={{ alignItems: 'center', border: 1, borderColor: 'divider', borderRadius: 99, bgcolor: 'background.paper' }}>
                  <IconButton size="small" aria-label="-" data-testid={`minus-${level}`} disabled={sel.count <= 0}
                    onClick={() => onChange({ ...session, selection: setAuto(session, level, Math.min(sel.count, usable.length) - 1) })}><RemoveIcon /></IconButton>
                  <Typography data-testid={`count-${level}`} sx={{ minWidth: 34, textAlign: 'center', fontWeight: 800, fontSize: 17 }}>{Math.min(sel.count, usable.length)}</Typography>
                  <IconButton size="small" aria-label="+" data-testid={`plus-${level}`} disabled={sel.count >= usable.length}
                    onClick={() => onChange({ ...session, selection: setAuto(session, level, sel.count + 1) })}><AddIcon /></IconButton>
                </Stack>
                <Typography variant="body2" color="text.secondary">{f(c.app.ofTotal, { n: usable.length })}</Typography>
              </Stack>
            ) : (
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
                <Typography sx={{ fontWeight: 700, flex: 1 }}>{f(c.app.pickedOf, { k: ids.size, n: usable.length })}</Typography>
                <Button size="small" onClick={() => onChange({ ...session, selection: selectAll(session, level, true) })}>{c.app.selectAll}</Button>
                <Button size="small" color="inherit" onClick={() => onChange({ ...session, selection: selectAll(session, level, false) })}>{c.app.clearAll}</Button>
              </Stack>
            )}
          </Box>

          {/* the errors, in reading order */}
          <Stack spacing={1.5}>
            {all.slice(0, limit).map((fi) => (
              <Box key={fi.id} id={`card-${fi.id}`}>
                <FindingCard finding={fi} inReport={ids.has(fi.id)} dismissed={session.status[fi.id] === 'rejected'}
                  edit={session.edits[fi.id]} selected={selected === fi.id} onSelect={() => onSelect(fi.id)}
                  onToggleReport={() => onChange({ ...session, selection: toggleFinding(session, level, fi.id) })}
                  onDismiss={(d) => setStatus([fi.id], d ? 'rejected' : 'pending')}
                  onEdit={(t) => onChange({ ...session, edits: { ...session.edits, [fi.id]: t } })}
                  onIgnoreAll={() => setStatus(session.findings.filter((x) => x.code === fi.code && x.problem.toLowerCase() === fi.problem.toLowerCase()).map((x) => x.id), 'rejected')}
                  onAddWord={fi.mqm === 'linguistic/spelling' ? () => {
                    const dict = load<string[]>('dictionary', []);
                    if (!dict.includes(fi.problem)) save('dictionary', [...dict, fi.problem]);
                    setStatus(session.findings.filter((x) => x.mqm === 'linguistic/spelling' && x.problem === fi.problem).map((x) => x.id), 'rejected');
                  } : undefined}
                  onShowPage={fi.location ? () => onShowPage(fi.location!.page, fi.id) : undefined}
                />
              </Box>
            ))}
          </Stack>
          {all.length > limit && (
            <Button fullWidth variant="outlined" sx={{ mt: 2 }} onClick={() => setLimit((n) => n + PAGE_SIZE)}>
              {f(c.app.showMore, { n: all.length - limit })}
            </Button>
          )}
        </Box>
      </Collapse>
    </Card>
  );
}
