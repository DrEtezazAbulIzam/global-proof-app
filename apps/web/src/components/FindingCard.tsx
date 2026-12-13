import { forwardRef, useState } from 'react';
import { Box, Button, Card, CardContent, Chip, IconButton, Menu, MenuItem, Stack, TextField, Typography, alpha } from '@mui/material';
import MoreIcon from '@mui/icons-material/MoreHorizRounded';
import BookIcon from '@mui/icons-material/MenuBookRounded';
import CheckIcon from '@mui/icons-material/CheckRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import EditIcon from '@mui/icons-material/EditOutlined';
import UndoIcon from '@mui/icons-material/UndoRounded';
import type { Finding } from '@tadqeeq/core';
import { useI18n } from '../i18n';
import { BRAND, typeColor } from '../theme';
import { SEV_COLOR } from './Stats';
import type { Status } from '../App';

interface Props {
  finding: Finding;
  status: Status;
  edit?: string;
  selected: boolean;
  onSelect: () => void;
  onStatus: (s: Status) => void;
  onEdit: (text: string) => void;
  onIgnoreAll: () => void;
  onAddWord?: () => void;
}

/** The sentence with the error highlighted (English text, always left-to-right). */
export function SentenceWithError({ finding }: { finding: Finding }) {
  const loc = finding.location;
  if (!loc) return null;
  const s = loc.sentence;
  const a = loc.sentenceStart;
  const len = finding.problem.replace(/\s+/g, ' ').length || 1;
  const col = typeColor(finding.mqm);
  return (
    <Typography dir="ltr" component="div" sx={{ fontSize: 15.5, lineHeight: 1.85, textAlign: 'start' }}>
      {s.slice(0, a)}
      <Box component="mark" sx={{ bgcolor: alpha(col, 0.18), color: 'inherit', borderBottom: `2px solid ${col}`, px: 0.3, borderRadius: 0.5 }}>
        {s.slice(a, a + len) || ' '}
      </Box>
      {s.slice(a + len)}
    </Typography>
  );
}

