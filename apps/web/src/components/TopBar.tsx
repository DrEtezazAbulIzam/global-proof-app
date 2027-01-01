import { useState } from 'react';
import {
  AppBar, Avatar, Box, Collapse, Divider, IconButton, ListItemIcon, Menu, MenuItem, Stack, Switch, Toolbar, Typography,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/MenuRounded';
import DarkModeIcon from '@mui/icons-material/DarkModeOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMoreRounded';
import CheckIcon from '@mui/icons-material/CheckRounded';
import TranslateIcon from '@mui/icons-material/Translate';
import HistoryIcon from '@mui/icons-material/HistoryEduRounded';
import PersonIcon from '@mui/icons-material/ManageAccountsOutlined';
import StandardsIcon from '@mui/icons-material/VerifiedOutlined';
import WriteIcon from '@mui/icons-material/EditNoteRounded';
import StatsIcon from '@mui/icons-material/InsightsRounded';
import AdminIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import HelpIcon from '@mui/icons-material/SupportAgentOutlined';
import LogoutIcon from '@mui/icons-material/LogoutRounded';
import LoginIcon from '@mui/icons-material/LoginRounded';
import { LANGS, type Lang } from '@global-proof/i18n';
import { api, isImpersonated } from '../api';
import { go, useRoute } from '../route';
import { useBottomNav } from './BottomNav';
import { useUser } from '../useUser';
import { useI18n } from '../i18n';
import { useColorMode, BRAND, FS } from '../theme';

/** The admin dashboard is a separate site (global-proof-dashboard); not offered inside the phone apps. */
const DASHBOARD_URL = (import.meta.env.VITE_DASHBOARD_URL as string | undefined) ?? 'https://global-proof-admin.elcdt.com/';
const NATIVE = import.meta.env.BASE_URL === './';

export function Logo({ size = 34 }: { size?: number }) {
  return <Box component="img" src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" sx={{ width: size, height: size, borderRadius: 1.5 }} />;
}

/** Same bar on phone and desktop: logo + one menu (account, language, theme, support). */
export default function TopBar({ onHome }: { onHome?: () => void }) {
  const { lang, setLang, c, f, dir } = useI18n();
  const [langOpen, setLangOpen] = useState(false);
  const side = dir === 'rtl' ? 'left' : 'right';
  const { mode, toggle } = useColorMode();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const user = useUser();
  const close = () => setAnchor(null);
  const nav = (p: string) => { close(); go(p); };
  const phone = useBottomNav() && !!user;
  const path = useRoute().path;
  const initial = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase();

  return (
    <AppBar position="sticky" elevation={0} className="no-print"
      sx={{
        color: '#fff',
        backgroundImage: mode === 'dark'
          ? 'linear-gradient(120deg, #2A1838, #1D0F29)'
          : `linear-gradient(120deg, ${BRAND.violetDeep}, ${BRAND.violet} 45%, ${BRAND.violetMid})`,
        borderBottom: `3px solid ${BRAND.lime}`,
        // the app on a phone draws under the status bar: keep the title below it
        pt: 'max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px))',
        boxShadow: '0 10px 30px -18px rgba(29,15,41,.8)',
      }}>
      <Toolbar sx={{ gap: 1, minHeight: { xs: 64, sm: 68 }, px: { xs: 2, sm: 3 }, py: 0.75 }}>
        <Box onClick={onHome} sx={{ display: 'flex', alignItems: 'center', gap: 1.2, cursor: onHome ? 'pointer' : 'default', minWidth: 0 }}>
          <Box sx={{ p: 0.4, borderRadius: 2, bgcolor: 'rgba(255,255,255,.12)', display: 'flex' }}><Logo size={32} /></Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" sx={{ lineHeight: 1.2, fontWeight: 800, fontSize: { xs: '1.1rem', sm: '1.25rem' } }}>Global-Proof</Typography>
            <Typography variant="caption" noWrap sx={{ opacity: 0.8, display: { xs: 'none', sm: 'block' }, lineHeight: 1.4 }}>{c.app.tagline}</Typography>
          </Box>
        </Box>
        <Box sx={{ flex: 1 }} />

        <IconButton color="inherit" onClick={(e) => setAnchor(e.currentTarget)} aria-label={c.app.menu}
          data-testid={user ? 'account-menu' : 'menu'}
          sx={{ width: 'auto', height: 44, px: 0.6, gap: 0.8, borderRadius: 99, bgcolor: 'rgba(255,255,255,.1)', '&:hover': { bgcolor: 'rgba(255,255,255,.18)' } }}>
          <MenuIcon sx={{ mx: 0.4 }} />
          {user && <Avatar sx={{ width: 32, height: 32, bgcolor: BRAND.lime, color: BRAND.ink, fontWeight: 800, fontSize: 15 }}>{initial}</Avatar>}
        </IconButton>

        <Menu anchorEl={anchor} open={!!anchor} onClose={close}
          slotProps={{
            paper: {
              sx: {
                width: 300, maxWidth: 'calc(100vw - 24px)', mt: 1.25, p: 1, borderRadius: '28px',
                border: '1px solid', borderColor: mode === 'dark' ? 'rgba(255,255,255,.14)' : '#B8A3CF',
                bgcolor: mode === 'dark' ? '#2A1838' : '#FBF8FD', backgroundImage: 'none',
                boxShadow: '0 18px 48px -20px rgba(29,15,41,.55)',
                '& .MuiMenuItem-root': {
                  borderRadius: 99, minHeight: 50, px: 1.5, my: 0.25, fontWeight: 600,
                  '&:hover': { bgcolor: mode === 'dark' ? 'rgba(255,255,255,.07)' : 'rgba(74,32,104,.07)' },
                  '&.Mui-selected, &.Mui-selected:hover': { bgcolor: BRAND.lime, color: BRAND.ink },
                },
                '& .MuiListItemIcon-root': { minWidth: 40, color: mode === 'dark' ? '#D9C6EA' : BRAND.violet },
                '& .MuiDivider-root': { my: 0.75, mx: 1.5 },
              },
            },
          }}
          anchorOrigin={{ vertical: 'bottom', horizontal: side }} transformOrigin={{ vertical: 'top', horizontal: side }}>
          {user && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, mb: 0.5, borderRadius: '20px', bgcolor: mode === 'dark' ? 'rgba(255,255,255,.06)' : '#EFE8F5' }}>
              <Avatar sx={{ width: 44, height: 44, bgcolor: BRAND.lime, color: BRAND.ink, fontWeight: 800 }}>{initial}</Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 800 }} noWrap>{user.name || user.email}</Typography>
                <Typography variant="caption" color="text.secondary" dir="ltr" noWrap component="div" sx={{ textAlign: 'start' }}>{user.email}</Typography>
              </Box>
            </Box>
          )}
          {/* on phones these four are in the bottom bar */}
          {user && !phone && <MenuItem onClick={() => nav('/write')} sx={{ py: 1.3 }}><ListItemIcon><WriteIcon /></ListItemIcon>{c.app.writeMenu}</MenuItem>}
          {user && !phone && <MenuItem onClick={() => nav('/history')} sx={{ py: 1.3 }}><ListItemIcon><HistoryIcon /></ListItemIcon>{c.acct.history}</MenuItem>}
          {user && !phone && <MenuItem onClick={() => nav('/stats')} sx={{ py: 1.3 }}><ListItemIcon><StatsIcon /></ListItemIcon>{c.app.myStats}</MenuItem>}
          {user && !phone && <MenuItem onClick={() => nav('/account')} sx={{ py: 1.3 }}><ListItemIcon><PersonIcon /></ListItemIcon>{c.acct.account}</MenuItem>}
          {user?.role === 'admin' && !NATIVE && <MenuItem component="a" href={DASHBOARD_URL} target="_blank" rel="noopener" onClick={() => setAnchor(null)} sx={{ py: 1.3 }}><ListItemIcon><AdminIcon /></ListItemIcon>{c.app.admin}</MenuItem>}
          <MenuItem selected={path === '/standards'} onClick={() => nav('/standards')} sx={{ py: 1.3 }}><ListItemIcon><StandardsIcon /></ListItemIcon>{c.std.menu}</MenuItem>
          <MenuItem selected={path === '/support'} onClick={() => nav('/support')} sx={{ py: 1.3 }}><ListItemIcon><HelpIcon /></ListItemIcon>{c.acct.support}</MenuItem>
          <Divider />

          {/* language: a drop-down list that opens inside the menu */}
          <MenuItem onClick={() => setLangOpen((v) => !v)} sx={{ py: 1.2, flexWrap: 'wrap', rowGap: 0.5, whiteSpace: 'normal' }} data-testid="lang-menu">
            <ListItemIcon><TranslateIcon /></ListItemIcon>
            <Typography sx={{ flex: '1 1 auto', minWidth: 0, whiteSpace: 'normal' }}>{c.app.interfaceLanguage}</Typography>
            <Flag lang={lang} />
            <Typography sx={{ fontWeight: 700, color: 'text.secondary', mx: 1 }}>{LANGS[lang].meta.name}</Typography>
            <ExpandMoreIcon fontSize="small" sx={{ color: 'text.secondary', transition: 'transform .2s', transform: langOpen ? 'rotate(180deg)' : 'none' }} />
          </MenuItem>
          <Collapse in={langOpen} unmountOnExit>
            {(Object.keys(LANGS) as Lang[]).map((l) => (
              <MenuItem key={l} selected={l === lang} lang={l} data-testid={`lang-${l}`}
                onClick={() => { setLang(l); setLangOpen(false); }} sx={{ py: 1, paddingInlineStart: '56px', fontWeight: l === lang ? 700 : 500 }}>
                <Flag lang={l} />
                <Typography sx={{ flex: 1, fontWeight: 'inherit', mx: 1.2 }}>{LANGS[l].meta.name}</Typography>
                {l === lang && <CheckIcon fontSize="small" color="primary" />}
              </MenuItem>
            ))}
          </Collapse>

          <MenuItem onClick={toggle} sx={{ py: 1 }}>
            <ListItemIcon><DarkModeIcon /></ListItemIcon>
            <Typography sx={{ flex: 1 }}>{c.app.theme}</Typography>
            <Switch edge="end" checked={mode === 'dark'} size="small" />
          </MenuItem>
          <Divider />
          {user ? (
            <MenuItem onClick={() => { close(); api.logout(); go('/'); }} sx={{ py: 1.3, color: 'error.main' }}>
              <ListItemIcon><LogoutIcon color="error" /></ListItemIcon>{c.acct.signOut}
            </MenuItem>
          ) : (
            <MenuItem onClick={() => nav('/signin')} sx={{ py: 1.3 }}><ListItemIcon><LoginIcon /></ListItemIcon>{c.acct.signIn}</MenuItem>
          )}
        </Menu>
      </Toolbar>
      {/* opened by the administration as this user */}
      {user && isImpersonated() && (
        <Box sx={{ bgcolor: 'secondary.main', color: '#311B42', px: 2, py: 0.75, display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }} data-testid="impersonation">
          <Typography sx={{ fontSize: FS.small, fontWeight: 700, flex: 1 }}>{f(c.acct.impersonating, { name: user.name || user.email })}</Typography>
          <Box component="button" onClick={() => { api.logout(); go('/'); }}
            sx={{ border: '1.5px solid #311B42', bgcolor: 'transparent', color: 'inherit', borderRadius: 999, px: 1.5, py: 0.25, font: 'inherit', fontSize: FS.small, fontWeight: 800, cursor: 'pointer' }}>
            {c.acct.impersonateEnd}
          </Box>
        </Box>
      )}
    </AppBar>
  );
}

/** Small flag next to a language name. */
function Flag({ lang }: { lang: Lang }) {
  return <Box component="img" src={`${import.meta.env.BASE_URL}flags/${lang}.svg`} alt="" sx={{ width: 22, height: 15, borderRadius: '3px', objectFit: 'cover', boxShadow: '0 0 0 1px rgba(0,0,0,.12)', flexShrink: 0 }} />;
}
