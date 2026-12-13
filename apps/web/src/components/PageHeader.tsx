import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { BRAND } from '../theme';

/** Page title with a coloured icon badge — same look on every inner page. */
export default function PageHeader({ icon, title, subtitle, center }: { icon: ReactNode; title: string; subtitle?: string; center?: boolean }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: { xs: 2.5, sm: 3 }, flexDirection: center ? 'column' : 'row', textAlign: center ? 'center' : 'start' }}>
      <Box sx={{
        width: center ? 64 : 48, height: center ? 64 : 48, borderRadius: center ? 4 : 3, flexShrink: 0,
        display: 'grid', placeItems: 'center', color: BRAND.ink,
        background: `linear-gradient(135deg, ${BRAND.lime}, #F4FAB0)`,
        boxShadow: `0 10px 24px -12px ${BRAND.violetMid}`, border: `2px solid #fff`,
        '& svg': { fontSize: center ? 34 : 26 },
      }}>{icon}</Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h5" sx={{ fontWeight: 800, fontSize: { xs: '1.35rem', sm: '1.6rem' } }}>{title}</Typography>
        {subtitle && <Typography variant="body2" color="text.secondary">{subtitle}</Typography>}
      </Box>
    </Box>
  );
}
