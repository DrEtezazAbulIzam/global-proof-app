import { useState } from 'react';
import { AppBar, Box, Button, IconButton, Menu, MenuItem, Toolbar, Tooltip, Typography } from '@mui/material';
import TranslateIcon from '@mui/icons-material/Translate';
import DarkModeIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeIcon from '@mui/icons-material/LightModeOutlined';
import AccountCircleIcon from '@mui/icons-material/AccountCircleOutlined';
import HelpIcon from '@mui/icons-material/SupportAgentOutlined';
import { api } from '../api';
import { go } from '../route';
import { useUser } from '../useUser';
import { LANGS, type Lang } from '@tadqeeq/i18n';
import { useI18n } from '../i18n';
import { useColorMode, BRAND } from '../theme';

export function Logo({ size = 34 }: { size?: number }) {
  return <Box component="img" src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" sx={{ width: size, height: size, borderRadius: 1.5 }} />;
}

export default function TopBar({ onHome }: { onHome?: () => void }) {
  const { lang, setLang, c } = useI18n();
  const { mode, toggle } = useColorMode();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [acct, setAcct] = useState<HTMLElement | null>(null);
  const user = useUser();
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
      <Toolbar sx={{ gap: { xs: 0.25, sm: 1 }, minHeight: { xs: 60, sm: 68 }, px: { xs: 1.5, sm: 3 } }}>
        <Box onClick={onHome} sx={{ display: 'flex', alignItems: 'center', gap: 1.2, cursor: onHome ? 'pointer' : 'default' }}>
          <Box sx={{ p: 0.4, borderRadius: 2, bgcolor: 'rgba(255,255,255,.12)', display: 'flex' }}><Logo size={32} /></Box>
          <Box>
            <Typography variant="h6" sx={{ lineHeight: 1.1, fontWeight: 800, fontSize: { xs: '1.05rem', sm: '1.25rem' } }}>Tadqeeq</Typography>
            <Typography variant="caption" sx={{ opacity: 0.85, display: { xs: 'none', sm: 'block' } }}>{c.app.tagline}</Typography>
          </Box>
        </Box>
        <Box sx={{ flex: 1 }} />
        <Tooltip title={c.acct.support}>
          <IconButton color="inherit" onClick={() => go('/support')} aria-label={c.acct.support}><HelpIcon /></IconButton>
        </Tooltip>
        <Tooltip title={mode === 'dark' ? c.app.light : c.app.dark}>
          <IconButton color="inherit" onClick={toggle} aria-label={mode === 'dark' ? c.app.light : c.app.dark}>
            {mode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}
          </IconButton>
        </Tooltip>
        <Button color="inherit" startIcon={<TranslateIcon />} onClick={(e) => setAnchor(e.currentTarget)}
          aria-label={c.app.interfaceLanguage}
          sx={{ borderRadius: 999, minWidth: 0, px: { xs: 1, sm: 2 }, '& .MuiButton-startIcon': { mx: { xs: 0, sm: undefined } } }}>
          <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{LANGS[lang].meta.name}</Box>
        </Button>
        <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
          {(Object.keys(LANGS) as Lang[]).map((l) => (
            <MenuItem key={l} selected={l === lang} onClick={() => { setLang(l); setAnchor(null); }}
              dir={LANGS[l].meta.dir === 'rtl' ? 'rtl' : 'ltr'}>
              {LANGS[l].meta.name}
            </MenuItem>
          ))}
        </Menu>
        {user ? (
          <>
            <IconButton color="inherit" onClick={(e) => setAcct(e.currentTarget)} aria-label={c.acct.account} data-testid="account-menu">
              <AccountCircleIcon />
            </IconButton>
            <Menu anchorEl={acct} open={!!acct} onClose={() => setAcct(null)}>
              <MenuItem disabled sx={{ opacity: '1 !important', fontWeight: 700 }}>{user.name || user.email}</MenuItem>
              <MenuItem onClick={() => { setAcct(null); go('/history'); }}>{c.acct.history}</MenuItem>
              <MenuItem onClick={() => { setAcct(null); go('/account'); }}>{c.acct.account}</MenuItem>
              <MenuItem onClick={() => { setAcct(null); go('/support'); }}>{c.acct.support}</MenuItem>
              <MenuItem onClick={() => { setAcct(null); api.logout(); go('/'); }}>{c.acct.signOut}</MenuItem>
            </Menu>
          </>
        ) : (
          <>
            <IconButton color="inherit" onClick={() => go('/signin')} aria-label={c.acct.signIn} sx={{ display: { xs: 'inline-flex', sm: 'none' } }}>
              <AccountCircleIcon />
            </IconButton>
            <Button variant="contained" color="secondary" onClick={() => go('/signin')} data-testid="signin"
              sx={{ display: { xs: 'none', sm: 'inline-flex' }, ml: 1 }}>{c.acct.signIn}</Button>
          </>
        )}
      </Toolbar>
    </AppBar>
  );
}
