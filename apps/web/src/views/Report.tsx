import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Avatar, Box, Button, Card, CardContent, Collapse, Container, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, IconButton, Stack, TextField, Typography, alpha, useMediaQuery, useTheme,
} from '@mui/material';
import PrintIcon from '@mui/icons-material/TaskAltRounded';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import ArrowForwardIcon from '@mui/icons-material/ArrowForwardRounded';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import DrawIcon from '@mui/icons-material/DrawRounded';
import EventIcon from '@mui/icons-material/EventRounded';
import TuneIcon from '@mui/icons-material/TuneRounded';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import QRCode from 'qrcode';
import { qualityScore, type Finding } from '@tadqeeq/core';
import { useScoring } from '../scoring';
import ScoringEditor from '../components/ScoringEditor';
import { api, sha256Hex } from '../api';
import { useUser } from '../useUser';
import { useErrorText } from './Auth';
import type { Session } from '../App';
import { useI18n } from '../i18n';
import ReportDocument from '../components/ReportDocument';
import SignatureEditor from '../components/SignatureEditor';
import { exportMarkedPdf } from '../exportPdf';
import { isExcluded, reportSamples } from '../selection';
import { BRAND } from '../theme';

export const VERIFY_BASE = 'https://global-proof.elcdt.com/verify/';
const LOCALES = { ar: 'ar-SY-u-nu-latn', en: 'en-GB', tr: 'tr-TR' } as const;

