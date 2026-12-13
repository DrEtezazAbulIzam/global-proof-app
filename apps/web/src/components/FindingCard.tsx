import { forwardRef, useState } from 'react';
import { Box, Button, Card, CardContent, Chip, Stack, TextField, Typography, alpha } from '@mui/material';
import CheckIcon from '@mui/icons-material/CheckRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import EditIcon from '@mui/icons-material/EditOutlined';
import UndoIcon from '@mui/icons-material/UndoRounded';
import type { Finding } from '@tadqeeq/core';
import { useI18n } from '../i18n';
import { typeColor } from '../theme';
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
    <Typography dir="ltr" component="div" sx={{ fontFamily: 'Georgia, "Times New Roman", serif', fontSize: 15, lineHeight: 1.6, textAlign: 'left' }}>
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
  const [text, setText] = useState(edit ?? fi.suggestions[0] ?? '');
  const col = typeColor(fi.mqm);
  const suggestion = edit ?? fi.suggestions[0];
  return (
    <Card ref={ref} onClick={onSelect} data-testid="finding"
      sx={{
        borderInlineStart: `5px solid ${col}`, cursor: 'pointer',
        opacity: status === 'rejected' ? 0.55 : 1,
        boxShadow: selected ? `0 0 0 2px ${alpha(col, 0.55)}` : 'none',
        transition: 'box-shadow .15s, opacity .15s',
      }}>
      <CardContent sx={{ pb: '12px !important' }}>
        <Stack direction="row" spacing={0.8} useFlexGap sx={{ flexWrap: "wrap",  mb: 1 }}>
          <Chip size="small" label={c.mqm[fi.mqm as keyof typeof c.mqm] ?? fi.mqm} sx={{ bgcolor: alpha(col, 0.14), color: col }} />
          <Chip size="small" variant="outlined" label={`${fi.level}. ${c.level[fi.level].name}`} />
          <Chip size="small" variant="outlined" label={c.severity[fi.severity].name} />
          {fi.location && (
            <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center', marginInlineStart: 'auto !important' }}>
              {f(c.app.pageLine, { page: fi.location.page, line: fi.location.line })}
            </Typography>
          )}
        </Stack>
        <Typography variant="body2" sx={{ mb: 1, fontWeight: 600 }}>{msg(fi.code, fi.params)}</Typography>
        <SentenceWithError finding={fi} />
        {suggestion !== undefined && !editing && (
          <Typography dir="ltr" sx={{ mt: 1, textAlign: 'left', fontSize: 14 }}>
            → <b>{suggestion === '' ? c.app.remove : suggestion}</b>
          </Typography>
        )}
        {editing && (
          <Stack direction="row" spacing={1} sx={{ mt: 1 }} onClick={(e) => e.stopPropagation()}>
            <TextField size="small" fullWidth value={text} onChange={(e) => setText(e.target.value)} slotProps={{ htmlInput: { dir: 'ltr' } }} autoFocus />
            <Button variant="contained" onClick={() => { onEdit(text); onStatus('accepted'); setEditing(false); }}>{c.app.save}</Button>
            <Button onClick={() => setEditing(false)}>{c.app.cancel}</Button>
          </Stack>
        )}
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap",  mt: 1.5 }} onClick={(e) => e.stopPropagation()}>
          {status === 'pending' ? (
            <>
              <Button size="small" variant="contained" startIcon={<CheckIcon />} onClick={() => onStatus('accepted')} data-testid="accept">{c.app.accept}</Button>
              <Button size="small" variant="outlined" color="inherit" startIcon={<CloseIcon />} onClick={() => onStatus('rejected')}>{c.app.reject}</Button>
              <Button size="small" startIcon={<EditIcon />} onClick={() => setEditing(true)}>{c.app.edit}</Button>
              <Button size="small" color="inherit" onClick={onIgnoreAll}>{c.app.ignoreAll}</Button>
              {onAddWord && <Button size="small" color="inherit" onClick={onAddWord}>{c.app.addToDictionary}</Button>}
            </>
          ) : (
            <>
              <Chip size="small" color={status === 'accepted' ? 'primary' : 'default'}
                label={status === 'accepted' ? c.app.accepted : c.app.rejected} />
              <Button size="small" startIcon={<UndoIcon />} onClick={() => onStatus('pending')}>{c.app.undo}</Button>
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
});

export default FindingCard;
