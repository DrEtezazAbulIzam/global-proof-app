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

/** Colour of an error type (types of the Global-Proof specification) on the page and in the list. */
const CAT_COLORS: Record<string, string> = {
  spelling: '#E5484D', agreement: '#0091FF', tense: '#3E63DD', articles: '#8E4EC6', prepositions: '#6E56CF',
  number: '#0090FF', punctuation: '#F76B15', capitalization: '#12A594', pronouns: '#E54666',
  'missing-repeated': '#AB4ABA', spacing: '#978365', consistency: '#D6409F', 'word-choice': '#0D74CE',
  clarity: '#0E8A7E', style: '#D6409F', structure: '#703E98',
};
export function typeColor(category: string): string { return CAT_COLORS[category] ?? '#0091FF'; }

/** Text colours (light mode): near-black ink for reading, a clearly dark grey for secondary text (about 9:1 on white). */
export const INK = { primary: BRAND.ink, secondary: '#4A4157', muted: '#5E5368' };

/** Font sizes for text set by hand (sx fontSize), larger on phones: body, text, small, tiny. */
// in rem, so they follow the page's base size (phones: 19px) — and its reduction when the phone's own text
// size is already very large (see fitTextScale in main.tsx)
export const FS = {
  body: { xs: '1rem', sm: '1rem' },
  text: { xs: '0.947rem', sm: '0.9375rem' },
  small: { xs: '0.895rem', sm: '0.875rem' },
  tiny: { xs: '0.842rem', sm: '0.8125rem' },
} as const;

