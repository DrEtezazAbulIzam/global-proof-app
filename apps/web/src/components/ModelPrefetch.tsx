import { useEffect, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, LinearProgress, Paper, Typography } from '@mui/material';
import OfflineIcon from '@mui/icons-material/OfflinePinRounded';
import { useI18n } from '../i18n';
import { load, save } from '../storage';
import { BOTTOM_NAV_HEIGHT } from './BottomNav';

/** 'yes' = download it now; 'later' = only when the first check needs it. */
export type OfflineChoice = 'yes' | 'later' | null;
export const offlineChoice = () => load<OfflineChoice>('offlineModel', null);
/** ask the running ModelPrefetch to start the download (from the Account page) */
export const startOfflineDownload = () => { save('offlineModel', 'yes'); window.dispatchEvent(new Event('gp-offline-download')); };

/**
 * After sign-in the app asks once whether to prepare offline checking (a one-time download of about 150 MB).
 * "Yes" downloads it in the background with progress; "Later" leaves it for the first check.
 */
export default function ModelPrefetch({ active, aboveNav }: { active: boolean; aboveNav: boolean }) {
  const { c, f } = useI18n();
  const [ask, setAsk] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const [kick, setKick] = useState(0);

  useEffect(() => {
    const on = () => setKick((k) => k + 1);
    window.addEventListener('gp-offline-download', on);
    return () => window.removeEventListener('gp-offline-download', on);
  }, []);

  useEffect(() => {
    if (!active) return;
    let stop = false;
    let tries = 0;
    const run = async () => {
      if (stop || !navigator.onLine) return;
      const eng = await import('../engine');
      if (await eng.modelCached()) return;
      const choice = offlineChoice();
      if (choice === null) { setAsk(true); return; }
      if (choice !== 'yes') return;
      setPct(0);
      try {
        // phones: a foreground notification keeps the download going when the app is in the background
        const { keepAlive, releaseAlive } = await import('../notify');
        await keepAlive('Global-Proof', c.app.offlineDownload);
        try {
          await eng.prefetchModel((got, total) => { if (!stop && total) setPct(Math.round((got / total) * 100)); });
        } finally { await releaseAlive(); }
        if (stop) return;
        setPct(null); setDone(true); setTimeout(() => setDone(false), 4000);
        window.dispatchEvent(new Event('gp-offline-ready'));
      } catch {
        setPct(null);
        if (++tries < 5) setTimeout(run, 30000);   // connection dropped: try again
      }
    };
    run();
    window.addEventListener('online', run);
    return () => { stop = true; window.removeEventListener('online', run); };
  }, [active, kick]);

  return (
    <>
      <Dialog open={ask} maxWidth="xs" fullWidth data-testid="offline-ask">
        <DialogContent sx={{ textAlign: 'center', pt: 4 }}>
          <Box sx={{ width: 64, height: 64, borderRadius: '20px', mx: 'auto', mb: 2, display: 'grid', placeItems: 'center', bgcolor: 'secondary.main', color: '#311B42' }}>
            <OfflineIcon sx={{ fontSize: 34 }} />
          </Box>
          <Typography variant="h6" sx={{ fontWeight: 800 }}>{c.app.offlineAskTitle}</Typography>
          <Typography color="text.secondary" sx={{ mt: 1, lineHeight: 1.8 }}>{c.app.offlineAskText}</Typography>
        </DialogContent>
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 3, flexDirection: 'column', gap: 1, '& > :not(style) ~ :not(style)': { ml: 0 } }}>
          <Button fullWidth size="large" variant="contained" data-testid="offline-yes"
            onClick={() => { setAsk(false); startOfflineDownload(); }}>{c.app.offlineAskYes}</Button>
          <Button fullWidth color="inherit" data-testid="offline-later"
            onClick={() => { setAsk(false); save('offlineModel', 'later'); }}>{c.app.offlineAskLater}</Button>
        </DialogActions>
      </Dialog>
      {(pct !== null || done) && (
        <Paper className="screen-only" data-testid="model-prefetch" elevation={6} sx={{
          position: 'fixed', zIndex: 1200, insetInline: 12, mx: 'auto', maxWidth: 480, p: 1.5, borderRadius: 3,
          bottom: aboveNav ? `calc(${BOTTOM_NAV_HEIGHT + 12}px + env(safe-area-inset-bottom, 0px))` : 16,
          border: '1px solid #B8A3CF', bgcolor: 'background.paper',
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <OfflineIcon color={done ? 'success' : 'primary'} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {done ? c.app.offlineReady : f(c.app.offlinePreparing, { p: pct ?? 0 })}
              </Typography>
              {!done && <Typography variant="caption" color="text.secondary">{c.app.offlinePreparingHint}</Typography>}
            </Box>
          </Box>
          {!done && <LinearProgress variant="determinate" value={pct ?? 0} sx={{ mt: 1, borderRadius: 2 }} />}
        </Paper>
      )}
    </>
  );
}
