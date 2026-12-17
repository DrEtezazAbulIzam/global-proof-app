import { useEffect, useState } from 'react';
import type { ServerState } from '../serverLevels';
import StopIcon from '@mui/icons-material/StopCircleRounded';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Box, Card, CardContent, CircularProgress, Container, Typography } from '@mui/material';
import FactCheckIcon from '@mui/icons-material/FactCheckRounded';
import { useI18n } from '../i18n';
import type { RunProgress } from '../engine';
import { BRAND } from '../theme';
import { etaSeconds, wholePercent, wholeSecondsLeft } from '../eta';

export { checkPercent, wholePercent } from '../eta';

/** Time left, rounded up, from this device's measured speed. */
export function etaText(c: ReturnType<typeof useI18n>['c'], f: ReturnType<typeof useI18n>['f'], progress: RunProgress | null,
  server?: ServerState | null, serverStartedAt?: number): string {
  const left = wholeSecondsLeft(progress, server, serverStartedAt) ?? (progress?.stage === 'done' ? null : etaSeconds(progress));
  if (left === null && progress?.stage === 'done') return c.app.etaFinishing;
  if (left === null) return c.app.etaEstimating;
  if (left < 45) return c.app.etaUnderMinute;
  return f(c.app.etaMinutes, { n: Math.ceil((left + 15) / 60) });
}

export default function Checking({ progress, fileName, startedAt, onStop, server, serverStartedAt }: {
  progress: RunProgress; fileName?: string; startedAt: number; onStop: () => void; server?: ServerState | null; serverStartedAt?: number;
}) {
  // the time left moves every second, also while the server works
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const [asking, setAsking] = useState(false);
  const { c, f } = useI18n();
  const pct = wholePercent(progress, server, startedAt, serverStartedAt);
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
          {!progress.download && <Typography sx={{ fontWeight: 800, color: '#D9730D', mb: 1 }} data-testid="eta">{etaText(c, f, progress, server, serverStartedAt)}</Typography>}
          {dl && <Typography variant="body2" color="text.secondary">
            {f(c.app.firstTimeDownload, { p: Math.round((dl.got / Math.max(1, dl.total)) * 100) })}
          </Typography>}
          {/* a wrong file or wrong choices: stop, nothing is kept */}
          <Button color="error" variant="outlined" startIcon={<StopIcon />} onClick={() => setAsking(true)} data-testid="stop-check"
            sx={{ mt: 3, borderRadius: 99, px: 3, fontWeight: 800 }}>{c.app.stopCheck}</Button>
          <Dialog open={asking} onClose={() => setAsking(false)}>
            <DialogTitle sx={{ fontWeight: 800 }}>{c.app.stopCheckTitle}</DialogTitle>
            <DialogContent><Typography>{c.app.stopCheckText}</Typography></DialogContent>
            <DialogActions>
              <Button onClick={() => setAsking(false)}>{c.app.continueCheck}</Button>
              <Button color="error" variant="contained" onClick={() => { setAsking(false); onStop(); }} data-testid="stop-confirm">{c.app.stopCheck}</Button>
            </DialogActions>
          </Dialog>
        </CardContent>
      </Card>
    </Container>
  );
}

