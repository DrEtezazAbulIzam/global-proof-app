import { Box, Divider, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography, alpha } from '@mui/material';
import type { LevelSample, QualityScore, Severity } from '@tadqeeq/core';
import type { Session } from '../App';
import { useI18n } from '../i18n';
import { BRAND, typeColor } from '../theme';
import { SentenceWithError } from './FindingCard';
import { Logo } from './TopBar';

interface Props {
  session: Session;
  samples: LevelSample[];
  score: QualityScore;
  reviewer: string;
  signature: string | null;
  date: Date;
  qr: string;
  verifyUrl: string;
}

const LOCALES = { ar: 'ar-SY-u-nu-latn', en: 'en-GB', tr: 'tr-TR' } as const;

/** The proofreading report, in the interface language; always printed on white. */
export default function ReportDocument({ session, samples, score, reviewer, signature, date, qr, verifyUrl }: Props) {
  const { c, f, msg, lang, dir } = useI18n();
  const dateText = new Intl.DateTimeFormat(LOCALES[lang], { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
  const sevOrder: Severity[] = ['critical', 'major', 'minor', 'neutral'];
  const cell = { py: 0.8, px: 1, fontSize: 13, verticalAlign: 'top' };

  return (
    <Paper className="report-page" dir={dir} data-testid="report"
      sx={{ bgcolor: '#fff', color: BRAND.ink, p: { xs: 2.5, md: 5 }, borderRadius: 3, boxShadow: '0 10px 40px rgba(49,27,66,.12)' }}>
      {/* header */}
      <Stack direction="row" spacing={2} sx={{ alignItems: "center",  mb: 2 }}>
        <Logo size={46} />
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontSize: 26, fontWeight: 800, color: BRAND.violet, lineHeight: 1.2 }}>{c.report.title}</Typography>
          <Typography sx={{ color: '#5E5368', fontSize: 13 }}>Tadqeeq · {c.app.tagline}</Typography>
        </Box>
        <Box sx={{ textAlign: 'end' }}>
          <Typography sx={{ fontSize: 12, color: '#5E5368' }}>{c.report.reference}</Typography>
          <Typography dir="ltr" sx={{ fontWeight: 800, fontFamily: 'Inter, monospace' }}>{session.reference}</Typography>
        </Box>
      </Stack>
      <Box sx={{ height: 4, bgcolor: BRAND.lime, borderRadius: 2, mb: 3 }} />

      {/* document info */}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{ mb: 3 }}>
        <Info label={c.report.document} value={<span dir="ltr">{session.fileName}</span>} />
        <Info label={c.report.pages} value={session.doc.pages} />
        <Info label={c.report.words} value={session.doc.words.toLocaleString(LOCALES[lang])} />
        <Info label={c.report.language} value={c.dialect[session.options.dialect]} />
      </Stack>

      {/* summary */}
      <Typography sx={{ fontWeight: 800, fontSize: 18, mb: 1 }}>{c.report.summary}</Typography>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 3 }} className="avoid-break">
        <Box sx={{ flex: 1, p: 2, borderRadius: 2, bgcolor: BRAND.violet, color: '#fff' }}>
          <Typography sx={{ opacity: 0.85, fontSize: 13 }}>{c.report.qualityScore}</Typography>
          <Stack sx={{ alignItems: "baseline" }} direction="row" spacing={1.5}>
            <Typography sx={{ fontSize: 40, fontWeight: 800 }}>{score.score}</Typography>
            <Box component="span" sx={{ bgcolor: score.pass ? BRAND.lime : '#FFD7D9', color: BRAND.ink, px: 1.2, py: 0.3, borderRadius: 99, fontWeight: 800, fontSize: 13 }}>
              {score.pass ? c.report.pass : c.report.fail}
            </Box>
          </Stack>
          <Typography sx={{ fontSize: 12, opacity: 0.85 }}>
            {c.report.penalty}: <b>{score.normalizedPenalty}</b> · {c.report.threshold}: <b>{score.passThreshold}</b>
          </Typography>
        </Box>
        <Box sx={{ flex: 1.4 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={cell}>{c.report.level}</TableCell>
                {sevOrder.map((s) => <TableCell key={s} sx={cell} align="center">{c.severity[s].name}</TableCell>)}
                <TableCell sx={cell} align="center"><b>Σ</b></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {samples.map((s) => {
                const all = session.findings.filter((x) => x.level === s.level && session.status[x.id] !== 'rejected');
                return (
                  <TableRow key={s.level}>
                    <TableCell sx={cell}>{s.level}. {c.level[s.level].name}</TableCell>
                    {sevOrder.map((sv) => <TableCell key={sv} sx={cell} align="center">{all.filter((x) => x.severity === sv).length}</TableCell>)}
                    <TableCell sx={cell} align="center"><b>{s.total}</b></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      </Stack>

      {/* per level */}
      {samples.map((s) => (
        <Box key={s.level} sx={{ mb: 3 }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "baseline",  mb: 1 }}>
            <Typography sx={{ fontWeight: 800, fontSize: 17, color: BRAND.violet }}>{s.level}. {c.level[s.level].name}</Typography>
            <Typography sx={{ fontSize: 13, color: '#5E5368' }}>
              {s.total ? f(c.report.shownOf, { shown: s.shown.length, total: s.total }) : c.report.noErrors}
            </Typography>
          </Stack>
          {s.shown.length > 0 && (
            <Table size="small" sx={{ '& td, & th': { borderColor: alpha(BRAND.violet, 0.12) } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: BRAND.violetSoft }}>
                  <TableCell sx={{ ...cell, width: 64 }}>{c.report.page}</TableCell>
                  <TableCell sx={{ ...cell, width: 54 }}>{c.report.line}</TableCell>
                  <TableCell sx={cell}>{c.report.sentence}</TableCell>
                  <TableCell sx={{ ...cell, width: 150 }}>{c.report.type}</TableCell>
                  <TableCell sx={{ ...cell, width: 150 }}>{c.report.suggestion}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {s.shown.map((x) => (
                  <TableRow key={x.id} className="avoid-break">
                    <TableCell sx={cell}>{x.location?.page}</TableCell>
                    <TableCell sx={cell}>{x.location?.line}</TableCell>
                    <TableCell sx={cell}>
                      <SentenceWithError finding={x} />
                      <Typography sx={{ fontSize: 12, color: '#5E5368', mt: 0.5 }}>{msg(x.code, x.params)}</Typography>
                    </TableCell>
                    <TableCell sx={cell}>
                      <Box component="span" sx={{ color: typeColor(x.mqm), fontWeight: 700 }}>{c.mqm[x.mqm as keyof typeof c.mqm]}</Box>
                      <br /><Typography component="span" sx={{ fontSize: 12, color: '#5E5368' }}>{c.severity[x.severity].name}</Typography>
                    </TableCell>
                    <TableCell sx={cell}><Typography dir="ltr" sx={{ fontWeight: 700, fontSize: 14 }}>{x.suggestions[0] === '' ? c.app.remove : x.suggestions[0] ?? '—'}</Typography></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Box>
      ))}

      <Divider sx={{ my: 3 }} />
      {/* sign-off */}
      <Stack sx={{ alignItems: { sm: 'flex-end' } }} direction={{ xs: 'column', sm: 'row' }} spacing={3} className="avoid-break">
        <Box sx={{ flex: 1 }}>
          <Info label={c.report.reviewer} value={reviewer || '—'} />
          <Box sx={{ mt: 1.5 }}>
            <Typography sx={{ fontSize: 12, color: '#5E5368' }}>{c.report.signature}</Typography>
            <Box sx={{ height: 70, width: 220, borderBottom: '1px solid #ccc', display: 'flex', alignItems: 'flex-end' }}>
              {signature && <Box component="img" src={signature} alt="" sx={{ maxHeight: 66, maxWidth: 220 }} />}
            </Box>
          </Box>
          <Box sx={{ mt: 1.5 }}><Info label={c.report.date} value={dateText} /></Box>
        </Box>
        {qr && (
          <Stack sx={{ alignItems: "center" }} spacing={0.5}>
            <Box component="img" src={qr} alt="" sx={{ width: 110, height: 110 }} />
            <Typography sx={{ fontSize: 11, color: '#5E5368' }}>{c.report.verify}</Typography>
            <Typography dir="ltr" sx={{ fontSize: 10, color: '#5E5368' }}>{verifyUrl}</Typography>
          </Stack>
        )}
      </Stack>
      <Typography sx={{ fontSize: 11, color: '#7A7086', mt: 3 }}>{c.report.method} {c.report.sampleNote}</Typography>
    </Paper>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Box>
      <Typography sx={{ fontSize: 12, color: '#5E5368' }}>{label}</Typography>
      <Typography sx={{ fontWeight: 700 }}>{value}</Typography>
    </Box>
  );
}
