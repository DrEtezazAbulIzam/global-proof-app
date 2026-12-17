import { useState } from 'react';
import StopIcon from '@mui/icons-material/StopCircleRounded';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Box, Card, CardContent, CircularProgress, Container, Typography } from '@mui/material';
import FactCheckIcon from '@mui/icons-material/FactCheckRounded';
import PsychologyIcon from '@mui/icons-material/PsychologyRounded';
import type { ServerState } from '../serverLevels';
import { useI18n } from '../i18n';
import type { RunProgress } from '../engine';
import { BRAND } from '../theme';
import { checkPercent, etaSeconds } from '../eta';

export { checkPercent } from '../eta';

/** Time left, rounded up, from this device's measured speed. */
export function etaText(c: ReturnType<typeof useI18n>['c'], f: ReturnType<typeof useI18n>['f'], progress: RunProgress | null): string {
  if (progress?.stage === 'done') return c.app.etaFinishing;
  const left = etaSeconds(progress);
  if (left === null) return c.app.etaEstimating;
  if (left < 45) return c.app.etaUnderMinute;
  return f(c.app.etaMinutes, { n: Math.ceil((left + 15) / 60) });
}

export default function Checking({ progress, fileName, startedAt, onStop }: { progress: RunProgress; fileName?: string; startedAt: number; onStop: () => void }) {
  const [asking, setAsking] = useState(false);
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
          {!progress.download && <Typography sx={{ fontWeight: 800, color: '#D9730D', mb: 1 }} data-testid="eta">{etaText(c, f, progress)}</Typography>}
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

/** With the internet: the server's model judges every finding before the results are shown. */
export function Verifying({ server, fileName, onShowNow }: { server: ServerState; fileName?: string; onShowNow: () => void }) {
  const { c, f } = useI18n();
  const steps = Math.max(1, server.verifySteps ?? 1);
  const pct = server.status === 'queued' ? 0 : Math.min(99, Math.round((Math.min(server.progress, steps) / steps) * 100));
  return (
    <Container maxWidth="sm" sx={{ py: { xs: 6, md: 10 } }} className="tq-page">
      <Card className="tq-accent">
        <CardContent sx={{ p: { xs: 4, md: 5 }, textAlign: 'center' }}>
          <Box sx={{ position: 'relative', display: 'inline-flex', mb: 3 }}>
            <CircularProgress variant="determinate" value={100} size={132} thickness={3.5} sx={{ color: (t) => t.palette.action.hover, position: 'absolute' }} />
            <CircularProgress variant={pct > 0 ? 'determinate' : 'indeterminate'} value={pct} size={132} thickness={3.5}
              sx={{ color: '#2E8B57', '& circle': { strokeLinecap: 'round', transition: 'stroke-dashoffset .4s' } }} />
            <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
              {pct > 0 ? <Typography sx={{ fontSize: 30, fontWeight: 800 }} data-testid="verify-pct">{pct}%</Typography>
                : <PsychologyIcon sx={{ fontSize: 48, color: '#2E8B57' }} />}
            </Box>
          </Box>
          <Typography variant="h5" sx={{ mb: 1 }}>{c.app.verifyingTitle}</Typography>
          {fileName && <Typography dir="ltr" color="text.secondary" sx={{ mb: 1, wordBreak: 'normal', overflowWrap: 'break-word' }}>{fileName}</Typography>}
          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>{c.app.verifyingHint}</Typography>
          {server.status === 'queued' && (server.ahead ?? 0) > 0 && (
            <Typography sx={{ fontWeight: 800, color: '#D9730D', mt: 1.5 }}>{f(c.app.verifyingQueue, { n: server.ahead ?? 0 })}</Typography>
          )}
          <Button variant="text" onClick={onShowNow} data-testid="show-now" sx={{ mt: 3, fontWeight: 700 }}>{c.app.verifyingSkip}</Button>
        </CardContent>
      </Card>
    </Container>
  );
}
