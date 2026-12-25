import { useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, Typography, alpha } from '@mui/material';
import InfoIcon from '@mui/icons-material/InfoOutlined';
import CheckIcon from '@mui/icons-material/CheckRounded';
import type { Level } from '@global-proof/core';
import { useI18n } from '../i18n';
import { go } from '../route';
import { BRAND } from '../theme';

/** The explanation of one level: what it means, what it covers, which standard, how errors are found. */
export function LevelExplain({ level }: { level: Level }) {
  const { c } = useI18n();
  // the three depths of the specification: light (the engines' levels 1-2), medium, heavy (style and structure)
  const L = c.std.levels;
  const s = level === 1 ? { ...L['1'], covers: [...L['1'].covers, ...L['2'].covers], basis: `${L['1'].basis} · ${L['2'].basis}` }
    : level === 2 ? c.std.medium
      : { ...L['3'], depth: c.std.heavyDepth, covers: [...L['3'].covers, ...L['4'].covers] };
  const row = (label: string, body: React.ReactNode) => (
    <Box sx={{ mb: 2 }}>
      <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 800, display: 'block', mb: 0.3 }}>{label}</Typography>
      {body}
    </Box>
  );
  return (
    <Box>
      {row(c.std.what, <Typography>{s.what}</Typography>)}
      {row(c.std.depthTitle, <Typography>{s.depth}<Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block' }}><bdi dir="ltr">{c.std.depthBasis}</bdi></Typography></Typography>)}
      {row(c.std.covers, (
        <Stack spacing={0.6}>
          {s.covers.map((x) => (
            <Stack key={x} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
              <CheckIcon sx={{ fontSize: 18, mt: 0.5, color: BRAND.violetMid }} /><Typography>{x}</Typography>
            </Stack>
          ))}
        </Stack>
      ))}
      {row(c.std.basis, <Typography sx={{ p: 1.2, borderRadius: '12px', bgcolor: alpha(BRAND.lime, 0.35) }}>{s.basis}</Typography>)}
      {row(c.std.how, <Typography color="text.secondary">{s.how}</Typography>)}
    </Box>
  );
}

export default function LevelInfo({ level }: { level: Level }) {
  const { c, f } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton size="small" aria-label={c.std.what} data-testid={`info-${level}`}
        onClick={(e) => { e.stopPropagation(); setOpen(true); }} sx={{ color: 'text.secondary', width: 32, height: 32 }}>
        <InfoIcon fontSize="small" />
      </IconButton>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs" onClick={(e) => e.stopPropagation()}>
        <DialogTitle sx={{ fontWeight: 800 }}>{c.level[level].name}</DialogTitle>
        <DialogContent><LevelExplain level={level} /></DialogContent>
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 2.5, justifyContent: 'space-between' }}>
          <Button onClick={() => { setOpen(false); go('/standards'); }}>{c.std.title}</Button>
          <Button variant="contained" onClick={() => setOpen(false)}>{c.app.done}</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
