import { Box, ButtonBase, CircularProgress, Typography } from '@mui/material';
import ArrowIcon from '@mui/icons-material/ChevronLeftRounded';
import { useI18n } from '../i18n';
import { BOTTOM_NAV_HEIGHT } from './BottomNav';
import { BRAND, FS } from '../theme';

/**
 * While a file is being checked (or levels 3-4 run on the server) and the person is on another page,
 * a small bar above the bottom navigation shows the progress; tapping it returns to the check.
 */
export default function BackgroundCheck({ label, sub, pct, aboveNav, onOpen }: { label: string; sub?: string; pct: number | null; aboveNav: boolean; onOpen: () => void }) {
  const { dir } = useI18n();
  return (
    <ButtonBase onClick={onOpen} data-testid="background-check" className="screen-only" sx={{
      position: 'fixed', zIndex: 1150, insetInline: 12, mx: 'auto', maxWidth: 480, borderRadius: 99,
      bottom: aboveNav ? `calc(${BOTTOM_NAV_HEIGHT + 10}px + env(safe-area-inset-bottom, 0px))` : 16,
      bgcolor: BRAND.violet, color: '#fff', px: 1, py: 0.9, gap: 1.25, justifyContent: 'flex-start',
      boxShadow: '0 10px 28px -10px rgba(29,15,41,.7)', border: `1.5px solid ${BRAND.lime}`,
    }}>
      <Box sx={{ position: 'relative', display: 'grid', placeItems: 'center' }}>
        <CircularProgress size={40} thickness={4.5} variant={pct ? 'determinate' : 'indeterminate'} value={pct ?? 0} sx={{ color: BRAND.lime }} />
        {pct ? <Typography sx={{ position: 'absolute', fontSize: 10, fontWeight: 800 }}>{pct}%</Typography> : null}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'start' }}>
        <Typography noWrap sx={{ fontWeight: 700, fontSize: FS.text }}>{label}</Typography>
        {sub && <Typography noWrap sx={{ fontSize: FS.tiny, color: BRAND.lime, fontWeight: 700 }}>{sub}</Typography>}
      </Box>
      <ArrowIcon sx={{ transform: dir === 'rtl' ? 'none' : 'rotate(180deg)', opacity: 0.85 }} />
    </ButtonBase>
  );
}
