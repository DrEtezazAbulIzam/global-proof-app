import { useMemo, useState, createContext, useContext, type ReactNode } from 'react';
import { ThemeProvider, createTheme, CssBaseline, alpha } from '@mui/material';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { prefixer } from 'stylis';
import rtlPlugin from 'stylis-plugin-rtl';
import { useI18n } from './i18n';
import { load, save } from './storage';

/** Brand: violet 60% / white 30% / lemon lime 10% (see brand/README.md). */
export const BRAND = {
  violet: '#311B42',
  violetDeep: '#1D0F29',
  violetSoft: '#F3EDF8',
  violetMid: '#703E98',
  violetLight: '#BB97D8',
  lime: '#E4F23A',
  ink: '#14112B',
};

/** Colour of an error type on the page and in the list. */
export function typeColor(mqm: string): string {
  if (mqm === 'linguistic/spelling') return '#E5484D';
  if (mqm === 'linguistic/punctuation') return '#F76B15';
  if (mqm === 'linguistic/capitalization') return '#12A594';
  if (mqm.startsWith('style') || mqm.startsWith('terminology') || mqm.startsWith('locale')) return '#D6409F';
  return '#0091FF'; // grammar, agreement, word form
}

const caches = {
  rtl: createCache({ key: 'mui-rtl', stylisPlugins: [prefixer, rtlPlugin] }),
  ltr: createCache({ key: 'mui' }),
};

const ModeCtx = createContext<{ mode: 'light' | 'dark'; toggle: () => void }>({ mode: 'light', toggle: () => {} });
export const useColorMode = () => useContext(ModeCtx);

export function AppTheme({ children }: { children: ReactNode }) {
  const { dir, lang } = useI18n();
  const [mode, setMode] = useState<'light' | 'dark'>(() => load('mode', 'light'));
  const toggle = () => setMode((m) => { const n = m === 'light' ? 'dark' : 'light'; save('mode', n); return n; });

  const theme = useMemo(() => {
    const dark = mode === 'dark';
    const font = lang === 'ar'
      ? 'Cairo, Inter, "Segoe UI", Tahoma, system-ui, sans-serif'
      : 'Inter, Cairo, system-ui, "Segoe UI", Roboto, Arial, sans-serif';
    return createTheme({
      direction: dir,
      palette: {
        mode,
        primary: { main: dark ? BRAND.violetLight : BRAND.violet, contrastText: dark ? BRAND.ink : '#fff' },
        secondary: { main: BRAND.lime, contrastText: BRAND.ink },
        background: dark
          ? { default: BRAND.violetDeep, paper: '#2A1838' }
          : { default: '#FFFFFF', paper: '#FFFFFF' },
        text: dark ? { primary: '#F5EFFA', secondary: BRAND.violetLight } : { primary: BRAND.ink, secondary: '#5E5368' },
        divider: dark ? alpha(BRAND.violetLight, 0.18) : alpha(BRAND.violet, 0.12),
      },
      shape: { borderRadius: 14 },
      typography: {
        fontFamily: font,
        h3: { fontWeight: 800, letterSpacing: lang === 'ar' ? 0 : -0.5 },
        h4: { fontWeight: 800 },
        h5: { fontWeight: 700 },
        h6: { fontWeight: 700 },
        button: { fontWeight: 700, textTransform: 'none' },
      },
      components: {
        MuiButton: {
          defaultProps: { disableElevation: true },
          styleOverrides: { root: { borderRadius: 999, paddingInline: 20 } },
        },
        MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
        MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
        MuiCard: {
          styleOverrides: {
            root: { border: `1px solid ${dark ? alpha(BRAND.violetLight, 0.16) : alpha(BRAND.violet, 0.1)}` },
          },
          defaultProps: { elevation: 0 },
        },
      },
    });
  }, [mode, dir, lang]);

  return (
    <ModeCtx.Provider value={{ mode, toggle }}>
      <CacheProvider value={dir === 'rtl' ? caches.rtl : caches.ltr}>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          {children}
        </ThemeProvider>
      </CacheProvider>
    </ModeCtx.Provider>
  );
}
