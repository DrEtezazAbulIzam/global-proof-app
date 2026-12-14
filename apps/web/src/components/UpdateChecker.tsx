import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, Typography } from '@mui/material';
import UpdateIcon from '@mui/icons-material/SystemUpdateRounded';
import { API } from '../api';
import { useI18n } from '../i18n';
import { load, save } from '../storage';

/** The installed build (set by the Android build on GitHub). 0 = a web or development build: no checks. */
export const VERSION_CODE = Number(import.meta.env.VITE_VERSION_CODE ?? 0);
export const VERSION_NAME = (import.meta.env.VITE_VERSION_NAME as string | undefined) ?? '1.0.0';
const NATIVE = !!import.meta.env.VITE_NATIVE;
const EVERY = 6 * 3600 * 1000;

interface Latest { version_code: number; version_name: string; size: number; url: string }

/**
 * Android app: on start, when it comes back to the screen and every 6 hours, asks the server for the latest
 * version. A newer one gives a phone notification (once per version) and a dialog; "Update now" downloads
 * the new APK, which installs over this one (same signing key, nothing is lost).
 */
export default function UpdateChecker() {
  const { c, f } = useI18n();
  const [latest, setLatest] = useState<Latest | null>(null);
  const [open, setOpen] = useState(false);

  const check = useCallback(async () => {
    if (!NATIVE || !VERSION_CODE || !navigator.onLine) return;
    try {
      const r = await fetch(`${API}/app/latest`, { cache: 'no-store' });
      if (!r.ok) return;
      const l = (await r.json()) as Latest;
      if (l.version_code <= VERSION_CODE) return;
      setLatest(l);
      const later = load<{ v: number; at: number } | null>('updateLater', null);
      if (!later || later.v !== l.version_code || Date.now() - later.at > 24 * 3600 * 1000) setOpen(true);
      if (load<number>('updateNotified', 0) !== l.version_code) {
        save('updateNotified', l.version_code);
        notify(f(c.app.updateTitle, {}), f(c.app.updateText, { v: l.version_name }));
      }
    } catch { /* offline or server down: try later */ }
  }, [c, f]);

  useEffect(() => {
    check();
    const t = setInterval(check, EVERY);
    const onShow = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onShow); };
  }, [check]);

  if (!latest) return null;
  return (
    <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth data-testid="update-dialog">
      <DialogContent sx={{ textAlign: 'center', pt: 4 }}>
        <Box sx={{ width: 64, height: 64, borderRadius: '20px', mx: 'auto', mb: 2, display: 'grid', placeItems: 'center', bgcolor: 'secondary.main', color: '#311B42' }}>
          <UpdateIcon sx={{ fontSize: 34 }} />
        </Box>
        <Typography variant="h6" sx={{ fontWeight: 800 }}>{c.app.updateTitle}</Typography>
        <Typography color="text.secondary" sx={{ mt: 1, lineHeight: 1.8 }}>
          {f(c.app.updateText, { v: latest.version_name })}<br />{c.app.updateSafe}
        </Typography>
        <Typography variant="caption" color="text.secondary" dir="ltr" sx={{ display: 'block', mt: 1 }}>
          {VERSION_NAME} → {latest.version_name} · {(latest.size / 1048576).toFixed(0)} MB
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3, flexDirection: 'column', gap: 1, '& > :not(style) ~ :not(style)': { ml: 0 } }}>
        <Button fullWidth size="large" variant="contained" data-testid="update-now"
          onClick={() => { setOpen(false); window.location.href = latest.url; }}>{c.app.updateNow}</Button>
        <Button fullWidth color="inherit" onClick={() => { save('updateLater', { v: latest.version_code, at: Date.now() }); setOpen(false); }}>{c.app.updateLater}</Button>
      </DialogActions>
    </Dialog>
  );
}

/** A phone notification (asks for permission the first time). */
async function notify(title: string, body: string) {
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    let p = await LocalNotifications.checkPermissions();
    if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
    if (p.display !== 'granted') return;
    await LocalNotifications.schedule({ notifications: [{ id: 1001, title, body, smallIcon: 'ic_stat_update' }] });
  } catch { /* the dialog is enough */ }
}
