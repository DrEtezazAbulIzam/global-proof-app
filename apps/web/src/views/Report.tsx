import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box, Button, Card, CardContent, Container, FormControlLabel, Radio, RadioGroup, Stack, TextField, Typography,
} from '@mui/material';
import PrintIcon from '@mui/icons-material/PrintRounded';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import ArrowForwardIcon from '@mui/icons-material/ArrowForwardRounded';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import QRCode from 'qrcode';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Tab, Tabs, alpha, useMediaQuery, useTheme } from '@mui/material';
import DrawIcon from '@mui/icons-material/DrawRounded';
import { BRAND } from '../theme';
import { api, sha256Hex } from '../api';
import { useUser } from '../useUser';
import { useErrorText } from './Auth';
import { qualityScore, sampleFindings, type Finding, type Level } from '@tadqeeq/core';
import type { Session } from '../App';
import { useI18n } from '../i18n';
import { load, save } from '../storage';
import SignaturePad from '../components/SignaturePad';
import ReportDocument from '../components/ReportDocument';
import { exportMarkedPdf } from '../exportPdf';

export const VERIFY_BASE = 'https://tadqeeq.elcdt.com/verify/';

export default function Report({ session, onBack }: { session: Session; onBack: () => void }) {
  const { c, dir } = useI18n();
  const [counts, setCounts] = useState<Record<number, number>>(() => load('counts', { 1: 5, 2: 3, 3: 0, 4: 0 }));
  const [reviewer, setReviewer] = useState<string>(() => load('reviewer', ''));
  const [signature, setSignature] = useState<string | null>(() => load('signature', null));
  const [dateMode, setDateMode] = useState<'auto' | 'manual'>('auto');
  const [manualDate, setManualDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [threshold, setThreshold] = useState<number>(() => load('threshold', 25));
  const [qr, setQr] = useState<string>('');
  const user = useUser();
  const errText = useErrorText();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('lg'));
  const [tab, setTab] = useState<'settings' | 'preview'>('settings');
  const [askSign, setAskSign] = useState(false);
  const sigBox = useRef<HTMLDivElement>(null);
  const [reg, setReg] = useState<{ state: 'none' | 'busy' | 'done' | 'error'; text?: string }>({ state: 'none' });
  useEffect(() => { if (user?.name && !reviewer) setReviewer(user.name); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { save('counts', counts); }, [counts]);
  useEffect(() => { save('reviewer', reviewer); }, [reviewer]);
  useEffect(() => { save('signature', signature); }, [signature]);
  useEffect(() => { save('threshold', threshold); }, [threshold]);
  useEffect(() => {
    QRCode.toDataURL(VERIFY_BASE + session.reference, { margin: 1, width: 240, color: { dark: '#14112B', light: '#FFFFFF' } })
      .then(setQr).catch(() => setQr(''));
  }, [session.reference]);

  // rejected findings are not part of the report; edited suggestions replace the engine's
  const included: Finding[] = useMemo(() => session.findings
    .filter((f) => session.status[f.id] !== 'rejected')
    .map((f) => (session.edits[f.id] !== undefined ? { ...f, suggestions: [session.edits[f.id]] } : f)),
  [session]);
  const levels = [...new Set(included.map((f) => f.level))].sort() as Level[];
  const samples = useMemo(() => sampleFindings(included, counts, session.doc.text.length, 1),
    [included, counts, session.doc.text.length]);
  const score = useMemo(() => qualityScore(included, session.doc.words, { passThreshold: threshold }), [included, session.doc.words, threshold]);
  const date = dateMode === 'auto' ? new Date() : new Date(manualDate + 'T12:00:00');

  const Back = dir === 'rtl' ? ArrowForwardIcon : ArrowBackIcon;
  const ymd = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  // on a phone the report preview is a separate tab; printing needs it on screen
  const doPrint = () => {
    if (!wide && tab !== 'preview') { setTab('preview'); setTimeout(() => window.print(), 500); } else window.print();
  };

  function onPrintClick() {
    if (!signature) { setAskSign(true); return; }
    registerAndPrint();
  }

  async function registerAndPrint() {
    if (!user) { doPrint(); return; }
    setReg({ state: 'busy' });
    try {
      const counts: Record<string, Record<string, number>> = {};
      for (const fi of included) {
        counts[fi.level] ??= {};
        counts[fi.level][fi.severity] = (counts[fi.level][fi.severity] ?? 0) + 1;
      }
      await api.registerReport({
        reference: session.reference, file_name: session.fileName, file_sha256: await sha256Hex(session.bytes),
        pages: session.doc.pages, words: session.doc.words, dialect: session.options.dialect,
        reviewer_name: reviewer, report_date: ymd, score: score.score, passed: score.pass, counts,
        shown: Object.fromEntries(samples.map((s) => [s.level, [s.shown.length, s.total] as [number, number]])),
      });
      setReg({ state: 'done' });
      setTimeout(doPrint, 300); // let the QR code render first
    } catch (e) {
      setReg({ state: 'error', text: errText(e) });
    }
  }

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 2.5, md: 4 } }}>
      {!wide && (
        <Tabs value={tab} onChange={(_, v) => { setTab(v); window.scrollTo({ top: 0 }); }} variant="fullWidth" className="no-print"
          sx={{ mb: 2.5, minHeight: 46, p: 0.5, borderRadius: 99, bgcolor: alpha(BRAND.violetMid, 0.08),
            '& .MuiTabs-indicator': { height: '100%', borderRadius: 99, bgcolor: 'background.paper', boxShadow: '0 4px 14px -6px rgba(49,27,66,.35)', zIndex: 0 },
            '& .MuiTab-root': { zIndex: 1, minHeight: 38, fontWeight: 800, fontSize: 15, textTransform: 'none', borderRadius: 99 } }}>
          <Tab value="settings" label={`1. ${c.app.settingsTab}`} />
          <Tab value="preview" label={`2. ${c.app.previewTab}`} data-testid="preview-tab" />
        </Tabs>
      )}
      <Stack sx={{ alignItems: "flex-start" }} direction={{ xs: 'column', lg: 'row' }} spacing={{ xs: 3, lg: 4 }}>
        {/* settings */}
        <Card className="no-print tq-accent" sx={{ display: !wide && tab !== 'settings' ? 'none' : undefined, width: { xs: '100%', lg: 400 }, flexShrink: 0, position: { lg: 'sticky' }, top: { lg: 88 }, maxHeight: { lg: 'calc(100vh - 104px)' }, overflowY: { lg: 'auto' } }}>
          <CardContent>
            <Button startIcon={<Back />} onClick={onBack} sx={{ mb: 1.5, ml: -1 }}>{c.app.back}</Button>
            <Typography variant="h6" sx={{ mb: 3 }}>{c.report.title}</Typography>

            <Group title={c.app.countPerLevel}>
            <Stack spacing={1.8}>
              {([1, 2, 3, 4] as Level[]).filter((l) => levels.includes(l) || l <= 2).map((l) => {
                const total = included.filter((f) => f.level === l).length;
                return (
                  <Stack sx={{ alignItems: "center" }} key={l} direction="row" spacing={1}>
                    <Typography sx={{ flex: 1, lineHeight: 1.6 }} variant="body2"><b>{l}.</b> {c.level[l].name} <Typography component="span" variant="caption" color="text.secondary">({total})</Typography></Typography>
                    <TextField type="number" size="small" sx={{ width: 90 }} value={counts[l] ?? 0}
                      slotProps={{ htmlInput: { min: 0, max: total, 'data-testid': `count-${l}` } }}
                      onChange={(e) => setCounts({ ...counts, [l]: Math.max(0, Math.min(total, Number(e.target.value) || 0)) })} />
                  </Stack>
                );
              })}
            </Stack>
            </Group>

            <Group title={c.report.reviewer}>
            <TextField label={c.app.reviewerName} fullWidth size="small" value={reviewer}
              onChange={(e) => setReviewer(e.target.value)} slotProps={{ htmlInput: { 'data-testid': 'reviewer' } }} />
            <Box ref={sigBox} sx={{ mt: 2.5 }}><SignaturePad value={signature} onChange={setSignature} /></Box>
            </Group>

            <Group title={c.app.dateMode}>
            <RadioGroup value={dateMode} onChange={(e) => setDateMode(e.target.value as 'auto' | 'manual')}>
              <FormControlLabel value="auto" control={<Radio size="small" />} label={c.app.dateAuto} />
              <FormControlLabel value="manual" control={<Radio size="small" />} label={c.app.dateManual} />
            </RadioGroup>
            {dateMode === 'manual' && (
              <TextField type="date" size="small" value={manualDate} onChange={(e) => setManualDate(e.target.value)} />
            )}

            </Group>

            <Group title={c.report.threshold}>
            <TextField type="number" label={c.app.passThreshold} fullWidth size="small" value={threshold}
              onChange={(e) => setThreshold(Math.max(0, Number(e.target.value) || 0))} />
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>{c.app.excluded}</Typography>
            </Group>
            {reg.state === 'done' && <Alert severity="success" sx={{ mt: 2 }}>{c.acct.registered}</Alert>}
            {reg.state === 'error' && <Alert severity="error" sx={{ mt: 2 }}>{reg.text}</Alert>}
            <Stack spacing={1.2} sx={{ mt: 3 }}>
              <Button variant="contained" color="secondary" size="large" startIcon={<PrintIcon />} onClick={onPrintClick}
                disabled={reg.state === 'busy'} data-testid="print">
                {reg.state === 'busy' ? c.acct.registering : c.acct.registerAndPrint}
              </Button>
              {!wide && <Button variant="contained" size="large" onClick={() => { setTab('preview'); window.scrollTo({ top: 0 }); }}>{c.app.previewTab}</Button>}
              <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => exportMarkedPdf(session)}>{c.app.exportMarked}</Button>
            </Stack>
          </CardContent>
        </Card>

        {/* the report itself (this is what gets printed) */}
        <Box className="print-root" sx={{ flex: 1, minWidth: 0, width: '100%', display: !wide && tab !== 'preview' ? 'none' : undefined }}>
          <ReportDocument session={session} samples={samples} score={score} reviewer={reviewer}
            signature={signature} date={date} qr={reg.state === 'done' ? qr : ''} verifyUrl={VERIFY_BASE + session.reference} />
        </Box>
      </Stack>

      {!wide && tab === 'preview' && (
        <Box className="no-print" sx={{
          position: 'fixed', insetInline: 0, bottom: 0, zIndex: 10, px: 2, pt: 1.5, pb: 'calc(12px + env(safe-area-inset-bottom))',
          bgcolor: (t) => alpha(t.palette.background.paper, 0.92), backdropFilter: 'blur(12px)',
          borderTop: 1, borderColor: 'divider', boxShadow: '0 -10px 30px -18px rgba(49,27,66,.45)',
        }}>
          <Button fullWidth variant="contained" color="secondary" size="large" startIcon={<PrintIcon />} onClick={onPrintClick}
            disabled={reg.state === 'busy'}>
            {reg.state === 'busy' ? c.acct.registering : c.acct.registerAndPrint}
          </Button>
        </Box>
      )}
      {!wide && tab === 'preview' && <Box sx={{ height: 90 }} />}

      <Dialog open={askSign} onClose={() => setAskSign(false)} maxWidth="xs">
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.2, fontWeight: 800 }}>
          <DrawIcon color="primary" />{c.app.noSignatureTitle}
        </DialogTitle>
        <DialogContent><Typography color="text.secondary">{c.app.noSignatureText}</Typography></DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1, flexWrap: 'wrap' }}>
          <Button color="inherit" onClick={() => { setAskSign(false); registerAndPrint(); }}>{c.app.printAnyway}</Button>
          <Button variant="contained" onClick={() => {
            setAskSign(false); setTab('settings');
            setTimeout(() => sigBox.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
          }}>{c.app.signNow}</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box sx={{ pb: 3, mb: 3, borderBottom: 1, borderColor: 'divider' }}>
      <Typography variant="subtitle2" color="primary" sx={{ fontWeight: 800, mb: 1.8 }}>{title}</Typography>
      {children}
    </Box>
  );
}
