import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Card, CardContent, Chip, Collapse, Container, IconButton, Stack, Tab, Tabs, Tooltip, Typography, alpha, useMediaQuery, useTheme } from '@mui/material';
import InsightsIcon from '@mui/icons-material/InsightsRounded';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import Stats, { computeStats } from '../components/Stats';
import { BRAND } from '../theme';
import ArrowForwardIcon from '@mui/icons-material/ArrowForwardRounded';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import AddIcon from '@mui/icons-material/AddRounded';
import type { Level } from '@tadqeeq/core';
import type { Session, Status } from '../App';
import FindingCard from '../components/FindingCard';
import PdfPage from '../components/PdfPage';
import { useI18n } from '../i18n';
import { load, save } from '../storage';
import { exportMarkedPdf } from '../exportPdf';

interface Props {
  session: Session;
  onChange: (s: Session) => void;
  onReport: () => void;
  onNew: () => void;
}

export default function Review({ session, onChange, onReport, onNew }: Props) {
  const { c, f, dir } = useI18n();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('md'));
  const [level, setLevel] = useState<'all' | Level>('all');
  const [show, setShow] = useState<'all' | Status>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const pagesBox = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLDivElement>());
  const [pageWidth, setPageWidth] = useState(600);
  const [tab, setTab] = useState<'findings' | 'pages'>('findings');
  const [showStats, setShowStats] = useState(false);

  useEffect(() => {
    const el = pagesBox.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPageWidth(Math.min(820, el.clientWidth - (wide ? 16 : 0))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [tab, wide]);

  const { findings, status, edits } = session;
  const levelsPresent = useMemo(() => [...new Set(findings.map((x) => x.level))].sort() as Level[], [findings]);
  const visible = findings.filter((x) => (level === 'all' || x.level === level) && (show === 'all' || status[x.id] === show));
  const counts = useMemo(() => ({
    pending: findings.filter((x) => status[x.id] === 'pending').length,
    accepted: findings.filter((x) => status[x.id] === 'accepted').length,
    rejected: findings.filter((x) => status[x.id] === 'rejected').length,
  }), [findings, status]);

  const setStatus = (ids: string[], s: Status) => {
    const next = { ...status };
    ids.forEach((id) => { next[id] = s; });
    onChange({ ...session, status: next });
  };

  const select = (id: string, scrollPage: boolean) => {
    setSelected(id);
    cards.current.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (scrollPage) {
      document.querySelector(`[data-finding="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const pages = Array.from({ length: session.doc.pages }, (_, i) => i + 1);
  const Back = dir === 'rtl' ? ArrowForwardIcon : ArrowBackIcon;
  const Next = dir === 'rtl' ? ArrowBackIcon : ArrowForwardIcon;
  const stats = useMemo(() => computeStats(session), [session]);

  const chip = (active: boolean) => ({
    flexShrink: 0, height: 38, px: 0.5, fontSize: 14, fontWeight: 700,
    bgcolor: active ? 'primary.main' : 'background.paper', color: active ? 'primary.contrastText' : 'text.primary',
    border: 1, borderColor: active ? 'primary.main' : 'divider',
    '&:hover': { bgcolor: active ? 'primary.main' : alpha(BRAND.violetMid, 0.08) },
    transition: 'background-color .2s, color .2s',
  });
  const Filters = (
    <Stack spacing={1.2}>
      <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', pb: 0.5, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
        <Chip clickable label={c.app.all} onClick={() => setLevel('all')} sx={chip(level === 'all')} />
        {levelsPresent.map((l) => (
          <Chip key={l} clickable label={`${l}. ${c.level[l].name}`} onClick={() => setLevel(l)} sx={chip(level === l)} />
        ))}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', pb: 0.5, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
        {([['all', c.app.all, findings.length], ['pending', c.app.pending, counts.pending], ['accepted', c.app.accepted, counts.accepted], ['rejected', c.app.rejected, counts.rejected]] as const)
          .map(([k, label, n]) => (
            <Chip key={k} clickable variant="outlined" onClick={() => setShow(k)}
              label={<span>{label} <b style={{ opacity: 0.75, marginInlineStart: 4 }}>{n}</b></span>}
              sx={{ ...chip(show === k), height: 34, fontSize: 13.5, fontWeight: 600 }} />
          ))}
      </Stack>
    </Stack>
  );

  const FindingsList = (
    <Box>
      {visible.length === 0 && (
        <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary', borderRadius: 4, border: 1, borderStyle: 'dashed', borderColor: 'divider' }}>
          {c.app.noFindings}
        </Box>
      )}
      <Stack spacing={2}>
        {visible.map((fi) => (
          <FindingCard key={fi.id} ref={(el) => { if (el) cards.current.set(fi.id, el); }}
            finding={fi} status={status[fi.id]} edit={edits[fi.id]} selected={selected === fi.id}
            onSelect={() => select(fi.id, wide)}
            onStatus={(s) => setStatus([fi.id], s)}
            onEdit={(t) => onChange({ ...session, edits: { ...edits, [fi.id]: t }, status: { ...status, [fi.id]: 'accepted' } })}
            onIgnoreAll={() => setStatus(findings.filter((x) => x.code === fi.code && x.problem.toLowerCase() === fi.problem.toLowerCase()).map((x) => x.id), 'rejected')}
            onAddWord={fi.mqm === 'linguistic/spelling' ? () => {
              const dict = load<string[]>('dictionary', []);
              if (!dict.includes(fi.problem)) save('dictionary', [...dict, fi.problem]);
              setStatus(findings.filter((x) => x.mqm === 'linguistic/spelling' && x.problem === fi.problem).map((x) => x.id), 'rejected');
            } : undefined}
          />
        ))}
      </Stack>
    </Box>
  );

  const Pages = (
    <Box ref={pagesBox} sx={{ flex: 1, minWidth: 0, width: '100%' }}>
      {pages.map((p) => (
        <PdfPage key={p} pdf={session.pdf} page={p} width={pageWidth}
          findings={findings.filter((x) => status[x.id] !== 'rejected' && (level === 'all' || x.level === level))}
          selected={selected} onSelect={(id) => { select(id, false); if (!wide) setTab('findings'); }} />
      ))}
    </Box>
  );

  return (
    <Box className="tq-page" sx={{ pb: { xs: 12, md: 6 } }}>
      <Container maxWidth="xl" sx={{ pt: { xs: 2.5, md: 4 } }}>
        {/* header */}
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2.5 }}>
          <Tooltip title={c.app.newDocument}>
            <IconButton onClick={onNew} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider' }} aria-label={c.app.newDocument}><AddIcon /></IconButton>
          </Tooltip>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography noWrap dir="ltr" sx={{ fontWeight: 800, fontSize: { xs: 17, md: 20 }, textAlign: 'start' }}>{session.fileName}</Typography>
            <Typography variant="body2" color="text.secondary">
              {f(c.app.findings, { n: findings.length })} · {c.report.pages}: {session.doc.pages} · {c.report.words}: {session.doc.words}
            </Typography>
          </Box>
          {wide && <Stack direction="row" spacing={1}>
            <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => exportMarkedPdf(session)}>{c.app.exportMarked}</Button>
            <Button variant="contained" color="secondary" endIcon={<Next />} onClick={onReport} data-testid="to-report">{c.app.toReport}</Button>
          </Stack>}
        </Stack>

        {/* statistics (collapsible) */}
        <Card className="tq-accent" sx={{ mb: 3 }}>
          <CardContent sx={{ py: '14px !important' }}>
            <Button fullWidth onClick={() => setShowStats((v) => !v)} color="inherit"
              startIcon={<InsightsIcon color="primary" />} endIcon={<ExpandIcon sx={{ transform: showStats ? 'rotate(180deg)' : 'none', transition: 'transform .3s' }} />}
              sx={{ justifyContent: 'space-between', fontSize: 16, '& .MuiButton-endIcon': { marginInlineStart: 'auto' } }}>
              {c.app.statistics}
            </Button>
            <Collapse in={showStats} timeout={350} unmountOnExit>
              <Box sx={{ pt: 2 }}><Stats session={session} stats={stats} progress /></Box>
            </Collapse>
          </CardContent>
        </Card>

        {!wide && (
          <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth"
            sx={{ mb: 2.5, minHeight: 46, p: 0.5, borderRadius: 99, bgcolor: alpha(BRAND.violetMid, 0.08),
              '& .MuiTabs-indicator': { height: '100%', borderRadius: 99, bgcolor: 'background.paper', boxShadow: '0 4px 14px -6px rgba(49,27,66,.35)', zIndex: 0 },
              '& .MuiTab-root': { zIndex: 1, minHeight: 38, fontWeight: 800, fontSize: 15, textTransform: 'none', borderRadius: 99 } }}>
            <Tab value="findings" label={`${c.app.findingsTab} (${visible.length})`} />
            <Tab value="pages" label={c.app.pagesTab} />
          </Tabs>
        )}

        {wide ? (
          <Stack direction="row" spacing={4} sx={{ alignItems: 'flex-start' }}>
            {Pages}
            <Box sx={{ width: 460, flexShrink: 0, position: 'sticky', top: 88, maxHeight: 'calc(100vh - 104px)', overflowY: 'auto', pr: 0.5, pb: 2 }}>
              <Box sx={{ mb: 2 }}>{Filters}</Box>
              {FindingsList}
            </Box>
          </Stack>
        ) : tab === 'findings' ? (
          <Box className="tq-page" key="f"><Box sx={{ mb: 2.5 }}>{Filters}</Box>{FindingsList}</Box>
        ) : (
          <Box className="tq-page" key="p">{Pages}</Box>
        )}
      </Container>

      {/* mobile action bar */}
      {!wide && (
        <Box className="no-print" sx={{
          position: 'fixed', insetInline: 0, bottom: 0, zIndex: 10, px: 2, pt: 1.5,
          pb: 'calc(12px + env(safe-area-inset-bottom))',
          bgcolor: (t) => alpha(t.palette.background.paper, 0.92), backdropFilter: 'blur(12px)',
          borderTop: 1, borderColor: 'divider', boxShadow: '0 -10px 30px -18px rgba(49,27,66,.45)',
        }}>
          <Stack direction="row" spacing={1.2}>
            <IconButton onClick={onNew} aria-label={c.app.back} sx={{ border: 1, borderColor: 'divider', flexShrink: 0 }}><Back /></IconButton>
            <IconButton onClick={() => exportMarkedPdf(session)} aria-label={c.app.exportMarked} sx={{ border: 1, borderColor: 'divider', flexShrink: 0 }}><DownloadIcon /></IconButton>
            <Button fullWidth variant="contained" color="secondary" size="large" endIcon={<Next />} onClick={onReport} data-testid="to-report">
              {c.app.toReport}
            </Button>
          </Stack>
        </Box>
      )}
    </Box>
  );
}
