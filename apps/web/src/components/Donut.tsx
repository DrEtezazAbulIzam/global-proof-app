import { FS } from '../theme';
import { Box, Stack, Typography } from '@mui/material';

export interface Slice { label: string; n: number; color: string }

/**
 * A pie (donut) chart with its legend: one colour per part, each number in its colour on its own line.
 * Plain SVG: also prints and exports as is.
 */
export default function Donut({ rows, center, size = 150, legend = true }: {
  rows: Slice[]; center?: { value: string | number; label?: string }; size?: number; legend?: boolean;
}) {
  const total = rows.reduce((a, r) => a + r.n, 0);
  const R = 15.915; // circumference 100
  let offset = 25; // start at the top
  const shown = rows.filter((r) => r.n > 0);
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2.5} sx={{ alignItems: 'center' }}>
      <Box sx={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
        <svg viewBox="0 0 42 42" width={size} height={size} style={{ display: 'block', printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
          <circle cx="21" cy="21" r={R} fill="none" stroke="#EFE8F5" strokeWidth="6" />
          {total > 0 && shown.map((r) => {
            const pct = (r.n / total) * 100;
            const el = (
              <circle key={r.label} cx="21" cy="21" r={R} fill="none" stroke={r.color} strokeWidth="6"
                strokeDasharray={`${Math.max(0, pct - (shown.length > 1 ? 0.6 : 0))} ${100 - pct + (shown.length > 1 ? 0.6 : 0)}`}
                strokeDashoffset={offset} />
            );
            offset -= pct;
            return el;
          })}
        </svg>
        {center && (
          <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', pointerEvents: 'none' }}>
            <Box>
              <Typography sx={{ fontSize: size / 6, fontWeight: 800, lineHeight: 1 }}>{center.value}</Typography>
              {center.label && <Typography sx={{ fontSize: FS.tiny, color: 'text.secondary', fontWeight: 700, mt: 0.3 }}>{center.label}</Typography>}
            </Box>
          </Box>
        )}
      </Box>
      {legend && (
        <Stack spacing={0.9} sx={{ flex: 1, width: '100%', minWidth: 0 }}>
          {rows.map((r) => (
            <Stack key={r.label} direction="row" spacing={1.2} sx={{ alignItems: 'center' }}>
              <Box sx={{ width: 12, height: 12, borderRadius: '4px', bgcolor: r.color, flexShrink: 0, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }} />
              <Typography sx={{ fontSize: FS.text, flex: 1, minWidth: 0 }}>{r.label}</Typography>
              <Typography sx={{ fontSize: FS.body, fontWeight: 800, color: r.color }}>{r.n}</Typography>
              {total > 0 && <Typography sx={{ fontSize: FS.tiny, color: 'text.secondary', fontWeight: 700, minWidth: 42, textAlign: 'end' }}>{Math.round((r.n / total) * 100)}%</Typography>}
            </Stack>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
