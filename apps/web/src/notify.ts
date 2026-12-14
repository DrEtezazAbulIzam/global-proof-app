/** A phone notification from the Android/iOS app (asks for permission the first time). No-op on the web. */
let next = 2000;
export async function notify(title: string, body: string): Promise<void> {
  if (!import.meta.env.VITE_NATIVE) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    let p = await LocalNotifications.checkPermissions();
    if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
    if (p.display !== 'granted') return;
    await LocalNotifications.schedule({ notifications: [{ id: next++, title, body, smallIcon: 'ic_stat_update' }] });
  } catch { /* the in-app message is enough */ }
}

/** Light status-bar icons over the dark purple header (Android draws the app under the status bar). */
export async function lightStatusBar(): Promise<void> {
  if (!import.meta.env.VITE_NATIVE) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Dark });
  } catch { /* plugin missing */ }
  try {
    const core = await import('@capacitor/core') as unknown as { SystemBars?: { setStyle(o: { style: string }): Promise<void> } };
    await core.SystemBars?.setStyle({ style: 'DARK' });
  } catch { /* older Capacitor */ }
}

/**
 * Android: while a check runs, a foreground service (with an ongoing "Checking…" notification) keeps the app
 * working in the background, even if the person switches apps or turns the screen off.
 */
let fgOn = false;
let lastText = '';
async function fg() {
  const m = await import('@capawesome-team/capacitor-android-foreground-service');
  return m;
}
export async function keepAlive(title: string, body: string): Promise<void> {
  if (!import.meta.env.VITE_NATIVE) return;
  const text = title + '|' + body;
  if (fgOn && text === lastText) return;
  lastText = text;
  try {
    const { ForegroundService, Importance } = await fg();
    if (!fgOn) {
      try { await ForegroundService.requestPermissions(); } catch { /* the service still runs */ }
      try {
        await ForegroundService.createNotificationChannel({ id: 'checking', name: 'Checking', description: 'A file is being checked', importance: Importance.Low });
      } catch { /* exists */ }
      await ForegroundService.startForegroundService({ id: 77, title, body, smallIcon: 'ic_stat_update', silent: true, notificationChannelId: 'checking' });
      fgOn = true;
    } else {
      await ForegroundService.updateForegroundService({ id: 77, title, body, smallIcon: 'ic_stat_update', silent: true, notificationChannelId: 'checking' });
    }
  } catch { /* not available: the check still runs while the app is open */ }
}
export async function releaseAlive(): Promise<void> {
  if (!import.meta.env.VITE_NATIVE || !fgOn) return;
  fgOn = false; lastText = '';
  try { const { ForegroundService } = await fg(); await ForegroundService.stopForegroundService(); } catch { /* gone */ }
}
