import { Box, Stack, Tooltip, Typography, alpha } from '@mui/material';
import { categoryOf, type Finding, type Level, type Severity } from '@global-proof/core';
import type { Session } from '../App';
import { useI18n } from '../i18n';
import { BRAND, typeColor } from '../theme';
import { checkedLevels, chosenIds, isExcluded } from '../selection';

export const SEV_ORDER: Severity[] = ['critical', 'major', 'minor', 'neutral'];
export const SEV_COLOR: Record<Severity, string> = { critical: '#C62828', major: '#F76B15', minor: '#703E98', neutral: '#A99BB6' };
const LEVEL_COLOR: Record<number, string> = { 1: BRAND.violet, 2: BRAND.violetMid, 3: '#B57BD8', 4: '#9AB000' };

export interface DocStats {
  total: number;
  per1000: number;
  byLevel: { level: Level; n: number }[];
  bySeverity: { sev: Severity; n: number }[];
  byType: { kind: string; n: number }[];
  byPage: number[];
  accepted: number; rejected: number; pending: number;
}

/** Counts over the findings that are not rejected (same set as the report). */
export function computeStats(session: Session, only?: Finding[]): DocStats {
  const fs = only ?? session.findings.filter((x) => session.status[x.id] !== 'rejected' && !isExcluded(session, x));
  const count = <K extends string | number>(key: (f: Finding) => K) => {
    const m = new Map<K, number>();
    fs.forEach((f) => m.set(key(f), (m.get(key(f)) ?? 0) + 1));
    return m;
  };
  const lv = count((f) => f.level), sv = count((f) => f.severity), ty = count((f) => categoryOf(f));
  const byPage = Array.from({ length: session.doc.pages }, () => 0);
  fs.forEach((f) => { if (f.location) byPage[f.location.page - 1]++; });
  const st = Object.values(session.status);
  const inReport = checkedLevels(session).reduce((n, l) => n + chosenIds(session, l).size, 0);
  const rejected = st.filter((s) => s === 'rejected').length;
  return {
    total: fs.length,
    per1000: session.doc.words ? Math.round((fs.length / session.doc.words) * 10000) / 10 : 0,
    byLevel: ([1, 2, 3, 4] as Level[]).map((level) => ({ level, n: lv.get(level) ?? 0 })).filter((x) => x.n > 0),
    bySeverity: SEV_ORDER.map((sev) => ({ sev, n: sv.get(sev) ?? 0 })),
    byType: [...ty.entries()].map(([kind, n]) => ({ kind, n })).sort((a, b) => b.n - a.n),
    byPage,
    accepted: inReport,
    rejected,
    pending: Math.max(0, st.length - inReport - rejected),
  };
}

