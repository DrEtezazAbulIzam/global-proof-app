import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Chip, Container, Stack, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery, useTheme } from '@mui/material';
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

  useEffect(() => {
    const el = pagesBox.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPageWidth(Math.min(820, el.clientWidth - 16)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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

  return (
    <Box>
      {/* toolbar */}
      <Box sx={{ position: 'sticky', top: { xs: 56, sm: 64 }, zIndex: 5, bgcolor: 'background.default', borderBottom: 1, borderColor: 'divider' }}>
        <Container maxWidth="xl" sx={{ py: 1.5 }}>
          <Stack sx={{ alignItems: { md: 'center' } }} direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center",  minWidth: 0, flex: 1 }}>
              <Button size="small" startIcon={<AddIcon />} onClick={onNew}>{c.app.newDocument}</Button>
              <Typography noWrap dir="ltr" sx={{ fontWeight: 700, minWidth: 0 }}>{session.fileName}</Typography>
              <Chip size="small" color="primary" label={f(c.app.findings, { n: findings.length })} />
            </Stack>
            <Stack sx={{ flexWrap: "wrap" }} direction="row" spacing={1} useFlexGap>
              <ToggleButtonGroup size="small" exclusive value={level} onChange={(_, v) => v && setLevel(v)}>
                <ToggleButton value="all">{c.app.all}</ToggleButton>
                {levelsPresent.map((l) => <ToggleButton key={l} value={l}>{c.report.level} {l}</ToggleButton>)}
              </ToggleButtonGroup>
              <ToggleButtonGroup size="small" exclusive value={show} onChange={(_, v) => v && setShow(v)}>
                <ToggleButton value="all">{c.app.all}</ToggleButton>
                <ToggleButton value="pending">{c.app.pending} ({counts.pending})</ToggleButton>
                <ToggleButton value="accepted">{c.app.accepted} ({counts.accepted})</ToggleButton>
                <ToggleButton value="rejected">{c.app.rejected} ({counts.rejected})</ToggleButton>
              </ToggleButtonGroup>
            </Stack>
            <Stack direction="row" spacing={1}>
              <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => exportMarkedPdf(session)}>{c.app.exportMarked}</Button>
              <Button variant="contained" color="secondary" endIcon={<Next />} onClick={onReport} data-testid="to-report">{c.app.toReport}</Button>
            </Stack>
          </Stack>
        </Container>
      </Box>

      <Container maxWidth="xl" sx={{ py: 3 }}>
        <Stack sx={{ alignItems: "flex-start" }} direction={wide ? 'row' : 'column-reverse'} spacing={3}>
          {/* pages */}
          <Box ref={pagesBox} sx={{ flex: 1, minWidth: 0, width: '100%' }}>
            {pages.map((p) => (
              <PdfPage key={p} pdf={session.pdf} page={p} width={pageWidth}
                findings={findings.filter((x) => status[x.id] !== 'rejected' && (level === 'all' || x.level === level))}
                selected={selected} onSelect={(id) => select(id, false)} />
            ))}
          </Box>
          {/* findings */}
          <Box sx={{ width: wide ? 440 : '100%', flexShrink: 0, position: wide ? 'sticky' : 'static', top: 150,
            maxHeight: wide ? 'calc(100vh - 170px)' : 'none', overflowY: wide ? 'auto' : 'visible', pr: wide ? 0.5 : 0 }}>
            {visible.length === 0 && <Typography color="text.secondary" sx={{ p: 2 }}>{c.app.noFindings}</Typography>}
            <Stack spacing={1.5}>
              {visible.map((fi) => (
                <FindingCard key={fi.id} ref={(el) => { if (el) cards.current.set(fi.id, el); }}
                  finding={fi} status={status[fi.id]} edit={edits[fi.id]} selected={selected === fi.id}
                  onSelect={() => select(fi.id, true)}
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
            <Box sx={{ display: wide ? 'none' : 'flex', gap: 1, mt: 2 }}>
              <Button startIcon={<Back />} onClick={onNew}>{c.app.back}</Button>
            </Box>
          </Box>
        </Stack>
      </Container>
    </Box>
  );
}
