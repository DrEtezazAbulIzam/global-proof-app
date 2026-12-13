import { Box, ButtonBase, Checkbox, Stack, Typography, alpha } from '@mui/material';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import type { Finding } from '@tadqeeq/core';
import { useI18n } from '../i18n';
import { BRAND, typeColor } from '../theme';
import ErrorMark, { suggestionText } from './ErrorMark';

/** One error in one line: tick for the report, the word in its context, the correction. Tap for details. */
export default function FindingRow({ finding: fi, inReport, dismissed, edit, open, onToggle, onOpen }: {
  finding: Finding; inReport: boolean; dismissed: boolean; edit?: string; open?: boolean; onToggle: () => void; onOpen: () => void;
}) {
  const { c, msg } = useI18n();
  const col = typeColor(fi.mqm);
  const loc = fi.location;
  const s = loc?.sentence ?? fi.problem;
  const a = loc?.sentenceStart ?? 0;
  const len = Math.max(1, fi.problem.replace(/\s+/g, ' ').length);
  // a short window of the sentence around the error
  const from = Math.max(0, a - 28), to = Math.min(s.length, a + len + 28);
  const before = (from > 0 ? '…' : '') + s.slice(from, a);
  const after = s.slice(a + len, to) + (to < s.length ? '…' : '');
  const sug = edit ?? fi.suggestions[0];

  return (
    <Stack direction="row" sx={{ alignItems: 'center', opacity: dismissed ? 0.5 : 1, transition: 'opacity .2s' }} data-testid="finding">
      <Checkbox checked={inReport && !dismissed} disabled={dismissed} onChange={onToggle} data-testid="in-report"
        slotProps={{ input: { 'aria-label': c.app.inReport } }} sx={{ p: 1.2 }} />
      <ButtonBase onClick={onOpen} sx={{ flex: 1, minWidth: 0, textAlign: 'start', display: 'block', py: 1.4, pr: 0.5, borderRadius: 2 }}>
        <Typography variant="caption" sx={{ color: col, fontWeight: 700, display: 'block', lineHeight: 1.5 }} noWrap>
          {fi.problem.trim() === '' ? c.app.kindSpacing : fi.code === 'harper.repetition' ? c.app.kindRepetition : c.mqm[fi.mqm as keyof typeof c.mqm] ?? fi.mqm}
          <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
            {fi.level >= 4 || !fi.location ? '' : ` · ${c.report.page} ${fi.location.page}`}
          </Box>
        </Typography>
        {fi.level >= 4 ? (
          <Typography sx={{ fontSize: 14.5, lineHeight: 1.7 }}>{msg(fi.code, fi.params)}</Typography>
        ) : (
          <Typography dir="ltr" sx={{ fontSize: 15, lineHeight: 1.7, textAlign: 'start', wordBreak: 'break-word' }}>
            <span style={{ color: 'inherit', opacity: 0.75 }}>{before}</span>
            <ErrorMark text={s.slice(a, a + len) || ' '} color={col} />
            <span style={{ opacity: 0.75 }}>{after}</span>
            {sug !== undefined && (sug.length > 18 ? (
              // a long rewording goes on its own line and wraps
              <Box component="span" sx={{ display: 'block', mt: 0.6 }}>
                → <Box component="b" sx={{ bgcolor: alpha(BRAND.lime, 0.55), px: 0.6, borderRadius: 1, fontWeight: 700, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>{suggestionText(fi.problem, sug, c.app)}</Box>
              </Box>
            ) : (
              <Box component="span" sx={{ whiteSpace: 'nowrap', ml: 0.8 }}>
                → <Box component="b" sx={{ bgcolor: alpha(BRAND.lime, 0.55), px: 0.6, borderRadius: 1, fontWeight: 800 }}>{suggestionText(fi.problem, sug, c.app)}</Box>
              </Box>
            ))}
          </Typography>
        )}
      </ButtonBase>
      <ExpandIcon onClick={onOpen} sx={{ color: 'text.secondary', flexShrink: 0, cursor: 'pointer', mx: 0.5, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .25s' }} />
    </Stack>
  );
}
