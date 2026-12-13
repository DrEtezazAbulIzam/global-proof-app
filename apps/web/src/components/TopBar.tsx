import { useState } from 'react';
import {
  AppBar, Avatar, Box, Divider, IconButton, ListItemIcon, Menu, MenuItem, Stack, Switch, Toolbar, Typography,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/MenuRounded';
import DarkModeIcon from '@mui/icons-material/DarkModeOutlined';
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
import { api } from '../api';
import { go } from '../route';
import { useUser } from '../useUser';
import { useI18n } from '../i18n';
import { useColorMode, BRAND } from '../theme';

/** The admin dashboard is a separate site (global-proof-dashboard); not offered inside the phone apps. */
const DASHBOARD_URL = (import.meta.env.VITE_DASHBOARD_URL as string | undefined) ?? 'https://admin.global-proof.elcdt.com/';
const NATIVE = import.meta.env.BASE_URL === './';

export function Logo({ size = 34 }: { size?: number }) {
  return <Box component="img" src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" sx={{ width: size, height: size, borderRadius: 1.5 }} />;
}

/** Same bar on phone and desktop: logo + one menu (account, language, theme, support). */
export default function TopBar({ onHome }: { onHome?: () => void }) {
  const { lang, setLang, c, dir } = useI18n();
  const side = dir === 'rtl' ? 'left' : 'right';
  const { mode, toggle } = useColorMode();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const user = useUser();
  const close = () => setAnchor(null);
  const nav = (p: string) => { close(); go(p); };
  const initial = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase();

  return (
    <AppBar position="sticky" elevation={0} className="no-print"
      sx={{
        color: '#fff',
        backgroundImage: mode === 'dark'
          ? 'linear-gradient(120deg, #2A1838, #1D0F29)'
          : `linear-gradient(120deg, ${BRAND.violetDeep}, ${BRAND.violet} 45%, ${BRAND.violetMid})`,
        borderBottom: `3px solid ${BRAND.lime}`,
        boxShadow: '0 10px 30px -18px rgba(29,15,41,.8)',
      }}>
      <Toolbar sx={{ gap: 1, minHeight: { xs: 60, sm: 68 }, px: { xs: 2, sm: 3 } }}>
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
          slotProps={{ paper: { sx: { width: 290, maxWidth: 'calc(100vw - 24px)', mt: 1, py: 0.5 } } }}
          anchorOrigin={{ vertical: 'bottom', horizontal: side }} transformOrigin={{ vertical: 'top', horizontal: side }}>
          {user && (
            <Box sx={{ px: 2, pt: 1, pb: 1.5 }}>
              <Typography sx={{ fontWeight: 800 }} noWrap>{user.name || user.email}</Typography>
              <Typography variant="caption" color="text.secondary" dir="ltr" noWrap component="div" sx={{ textAlign: 'start' }}>{user.email}</Typography>
            </Box>
          )}
          {user && <Divider />}
          {user && <MenuItem onClick={() => nav('/write')} sx={{ py: 1.3 }}><ListItemIcon><WriteIcon /></ListItemIcon>{c.app.writeMenu}</MenuItem>}
          {user && <MenuItem onClick={() => nav('/history')} sx={{ py: 1.3 }}><ListItemIcon><HistoryIcon /></ListItemIcon>{c.acct.history}</MenuItem>}
          {user && <MenuItem onClick={() => nav('/stats')} sx={{ py: 1.3 }}><ListItemIcon><StatsIcon /></ListItemIcon>{c.app.myStats}</MenuItem>}
          {user && <MenuItem onClick={() => nav('/account')} sx={{ py: 1.3 }}><ListItemIcon><PersonIcon /></ListItemIcon>{c.acct.account}</MenuItem>}
          {user?.role === 'admin' && !NATIVE && <MenuItem component="a" href={DASHBOARD_URL} target="_blank" rel="noopener" onClick={() => setAnchor(null)} sx={{ py: 1.3 }}><ListItemIcon><AdminIcon /></ListItemIcon>{c.app.admin}</MenuItem>}
          <MenuItem onClick={() => nav('/standards')} sx={{ py: 1.3 }}><ListItemIcon><StandardsIcon /></ListItemIcon>{c.std.menu}</MenuItem>
          <MenuItem onClick={() => nav('/support')} sx={{ py: 1.3 }}><ListItemIcon><HelpIcon /></ListItemIcon>{c.acct.support}</MenuItem>
          <Divider />

          {/* language: three choices in one row */}
          <Box sx={{ px: 2, py: 1.2 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1, color: 'text.secondary' }}>
              <TranslateIcon fontSize="small" /><Typography variant="body2">{c.app.interfaceLanguage}</Typography>
            </Stack>
            <Stack direction="row" spacing={0.8}>
              {(Object.keys(LANGS) as Lang[]).map((l) => (
                <Box key={l} component="button" onClick={() => setLang(l)} dir={LANGS[l].meta.dir}
                  sx={{
                    flex: 1, py: 0.9, borderRadius: 99, cursor: 'pointer', font: 'inherit', fontWeight: 700, fontSize: 14,
                    border: 1, borderColor: l === lang ? 'primary.main' : 'divider',
                    bgcolor: l === lang ? 'primary.main' : 'transparent', color: l === lang ? 'primary.contrastText' : 'text.primary',
                  }}>
                  {LANGS[l].meta.name}
                </Box>
              ))}
            </Stack>
          </Box>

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
    </AppBar>
  );
}
