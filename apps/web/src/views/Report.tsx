import CloseIcon from '@mui/icons-material/CloseRounded';
import CheckCircleIcon from '@mui/icons-material/CheckCircleRounded';
import { categoryOf } from '@global-proof/core';
import { printPage } from '../saveFile';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Avatar, Box, Button, Card, CardContent, Collapse, Container, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, FormControlLabel, IconButton, MenuItem, Stack, Switch, TextField, ButtonBase, Typography, alpha,
  useMediaQuery, useTheme,
} from '@mui/material';
import PrintIcon from '@mui/icons-material/TaskAltRounded';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import ArrowForwardIcon from '@mui/icons-material/ArrowForwardRounded';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import { load, save as store } from '../storage';
import DrawIcon from '@mui/icons-material/DrawRounded';
import EventIcon from '@mui/icons-material/EventRounded';
import TuneIcon from '@mui/icons-material/TuneRounded';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import QRCode from 'qrcode';
import { qualityScore, type Finding } from '@global-proof/core';
import { useScoring } from '../scoring';
import ScoringEditor from '../components/ScoringEditor';
import { ApiError, api, currentUser, sha256Hex } from '../api';
import { queueReport } from '../pendingReports';
import { useUser } from '../useUser';
import { useErrorText } from './Auth';
import type { Session } from '../App';
import { useI18n } from '../i18n';
import ReportDocument from '../components/ReportDocument';
import FitA4 from '../components/FitA4';
import { BOTTOM_NAV_HEIGHT, useBottomNav } from '../components/BottomNav';
import { articleHeader } from '@global-proof/core';
import { message } from '@global-proof/i18n';
import AcademicReport, { type AcademicData, type Recommendation } from '../components/AcademicReport';
import ReportSettingsEditor from '../components/ReportSettingsEditor';
import { useReportPrefs } from '../reportPrefs';
import WordIcon from '@mui/icons-material/DescriptionOutlined';
import type { Severity } from '@global-proof/core';
import SignatureEditor from '../components/SignatureEditor';
import { exportMarkedPdf } from '../exportPdf';
import { isExcluded, reportSamples } from '../selection';
import { BRAND, FS } from '../theme';
import { baseName } from '../word';

export const VERIFY_BASE = 'https://global-proof.elcdt.com/verify/';
const LOCALES = { ar: 'ar-SY-u-nu-latn', en: 'en-GB', tr: 'tr-TR' } as const;

