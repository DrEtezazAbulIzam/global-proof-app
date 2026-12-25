import { forwardRef, useState } from 'react';
import { Box, Button, Card, CardContent, IconButton, Menu, MenuItem, Stack, TextField, Typography, alpha } from '@mui/material';
import MoreIcon from '@mui/icons-material/MoreHorizRounded';
import BookIcon from '@mui/icons-material/MenuBookRounded';
import PageIcon from '@mui/icons-material/ArticleOutlined';
import CheckIcon from '@mui/icons-material/CheckRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import EditIcon from '@mui/icons-material/EditOutlined';
import UndoIcon from '@mui/icons-material/UndoRounded';
import { categoryOf, type Finding } from '@global-proof/core';
import { useI18n } from '../i18n';
import { BRAND, typeColor, FS } from '../theme';
import { SEV_COLOR } from './Stats';
import ErrorMark, { suggestionText } from './ErrorMark';

interface Props {
  finding: Finding;
  inReport: boolean;
  dismissed: boolean;
  edit?: string;
  selected?: boolean;
  onSelect?: () => void;
  onToggleReport: () => void;
  onDismiss: (dismissed: boolean) => void;
  onEdit: (text: string) => void;
  /** the reason for the error as the report will print it (the reviewer's words, or the explanation when empty) */
  note?: string;
  onNote?: (text: string) => void;
  onIgnoreAll: () => void;
  onAddWord?: () => void;
  onShowPage?: () => void;
}

/** The sentence with the error highlighted (English text, always left-to-right). */
export function SentenceWithError({ finding }: { finding: Finding }) {
  const loc = finding.location;
  if (!loc) return null;
  const s = loc.sentence;
  const a = loc.sentenceStart;
  const len = finding.problem.replace(/\s+/g, ' ').length || 1;
  const col = typeColor(categoryOf(finding));
  return (
    <Typography dir="ltr" component="div" sx={{ fontSize: FS.body, lineHeight: 1.85, textAlign: 'start' }}>
      {s.slice(0, a)}
      <ErrorMark text={s.slice(a, a + len) || ' '} color={col} />
      {s.slice(a + len)}
    </Typography>
  );
}

