import { useEffect, useMemo, useState } from 'react';
import {
  Box, Button, Card, CardContent, Container, FormControlLabel, Radio, RadioGroup, Stack, TextField, Typography,
} from '@mui/material';
import PrintIcon from '@mui/icons-material/PrintRounded';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import ArrowForwardIcon from '@mui/icons-material/ArrowForwardRounded';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import QRCode from 'qrcode';
import { Alert, Link } from '@mui/material';
import { api, sha256Hex } from '../api';
import { useUser } from '../useUser';
import { go } from '../route';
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

  async function registerAndPrint() {
    if (!user) { window.print(); return; }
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
      setTimeout(() => window.print(), 300); // let the QR code render first
    } catch (e) {
      setReg({ state: 'error', text: errText(e) });
    }
  }

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 2.5, md: 4 } }}>
      <Stack sx={{ alignItems: "flex-start" }} direction={{ xs: 'column', lg: 'row' }} spacing={{ xs: 3, lg: 4 }}>
        {/* settings */}
        <Card className="no-print tq-accent" sx={{ width: { xs: '100%', lg: 400 }, flexShrink: 0, position: { lg: 'sticky' }, top: { lg: 88 }, maxHeight: { lg: 'calc(100vh - 104px)' }, overflowY: { lg: 'auto' } }}>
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
            <Box sx={{ mt: 2.5 }}><SignaturePad value={signature} onChange={setSignature} /></Box>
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
            {!user && (
              <Alert severity="info" sx={{ mt: 2 }}>
                {c.acct.notRegistered} <Link component="button" onClick={() => go('/signin')}>{c.acct.signIn}</Link>
              </Alert>
            )}
            <Stack spacing={1.2} sx={{ mt: 3 }}>
              <Button variant="contained" color="secondary" size="large" startIcon={<PrintIcon />} onClick={registerAndPrint}
                disabled={reg.state === 'busy'} data-testid="print">
                {reg.state === 'busy' ? c.acct.registering : user ? c.acct.registerAndPrint : c.app.print}
              </Button>
              <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => exportMarkedPdf(session)}>{c.app.exportMarked}</Button>
            </Stack>
          </CardContent>
        </Card>

        {/* the report itself (this is what gets printed) */}
        <Box className="print-root" sx={{ flex: 1, minWidth: 0, width: '100%' }}>
          <ReportDocument session={session} samples={samples} score={score} reviewer={reviewer}
            signature={signature} date={date} qr={reg.state === 'done' ? qr : ''} verifyUrl={VERIFY_BASE + session.reference} />
        </Box>
      </Stack>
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
