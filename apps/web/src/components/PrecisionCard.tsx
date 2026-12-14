import { Box, Card, CardContent, Stack, Typography, alpha } from '@mui/material';
import Donut from './Donut';
import { useI18n } from '../i18n';

/** How often each error type was confirmed or marked "not an error" by reviewers: the app's accuracy from real use. */
export default function PrecisionCard({ feedback }: { feedback: Record<string, { found: number; dismissed: number }> }) {
  const { c, f } = useI18n();
  const rows = Object.entries(feedback).filter(([, v]) => v.found > 0)
    .map(([k, v]) => ({ k, ...v, rate: v.dismissed / v.found })).sort((a, b) => b.rate - a.rate || b.found - a.found);
  if (!rows.length) return null;
  const found = rows.reduce((a, r) => a + r.found, 0), dismissed = rows.reduce((a, r) => a + r.dismissed, 0);
  const col = (rate: number) => (rate >= 0.3 ? '#E5484D' : rate >= 0.1 ? '#D9730D' : '#0E8A7E');
  return (
    <Card data-testid="precision"><CardContent>
      <Typography sx={{ fontWeight: 800, mb: 0.5 }}>{c.app.precisionTitle}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2, lineHeight: 1.7 }}>{c.app.precisionHint}</Typography>
      <Donut center={{ value: `${Math.round(((found - dismissed) / found) * 100)}%`, label: c.app.precisionCorrect }} rows={[
        { label: c.app.precisionConfirmed, n: found - dismissed, color: '#0E8A7E' },
        { label: c.app.notError, n: dismissed, color: '#E5484D' },
      ]} />
      <Stack spacing={1} sx={{ mt: 2.5 }}>
        {rows.map((r) => (
          <Box key={r.k} sx={{ px: 1.5, py: 1, borderRadius: '14px', border: `1.5px solid ${alpha(col(r.rate), 0.45)}`, bgcolor: alpha(col(r.rate), 0.07) }}>
            <Typography sx={{ fontWeight: 700 }}>{(c.cat as Record<string, string>)[r.k] ?? r.k}</Typography>
            <Typography variant="body2">{c.app.errorsFoundLabel}: <b>{r.found}</b></Typography>
            <Typography variant="body2">{c.app.notError}: <Box component="span" sx={{ fontWeight: 800, color: col(r.rate) }}>{r.dismissed}</Box>
              {' '}<Box component="span" sx={{ opacity: 0.7 }}>({f(c.app.precisionRate, { p: Math.round(r.rate * 100) })})</Box></Typography>
          </Box>
        ))}
      </Stack>
    </CardContent></Card>
  );
}