const FindingCard = forwardRef<HTMLDivElement, Props>(function FindingCard(
  { finding: fi, status, edit, selected, onSelect, onStatus, onEdit, onIgnoreAll, onAddWord }, ref) {
  const { c, f, msg } = useI18n();
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState<HTMLElement | null>(null);
  const [text, setText] = useState(edit ?? fi.suggestions[0] ?? '');
  const col = typeColor(fi.mqm);
  const suggestion = edit ?? fi.suggestions[0];
  return (
    <Card ref={ref} onClick={onSelect} data-testid="finding"
      sx={{
        cursor: 'pointer', overflow: 'hidden',
        opacity: status === 'rejected' ? 0.6 : 1,
        borderColor: selected ? col : undefined,
        boxShadow: selected ? `0 0 0 3px ${alpha(col, 0.22)}, 0 18px 40px -22px ${alpha(col, 0.6)}` : undefined,
        transition: 'box-shadow .25s ease, opacity .25s ease, transform .25s ease, border-color .25s',
        '@media (hover:hover)': { '&:hover': { transform: 'translateY(-2px)' } },
        '&::before': { content: '""', position: 'absolute', insetBlock: 0, insetInlineStart: 0, width: 5, bgcolor: col },
      }}>
      <CardContent sx={{ p: { xs: '18px 20px 16px', sm: '20px 24px 18px' }, '&:last-child': { pb: { xs: 2, sm: 2.25 } } }}>
        {/* type + where */}
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
          <Box sx={{ px: 1.4, py: 0.4, borderRadius: 99, bgcolor: alpha(col, 0.12), color: col, fontWeight: 800, fontSize: 13.5 }}>
            {c.mqm[fi.mqm as keyof typeof c.mqm] ?? fi.mqm}
          </Box>
          <Box sx={{ flex: 1 }} />
          {fi.location && (
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
              {f(c.app.pageLine, { page: fi.location.page, line: fi.location.line })}
            </Typography>
          )}
        </Stack>

        <Typography sx={{ fontWeight: 700, fontSize: 15.5, lineHeight: 1.7, mb: 1.5 }}>{msg(fi.code, fi.params)}</Typography>

        <Box sx={{ p: 1.6, borderRadius: 2.5, bgcolor: (t) => t.palette.mode === 'dark' ? alpha('#fff', 0.04) : alpha(BRAND.violetSoft, 0.7) }}>
          <SentenceWithError finding={fi} />
        </Box>

        {suggestion !== undefined && !editing && (
          <Stack direction="row" spacing={1} sx={{ mt: 1.5, alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary">{c.report.suggestion}</Typography>
            <Box dir="ltr" sx={{ px: 1.4, py: 0.5, borderRadius: 2, bgcolor: alpha(BRAND.lime, 0.55), color: BRAND.ink, fontWeight: 800, fontSize: 15 }}>
              {suggestion === '' ? c.app.remove : suggestion}
            </Box>
          </Stack>
        )}
        {editing && (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5 }} onClick={(e) => e.stopPropagation()}>
            <TextField size="small" fullWidth value={text} onChange={(e) => setText(e.target.value)} slotProps={{ htmlInput: { dir: 'ltr' } }} autoFocus />
            <Stack direction="row" spacing={1}>
              <Button variant="contained" onClick={() => { onEdit(text); onStatus('accepted'); setEditing(false); }}>{c.app.save}</Button>
              <Button onClick={() => setEditing(false)}>{c.app.cancel}</Button>
            </Stack>
          </Stack>
        )}

        <Stack direction="row" spacing={1} sx={{ mt: 2, alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
          {status === 'pending' ? (
            <>
              <Button size="small" variant="contained" startIcon={<CheckIcon />} onClick={() => onStatus('accepted')} data-testid="accept">{c.app.accept}</Button>
              <Button size="small" variant="outlined" color="inherit" startIcon={<CloseIcon />} onClick={() => onStatus('rejected')}
                sx={{ borderColor: 'divider' }}>{c.app.reject}</Button>
            </>
          ) : (
            <>
              <Chip size="small" color={status === 'accepted' ? 'primary' : 'default'}
                icon={status === 'accepted' ? <CheckIcon /> : <CloseIcon />}
                label={status === 'accepted' ? c.app.accepted : c.app.rejected} />
              <Button size="small" startIcon={<UndoIcon />} onClick={() => onStatus('pending')}>{c.app.undo}</Button>
            </>
          )}
          <Box sx={{ flex: 1 }} />
          <Typography variant="caption" sx={{ color: SEV_COLOR[fi.severity], fontWeight: 700, display: { xs: 'none', sm: 'block' } }}>
            {c.severity[fi.severity].name}
          </Typography>
          <IconButton size="small" aria-label={c.app.more} onClick={(e) => setMore(e.currentTarget)}><MoreIcon /></IconButton>
          <Menu anchorEl={more} open={!!more} onClose={() => setMore(null)} onClick={(e) => e.stopPropagation()}>
            <MenuItem disabled sx={{ opacity: '1 !important', fontSize: 13 }}>
              {fi.level}. {c.level[fi.level].name} · {c.severity[fi.severity].name}
            </MenuItem>
            <MenuItem onClick={() => { setMore(null); setEditing(true); }}><EditIcon fontSize="small" sx={{ mr: 1.5 }} />{c.app.edit}</MenuItem>
            <MenuItem onClick={() => { setMore(null); onIgnoreAll(); }}><CloseIcon fontSize="small" sx={{ mr: 1.5 }} />{c.app.ignoreAll}</MenuItem>
            {onAddWord && <MenuItem onClick={() => { setMore(null); onAddWord(); }}><BookIcon fontSize="small" sx={{ mr: 1.5 }} />{c.app.addToDictionary}</MenuItem>}
          </Menu>
        </Stack>
      </CardContent>
    </Card>
  );
});

export default FindingCard;