/** Preview of the report; "Approve and export" registers it (QR) and opens print / save as PDF. */
export default function Report({ session, onBack, onExported }: { session: Session; onBack: () => void; onExported?: (kind: 'pdf' | 'word') => void }) {
  const { c, dir, lang, msg } = useI18n();
  const phoneNav = useBottomNav();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('lg'));
  const user = useUser();
  const errText = useErrorText();
  const { prefs, save: savePrefs } = useReportPrefs();
  const [template, setTemplate] = useState(prefs.template);
  const [showName, setShowName] = useState(true);
  const [showSign, setShowSign] = useState(true);
  const [reportLang, setReportLang] = useState(prefs.language);
  const [showQr, setShowQr] = useState(prefs.qr);
  useEffect(() => { setReportLang(prefs.language); }, [prefs.language]);
  useEffect(() => { setShowQr(prefs.qr); }, [prefs.qr]);
  const qrOn = prefs.qrAllowUser ? showQr : prefs.qr;
  const [nameText, setNameText] = useState(prefs.displayName || user?.name || '');
  // the article's own title and authors, read from its first page (the file name when the page has no title)
  const header = useMemo(() => articleHeader(session.doc), [session.doc]);
  const [info, setInfo] = useState({ title: header.title || baseName(session.fileName), description: '', authors: header.authors, department: '', submission: '' });
  const [rec, setRec] = useState<Recommendation | null>(null);
  const [lhOpen, setLhOpen] = useState(false);
  const [pending, setPending] = useState<'pdf' | 'word'>('pdf');
  const reviewer = showName ? nameText.trim() : '';
  const signature = showSign ? user?.signature ?? null : null;
  const [manualDate, setManualDate] = useState<string | null>(null);
  const { scoring } = useScoring();
  const [advanced, setAdvanced] = useState(false);
  const dateInput = useRef<HTMLInputElement>(null);
  const [signOpen, setSignOpen] = useState(false);
  const [askSign, setAskSign] = useState(false);
  const [qr, setQr] = useState('');
  const [reg, setReg] = useState<{ state: 'none' | 'busy' | 'done' | 'error'; text?: string; queued?: boolean }>({ state: 'none' });
  // the report number (GP-EA-01-26) comes from the server: the one this check's report already has, or the next
  // one (shown in the preview, given when the report is issued); offline, the check's own id
  const [trial, setTrial] = useState(false);
  // the editing level on the report: off unless chosen (kept on this device)
  const [showLevel, setShowLevel] = useState(() => load<boolean>('reportShowLevel', false));
  const [num, setNum] = useState<string | null>(null);
  const reference = num ?? session.reference;
  const qrOf = (ref: string) => QRCode.toDataURL(VERIFY_BASE + ref, { margin: 1, width: 240, color: { dark: '#14112B', light: '#FFFFFF' } });

  useEffect(() => {
    qrOf(reference).then(setQr).catch(() => setQr(''));
  }, [reference]);

  // everything not marked "not an error" counts for the score
  const included: Finding[] = useMemo(() => session.findings.filter((x) => session.status[x.id] !== 'rejected' && !isExcluded(session, x)), [session]);
  const samples = useMemo(() => reportSamples(session), [session]);
  const score = useMemo(() => qualityScore(included, session.doc.words, scoring), [included, session.doc.words, scoring]);
  const date = manualDate ? new Date(manualDate + 'T12:00:00') : new Date();
  const ymd = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const dateText = new Intl.DateTimeFormat(LOCALES[lang], { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
  useEffect(() => {
    let live = true;
    if (!currentUser()) return;
    api.nextReport(session.reference, ymd, trial).then((r) => { if (live) setNum(r.reference); }).catch(() => {});
    return () => { live = false; };
  }, [session.reference, ymd, trial]);
  const Back = dir === 'rtl' ? ArrowForwardIcon : ArrowBackIcon;
  const counts = useMemo(() => {
    const k: Record<Severity, number> = { critical: 0, major: 0, minor: 0, neutral: 0 };
    for (const f of included) k[f.severity]++;
    return k;
  }, [included]);
  // suggested recommendation from the results; the reviewer can change it
  const suggested: Recommendation = score.pass ? 'accepted' : counts.critical === 0 && score.score >= score.scoring.passScore - 4 ? 'minor' : 'major';
  const recommendation = rec ?? suggested;
  const academic: AcademicData = {
    reference, date, lang: reportLang, letterhead: prefs.letterhead, info, counts,
    reasons: Object.fromEntries(samples.flatMap((x) => x.shown).map((fi) => [fi.id, session.notes?.[fi.id] || message(fi.code, fi.params, reportLang)])),
    depth: (Math.min(3, Math.max(1, session.options.depth ?? 1)) as 1 | 2 | 3),
    showLevel,
    rows: samples.flatMap((s) => s.shown), recommendation,
    name: showName ? nameText.trim() : null, signature, qr: qrOn ? qr : '', verifyUrl: VERIFY_BASE + reference,
  };

  function onApprove(kind: 'pdf' | 'word') {
    setPending(kind);
    if (showSign && !user?.signature) { setAskSign(true); return; }
    approve(kind);
  }

  async function approve(kind: 'pdf' | 'word' = pending) {
    setReg({ state: 'busy' });
    try {
      const levelCounts: Record<string, Record<string, number>> = {};
      for (const fi of included) {
        levelCounts[fi.level] ??= {};
        levelCounts[fi.level][fi.severity] = (levelCounts[fi.level][fi.severity] ?? 0) + 1;
      }
      const payload = {
        reference: session.reference, trial, file_name: session.fileName, file_sha256: session.sourceSha256 ?? await sha256Hex(session.bytes),
        pages: session.doc.pages, words: session.doc.words, dialect: session.options.dialect,
        reviewer_name: reviewer.split('\n')[0].slice(0, 160), report_date: ymd, score: score.score, passed: score.pass, scoring: score.scoring, counts: levelCounts,
        shown: Object.fromEntries(samples.map((s) => [s.level, [s.shown.length, s.total] as [number, number]])),
        feedback: (() => {
          // per error type: how many were found and how many the reviewer marked "not an error"
          const fb: Record<string, [number, number]> = {};
          for (const fi of session.findings) {
            const k = categoryOf(fi);
            fb[k] ??= [0, 0];
            fb[k][0]++;
            if (session.status[fi.id] === 'rejected') fb[k][1]++;
          }
          return fb;
        })(),
        check_seconds: session.timing?.check ?? null, server_seconds: session.timing?.server ?? null, check_platform: session.timing?.platform ?? null,
      };
      let queued = false;
      // the number the server gives (the same one when this check's report is issued again)
      let ref = session.reference;
      try {
        ref = (await api.registerReport(payload)).reference;
      } catch (e) {
        // no connection: export now with the check's id, register when the device is online again (the QR code
        // verifies from then on: the server finds the report by that id too)
        if (!(e instanceof ApiError && e.status === 0)) throw e;
        queueReport(payload); queued = true;
      }
      const code = await qrOf(ref).catch(() => '');
      setNum(ref); setQr(code);
      setReg({ state: 'done', queued });
      onExported?.(kind);
      // the saved report takes the name of the uploaded file (e.g. the author's name)
      const base = baseName(session.fileName).replace(/[^\p{L}\p{N} ._()-]+/gu, ' ').replace(/\s+/g, ' ').trim() || ref;
      if (kind === 'pdf') { setTimeout(() => { fitForPrint(); printPage(base).catch(() => {}); }, 400); return; } // let the number and QR code render first
      const { academicDocx, saveDocx, standardDocx } = await import('../exportWord'); // loaded only when needed
      const done = template === 'academic'
        ? academicDocx({ ...academic, reference: ref, verifyUrl: VERIFY_BASE + ref, qr: qrOn ? code : '' })
        : standardDocx({ c, rtl: dir === 'rtl', reference: ref, fileName: session.fileName, pages: session.doc.pages,
          words: session.doc.words, dialect: c.dialect[session.options.dialect], samples, counts, name: showName ? nameText.trim() : null,
          signature, date: dateText, qr: qrOn ? code : '', msg });
      await saveDocx(done, `${base}.docx`);
    } catch (e) {
      setReg({ state: 'error', text: errText(e) });
    }
  }

  const approveButton = (
    <Stack direction="row" spacing={1}>
      <Button fullWidth variant="contained" color="secondary" size="large" startIcon={<PrintIcon />} onClick={() => onApprove('pdf')}
        disabled={reg.state === 'busy'} data-testid="print">
        {reg.state === 'busy' && pending === 'pdf' ? c.acct.registering : c.app.exportPdf}
      </Button>
      <Button fullWidth variant="contained" size="large" startIcon={<WordIcon />} onClick={() => onApprove('word')}
        disabled={reg.state === 'busy'} data-testid="word">
        {reg.state === 'busy' && pending === 'word' ? c.acct.registering : c.app.exportWord}
      </Button>
    </Stack>
  );

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 2.5, md: 4 }, pb: { xs: 14, lg: 4 } }}>
      <Stack sx={{ alignItems: 'flex-start' }} direction={{ xs: 'column', lg: 'row' }} spacing={{ xs: 3, lg: 4 }}>
        <Card className="no-print tq-accent" sx={{ width: { xs: '100%', lg: 380 }, flexShrink: 0, position: { lg: 'sticky' }, top: { lg: 88 } }}>
          <CardContent>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2 }}>
              <Typography variant="h6" sx={{ flex: 1 }}>{c.app.reportPreview}</Typography>
              <Button variant="outlined" color="inherit" startIcon={<CloseIcon />} onClick={onBack} data-testid="close-report" sx={{ borderRadius: '14px' }}>
                {c.app.closeReport}
              </Button>
            </Stack>
            {/* export first, without scrolling */}
            <Box sx={{ mb: 2.5 }}>{approveButton}</Box>

            {/* which report: the academic template (default) or the Global-Proof report */}
            {/* the two report layouts, each shown as it will look (top of the first page) */}
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25, mb: 2.5 }} className="no-print">
              {(['academic', 'standard'] as const).map((t) => (
                <ButtonBase key={t} data-testid={`template-${t}`} aria-pressed={template === t}
                  onClick={() => { setTemplate(t); savePrefs({ template: t }).catch(() => {}); }}
                  sx={{ display: 'block', textAlign: 'start', borderRadius: 3, overflow: 'hidden', bgcolor: '#F4F0F8',
                    border: 2, borderColor: template === t ? 'primary.main' : 'divider' }}>
                  <Box sx={{ height: 150, overflow: 'hidden', pointerEvents: 'none', bgcolor: '#fff', borderBottom: 1, borderColor: 'divider' }} aria-hidden>
                    <FitA4>
                      {t === 'academic'
                        ? <AcademicReport d={academic} />
                        : <ReportDocument session={session} samples={samples} reviewer={reviewer || '—'} signature={signature} date={date} qr="" verifyUrl={VERIFY_BASE + reference} reference={reference} />}
                    </FitA4>
                  </Box>
                  <Typography sx={{ fontWeight: 800, fontSize: FS.text, px: 1.25, py: 0.9, display: 'flex', alignItems: 'center', gap: 0.75,
                    color: template === t ? 'primary.main' : 'text.primary' }}>
                    {template === t && <CheckCircleIcon sx={{ fontSize: 18 }} />}
                    {t === 'academic' ? c.app.templateAcademic : c.app.templateStandard}
                  </Typography>
                </ButtonBase>
              ))}
            </Box>

            {template === 'academic' && (
              <Box sx={{ mb: 2.5 }}>
                <Stack direction="row" sx={{ alignItems: 'center', mb: 1 }}>
                  <Typography sx={{ fontWeight: 800, flex: 1 }}>{c.app.docInfo}</Typography>
                  <Button size="small" onClick={() => setLhOpen(true)} data-testid="edit-letterhead">{c.app.editLetterhead}</Button>
                </Stack>
                <Stack spacing={1.2}>
                  {([['title', c.app.articleTitle], ['authors', c.app.authors]] as [keyof typeof info, string][]).map(([k, label]) => (
                    <TextField key={k} size="small" label={label} value={info[k]} onChange={(e) => setInfo({ ...info, [k]: e.target.value })}
                      slotProps={{ htmlInput: { dir: 'auto', 'data-testid': `info-${k}` } }} />
                  ))}
                </Stack>
                <TextField select size="small" fullWidth label={c.app.recommendation} value={recommendation} sx={{ mt: 2 }}
                  onChange={(e) => setRec(e.target.value as Recommendation)}
                  slotProps={{ htmlInput: { 'data-testid': 'recommendation' } }}>
                  <MenuItem value="accepted">1. {c.app.recAccepted}</MenuItem>
                  <MenuItem value="minor">2. {c.app.recMinor}</MenuItem>
                  <MenuItem value="major">3. {c.app.recMajor}</MenuItem>
                  <MenuItem value="rejected">4. {c.app.recRejected}</MenuItem>
                </TextField>
                <TextField select size="small" fullWidth label={c.app.reportLanguage} value={reportLang} sx={{ mt: 2 }}
                  slotProps={{ htmlInput: { 'data-testid': 'report-lang' } }}
                  onChange={(e) => { const v = e.target.value as typeof reportLang; setReportLang(v); savePrefs({ language: v }).catch(() => {}); }}>
                  <MenuItem value="en">{c.app.reportLangEn}</MenuItem>
                  <MenuItem value="ar">{c.app.reportLangAr}</MenuItem>
                  <MenuItem value="tr">{c.app.reportLangTr}</MenuItem>
                </TextField>
              </Box>
            )}

            {/* name and signature: shown or not, as wanted for this report */}
            <Stack direction="row" spacing={1} sx={{ mb: 1.5, flexWrap: 'wrap' }} useFlexGap>
              <FormControlLabel control={<Switch checked={showName} onChange={(e) => setShowName(e.target.checked)} data-testid="show-name" />} label={c.app.showName} />
              <FormControlLabel control={<Switch checked={showSign} onChange={(e) => setShowSign(e.target.checked)} data-testid="show-signature" />} label={c.app.showSignature} />
              {prefs.qrAllowUser && (
                <FormControlLabel control={<Switch checked={showQr} onChange={(e) => setShowQr(e.target.checked)} data-testid="show-qr" />} label={c.app.showQr} />
              )}
              {/* a test report: numbered apart (GP-T-…), said plainly on the verification page; the real sequence is untouched */}
              <FormControlLabel control={<Switch checked={showLevel} onChange={(e) => { setShowLevel(e.target.checked); store('reportShowLevel', e.target.checked); }} data-testid="show-level" />} label={c.app.showEditingLevel} />
              <FormControlLabel control={<Switch checked={trial} onChange={(e) => setTrial(e.target.checked)} disabled={reg.state === 'busy'} data-testid="trial" />} label={c.app.trialReport} />
            </Stack>
            {showName && (
              <TextField fullWidth size="small" multiline minRows={2} label={c.app.displayName} value={nameText} sx={{ mb: 2 }}
                onChange={(e) => setNameText(e.target.value)} slotProps={{ htmlInput: { dir: 'auto', 'data-testid': 'report-name' } }} />
            )}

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
                <Button size="small" variant="outlined" startIcon={<DrawIcon />} onClick={() => setSignOpen(true)} data-testid="edit-signature"
                  sx={{ mt: 0.8, borderRadius: '14px', fontWeight: 800, borderWidth: 1.5, borderColor: '#B8A3CF' }}>
                  {signature ? c.app.changeSignature : c.app.addSignature}
                </Button>
              </Box>
            </Stack>
            )}

            {/* date: today unless changed; tapping opens the calendar directly */}
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mt: 2, p: 1.5, borderRadius: '14px', border: '1.5px solid #B8A3CF', position: 'relative' }}>
              <EventIcon color="primary" />
              <Box sx={{ flex: 1 }}>
                <Typography variant="caption" color="text.secondary">{c.report.date}</Typography>
                <Typography sx={{ fontWeight: 700 }}>{dateText}</Typography>
                {!manualDate && <Typography variant="body2" sx={{ color: '#2E8B57', fontWeight: 700 }}>{c.app.today}</Typography>}
              </Box>
              <Stack spacing={0.8} sx={{ alignItems: 'stretch' }}>
                <Button size="small" variant="outlined" startIcon={<EventIcon />} data-testid="change-date"
                  sx={{ borderRadius: '14px', fontWeight: 800, borderWidth: 1.5, borderColor: '#B8A3CF' }}
                  onClick={() => { const el = dateInput.current; if (!el) return; try { el.showPicker(); } catch { el.focus(); el.click(); } }}>
                  {c.app.change}
                </Button>
                {manualDate && <Button size="small" onClick={() => setManualDate(null)}>{c.app.today}</Button>}
              </Stack>
              <input ref={dateInput} type="date" value={manualDate ?? ymd} onChange={(e) => setManualDate(e.target.value || null)} aria-hidden tabIndex={-1}
                style={{ position: 'absolute', insetInlineEnd: 16, bottom: 8, width: 1, height: 1, opacity: 0, border: 0, padding: 0 }} />
            </Stack>

            <Divider sx={{ my: 2.5 }} />
            {/* suggested quality score: shown to the reviewer here, never printed on the report */}
            <Box sx={{ p: 1.5, borderRadius: '14px', border: '1.5px solid', borderColor: (t: import('@mui/material').Theme) => (t.palette.mode === 'dark' ? 'rgba(255,255,255,.16)' : '#B8A3CF'), bgcolor: (t) => alpha(t.palette.primary.main, 0.06), mb: 2 }} data-testid="reviewer-score">
              <Typography sx={{ fontWeight: 800 }}>{c.report.qualityScore}: <Box component="span" sx={{ color: '#703E98' }}>{score.score}</Box></Typography>
              <Typography sx={{ fontWeight: 800, color: score.pass ? '#2E7D32' : '#C62828' }}>{score.pass ? c.report.pass : c.report.fail}</Typography>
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

            {reg.state === 'done' && <Alert severity={reg.queued ? 'info' : 'success'} sx={{ mt: 2 }} data-testid="reg-status">{reg.queued ? c.app.reportQueued : c.acct.registered}</Alert>}
            {reg.state === 'error' && <Alert severity="error" sx={{ mt: 2 }}>{reg.text}</Alert>}
            <Stack spacing={1.2} sx={{ mt: 2.5 }}>
              <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => exportMarkedPdf(session)}>{c.app.exportArticleMarked}</Button>
            </Stack>
          </CardContent>
        </Card>

        {/* the report itself (this is what gets printed) */}
        <Box className="print-root" sx={{ flex: 1, minWidth: 0, width: '100%' }}>
          {/* on a phone: the A4 page itself, scaled to the screen (same as the exported file), with zoom */}
          <FitA4 zoomable>
          {template === 'academic'
            ? <AcademicReport d={academic} />
            : <ReportDocument session={session} samples={samples} reviewer={reviewer || '—'}
                signature={signature} date={date} qr={qrOn ? qr : ''} verifyUrl={VERIFY_BASE + reference} reference={reference} />}
          </FitA4>
        </Box>
      </Stack>

      {!wide && (
        <Box className="no-print" sx={{
          position: 'fixed', insetInline: 0, zIndex: 10, px: 2, pt: 1.5,
          // on phones the export buttons sit just above the bottom navigation (not hidden behind it)
          bottom: phoneNav ? `calc(${BOTTOM_NAV_HEIGHT}px + env(safe-area-inset-bottom, 0px))` : 0,
          pb: phoneNav ? 1.5 : 'calc(12px + env(safe-area-inset-bottom))',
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

      <Dialog open={lhOpen} onClose={() => setLhOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>{c.app.letterhead}</DialogTitle>
        <DialogContent><Box sx={{ pt: 1 }}><ReportSettingsEditor letterheadOnly onSaved={() => setTimeout(() => setLhOpen(false), 500)} /></Box></DialogContent>
      </Dialog>

      <Dialog open={askSign} onClose={() => setAskSign(false)} maxWidth="xs">
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.2, fontWeight: 800 }}>
          <DrawIcon color="primary" />{c.app.noSignatureTitle}
        </DialogTitle>
        <DialogContent><Typography>{c.app.noSignatureText}</Typography></DialogContent>
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 2.5, gap: 1, flexWrap: 'wrap' }}>
          <Button color="inherit" onClick={() => { setAskSign(false); approve(); }}>{c.app.printAnyway}</Button>
          <Button variant="contained" onClick={() => { setAskSign(false); setSignOpen(true); }}>{c.app.signNow}</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}

