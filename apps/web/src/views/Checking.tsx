import { Box, Card, CardContent, Container, LinearProgress, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircleRounded';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import { useI18n } from '../i18n';
import type { RunProgress } from '../engine';

const ORDER = ['extract', 'harper', 'gector', 'rules', 'done'] as const;

export default function Checking({ progress }: { progress: RunProgress }) {
  const { c } = useI18n();
  const cur = ORDER.indexOf(progress.stage);
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const dl = progress.download;
  return (
    <Container maxWidth="sm" sx={{ py: { xs: 4, md: 8 } }}>
      <Card className="tq-accent">
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h5" gutterBottom>{c.app.checking}</Typography>
          {dl && dl.got < dl.total && (
            <Box sx={{ my: 2 }}>
              <Typography variant="body2" color="text.secondary">{c.app.loadingModel}</Typography>
              <LinearProgress variant="determinate" value={dl.total ? (dl.got / dl.total) * 100 : 0} sx={{ mt: 1, height: 8, borderRadius: 4 }} />
              <Typography variant="caption" color="text.secondary" dir="ltr">
                {(dl.got / 1e6).toFixed(0)} / {(dl.total / 1e6).toFixed(0)} MB
              </Typography>
            </Box>
          )}
          <Stack spacing={1.5} sx={{ mt: 2 }}>
            {ORDER.slice(0, 4).map((s, i) => (
              <Stack sx={{ alignItems: "center" }} key={s} direction="row" spacing={1.5}>
                {i < cur ? <CheckCircleIcon color="primary" /> : <RadioButtonUncheckedIcon color={i === cur ? 'primary' : 'disabled'} />}
                <Typography sx={{ flex: 1, fontWeight: i === cur ? 700 : 400 }} color={i > cur ? 'text.secondary' : 'text.primary'}>
                  {c.app.stage[s]}
                </Typography>
                {i === cur && s === 'gector' && <Typography variant="body2" color="text.secondary">{pct}%</Typography>}
              </Stack>
            ))}
          </Stack>
          <LinearProgress sx={{ mt: 3, height: 6, borderRadius: 3 }}
            variant={progress.stage === 'gector' ? 'determinate' : 'indeterminate'} value={pct} />
        </CardContent>
      </Card>
    </Container>
  );
}
