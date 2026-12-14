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