/** Preview of the report; "Approve and export" registers it (QR) and opens print / save as PDF. */
export default function Report({ session, onBack }: { session: Session; onBack: () => void }) {
  const { c, dir, lang } = useI18n();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('lg'));
  const user = useUser();
  const errText = useErrorText();
  const reviewer = user?.name || user?.email || '';
  const signature = user?.signature ?? null;
  const [manualDate, setManualDate] = useState<string | null>(null);
  const { scoring } = useScoring();
  const [advanced, setAdvanced] = useState(false);
  const [editDate, setEditDate] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const [askSign, setAskSign] = useState(false);
  const [qr, setQr] = useState('');
  const [reg, setReg] = useState<{ state: 'none' | 'busy' | 'done' | 'error'; text?: string }>({ state: 'none' });

  useEffect(() => {
    QRCode.toDataURL(VERIFY_BASE + session.reference, { margin: 1, width: 240, color: { dark: '#14112B', light: '#FFFFFF' } })
      .then(setQr).catch(() => setQr(''));
  }, [session.reference]);

  // everything not marked "not an error" counts for the score
  const included: Finding[] = useMemo(() => session.findings.filter((x) => session.status[x.id] !== 'rejected' && !isExcluded(session, x)), [session]);
  const samples = useMemo(() => reportSamples(session), [session]);
  const score = useMemo(() => qualityScore(included, session.doc.words, scoring), [included, session.doc.words, scoring]);
  const date = manualDate ? new Date(manualDate + 'T12:00:00') : new Date();
  const ymd = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const dateText = new Intl.DateTimeFormat(LOCALES[lang], { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
  const Back = dir === 'rtl' ? ArrowForwardIcon : ArrowBackIcon;

  function onApprove() {
    if (!signature) { setAskSign(true); return; }
    approve();
  }

  async function approve() {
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
        reviewer_name: reviewer, report_date: ymd, score: score.score, passed: score.pass, scoring: score.scoring, counts,
        shown: Object.fromEntries(samples.map((s) => [s.level, [s.shown.length, s.total] as [number, number]])),
      });
      setReg({ state: 'done' });
      setTimeout(() => window.print(), 400); // let the QR code render first
    } catch (e) {
      setReg({ state: 'error', text: errText(e) });
    }
  }

  const approveButton = (
    <Button fullWidth variant="contained" color="secondary" size="large" startIcon={<PrintIcon />} onClick={onApprove}
      disabled={reg.state === 'busy'} data-testid="print">
      {reg.state === 'busy' ? c.acct.registering : c.app.saveReport}
    </Button>
  );

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 2.5, md: 4 }, pb: { xs: 14, lg: 4 } }}>
      <Stack sx={{ alignItems: 'flex-start' }} direction={{ xs: 'column', lg: 'row' }} spacing={{ xs: 3, lg: 4 }}>
        <Card className="no-print tq-accent" sx={{ width: { xs: '100%', lg: 380 }, flexShrink: 0, position: { lg: 'sticky' }, top: { lg: 88 } }}>
          <CardContent>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2.5 }}>
              <IconButton onClick={onBack} aria-label={c.app.backToResults} sx={{ border: 1, borderColor: 'divider' }}><Back /></IconButton>
              <Typography variant="h6">{c.app.reportPreview}</Typography>
            </Stack>

            {/* reviewer + signature come from the account */}
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <Avatar sx={{ bgcolor: BRAND.lime, color: BRAND.ink, fontWeight: 800 }}>{reviewer.charAt(0).toUpperCase()}</Avatar>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary">{c.app.reviewerLabel}</Typography>
                <Typography sx={{ fontWeight: 800 }} noWrap data-testid="reviewer">{reviewer}</Typography>
              </Box>
            </Stack>
            {!signature ? (
              <Box sx={{ mt: 2, p: 2, borderRadius: '16px', bgcolor: alpha(BRAND.lime, 0.35), border: `1px solid ${alpha('#9AA800', 0.35)}` }} data-testid="sign-inline">
                <Typography sx={{ fontWeight: 800, mb: 1 }}>{c.app.signHere}</Typography>
                <SignatureEditor />
              </Box>
            ) : (
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mt: 2, p: 1.5, borderRadius: '14px', border: 1, borderColor: 'divider' }}>
              <Box sx={{ width: 110, height: 44, display: 'grid', placeItems: 'center', bgcolor: '#fff', borderRadius: 2, flexShrink: 0 }}>
                {signature ? <Box component="img" src={signature} alt="" sx={{ maxWidth: 104, maxHeight: 40 }} />
                  : <DrawIcon sx={{ color: '#B0AACB' }} />}
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{signature ? c.app.signatureSection : c.app.noSignature}</Typography>
                <Button size="small" onClick={() => setSignOpen(true)} sx={{ px: 0, minHeight: 0 }} data-testid="edit-signature">
                  {signature ? c.app.changeSignature : c.app.addSignature}
                </Button>
              </Box>
            </Stack>
            )}

            {/* date: today unless changed */}
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mt: 2 }}>
              <EventIcon color="primary" />
              <Box sx={{ flex: 1 }}>
                <Typography variant="caption" color="text.secondary">{c.report.date}</Typography>
                <Typography sx={{ fontWeight: 700 }}>{dateText}{!manualDate && ` · ${c.app.today}`}</Typography>
              </Box>
              <Button size="small" onClick={() => setEditDate((v) => !v)}>{c.app.change}</Button>
            </Stack>
            <Collapse in={editDate}>
              <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                <TextField type="date" size="small" fullWidth value={manualDate ?? ymd} onChange={(e) => setManualDate(e.target.value || null)} />
                {manualDate && <Button onClick={() => { setManualDate(null); setEditDate(false); }}>{c.app.today}</Button>}
              </Stack>
            </Collapse>

            <Divider sx={{ my: 2.5 }} />
            {/* suggested quality score: shown to the reviewer here, never printed on the report */}
            <Box sx={{ p: 1.5, borderRadius: '14px', bgcolor: (t) => alpha(t.palette.primary.main, 0.06), mb: 2 }} data-testid="reviewer-score">
              <Typography sx={{ fontWeight: 800 }}>{c.report.qualityScore}: {score.score} · {score.pass ? c.report.pass : c.report.fail}</Typography>
              <Typography variant="caption" color="text.secondary">{c.app.scoreReviewerOnly}</Typography>
            </Box>
            <Button fullWidth color="inherit" startIcon={<TuneIcon />} onClick={() => setAdvanced((v) => !v)}
              endIcon={<ExpandIcon sx={{ transform: advanced ? 'rotate(180deg)' : 'none', transition: 'transform .3s' }} />}
              sx={{ justifyContent: 'space-between', '& .MuiButton-endIcon': { marginInlineStart: 'auto' } }}>
              {c.app.advanced}
            </Button>
            <Collapse in={advanced}>
              <Typography sx={{ fontWeight: 700, mt: 2, mb: 1 }}>{c.app.scoringTitle}</Typography>
              <ScoringEditor compact />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>{c.app.excluded}</Typography>
            </Collapse>

            {reg.state === 'done' && <Alert severity="success" sx={{ mt: 2 }}>{c.acct.registered}</Alert>}
            {reg.state === 'error' && <Alert severity="error" sx={{ mt: 2 }}>{reg.text}</Alert>}
            <Stack spacing={1.2} sx={{ mt: 2.5 }}>
              {wide && approveButton}
              <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => exportMarkedPdf(session)}>{c.app.exportMarked}</Button>
            </Stack>
          </CardContent>
        </Card>

        {/* the report itself (this is what gets printed) */}
        <Box className="print-root" sx={{ flex: 1, minWidth: 0, width: '100%' }}>
          <ReportDocument session={session} samples={samples} reviewer={reviewer}
            signature={signature} date={date} qr={reg.state === 'done' ? qr : ''} verifyUrl={VERIFY_BASE + session.reference} />
        </Box>
      </Stack>

      {!wide && (
        <Box className="no-print" sx={{
          position: 'fixed', insetInline: 0, bottom: 0, zIndex: 10, px: 2, pt: 1.5, pb: 'calc(12px + env(safe-area-inset-bottom))',
          bgcolor: (t) => alpha(t.palette.background.paper, 0.92), backdropFilter: 'blur(12px)',
          borderTop: 1, borderColor: 'divider', boxShadow: '0 -10px 30px -18px rgba(49,27,66,.45)',
        }}>
          {approveButton}
        </Box>
      )}

      {/* signature: set once, saved in the account */}
      <Dialog open={signOpen} onClose={() => setSignOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>{c.app.signatureSection}</DialogTitle>
        <DialogContent><SignatureEditor onSaved={() => setTimeout(() => setSignOpen(false), 500)} /></DialogContent>
      </Dialog>

      <Dialog open={askSign} onClose={() => setAskSign(false)} maxWidth="xs">
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.2, fontWeight: 800 }}>
          <DrawIcon color="primary" />{c.app.noSignatureTitle}
        </DialogTitle>
        <DialogContent><Typography color="text.secondary">{c.app.noSignatureText}</Typography></DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1, flexWrap: 'wrap' }}>
          <Button color="inherit" onClick={() => { setAskSign(false); approve(); }}>{c.app.printAnyway}</Button>
          <Button variant="contained" onClick={() => { setAskSign(false); setSignOpen(true); }}>{c.app.signNow}</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
