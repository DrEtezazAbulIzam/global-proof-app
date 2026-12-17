import { Box, Card, CardContent, Container, Divider, Stack, Typography, alpha } from '@mui/material';
import GavelIcon from '@mui/icons-material/VerifiedOutlined';
import type { Category, Level, Severity } from '@global-proof/core';
import PageHeader from '../components/PageHeader';
import { LevelExplain } from '../components/LevelInfo';
import { SEV_COLOR } from '../components/Stats';
import { useI18n } from '../i18n';
import { useScoring } from '../scoring';
import { typeColor } from '../theme';

/** Examples from the Global-Proof specification ('' = described in words). */
const TYPE_EXAMPLES: [Category, string][] = [
  ['spelling', "recieve → receive · your / you're · its / it's · their / there / they're"],
  ['agreement', 'the students was → were'],
  ['tense', 'yesterday they finish → finished'],
  ['articles', 'I saw a elephant → an elephant · She is Ø doctor → a doctor'],
  ['prepositions', 'interested on → interested in'],
  ['number', 'two book → two books'],
  ['punctuation', ''],
  ['capitalization', ''],
  ['pronouns', 'Me and him went → He and I went'],
  ['missing-repeated', 'He going home → He is going home · the the book'],
  ['spacing', ''],
  ['consistency', ''],
];
const SEV_EXAMPLES: Record<Severity, string> = {
  critical: 'can → cannot', major: 'the students was', minor: 'recieve → receive · i → I', neutral: 'color / colour',
};

/** The standards behind the levels, the severity scale and the quality score, in plain words. */
export default function Standards() {
  const { c, f } = useI18n();
  const { scoring } = useScoring();
  return (
    <Container maxWidth="sm" sx={{ py: 4 }} className="tq-page">
      <PageHeader icon={<GavelIcon />} title={c.std.title} />
      <Stack spacing={2}>
        {([1, 2, 3] as Level[]).map((l) => (
          <Card key={l} data-testid={`std-level-${l}`}>
            <CardContent>
              <Typography sx={{ fontWeight: 800, fontSize: 13, color: 'primary.main' }}>{f(c.app.levelN, { n: l })}</Typography>
              <Typography variant="h6" sx={{ mb: 2 }}>{c.level[l].name}</Typography>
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
                  <Box sx={{ minWidth: 0 }}>
                    <Typography color="text.secondary">{c.severity[s].desc}</Typography>
                    <Typography variant="body2" sx={{ opacity: 0.85 }}><bdi dir="ltr">{SEV_EXAMPLES[s]}</bdi></Typography>
                  </Box>
                </Stack>
              </Box>
            ))}
          </CardContent>
        </Card>
        <Card data-testid="types-card">
          <CardContent>
            <Typography variant="h6" sx={{ mb: 0.5 }}>{c.std.typesTitle}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{c.std.typesBasis}</Typography>
            {TYPE_EXAMPLES.map(([k, ex], i) => (
              <Box key={k}>
                {i > 0 && <Divider />}
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'baseline', py: 1.1 }}>
                  <Typography sx={{ fontWeight: 800, color: typeColor(k), minWidth: 22 }}>{i + 1}</Typography>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700 }}>{c.cat[k]}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {ex ? <bdi dir="ltr">{ex}</bdi> : (c.std.catNote as Record<string, string>)[k]}
                    </Typography>
                  </Box>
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
