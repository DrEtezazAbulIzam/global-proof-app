import { localStats } from '../savedChecks';
import { useEffect, useState } from 'react';
import { Alert, Box, Card, CardContent, CircularProgress, Container, Stack, Typography, alpha } from '@mui/material';
import InsightsIcon from '@mui/icons-material/InsightsRounded';
import type { Level, Severity } from '@global-proof/core';
import { ApiError, currentUser, api, type MyStats as S } from '../api';
import PageHeader from '../components/PageHeader';
import Donut from '../components/Donut';
import PrecisionCard from '../components/PrecisionCard';
import { duration } from '../duration';
import { SEV_COLOR } from '../components/Stats';
import { useI18n } from '../i18n';
import { BRAND, FS } from '../theme';
import { useErrorText } from './Auth';

const LEVEL_COLOR: Record<string, string> = { 1: BRAND.violet, 2: BRAND.violetMid, 3: '#B57BD8', 4: '#8A9A00' };

/** The signed-in reviewer's own statistics, over all the reports they issued. */
export default function MyStats() {
  const { c, f, lang } = useI18n();
  const errText = useErrorText();
  const [s, setS] = useState<S | null>(null);
  const [error, setError] = useState<string | null>(null);
  // without a connection: the last statistics received, else the checks kept on this device
  const [offlineNote, setOfflineNote] = useState<string | null>(null);
  useEffect(() => {
    api.myStatsKept().then((r) => {
      setS(r.data);
      setOfflineNote(r.savedAt ? f(c.app.offlineSavedAt, { date: new Date(r.savedAt).toLocaleString(lang === 'ar' ? 'ar-SY-u-nu-latn' : lang) }) : null);
    }).catch((e) => {
      const me = currentUser();
      if (e instanceof ApiError && e.status === 0 && me) { setS(localStats(me.email)); setOfflineNote(c.app.offlineLocalStats); }
      else setError(errText(e));
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const nf = (n: number) => n.toLocaleString(lang === 'ar' ? 'ar-SY-u-nu-latn' : lang === 'tr' ? 'tr-TR' : 'en-GB');
  const monthName = (m: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SY-u-nu-latn' : lang, { month: 'short', year: '2-digit' }).format(new Date(m + '-15'));

  // every file checked (with or without a report); accounts from before checks were recorded fall back to their reports
  const t = s?.checks?.count ? s.checks : { count: s?.reports ?? 0, pages: s?.pages ?? 0, words: s?.words ?? 0, errors: s?.errors ?? 0, by_level: s?.by_level ?? {}, by_severity: s?.by_severity ?? {} };
  // each number in its own colour, so they read apart at a glance
  const tile = (label: string, value: string | number, col: string, sub?: string) => (
    <Box key={label} sx={{ flex: '1 1 140px', p: 2, borderRadius: '16px', border: `1.5px solid ${alpha(col, 0.45)}`, bgcolor: alpha(col, 0.08) }}>
      <Typography sx={{ fontSize: FS.small, fontWeight: 700 }}>{label}</Typography>
      <Typography sx={{ fontSize: 28, fontWeight: 800, lineHeight: 1.3, color: col }}>{value}</Typography>
      {sub && <Typography sx={{ fontSize: FS.tiny, color: 'text.secondary' }}>{sub}</Typography>}
    </Box>
  );
  const bars = (rows: { label: string; n: number; color: string }[]) => {
    const max = Math.max(1, ...rows.map((r) => r.n));
    return (
      <Stack spacing={1.4}>
        {rows.map((r) => (
          <Box key={r.label}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.4 }}>
              <Typography sx={{ fontSize: FS.text }}>{r.label}</Typography><Typography sx={{ fontSize: FS.text, fontWeight: 800 }}>{nf(r.n)}</Typography>
            </Stack>
            <Box sx={{ height: 10, borderRadius: 99, bgcolor: (t) => alpha(t.palette.primary.main, 0.07), overflow: 'hidden' }}>
              <Box sx={{ height: '100%', width: `${(r.n / max) * 100}%`, minWidth: r.n ? 8 : 0, bgcolor: r.color, borderRadius: 99, transition: 'width .6s' }} />
            </Box>
          </Box>
        ))}
      </Stack>
    );
  };

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 2.5, md: 4 } }} className="tq-page">
      <PageHeader icon={<InsightsIcon />} title={c.app.myStats} />
      {error && <Alert severity="warning">{error}</Alert>}
      {offlineNote && <Alert severity="info" icon={false} sx={{ border: '1.5px solid #B8A3CF' }} data-testid="offline-note">{offlineNote}</Alert>}
      {!s && !error && <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}><CircularProgress /></Box>}
      {s && s.reports === 0 && !s.checks?.count && <Card><CardContent sx={{ textAlign: 'center', py: 5 }}><InsightsIcon color="primary" sx={{ fontSize: 44, mb: 1 }} /><Typography color="text.secondary">{c.app.noStatsYet}</Typography></CardContent></Card>}
      {s && (s.reports > 0 || !!s.checks?.count) && (
        <Stack spacing={2} data-testid="my-stats">
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1.5 }}>
            {tile(c.app.filesChecked, nf(t.count), '#0091FF')}
            {tile(c.app.reportsCount, nf(s.reports), '#703E98')}
            {s.reports > 0 && tile(c.app.avgScore, s.avg_score, '#D9730D')}
            {s.reports > 0 && tile(c.app.passedReports, f(c.app.kOfN, { k: nf(s.passed), n: nf(s.reports) }), '#0E8A7E')}
            {tile(c.app.pagesChecked, nf(t.pages), '#8A9A00')}
            {tile(c.app.errorsFound, nf(t.errors), '#E5484D')}
            {tile(c.app.density, t.words ? Math.round((t.errors * 10000) / t.words) / 10 : 0, '#B57BD8', c.app.per1000)}
          </Stack>
          <Card><CardContent>
            <Typography sx={{ fontWeight: 800, mb: 2 }}>{c.app.byLevel}</Typography>
            <Donut center={{ value: nf(t.errors) }} rows={(['1', '2', '3'] as const).map((l) => ({ l, n: (t.by_level[l] ?? 0) + (l === '3' ? t.by_level['4'] ?? 0 : 0) })).filter((x) => x.n).map(({ l, n }) => ({ label: c.level[Number(l) as Level].name, n, color: LEVEL_COLOR[l] }))} />
          </CardContent></Card>
          <Card><CardContent>
            <Typography sx={{ fontWeight: 800, mb: 2 }}>{c.app.bySeverity}</Typography>
            <Donut center={{ value: nf(t.errors) }} rows={(['critical', 'major', 'minor', 'neutral'] as Severity[]).map((v) => ({ label: c.severity[v].name, n: t.by_severity[v] ?? 0, color: SEV_COLOR[v] }))} />
          </CardContent></Card>
          {s.reports > 0 && <Card><CardContent>
            <Typography sx={{ fontWeight: 800, mb: 2 }}>{c.app.passedReports}</Typography>
            <Donut center={{ value: `${Math.round((s.passed / Math.max(1, s.reports)) * 100)}%` }} rows={[
              { label: c.report.pass, n: s.passed, color: '#0E8A7E' },
              { label: c.report.fail, n: s.reports - s.passed, color: '#D9730D' },
            ]} />
          </CardContent></Card>}
          {s.check && s.check.count > 0 && (
            <Card data-testid="check-times"><CardContent>
              <Typography sx={{ fontWeight: 800, mb: 2 }}>{c.app.checkTime}</Typography>
              <Stack spacing={1}>
                {([
                  [c.app.avgCheck, duration({ c, f }, s.check.avg_seconds), '#0091FF'],
                  [c.app.perPageTime, duration({ c, f }, s.check.per_page_seconds), '#0E8A7E'],
                  [c.app.fastest, duration({ c, f }, s.check.fastest), '#703E98'],
                  [c.app.slowest, duration({ c, f }, s.check.slowest), '#D9730D'],
                  ...(s.check.server_avg_seconds !== null ? [[c.app.serverTime, duration({ c, f }, s.check.server_avg_seconds), '#B57BD8']] : []),
                ] as [string, string, string][]).map(([label, value, col]) => (
                  <Box key={label} sx={{ display: 'flex', alignItems: 'center', px: 1.5, py: 1, borderRadius: '14px', border: `1.5px solid ${alpha(col, 0.5)}`, bgcolor: alpha(col, 0.08) }}>
                    <Typography sx={{ flex: 1, fontWeight: 600 }}>{label}</Typography>
                    <Typography sx={{ fontWeight: 800, color: col }}>{value}</Typography>
                  </Box>
                ))}
              </Stack>
              {Object.keys(s.check.by_platform).length > 0 && (
                <Box sx={{ mt: 2.5 }}>
                  <Typography sx={{ fontWeight: 700, mb: 1.5 }}>{c.app.byDevice}</Typography>
                  <Donut center={{ value: s.check.count }} rows={Object.entries(s.check.by_platform).map(([k, v]) => ({
                    label: `${k === 'android' ? c.app.devAndroid : k === 'ios' ? c.app.devIos : c.app.devWeb} · ${duration({ c, f }, v.avg_seconds)}`,
                    n: v.count, color: k === 'android' ? '#0E8A7E' : k === 'ios' ? '#0091FF' : '#703E98' }))} />
                </Box>
              )}
            </CardContent></Card>
          )}
          {s.feedback && <PrecisionCard feedback={s.feedback} />}
          {s.months.length > 0 && <Card><CardContent>
            <Typography sx={{ fontWeight: 800, mb: 2 }}>{c.app.perMonth}</Typography>
            <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, height: 150, direction: 'ltr' }}>
              {s.months.map((m) => {
                const max = Math.max(1, ...s.months.map((x) => x.reports));
                return (
                  <Stack key={m.month} sx={{ flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                    <Typography sx={{ fontSize: FS.tiny, fontWeight: 800 }}>{m.reports}</Typography>
                    <Box sx={{ width: '100%', maxWidth: 40, height: `${(m.reports / max) * 100}%`, minHeight: 4, bgcolor: BRAND.violetMid, borderRadius: '6px 6px 0 0' }} />
                    <Typography sx={{ fontSize: FS.tiny, mt: 0.5, whiteSpace: 'nowrap' }}>{monthName(m.month)}</Typography>
                  </Stack>
                );
              })}
            </Box>
          </CardContent></Card>}
        </Stack>
      )}
    </Container>
  );
}
