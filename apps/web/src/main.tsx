import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from './i18n';
import { AppTheme } from './theme';
import App from './App';
import './print.css';
import './fonts';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <AppTheme>
        <App />
      </AppTheme>
    </I18nProvider>
  </StrictMode>,
);
