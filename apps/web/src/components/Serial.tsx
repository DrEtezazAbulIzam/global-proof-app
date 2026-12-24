import { Box } from '@mui/material';

/** The row number of a card in a list (1, 2, 3…), the same in the app and the dashboard. */
export default function Serial({ n }: { n: number }) {
  return (
    <Box data-testid="serial" sx={{ minWidth: 28, height: 28, px: 0.75, borderRadius: '14px', display: 'grid', placeItems: 'center',
      bgcolor: 'primary.main', color: '#fff', fontWeight: 800, fontSize: 13.5, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
      {n}
    </Box>
  );
}
