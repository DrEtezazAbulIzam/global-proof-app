import type { ReactElement } from 'react';
import { Box, ButtonBase, Typography, alpha, useMediaQuery, useTheme } from '@mui/material';
import HomeIcon from '@mui/icons-material/HomeRounded';
import HomeOutline from '@mui/icons-material/HomeOutlined';
import WriteIcon from '@mui/icons-material/EditNoteRounded';
import WriteOutline from '@mui/icons-material/EditNoteOutlined';
import HistoryIcon from '@mui/icons-material/HistoryEduRounded';
import HistoryOutline from '@mui/icons-material/HistoryEduOutlined';
import StatsIcon from '@mui/icons-material/InsightsRounded';
import StatsOutline from '@mui/icons-material/InsightsOutlined';
import PersonIcon from '@mui/icons-material/AccountCircleRounded';
import PersonOutline from '@mui/icons-material/AccountCircleOutlined';
import { go } from '../route';
import { useI18n } from '../i18n';

const ITEMS: { path: string; on: ReactElement; off: ReactElement; key: 'home' | 'write' | 'history' | 'stats' | 'account' }[] = [
  { path: '/', on: <HomeIcon />, off: <HomeOutline />, key: 'home' },
  { path: '/write', on: <WriteIcon />, off: <WriteOutline />, key: 'write' },
  { path: '/history', on: <HistoryIcon />, off: <HistoryOutline />, key: 'history' },
  { path: '/stats', on: <StatsIcon />, off: <StatsOutline />, key: 'stats' },
  { path: '/account', on: <PersonIcon />, off: <PersonOutline />, key: 'account' },
];

/** Phones: Material 3 navigation bar, rounded, sitting on the screen edge. Returns its height for page padding. */
export const BOTTOM_NAV_HEIGHT = 84;
export function useBottomNav() { return useMediaQuery(useTheme().breakpoints.down('sm')); }

export default function BottomNav({ path }: { path: string }) {
  const { c } = useI18n();
  return (
    <Box component="nav" className="screen-only" data-testid="bottom-nav" sx={{ position: 'fixed', insetInline: 0, bottom: 0, zIndex: 1100, display: 'flex',
      minHeight: `calc(${BOTTOM_NAV_HEIGHT}px + env(safe-area-inset-bottom, 0px))`, pb: 'env(safe-area-inset-bottom, 0px)',
      bgcolor: (t) => (t.palette.mode === 'dark' ? '#26152F' : '#FFFFFF'),
      borderTopLeftRadius: 26, borderTopRightRadius: 26,
      border: '1.5px solid', borderBottom: 0, borderColor: (t) => (t.palette.mode === 'dark' ? 'rgba(255,255,255,.18)' : '#B8A3CF'),
      boxShadow: '0 -10px 28px -14px rgba(49,27,66,.45)' }}>
      {ITEMS.map((it) => {
        const on = it.path === '/' ? path === '/' : path.startsWith(it.path);
        return (
          <ButtonBase key={it.key} onClick={() => go(it.path)} data-testid={`nav-${it.key}`} aria-current={on ? 'page' : undefined}
            sx={{ flex: 1, minWidth: 0, flexDirection: 'column', gap: '4px', pt: '12px', pb: '16px', color: on ? 'text.primary' : 'text.secondary',
              '&:active .pill': { bgcolor: on ? 'secondary.main' : (t) => alpha(t.palette.text.primary, 0.08) } }}>
            <Box className="pill" sx={{ width: 64, height: 32, borderRadius: '16px', display: 'grid', placeItems: 'center', transition: 'background-color .25s',
              bgcolor: on ? 'secondary.main' : 'transparent', color: on ? '#311B42' : 'inherit', '& svg': { fontSize: 26 } }}>
              {on ? it.on : it.off}
            </Box>
            <Typography component="span" sx={{ fontSize: { xs: '0.737rem', sm: '0.875rem' }, lineHeight: 1.3, fontWeight: on ? 800 : 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', px: 0.5 }}>
              {c.app.nav[it.key]}
            </Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
