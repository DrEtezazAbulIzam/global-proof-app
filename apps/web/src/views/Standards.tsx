import { Box, Card, CardContent, Container, Divider, Stack, Typography, alpha } from '@mui/material';
import GavelIcon from '@mui/icons-material/VerifiedOutlined';
import type { Level, Severity } from '@tadqeeq/core';
import PageHeader from '../components/PageHeader';
import { LevelExplain } from '../components/LevelInfo';
import { SEV_COLOR } from '../components/Stats';
import { useI18n } from '../i18n';
import { useScoring } from '../scoring';

/** The standards behind the levels, the severity scale and the quality score, in plain words. */
export default function Standards() {
  const { c, f } = useI18n();
  const { scoring } = useScoring();
  return (
    <Container maxWidth="sm" sx={{ py: 4 }} className="tq-page">
      <PageHeader icon={<GavelIcon />} title={c.std.title} />
      <Stack spacing={2}>
        {([1, 2, 3, 4] as Level[]).map((l) => (
          <Card key={l} data-testid={`std-level-${l}`}>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>{l}. {c.level[l].name}</Typography>
              <LevelExplain level={l} />
            </CardContent>
          </Card>
        ))}
        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ mb: 1 }}>{c.std.severityTitle}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{c.std.severityBasis}</Typography>
            {(['critical', 'major', 'minor', 'neutral'] as Severity[]).map((s, i) => (
              <Box key={s}>
                {i > 0 && <Divider />}
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 1.2 }}>
                  <Box sx={{ width: 12, height: 12, borderRadius: 1, bgcolor: SEV_COLOR[s], flexShrink: 0 }} />
                  <Typography sx={{ fontWeight: 800, minWidth: 70 }}>{c.severity[s].name}</Typography>
                  <Typography color="text.secondary">{c.severity[s].desc}</Typography>
                </Stack>
              </Box>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ mb: 1 }}>{c.std.scoreTitle}</Typography>
            <Typography>{f(c.std.score, { ...scoring.weights, per: scoring.per, pass: scoring.passScore })}</Typography>
            <Typography variant="h6" sx={{ mt: 3, mb: 1 }}>{c.std.sampleTitle}</Typography>
            <Typography>{c.std.sample}</Typography>
          </CardContent>
        </Card>
        <Typography variant="body2" color="text.secondary" sx={{ px: 1, p: 1.5, borderRadius: '12px', bgcolor: (t) => alpha(t.palette.primary.main, 0.05) }}>
          {c.std.note}
        </Typography>
      </Stack>
    </Container>
  );
}