/** Phones (below the sm breakpoint). */
const PHONE = '@media (max-width:599.95px)';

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
    const font = 'Tajawal, Inter, system-ui, "Segoe UI", Tahoma, Roboto, Arial, sans-serif';
    return createTheme({
      direction: dir,
      palette: {
        mode,
        primary: { main: dark ? BRAND.violetLight : BRAND.violet, contrastText: dark ? BRAND.ink : '#fff' },
        secondary: { main: BRAND.lime, contrastText: BRAND.ink },
        background: dark
          ? { default: BRAND.violetDeep, paper: '#26152F' }
          : { default: '#EFE8F5', paper: '#FFFFFF' },
        text: dark ? { primary: '#F5EFFA', secondary: '#D9C6EA', disabled: alpha('#F5EFFA', 0.55) } : { primary: INK.primary, secondary: INK.secondary, disabled: '#6E6479' },
        divider: dark ? alpha(BRAND.violetLight, 0.34) : alpha(BRAND.violet, 0.28),
      },
      shape: { borderRadius: 14 },
      breakpoints: { values: { xs: 0, sm: 600, md: 900, lg: 1200, xl: 1536 } },
      typography: {
        fontFamily: font,
        // the base for MUI's own sizes (chips, tooltips…); the text variants below are set one by one,
        // larger on phones: body 17px, secondary 16px, captions 15px, titles 20px and up
        fontSize: 16,
        h3: { fontWeight: 800, lineHeight: 1.55, fontSize: '2.25rem', [PHONE]: { fontSize: '1.75rem' } },
        h4: { fontWeight: 800, lineHeight: 1.5, fontSize: '1.875rem', [PHONE]: { fontSize: '1.625rem' } },
        h5: { fontWeight: 800, lineHeight: 1.5, fontSize: '1.5rem', [PHONE]: { fontSize: '1.375rem' } },
        h6: { fontWeight: 700, lineHeight: 1.5, fontSize: '1.25rem' },
        subtitle1: { lineHeight: 1.7, fontSize: '1.0625rem' },
        subtitle2: { lineHeight: 1.6, fontSize: '0.9375rem', fontWeight: 700, [PHONE]: { fontSize: '1rem' } },
        body1: { lineHeight: 1.8, fontSize: '1.0625rem' },
        body2: { lineHeight: 1.75, fontSize: '0.9375rem', [PHONE]: { fontSize: '1rem' } },
        caption: { lineHeight: 1.6, fontSize: '0.875rem', [PHONE]: { fontSize: '0.9375rem' } },
        overline: { fontSize: '0.875rem', fontWeight: 700, letterSpacing: 0.5 },
        button: { fontWeight: 700, textTransform: 'none', fontSize: '1rem' },
      },
      components: {
        MuiCssBaseline: {
          styleOverrides: {
            // phones: every size in rem (text, buttons, fields, menus) a fifth larger than on a computer
            html: { WebkitTextSizeAdjust: '100%', scrollBehavior: 'smooth', WebkitTapHighlightColor: 'transparent', [PHONE]: { fontSize: 'var(--gp-base, 118.75%)' } },
            '@keyframes tqIn': { from: { opacity: 0, transform: 'translateY(10px)' }, to: { opacity: 1, transform: 'none' } },
            // backwards, not both: once it has played the page keeps no transform, so bars fixed to the screen stay at the screen's bottom
            '.tq-page': { animation: 'tqIn .45s cubic-bezier(.2,.8,.2,1) backwards' },
            '@media (prefers-reduced-motion: reduce)': {
              html: { scrollBehavior: 'auto' },
              '*, *::before, *::after': { animationDuration: '0.01ms !important', transitionDuration: '0.01ms !important' },
            },
            'button, a, .MuiChip-root': { transition: 'background-color .2s, color .2s, box-shadow .2s, transform .15s' },
            '.MuiButton-root:active': { transform: 'scale(.98)' },
            body: {
              minHeight: '100dvh',
              overflowX: 'hidden',
              backgroundAttachment: 'fixed',
              backgroundImage: dark
                ? `radial-gradient(900px 500px at 0% -10%, ${alpha(BRAND.violetMid, 0.45)}, transparent 60%),
                   radial-gradient(700px 400px at 100% 0%, ${alpha(BRAND.lime, 0.08)}, transparent 60%),
                   linear-gradient(180deg, ${BRAND.violetDeep}, #140A1C)`
                : `radial-gradient(900px 500px at 0% -10%, ${alpha(BRAND.violetLight, 0.45)}, transparent 60%),
                   radial-gradient(700px 420px at 100% 0%, ${alpha(BRAND.lime, 0.28)}, transparent 60%),
                   radial-gradient(800px 500px at 50% 110%, ${alpha(BRAND.violetLight, 0.25)}, transparent 60%),
                   linear-gradient(180deg, #F3EDF8, #EFE8F5)`,
              backgroundColor: dark ? '#140A1C' : '#EFE8F5',
            },
            '::selection': { background: alpha(BRAND.lime, 0.7), color: BRAND.ink },
            // the PDF page and dialogs never overflow a phone screen
            'img, canvas, svg': { maxWidth: '100%' },
          },
        },
        MuiButton: {
          defaultProps: { disableElevation: true },
          styleOverrides: {
            root: {
              // large enough to read and press on a phone (the label, the icon and the button itself)
              borderRadius: 14, paddingInline: 24, minHeight: 48, fontSize: '1rem', height: 'auto',
              // phones: narrower side padding, so a label stays on one line in a half-width button
              [PHONE]: { paddingInline: 12, lineHeight: 1.3 },
              '& .MuiButton-startIcon': { [PHONE]: { marginInlineEnd: 6 } },
              '& .MuiButton-startIcon > *:nth-of-type(1), & .MuiButton-endIcon > *:nth-of-type(1)': { fontSize: 24 },
              '&.MuiButton-sizeSmall': { minHeight: 40, fontSize: '0.9375rem', paddingInline: 16 },
              '&.MuiButton-containedPrimary': dark ? {} : {
                backgroundImage: `linear-gradient(135deg, ${BRAND.violet}, ${BRAND.violetMid})`,
                boxShadow: `0 8px 20px -8px ${alpha(BRAND.violet, 0.6)}`,
                '&:hover': { backgroundImage: `linear-gradient(135deg, ${BRAND.violetDeep}, ${BRAND.violet})` },
              },
              '&.MuiButton-containedSecondary': { boxShadow: `0 8px 20px -10px ${alpha('#9AA800', 0.8)}`, '&:hover': { backgroundColor: '#D4E22A' } },
              '&.Mui-disabled': { backgroundImage: 'none', boxShadow: 'none' },
              '&.MuiButton-sizeLarge': { minHeight: 56, fontSize: '1.0625rem', paddingInline: 28 },
            },
          },
        },
        MuiIconButton: { styleOverrides: { root: { width: 42, height: 42 } } },
        // a chip grows to two lines with large phone text instead of cutting its label
        MuiChip: { styleOverrides: { root: { fontWeight: 600, fontSize: '0.9375rem', height: 'auto', minHeight: 32, maxWidth: '100%' }, label: { whiteSpace: 'normal', paddingTop: 3, paddingBottom: 3 } } },
        MuiTooltip: { styleOverrides: { tooltip: { fontSize: '0.875rem', lineHeight: 1.6 } } },
        MuiMenuItem: { styleOverrides: { root: { fontSize: '1.0625rem' } } },
        MuiListItemText: { styleOverrides: { secondary: { color: dark ? '#D9C6EA' : INK.secondary } } },
        MuiTableCell: {
          styleOverrides: {
            root: { fontSize: '0.9375rem', color: dark ? '#F5EFFA' : INK.primary, [PHONE]: { fontSize: '1rem', paddingInline: 10 } },
            head: { fontWeight: 800 },
          },
        },
        MuiFormHelperText: { styleOverrides: { root: { fontSize: '0.875rem', color: dark ? '#D9C6EA' : INK.secondary, [PHONE]: { fontSize: '0.9375rem' } } } },
        MuiInputLabel: { styleOverrides: { root: { color: dark ? '#D9C6EA' : INK.secondary, '&.Mui-disabled': { color: dark ? '#D9C6EA' : INK.secondary } } } },
        MuiFormControlLabel: { styleOverrides: { label: { fontSize: '1.0625rem' } } },
        MuiDialogTitle: { styleOverrides: { root: { fontSize: '1.25rem', fontWeight: 800, [PHONE]: { padding: '16px 16px 8px' } } } },
        MuiDialogContent: { styleOverrides: { root: { [PHONE]: { paddingLeft: 16, paddingRight: 16 } } } },
        MuiDialogActions: { styleOverrides: { root: { [PHONE]: { paddingLeft: 16, paddingRight: 16 } } } },
        MuiDialogContentText: { styleOverrides: { root: { color: dark ? '#F5EFFA' : INK.primary } } },
        MuiAlertTitle: { styleOverrides: { root: { fontWeight: 800 } } },
        MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
        MuiCard: {
          defaultProps: { elevation: 0 },
          styleOverrides: {
            root: {
              position: 'relative',
              borderRadius: 20,
              border: `1.5px solid ${dark ? alpha(BRAND.violetLight, 0.38) : '#B8A3CF'}`,
              background: dark ? alpha('#26152F', 0.92) : '#FFFFFF',
              backdropFilter: 'blur(6px)',
              boxShadow: dark
                ? `0 16px 40px -20px ${alpha('#000', 0.7)}`
                : `0 18px 40px -22px ${alpha(BRAND.violet, 0.35)}, 0 2px 6px -2px ${alpha(BRAND.violet, 0.08)}`,
              // accent cards: a violet→lime ribbon along the top edge
              '&.tq-accent': { overflow: 'hidden', paddingTop: 4 },
              '&.tq-accent::before': {
                content: '""', position: 'absolute', insetInline: 0, top: 0, height: 5,
                backgroundImage: `linear-gradient(90deg, ${BRAND.violet}, ${BRAND.violetMid} 55%, ${BRAND.lime})`,
              },
            },
          },
        },
        MuiCardContent: {
          styleOverrides: { root: { padding: 16, '&:last-child': { paddingBottom: 16 }, '@media (min-width:600px)': { padding: 28, '&:last-child': { paddingBottom: 28 } } } },
        },
        MuiOutlinedInput: {
          styleOverrides: {
            root: {
              borderRadius: 14,
              backgroundColor: dark ? alpha('#fff', 0.04) : alpha(BRAND.violetSoft, 0.55),
              '& .MuiOutlinedInput-notchedOutline': { borderColor: dark ? alpha(BRAND.violetLight, 0.3) : alpha(BRAND.violetMid, 0.22) },
              '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: dark ? BRAND.violetLight : BRAND.violetMid },
              '&.Mui-focused': { backgroundColor: dark ? alpha('#fff', 0.06) : '#fff' },
              // read-only and disabled fields stay readable: dark text, not greyed out
              '&.Mui-disabled .MuiOutlinedInput-notchedOutline': { borderColor: dark ? alpha(BRAND.violetLight, 0.3) : alpha(BRAND.violetMid, 0.3) },
            },
            input: {
              fontSize: 16, [PHONE]: { fontSize: 19 }, // 16px and up stops iOS zooming into fields
              // (the prefixed names, as MUI writes them: a plain ::placeholder breaks the right-to-left stylesheet)
              '&::-webkit-input-placeholder': { color: dark ? '#D9C6EA' : INK.secondary, opacity: 1 },
              '&::-moz-placeholder': { color: dark ? '#D9C6EA' : INK.secondary, opacity: 1 },
              '&.Mui-disabled': { WebkitTextFillColor: dark ? '#E8DDF2' : INK.secondary, color: dark ? '#E8DDF2' : INK.secondary },
            },
          },
        },
        MuiAlert: { styleOverrides: { root: { borderRadius: 14, alignItems: 'center', fontSize: '1rem' } } },
        MuiMenu: { styleOverrides: { paper: { borderRadius: 14, border: `1px solid ${alpha(BRAND.violetMid, 0.15)}`, minWidth: 180 } } },
        // phones: dialogs use the whole width (10px from each edge), never a small box in the middle
        MuiDialog: {
          styleOverrides: {
            paper: {
              borderRadius: 20, margin: 16, width: 'calc(100% - 32px)',
              [PHONE]: { margin: 10, width: 'calc(100% - 20px)', maxWidth: 'calc(100% - 20px) !important', maxHeight: 'calc(100% - 20px)', borderRadius: 18 },
              border: `1.5px solid ${dark ? alpha(BRAND.violetLight, 0.38) : '#B8A3CF'}`,
              '&.MuiDialog-paperFullScreen': { margin: 0, width: '100%', maxWidth: '100% !important', maxHeight: '100%', borderRadius: 0, border: 0 },
            },
          },
        },
        MuiContainer: { styleOverrides: { root: { paddingLeft: 12, paddingRight: 12, '@media (min-width:600px)': { paddingLeft: 24, paddingRight: 24 } } } },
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
