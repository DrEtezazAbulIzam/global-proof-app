import { Box, Divider, Paper, Stack, Typography, alpha } from '@mui/material';
import { useMemo } from 'react';
import { suggestionText } from './ErrorMark';
import Stats, { SEV_COLOR, computeStats } from './Stats';
import type { LevelSample, QualityScore } from '@tadqeeq/core';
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
  const stats = useMemo(() => computeStats(session), [session]);

  return (
    <Paper className="report-page" dir={dir} data-testid="report"
      sx={{ bgcolor: '#fff', color: BRAND.ink, p: { xs: 2.5, sm: 4, md: 6 }, borderRadius: 5, border: `1.5px solid ${alpha(BRAND.violetMid, 0.15)}`, boxShadow: '0 24px 60px -30px rgba(49,27,66,.4)' }}>
      {/* header */}
      <Stack direction="row" spacing={2} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 2.5 }}>
        <Logo size={50} />
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontSize: { xs: 22, sm: 26 }, fontWeight: 800, color: BRAND.violet, lineHeight: 1.5 }}>{c.report.title}</Typography>
          <Typography sx={{ color: '#5E5368', fontSize: 13 }}>Global-Proof · {c.app.tagline}</Typography>
        </Box>
        <Box sx={{ textAlign: 'end', width: { xs: '100%', sm: 'auto' } }}>
          <Typography sx={{ fontSize: 12, color: '#5E5368' }}>{c.report.reference}</Typography>
          <Typography dir="ltr" sx={{ fontWeight: 800, letterSpacing: 0.5 }}>{session.reference}</Typography>
        </Box>
      </Stack>
      <Box sx={{ height: 5, borderRadius: 2, mb: 4, backgroundImage: `linear-gradient(90deg, ${BRAND.violet}, ${BRAND.violetMid} 55%, ${BRAND.lime})`, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }} />

      {/* document info */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: '2fr 1fr 1fr 1.4fr' }, gap: { xs: 2.5, sm: 3 }, mb: 4,
        p: { xs: 2, sm: 2.5 }, borderRadius: '16px', bgcolor: alpha(BRAND.violetSoft, 0.7), printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
        <Box sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' }, minWidth: 0 }}>
          <Info label={c.report.document} value={<span dir="ltr" style={{ wordBreak: 'break-word' }}>{session.fileName}</span>} />
        </Box>
        <Info label={c.report.pages} value={session.doc.pages} />
        <Info label={c.report.words} value={session.doc.words.toLocaleString(LOCALES[lang])} />
        <Info label={c.report.language} value={c.dialect[session.options.dialect]} />
      </Box>

      {/* statistics */}
      <SectionTitle>{c.app.statistics}</SectionTitle>
      <Box sx={{ mb: 4 }}>
        <Stats session={session} stats={stats} score={score} />
        <Typography sx={{ fontSize: 12.5, color: '#5E5368', mt: 1.5 }}>
          {f(c.report.penalty, { per: score.scoring.per })}: <b>{score.normalizedPenalty}</b> · {c.report.threshold}: <b>{score.scoring.passScore}</b>
          <br />{c.app.scoringMethod}: {f(c.app.weightsShort, score.scoring.weights)} · {f(c.app.formula, { per: score.scoring.per })}
        </Typography>
      </Box>

      {/* findings shown, per level */}
      <SectionTitle>{c.app.errorsList}</SectionTitle>
      {samples.map((s) => (
        <Box key={s.level} sx={{ mb: 4 }}>
          <Stack direction="row" spacing={1.5} useFlexGap className="avoid-break"
            sx={{ alignItems: 'baseline', flexWrap: 'wrap', mb: 2, pb: 1, borderBottom: `2px solid ${alpha(BRAND.violet, 0.1)}` }}>
            <Typography sx={{ fontWeight: 800, fontSize: 18, color: BRAND.violet }}>{s.level}. {c.level[s.level].name}</Typography>
            <Typography sx={{ fontSize: 13.5, color: '#5E5368' }}>
              {s.total ? f(c.report.shownOf, { shown: s.shown.length, total: s.total }) : c.report.noErrors}
            </Typography>
          </Stack>
          <Stack spacing={1.5}>
            {s.shown.map((x, i) => {
              const col = typeColor(x.mqm);
              return (
                <Box key={x.id} className="avoid-break" sx={{
                  position: 'relative', p: { xs: 2, sm: 2.25 }, pl: { xs: 2.5, sm: 3 }, borderRadius: '16px',
                  border: `1px solid ${alpha(BRAND.violet, 0.12)}`, bgcolor: '#fff', overflow: 'hidden',
                  '&::before': { content: '""', position: 'absolute', insetBlock: 0, insetInlineStart: 0, width: 4, bgcolor: col, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' },
                }}>
                  <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1.2 }}>
                    <Box sx={{ width: 26, height: 26, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 12.5, fontWeight: 800,
                      bgcolor: BRAND.violetSoft, color: BRAND.violet, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>{i + 1}</Box>
                    <Box component="span" sx={{ color: col, fontWeight: 800, fontSize: 14 }}>{c.mqm[x.mqm as keyof typeof c.mqm]}</Box>
                    <Box component="span" sx={{ color: SEV_COLOR[x.severity], fontSize: 13, fontWeight: 700 }}>· {c.severity[x.severity].name}</Box>
                    <Box sx={{ flex: 1 }} />
                    {x.location && (
                      <Typography sx={{ fontSize: 13, color: '#5E5368', whiteSpace: 'nowrap' }}>
                        {c.report.page} {x.location.page} · {c.report.line} {x.location.line}
                      </Typography>
                    )}
                  </Stack>
                  <SentenceWithError finding={x} />
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 2 }} sx={{ mt: 1.2, alignItems: { sm: 'center' } }}>
                    <Typography sx={{ fontSize: 13.5, color: '#5E5368', flex: 1, lineHeight: 1.7 }}>{msg(x.code, x.params)}</Typography>
                    {x.suggestions[0] !== undefined && (
                      <Box dir="ltr" sx={{ alignSelf: { xs: 'flex-start', sm: 'center' }, px: 1.4, py: 0.4, borderRadius: 2, fontWeight: 800, fontSize: 14.5,
                        bgcolor: alpha(BRAND.lime, 0.6), color: BRAND.ink, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
                        {suggestionText(x.problem, x.suggestions[0], c.app)}
                      </Box>
                    )}
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        </Box>
      ))}

      <Divider sx={{ my: 4 }} />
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
      {session.textlessPages?.length > 0 && (
        <Typography sx={{ fontSize: 12.5, color: '#5E5368', mt: 3, lineHeight: 1.8 }}>
          {f(c.app.textlessPages, { pages: session.textlessPages.join(lang === 'ar' ? '، ' : ', ') })}
        </Typography>
      )}
      <Typography sx={{ fontSize: 11.5, color: '#7A7086', mt: 4, lineHeight: 1.8 }}>{c.report.method} {c.report.sampleNote}</Typography>
    </Paper>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <Stack direction="row" spacing={1.2} sx={{ alignItems: 'center', mb: 2 }} className="avoid-break">
      <Box sx={{ width: 8, height: 22, borderRadius: 2, bgcolor: BRAND.lime, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }} />
      <Typography sx={{ fontWeight: 800, fontSize: 19 }}>{children}</Typography>
    </Stack>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Box>
      <Typography sx={{ fontSize: 12.5, color: '#5E5368', mb: 0.3 }}>{label}</Typography>
      <Typography component="div" sx={{ fontWeight: 800, fontSize: 15.5 }}>{value}</Typography>
    </Box>
  );
}
