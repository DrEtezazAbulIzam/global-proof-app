import { Box, ButtonBase, Checkbox, Stack, Typography, alpha } from '@mui/material';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import { categoryOf, type Finding } from '@global-proof/core';
import { useI18n } from '../i18n';
import { BRAND, typeColor, FS } from '../theme';
import ErrorMark, { suggestionText } from './ErrorMark';
import { sideBySide } from '../wordDiff';

/** One error in one line: tick for the report, the word in its context, the correction. Tap for details. */
export default function FindingRow({ finding: fi, inReport, dismissed, edit, open, onToggle, onOpen }: {
  finding: Finding; inReport: boolean; dismissed: boolean; edit?: string; open?: boolean; onToggle: () => void; onOpen: () => void;
}) {
  const { c, msg, dir } = useI18n();
  const col = typeColor(categoryOf(fi));
  const loc = fi.location;
  const s = loc?.sentence ?? fi.problem;
  const a = loc?.sentenceStart ?? 0;
  const len = Math.max(1, fi.problem.replace(/\s+/g, ' ').length);
  // a short window of the sentence around the error
  const from = Math.max(0, a - 28), to = Math.min(s.length, a + len + 28);
  const before = (from > 0 ? '…' : '') + s.slice(from, a);
  const after = s.slice(a + len, to) + (to < s.length ? '…' : '');
  const sug = edit ?? fi.suggestions[0];
  // a whole sentence reworded (medium, heavy): show the changes only
  const rewording = sug && fi.level < 4 && fi.problem.split(/\s+/).length >= 4 && sug.split(/\s+/).length >= 4
    ? sideBySide(s.slice(a, a + len), sug) : undefined;

  return (
    <Stack direction="row" sx={{ alignItems: 'flex-start', opacity: dismissed ? 0.5 : 1, transition: 'opacity .2s' }} data-testid="finding">
      <Checkbox checked={inReport && !dismissed} disabled={dismissed} onChange={onToggle} data-testid="in-report"
        slotProps={{ input: { 'aria-label': c.app.inReport } }} sx={{ p: 1.2, mt: 0.6 }} />
      <ButtonBase onClick={onOpen} sx={{ flex: 1, minWidth: 0, textAlign: 'start', display: 'block', py: 1.4, pr: 0.5, borderRadius: 2 }}>
        <Typography variant="caption" sx={{ color: col, fontWeight: 800, display: 'block', lineHeight: 1.5 }}>
          {c.cat[categoryOf(fi)]}
        </Typography>
        {/* where it is, on its own line: page, line, column */}
        {fi.location && !fi.code.startsWith('llm.structure') && (
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.5 }} data-testid="row-where">
            {c.report.page} <b style={{ color: '#0E8A7E' }}>{fi.location.page}</b> · {c.report.line} <b style={{ color: '#0091FF' }}>{fi.location.line}</b>
            {fi.location.column ? ` · ${fi.location.column === 1 ? c.report.colLeft : c.report.colRight}` : ''}
          </Typography>
        )}
                {sug && rewording ? (
          // a reworded sentence: only what changes is marked, in the sentence and in the suggestion
          <Typography component="div" dir="ltr" sx={{ fontSize: FS.body, lineHeight: 1.7, textAlign: 'start', wordBreak: 'break-word' }} data-testid="diff">
            <Box component="span" sx={{ color: 'text.secondary' }}>{before}</Box>
            {rewording.before.map((p, k) => p.changed
              ? <Box key={k} component="span" sx={{ color: '#C62828', textDecoration: 'line-through', bgcolor: alpha('#E53935', 0.1), borderRadius: 0.5 }}>{p.s}</Box>
              : <span key={k}>{p.s}</span>)}
            <Box component="span" sx={{ color: 'text.secondary' }}>{after}</Box>
            {/* the suggested wording in its own box, clearly apart from the original sentence */}
            <Box component="span" sx={{ display: 'block', mt: 1.2, p: 1.2, borderRadius: '12px', border: `1.5px solid ${alpha(BRAND.lime, 0.9)}`, bgcolor: alpha(BRAND.lime, 0.12) }} data-testid="row-suggestion">
              <Box component="span" dir={dir} sx={{ display: 'block', fontSize: FS.small, fontWeight: 800, color: '#5B6B00', mb: 0.4 }}>{c.report.suggestion}</Box>
              {rewording.after.map((p, k) => p.changed
                ? <Box key={k} component="b" sx={{ bgcolor: alpha(BRAND.lime, 0.75), px: 0.3, borderRadius: 1, fontWeight: 800, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>{p.s}</Box>
                : <span key={k}>{p.s}</span>)}
            </Box>
          </Typography>
        ) : fi.level >= 4 ? (
          <Typography sx={{ fontSize: FS.text, lineHeight: 1.7 }}>{msg(fi.code, fi.params)}</Typography>
        ) : (
          <Typography dir="ltr" sx={{ fontSize: FS.body, lineHeight: 1.7, textAlign: 'start', wordBreak: 'break-word' }}>
            <Box component="span" sx={{ color: 'text.secondary' }}>{before}</Box>
            <ErrorMark text={s.slice(a, a + len) || ' '} color={col} />
            <Box component="span" sx={{ color: 'text.secondary' }}>{after}</Box>
            {sug !== undefined && (sug.length > 18 ? (
              // a long rewording goes on its own line and wraps
              <Box component="span" sx={{ display: 'block', mt: 1.2, p: 1.2, borderRadius: '12px', border: `1.5px solid ${alpha(BRAND.lime, 0.9)}`, bgcolor: alpha(BRAND.lime, 0.12) }} data-testid="row-suggestion">
                <Box component="span" dir={dir} sx={{ display: 'block', fontSize: FS.small, fontWeight: 800, color: '#5B6B00', mb: 0.4 }}>{c.report.suggestion}</Box>
                <Box component="b" sx={{ bgcolor: alpha(BRAND.lime, 0.55), px: 0.6, borderRadius: 1, fontWeight: 700, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>{suggestionText(fi.problem, sug, c.app)}</Box>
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
