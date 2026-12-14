import { useEffect, useState } from 'react';
import { Box, LinearProgress, Paper, Typography } from '@mui/material';
import OfflineIcon from '@mui/icons-material/OfflinePinRounded';
import { useI18n } from '../i18n';
import { BOTTOM_NAV_HEIGHT } from './BottomNav';

/**
 * Right after sign-in (which needs the internet anyway) the offline model is downloaded in the background,
 * so the person can then work fully offline without having checked a file first.
 */
export default function ModelPrefetch({ active, aboveNav }: { active: boolean; aboveNav: boolean }) {
  const { c, f } = useI18n();
  const [pct, setPct] = useState<number | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!active) return;
    let stop = false;
    let tries = 0;
    const run = async () => {
      if (stop || !navigator.onLine) return;
      const eng = await import('../engine');
      if (await eng.modelCached()) return;
      setPct(0);
      try {
        await eng.prefetchModel((got, total) => { if (!stop && total) setPct(Math.round((got / total) * 100)); });
        if (stop) return;
        setPct(null); setDone(true); setTimeout(() => setDone(false), 4000);
      } catch {
        setPct(null);
        if (++tries < 5) setTimeout(run, 30000);   // connection dropped: try again
      }
    };
    run();
    window.addEventListener('online', run);
    return () => { stop = true; window.removeEventListener('online', run); };
  }, [active]);

  if (pct === null && !done) return null;
  return (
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
  );
}