const FindingCard = forwardRef<HTMLDivElement, Props>(function FindingCard(
  { finding: fi, inReport, dismissed, edit, selected, onSelect, onToggleReport, onDismiss, onEdit, onIgnoreAll, onAddWord, onShowPage, note, onNote }, ref) {
  const { c, f, msg } = useI18n();
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState<HTMLElement | null>(null);
  const [text, setText] = useState(edit ?? fi.suggestions[0] ?? '');
  const col = typeColor(categoryOf(fi));
  const suggestion = edit ?? fi.suggestions[0];
  return (
    <Card ref={ref} onClick={onSelect} data-testid="finding"
      sx={{
        cursor: onSelect ? 'pointer' : 'default', overflow: 'hidden',
        opacity: dismissed ? 0.55 : 1,
        borderColor: selected ? col : undefined,
        boxShadow: selected ? `0 0 0 3px ${alpha(col, 0.22)}` : 'none',
        transition: 'box-shadow .25s ease, opacity .25s ease, border-color .25s',
        '&::before': { content: '""', position: 'absolute', insetBlock: 0, insetInlineStart: 0, width: 5, bgcolor: col },
      }}>
      <CardContent sx={{ p: { xs: '14px 14px 12px 16px', sm: '18px 22px 16px' }, '&:last-child': { pb: { xs: 1.75, sm: 2 } } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.2 }}>
          <Box sx={{ px: 1.3, py: 0.3, borderRadius: 99, bgcolor: alpha(col, 0.12), color: col, fontWeight: 800, fontSize: FS.small }}>
            {c.cat[categoryOf(fi)]}
          </Box>
          <Typography variant="caption" sx={{ color: SEV_COLOR[fi.severity], fontWeight: 800 }}>{c.severity[fi.severity].name}</Typography>
        </Stack>
        {/* where it is, on its own line */}
        {fi.location && (
          <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontWeight: 600, mt: -0.4, mb: 1 }}>
            {f(c.app.pageLine, { page: fi.location.page, line: fi.location.line })}{fi.location.column ? ` · ${fi.location.column === 1 ? c.report.colLeft : c.report.colRight}` : ''}
          </Typography>
        )}

        <Typography sx={{ fontWeight: 700, fontSize: FS.body, lineHeight: 1.7, mb: 1.2 }}>{msg(fi.code, fi.params)}</Typography>

        <Box sx={{ p: 1.5, borderRadius: '14px', border: '1.5px solid', borderColor: (t: import('@mui/material').Theme) => (t.palette.mode === 'dark' ? 'rgba(255,255,255,.16)' : '#B8A3CF'), bgcolor: (t) => t.palette.mode === 'dark' ? alpha('#fff', 0.04) : alpha(BRAND.violetSoft, 0.7) }}>
          <SentenceWithError finding={fi} />
        </Box>

        {suggestion !== undefined && !editing && (
          <Stack direction="row" spacing={1} sx={{ mt: 1.2, alignItems: 'center' }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>{c.report.suggestion}</Typography>
            <Box dir="ltr" sx={{ px: 1.3, py: 0.4, borderRadius: 2, bgcolor: alpha(BRAND.lime, 0.55), color: BRAND.ink, fontWeight: 800, fontSize: FS.text }}>
              {suggestionText(fi.problem, suggestion, c.app)}
            </Box>
          </Stack>
        )}
        {editing && (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5 }} onClick={(e) => e.stopPropagation()}>
            <TextField size="small" fullWidth value={text} onChange={(e) => setText(e.target.value)} slotProps={{ htmlInput: { dir: 'ltr' } }} autoFocus />
            <Stack direction="row" spacing={1}>
              <Button variant="contained" onClick={() => { onEdit(text); setEditing(false); }}>{c.app.save}</Button>
              <Button onClick={() => setEditing(false)}>{c.app.cancel}</Button>
            </Stack>
          </Stack>
        )}

        {onNote && !dismissed && (
          <TextField size="small" fullWidth multiline maxRows={4} label={c.app.errorReason} placeholder={msg(fi.code, fi.params)}
            defaultValue={note ?? ''} onClick={(e) => e.stopPropagation()} onBlur={(e) => { if ((note ?? '') !== e.target.value) onNote(e.target.value.trim()); }}
            sx={{ mt: 1.5, '& textarea::-webkit-input-placeholder': { color: 'text.primary', opacity: 1 }, '& textarea::-moz-placeholder': { color: 'text.primary', opacity: 1 } }}
            slotProps={{ inputLabel: { shrink: true, sx: { fontWeight: 700, color: 'text.primary' } }, htmlInput: { dir: 'auto', 'data-testid': 'error-reason' } }} />
        )}

        <Stack direction="row" spacing={1} sx={{ mt: 1.6, alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
          {dismissed ? (
            <Button size="small" startIcon={<UndoIcon />} onClick={() => onDismiss(false)}>{c.app.restore}</Button>
          ) : (
            <Box component="button" type="button" onClick={onToggleReport} data-testid="in-report" aria-pressed={inReport}
              sx={(t) => ({
                display: 'inline-flex', alignItems: 'center', gap: 0.8, font: 'inherit', fontWeight: 700, fontSize: FS.text, cursor: 'pointer',
                px: 1.6, py: 0.8, borderRadius: 99, border: 1.5,
                borderColor: inReport ? t.palette.primary.main : t.palette.divider,
                bgcolor: inReport ? t.palette.primary.main : 'transparent',
                color: inReport ? t.palette.primary.contrastText : t.palette.text.primary,
                transition: 'all .2s',
              })}>
              {inReport ? <CheckIcon sx={{ fontSize: 18 }} /> : <Box sx={{ width: 16, height: 16, borderRadius: 1, border: 2, borderColor: 'text.secondary' }} />}
              {c.app.inReport}
            </Box>
          )}
          <Box sx={{ flex: 1 }} />
          {onShowPage && (
            <IconButton size="small" aria-label={c.app.showOnPage} onClick={onShowPage}><PageIcon fontSize="small" /></IconButton>
          )}
          <IconButton size="small" aria-label={c.app.more} onClick={(e) => setMore(e.currentTarget)}><MoreIcon /></IconButton>
          <Menu anchorEl={more} open={!!more} onClose={() => setMore(null)} onClick={(e) => e.stopPropagation()}>
            <MenuItem disabled sx={{ opacity: '1 !important', fontSize: FS.small }}>
              {c.level[fi.level].name} · {c.severity[fi.severity].name}
            </MenuItem>
            {!dismissed && <MenuItem onClick={() => { setMore(null); onDismiss(true); }}><CloseIcon fontSize="small" sx={{ mr: 1.5 }} />{c.app.notError}</MenuItem>}
            <MenuItem onClick={() => { setMore(null); setEditing(true); }}><EditIcon fontSize="small" sx={{ mr: 1.5 }} />{c.app.edit}</MenuItem>
            {onShowPage && <MenuItem onClick={() => { setMore(null); onShowPage(); }}><PageIcon fontSize="small" sx={{ mr: 1.5 }} />{c.app.showOnPage}</MenuItem>}
            <MenuItem onClick={() => { setMore(null); onIgnoreAll(); }}><CloseIcon fontSize="small" sx={{ mr: 1.5 }} />{c.app.ignoreAll}</MenuItem>
            {onAddWord && <MenuItem onClick={() => { setMore(null); onAddWord(); }}><BookIcon fontSize="small" sx={{ mr: 1.5 }} />{c.app.addToDictionary}</MenuItem>}
          </Menu>
        </Stack>
      </CardContent>
    </Card>
  );
});

export default FindingCard;