function Tile({ label, value, sub, accent }: { label: string; value: React.ReactNode; sub?: string; accent?: boolean }) {
  return (
    <Box sx={{
      flex: '1 1 140px', minWidth: 0, p: 2, borderRadius: '16px',
      bgcolor: accent ? BRAND.violet : alpha(BRAND.violetSoft, 0.9), color: accent ? '#fff' : BRAND.ink,
      border: `1px solid ${accent ? BRAND.violet : alpha(BRAND.violetMid, 0.15)}`,
    }}>
      <Typography sx={{ fontSize: 13, opacity: 0.8, lineHeight: 1.5 }}>{label}</Typography>
      <Typography sx={{ fontSize: 30, fontWeight: 800, lineHeight: 1.3, fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
      {sub && <Typography sx={{ fontSize: 12, opacity: 0.75, lineHeight: 1.5 }}>{sub}</Typography>}
    </Box>
  );
}

function Bars({ rows }: { rows: { label: string; n: number; color: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <Stack spacing={1.4}>
      {rows.map((r) => (
        <Box key={r.label}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.5 }}>
            <Typography sx={{ fontSize: 14, color: BRAND.ink }}>{r.label}</Typography>
            <Typography sx={{ fontSize: 14, fontWeight: 800, color: BRAND.ink, fontVariantNumeric: 'tabular-nums' }}>{r.n}</Typography>
          </Stack>
          <Box sx={{ height: 10, borderRadius: 99, bgcolor: alpha(BRAND.violet, 0.07), overflow: 'hidden' }}>
            <Box sx={{ height: '100%', width: `${(r.n / max) * 100}%`, minWidth: r.n ? 8 : 0, bgcolor: r.color, borderRadius: 99,
              transition: 'width .6s cubic-bezier(.2,.8,.2,1)', printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }} />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box className="avoid-break" sx={{ flex: '1 1 280px', minWidth: 0, p: { xs: 2, sm: 2.5 }, borderRadius: '16px', border: `1px solid ${alpha(BRAND.violetMid, 0.15)}`, bgcolor: '#fff' }}>
      <Typography sx={{ fontWeight: 800, fontSize: 15.5, mb: 2, color: BRAND.violet }}>{title}</Typography>
      {children}
    </Box>
  );
}

/** Statistics: tiles + bars. `progress` adds the review-progress block (screen only). */
export default function Stats({ session, stats, progress, score }: {
  session: Session; stats: DocStats; progress?: boolean; score?: { score: number; pass: boolean };
}) {
  const { c, f, lang } = useI18n();
  const nf = (n: number) => n.toLocaleString(lang === 'ar' ? 'ar-SY-u-nu-latn' : lang === 'tr' ? 'tr-TR' : 'en-GB');
  const sevTotal = Math.max(1, stats.bySeverity.reduce((a, b) => a + b.n, 0));
  const maxPage = Math.max(1, ...stats.byPage);
  const all = stats.accepted + stats.rejected + stats.pending || 1;

  return (
    <Stack spacing={2} sx={{ color: BRAND.ink }}>
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1.5 }}>
        {score && <Tile accent label={c.report.qualityScore} value={score.score} sub={score.pass ? c.report.pass : c.report.fail} />}
        <Tile label={c.app.errorsTotal} value={nf(stats.total)} />
        <Tile label={c.app.density} value={nf(stats.per1000)} sub={c.app.per1000} />
        <Tile label={c.report.words} value={nf(session.doc.words)} sub={`${c.report.pages}: ${session.doc.pages}`} />
      </Stack>

      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1.5 }}>
        <Section title={c.app.byLevel}>
          <Bars rows={stats.byLevel.map((x) => ({ label: `${x.level}. ${c.level[x.level].name}`, n: x.n, color: LEVEL_COLOR[x.level] }))} />
        </Section>
        <Section title={c.app.bySeverity}>
          <Box sx={{ display: 'flex', height: 14, borderRadius: 99, overflow: 'hidden', bgcolor: alpha(BRAND.violet, 0.07), mb: 2 }}>
            {stats.bySeverity.filter((s) => s.n).map((s) => (
              <Box key={s.sev} sx={{ width: `${(s.n / sevTotal) * 100}%`, bgcolor: SEV_COLOR[s.sev], printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }} />
            ))}
          </Box>
          <Stack spacing={1}>
            {stats.bySeverity.map((s) => (
              <Stack key={s.sev} direction="row" spacing={1.2} sx={{ alignItems: 'center' }}>
                <Box sx={{ width: 12, height: 12, borderRadius: 1, bgcolor: SEV_COLOR[s.sev], flexShrink: 0, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }} />
                <Typography sx={{ fontSize: 14, flex: 1 }}>{c.severity[s.sev].name}</Typography>
                <Typography sx={{ fontSize: 14, fontWeight: 800 }}>{s.n}</Typography>
              </Stack>
            ))}
          </Stack>
        </Section>
      </Stack>

      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1.5 }}>
        <Section title={c.app.byType}>
          <Bars rows={stats.byType.map((x) => ({ label: (c.cat as Record<string, string>)[x.kind] ?? x.kind, n: x.n, color: typeColor(x.kind) }))} />
        </Section>
        {stats.byPage.length > 1 && <Section title={c.app.byPage}>
          <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: '3px', height: 120, direction: 'ltr' }}>
            {stats.byPage.map((n, i) => (
              <Tooltip key={i} title={`${f(c.app.pageN, { n: i + 1 })}: ${n}`}>
                <Box sx={{ flex: 1, minWidth: 2, maxWidth: 36, height: `${Math.max(3, (n / maxPage) * 100)}%`, borderRadius: '4px 4px 0 0',
                  bgcolor: n ? BRAND.violetMid : alpha(BRAND.violet, 0.1), printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }} />
              </Tooltip>
            ))}
          </Box>
          <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 0.8, direction: 'ltr' }}>
            <Typography sx={{ fontSize: 12, opacity: 0.7 }}>1</Typography>
            <Typography sx={{ fontSize: 12, opacity: 0.7 }}>{stats.byPage.length}</Typography>
          </Stack>
        </Section>}
      </Stack>

      {progress && (
        <Section title={c.app.reviewProgress}>
          <Box sx={{ display: 'flex', height: 12, borderRadius: 99, overflow: 'hidden', bgcolor: alpha(BRAND.violet, 0.07), mb: 1.5 }}>
            <Box sx={{ width: `${(stats.accepted / all) * 100}%`, bgcolor: BRAND.violet, transition: 'width .4s' }} />
            <Box sx={{ width: `${(stats.rejected / all) * 100}%`, bgcolor: '#C9BED3', transition: 'width .4s' }} />
          </Box>
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 2.5 }}>
            <Typography sx={{ fontSize: 14 }}><b>{stats.accepted}</b> {c.app.inReport}</Typography>
            <Typography sx={{ fontSize: 14 }}><b>{stats.rejected}</b> {c.app.notError}</Typography>
            <Typography sx={{ fontSize: 14 }}><b>{stats.pending}</b> {c.app.notInReport}</Typography>
          </Stack>
        </Section>
      )}
    </Stack>
  );
}
