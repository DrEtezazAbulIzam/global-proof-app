import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startPendingSync } from './pendingReports';
import { I18nProvider } from './i18n';
import { AppTheme } from './theme';
import App from './App';
import './print.css';
import './fonts';

startPendingSync();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <AppTheme>
        <App />
      </AppTheme>
    </I18nProvider>
  </StrictMode>,
);
