import { Box, Card, CardContent, CircularProgress, Container, Typography } from '@mui/material';
import FactCheckIcon from '@mui/icons-material/FactCheckRounded';
import { useI18n } from '../i18n';
import type { RunProgress } from '../engine';
import { BRAND } from '../theme';

// share of the whole run taken by each stage, for one simple percentage
const SPAN: Record<string, [number, number]> = { extract: [0, 8], harper: [8, 25], gector: [25, 92], rules: [92, 99], done: [100, 100] };

/** One sentence, one number: no technical stages for the user to read. */
export function checkPercent(progress: RunProgress): number {
  const [a, b] = SPAN[progress.stage] ?? [0, 100];
  const part = progress.total ? progress.done / progress.total : 0;
  return Math.round(a + (b - a) * part);
}

/** Time left, from how fast the check went so far (shown once it is past 5%). */
export function etaText(c: ReturnType<typeof useI18n>['c'], f: ReturnType<typeof useI18n>['f'], pct: number, startedAt: number): string {
  if (pct < 5 || pct >= 100) return c.app.etaEstimating;
  const left = ((Date.now() - startedAt) / pct) * (100 - pct) / 1000;
  if (left < 60) return c.app.etaUnderMinute;
  return f(c.app.etaMinutes, { n: Math.ceil(left / 60) });
}

export default function Checking({ progress, fileName, startedAt }: { progress: RunProgress; fileName?: string; startedAt: number }) {
  const { c, f } = useI18n();
  const pct = checkPercent(progress);
  const dl = progress.download && progress.download.got < progress.download.total ? progress.download : null;

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 6, md: 10 } }} className="tq-page">
      <Card className="tq-accent">
        <CardContent sx={{ p: { xs: 4, md: 5 }, textAlign: 'center' }}>
          <Box sx={{ position: 'relative', display: 'inline-flex', mb: 3 }}>
            <CircularProgress variant="determinate" value={100} size={132} thickness={3.5} sx={{ color: (t) => t.palette.action.hover, position: 'absolute' }} />
            <CircularProgress variant={pct > 0 ? 'determinate' : 'indeterminate'} value={pct} size={132} thickness={3.5}
              sx={{ color: BRAND.violetMid, '& circle': { strokeLinecap: 'round', transition: 'stroke-dashoffset .4s' } }} />
            <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
              {pct > 0
                ? <Typography sx={{ fontSize: 30, fontWeight: 800 }} data-testid="pct">{pct}%</Typography>
                : <FactCheckIcon sx={{ fontSize: 44, color: BRAND.violetMid }} />}
            </Box>
          </Box>
          <Typography variant="h5" sx={{ mb: 1 }}>{c.app.checkingFile}</Typography>
          {fileName && <Typography dir="ltr" color="text.secondary" noWrap sx={{ mb: 1 }}>{fileName}</Typography>}
          {!progress.download && <Typography sx={{ fontWeight: 800, color: '#D9730D', mb: 1 }} data-testid="eta">{etaText(c, f, pct, startedAt)}</Typography>}
          <Typography variant="body2" color="text.secondary">
            {dl ? f(c.app.firstTimeDownload, { p: Math.round((dl.got / Math.max(1, dl.total)) * 100) }) : c.app.checkingHint}
          </Typography>
        </CardContent>
      </Card>
    </Container>
  );
}
