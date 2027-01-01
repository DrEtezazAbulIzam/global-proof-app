import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { watchTextScale } from './textScale';
import { startPendingSync } from './pendingReports';
import { I18nProvider } from './i18n';
import { AppTheme } from './theme';
import App from './App';
import './print.css';
import './fonts';

startPendingSync();
// Android: the first page may load before the app adds the isolation headers; one reload makes the checking
// model multi-core. Once per launch, never in a loop.
try {
  if ((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    && !self.crossOriginIsolated && !sessionStorage.getItem('globalproof:isolationReload')) {
    sessionStorage.setItem('globalproof:isolationReload', '1');
    location.reload();
  }
} catch { /* storage unavailable: carry on with one core */ }

// keep the offline model and the saved checks: ask the system not to clear this app's storage under pressure
try { navigator.storage?.persist?.(); } catch { /* not offered */ }

watchTextScale();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <AppTheme>
        <App />
      </AppTheme>
    </I18nProvider>
  </StrictMode>,
);