/**
 * Printing ("Save PDF"): the report keeps the width it has on screen (A4, nothing wraps differently) and is
 * scaled to the printable width; when it is only a little longer than one page (up to 30 %), it is scaled down
 * to fit on one page, otherwise it runs on to more pages. Nothing outside the report prints a background.
 */
function fitForPrint() {
  const rep = document.querySelector<HTMLElement>('[data-testid=report]');
  if (!rep) return;
  const MM = 96 / 25.4;
  const PW = (210 - 32) * MM, PH = (297 - 30) * MM - 4; // A4 inside the page margins (see AcademicReport)
  const W = 794;
  const h = rep.offsetHeight * (W / Math.max(1, rep.offsetWidth)); // its height at A4 width
  let z = PW / W;
  if (h * z > PH && h * z <= PH * 1.3) z = PH / h;
  let el = document.getElementById('print-fit') as HTMLStyleElement | null;
  if (!el) { el = document.createElement('style'); el.id = 'print-fit'; document.head.appendChild(el); }
  el.textContent = `@media print {
  html, body { background: #fff !important; background-image: none !important; }
  body *:not([data-testid=report]):not([data-testid=report] *) { background: transparent !important; background-image: none !important; box-shadow: none !important; border-color: transparent !important; }
  .fit-a4 > div > div { width: ${W}px !important; zoom: ${z.toFixed(4)}; transform: none !important; }
}`;
}
