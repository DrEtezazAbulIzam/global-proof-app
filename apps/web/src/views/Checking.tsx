import { useEffect, useRef, useState } from 'react';
import type { ServerState } from '../serverLevels';
import StopIcon from '@mui/icons-material/StopCircleRounded';
import { Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Box, Card, CardContent, CircularProgress, Container, Stack, Typography } from '@mui/material';
import Serial from '../components/Serial';
import { go } from '../route';
import { useBackStep } from '../back';
import FactCheckIcon from '@mui/icons-material/FactCheckRounded';
import { useI18n } from '../i18n';
import type { RunProgress } from '../engine';
import { BRAND, FS } from '../theme';
import { etaSeconds, wholePercent, wholeSecondsLeft } from '../eta';

export { checkPercent, wholePercent } from '../eta';

/** One file of a checking queue (several files chosen at once). */
export interface QueueItem { name: string; pages: number; status: 'waiting' | 'checking' | 'done' | 'failed'; file: File; reference?: string; errors?: number }
const Q_COL = { waiting: '#8A7F96', checking: '#D9730D', done: '#9AB000', failed: '#E5484D' };

/** Time left, rounded up, from this device's measured speed. */
export function etaText(c: ReturnType<typeof useI18n>['c'], f: ReturnType<typeof useI18n>['f'], progress: RunProgress | null,
  server?: ServerState | null, serverStartedAt?: number): string {
  const left = wholeSecondsLeft(progress, server, serverStartedAt) ?? (progress?.stage === 'done' ? null : etaSeconds(progress));
  if (left === null && progress?.stage === 'done') return c.app.etaFinishing;
  if (left === null) return c.app.etaEstimating;
  if (left < 45) return c.app.etaUnderMinute;
  return f(c.app.etaMinutes, { n: Math.ceil((left + 15) / 60) });
}

/** "about 3 min", "less than a minute", "about 1 h 20 min" */
export function durationText(c: ReturnType<typeof useI18n>['c'], f: ReturnType<typeof useI18n>['f'], secs: number): string {
  if (secs < 45) return c.app.estUnderMinute;
  if (secs < 5400) return f(c.app.estMinutes, { n: Math.ceil(secs / 60) });
  return f(c.app.estHours, { h: Math.floor(secs / 3600), m: Math.round((secs % 3600) / 60) });
}

export default function Checking({ progress, fileName, startedAt, onStop, server, serverStartedAt, queue = [] }: {
  progress: RunProgress; fileName?: string; startedAt: number; onStop: () => void; server?: ServerState | null; serverStartedAt?: number; queue?: QueueItem[];
}) {
  // the time left moves every second, also while the server works
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const [asking, setAsking] = useState(false);
  // Back never loses a running check: it asks first (Back again, or "Keep checking", carries on)
  useBackStep(true, () => setAsking(true), { keep: true });
  const { c, f } = useI18n();
  const pct = wholePercent(progress, server, startedAt, serverStartedAt);
  const dl = progress.download && progress.download.got < progress.download.total ? progress.download : null;
  // the download's own speed: megabytes so far and the time left, so a slow connection never looks like a freeze
  const dl0 = useRef<{ got: number; t: number } | null>(null);
  if (dl && !dl0.current) dl0.current = { got: dl.got, t: Date.now() };
  const mb = (b: number) => (b / 1048576).toFixed(0);
  const dlLeft = (() => {
    if (!dl || !dl0.current) return null;
    const secs = (Date.now() - dl0.current.t) / 1000, got = dl.got - dl0.current.got;
    if (secs < 3 || got <= 0) return null;
    return durationText(c, f, (dl.total - dl.got) / (got / secs));
  })();

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 3, md: 10 } }} className="tq-page">
      <Card className="tq-accent">
        <CardContent sx={{ p: { xs: 2.5, md: 5 }, textAlign: 'center' }}>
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
          {queue.length > 1 && <Typography sx={{ fontWeight: 800, color: BRAND.violetMid, mb: 0.5 }} data-testid="file-of">
            {f(c.app.fileOf, { i: Math.max(1, queue.findIndex((x) => x.status === 'checking') + 1), n: queue.length })}</Typography>}
          <Typography variant="h5" sx={{ mb: 1 }}>{c.app.checkingFile}</Typography>
          {fileName && <Typography dir="ltr" color="text.secondary" noWrap sx={{ mb: 1 }}>{fileName}</Typography>}
          {progress.waiting
            ? <Typography sx={{ fontWeight: 800, color: '#D9730D', mb: 1 }} data-testid="waiting-connection">{c.app.waitingConnection}</Typography>
            : !progress.download && <Typography sx={{ fontWeight: 800, color: '#D9730D', mb: 1 }} data-testid="eta">{etaText(c, f, progress, server, serverStartedAt)}</Typography>}
          {dl && <Box data-testid="download-progress">
            <Typography sx={{ fontWeight: 700 }}>{f(c.app.downloadProgress, { got: mb(dl.got), total: mb(dl.total) })}</Typography>
            <Typography sx={{ fontWeight: 800, color: '#D9730D' }}>{f(c.app.downloadLeft, { eta: dlLeft ?? c.app.etaEstimating })}</Typography>
          </Box>}
          {/* a wrong file or wrong choices: stop, nothing is kept */}
          <Button color="error" variant="outlined" startIcon={<StopIcon />} onClick={() => setAsking(true)} data-testid="stop-check"
            sx={{ mt: 3, borderRadius: '14px', px: 3, fontWeight: 800 }}>{c.app.stopCheck}</Button>
          {queue.length > 1 && (
            <Box sx={{ mt: 3, textAlign: 'start' }} data-testid="queue">
              <Typography sx={{ fontWeight: 800, mb: 1 }}>{c.app.queueTitle}</Typography>
              <Stack spacing={1}>
                {queue.map((x, i) => (
                  <Box key={i} data-testid="queue-row" data-status={x.status}
                    sx={{ display: 'flex', alignItems: 'center', gap: 1.25, p: 1.1, borderRadius: '14px', bgcolor: '#fff',
                      border: '1px solid #DCCFE8', borderInlineStart: `5px solid ${Q_COL[x.status]}` }}>
                    <Serial n={i + 1} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography dir="ltr" noWrap sx={{ fontWeight: 700, textAlign: 'start' }}>{x.name}</Typography>
                      <Typography sx={{ fontSize: FS.small }}>{c.report.pages}: <Box component="span" sx={{ fontWeight: 800, color: '#0E8A7E' }}>{x.pages}</Box></Typography>
                      {x.status === 'done' && <Typography sx={{ fontSize: FS.small }}>{c.app.errorsFoundLabel}: <Box component="span" sx={{ fontWeight: 800, color: '#D9730D' }}>{x.errors}</Box></Typography>}
                    </Box>
                    <Stack spacing={0.5} sx={{ alignItems: 'flex-end' }}>
                      <Chip size="small" sx={{ fontWeight: 700, color: '#fff', bgcolor: Q_COL[x.status] }}
                        label={x.status === 'waiting' ? c.app.qWaiting : x.status === 'checking' ? c.app.qChecking : x.status === 'done' ? c.app.qDone : c.app.qFailed} />
                      {x.status === 'done' && x.reference && (
                        <Button size="small" variant="outlined" sx={{ borderRadius: '14px' }} data-testid="queue-open"
                          onClick={() => go(`/open?ref=${encodeURIComponent(x.reference!)}`)}>{c.app.openFile}</Button>
                      )}
                    </Stack>
                  </Box>
                ))}
              </Stack>
            </Box>
          )}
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

