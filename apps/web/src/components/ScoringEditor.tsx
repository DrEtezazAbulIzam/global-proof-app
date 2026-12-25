import Serial from './Serial';
import { FS } from '../theme';
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, Collapse, MenuItem, Stack, TextField, Typography } from '@mui/material';
import HistoryIcon from '@mui/icons-material/HistoryRounded';
import type { Scoring, Severity } from '@global-proof/core';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useScoring } from '../scoring';

const SEVS: Severity[] = ['critical', 'major', 'minor', 'neutral'];

/** One-line summary: weights, formula and pass score. */
export function ScoringSummary({ scoring }: { scoring: Scoring }) {
  const { c, f } = useI18n();
  return (
    <Box sx={{ fontSize: FS.small }}>
      <Typography sx={{ fontSize: 'inherit' }}>{f(c.app.weightsShort, scoring.weights)}</Typography>
      <Typography sx={{ fontSize: 'inherit', color: 'text.secondary' }}>
        {f(c.app.formula, { per: scoring.per })} · {c.report.threshold}: {scoring.passScore}
      </Typography>
    </Box>
  );
}

/**
 * Change the score settings for this account (saved on the account, used on every device),
 * or go back to the platform default. Read-only when the administration has locked it.
 */
export default function ScoringEditor({ compact = false }: { compact?: boolean }) {
  const { c, f } = useI18n();
  const { scoring, platform, allowUser, isCustom } = useScoring();
  const [draft, setDraft] = useState<Scoring>(scoring);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => setDraft(scoring), [scoring]);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof api.scoringHistory>> | null>(null);
  const loadHistory = () => api.scoringHistory().then(setHistory).catch(() => setHistory([]));
  useEffect(() => { if (showHistory) loadHistory(); }, [showHistory, scoring]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(draft) !== JSON.stringify(scoring);

  const run = async (body: Parameters<typeof api.updateMe>[0]) => {
    setBusy(true); setErr('');
    try { await api.updateMe(body); } catch { setErr(c.app.scoringLocked); } finally { setBusy(false); }
  };
  const num = (v: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number(v) || 0));

  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5, flexWrap: 'wrap' }} useFlexGap>
        <Chip size="small" color={isCustom ? 'secondary' : 'default'} label={isCustom ? c.app.usingCustom : c.app.usingDefault} data-testid="scoring-state" />
      </Stack>
      {!compact && <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{c.app.scoringHint}</Typography>}
      {!allowUser ? (
        <><Alert severity="info" sx={{ mb: 1.5 }}>{c.app.scoringLocked}</Alert><ScoringSummary scoring={scoring} /></>
      ) : (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 1.5, mb: 2 }}>
            {SEVS.map((k) => (
              <TextField key={k} type="number" size="small" label={c.severity[k].name} value={draft.weights[k]}
                slotProps={{ htmlInput: { min: 0, step: 1, 'data-testid': `w-${k}` } }}
                onChange={(e) => setDraft((d) => ({ ...d, weights: { ...d.weights, [k]: num(e.target.value, 0, 1000) } }))} />
            ))}
          </Box>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 1.5 }}>
            <TextField select size="small" fullWidth label={c.app.perLabel} value={draft.per}
              onChange={(e) => setDraft((d) => ({ ...d, per: Number(e.target.value) }))} slotProps={{ htmlInput: { 'data-testid': 'per' } }}>
              <MenuItem value={100}>{c.app.perWords100}</MenuItem>
              <MenuItem value={1000}>{c.app.perWords1000}</MenuItem>
            </TextField>
            <TextField type="number" size="small" fullWidth label={c.app.passScore} value={draft.passScore}
              slotProps={{ htmlInput: { min: 0, max: 100, step: 0.5, 'data-testid': 'pass' } }}
              onChange={(e) => setDraft((d) => ({ ...d, passScore: num(e.target.value, 0, 100) }))} />
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{f(c.app.formula, { per: draft.per })}</Typography>
          {err && <Alert severity="error" sx={{ mb: 1.5 }}>{err}</Alert>}
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Button variant="contained" size="small" disabled={!dirty || busy} onClick={() => run({ scoring: draft })} data-testid="save-scoring">{c.app.saveScoring}</Button>
            {(isCustom || dirty) && (
              <Button size="small" disabled={busy} data-testid="reset-scoring"
                onClick={() => (isCustom ? run({ scoring_reset: true }) : setDraft(platform))}>{c.app.resetDefault}</Button>
            )}
          </Stack>
        </>
      )}
      {!compact && (
        <Box sx={{ mt: 2 }}>
          <Button size="small" color="inherit" startIcon={<HistoryIcon />} onClick={() => setShowHistory((v) => !v)} data-testid="scoring-history-toggle">
            {c.acct.historyTitle}
          </Button>
          <Collapse in={showHistory}>
            <Stack spacing={1} sx={{ mt: 1 }} data-testid="scoring-history">
              {history?.length === 0 && <Typography variant="body2" color="text.secondary">{c.acct.noHistory}</Typography>}
              {history?.map((h, i) => (
                <Box key={h.id} sx={{ p: 1.2, borderRadius: '12px', bgcolor: 'action.hover', border: '1px solid #DCCFE8' }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
                    <Serial n={i + 1} />
                    <Box>
                      <Typography variant="caption" sx={{ display: 'block', fontWeight: 800 }}>{h.action === 'reset' ? c.acct.histReset : c.acct.histSet}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        <bdi>{new Date(h.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</bdi>
                      </Typography>
                    </Box>
                  </Stack>
                  {h.value && <ScoringSummary scoring={h.value} />}
                  {h.value && allowUser && (
                    <Button size="small" sx={{ mt: 0.5, minHeight: 30 }} onClick={() => setDraft(h.value!)}>{c.app.restoreThis}</Button>
                  )}
                </Box>
              ))}
            </Stack>
          </Collapse>
        </Box>
      )}
    </Box>
  );
}
