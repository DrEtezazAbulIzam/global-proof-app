import { useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, Container, FormControl, FormControlLabel,
  InputLabel, MenuItem, Select, Stack, Switch, Typography, alpha,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFileRounded';
import LockIcon from '@mui/icons-material/LockOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrowRounded';
import CheckIcon from '@mui/icons-material/CheckRounded';
import OfflineIcon from '@mui/icons-material/OfflineBoltRounded';
import CloudIcon from '@mui/icons-material/CloudOutlined';
import InfoIcon from '@mui/icons-material/InfoOutlined';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdfOutlined';
import type { CheckOptions, Dialect, Level } from '@tadqeeq/core';
import { useI18n } from '../i18n';
import { BRAND } from '../theme';
import { load, save } from '../storage';

export default function Home({ onStart }: { onStart: (file: File, o: CheckOptions) => void }) {
  const { c } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [info, setInfo] = useState<Level | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener('online', on); window.addEventListener('offline', on);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, []);
  const [levels, setLevels] = useState<Level[]>(() => load('levels', [1, 2] as Level[]));
  const [dialect, setDialect] = useState<Dialect>(() => load('dialect', 'us' as Dialect));
  const [medical, setMedical] = useState<boolean>(() => load('medical', true));

  const pick = (f?: File | null) => { if (f && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))) setFile(f); };
  const toggleLevel = (l: Level) => setLevels((ls) => {
    const n = ls.includes(l) ? ls.filter((x) => x !== l) : [...ls, l].sort() as Level[];
    save('levels', n);
    return n.length ? n : ls;
  });
  const start = () => {
    if (!file) return;
    save('dialect', dialect); save('medical', medical);
    onStart(file, { dialect, levels, domains: medical ? ['medical'] : [] });
  };

  return (
    <Box>
      {/* hero: violet band */}
      <Box sx={{
        background: `radial-gradient(900px 420px at 50% -20%, #4A2A63 0%, ${BRAND.violet} 60%, ${BRAND.violetDeep} 100%)`,
        color: '#fff', pt: { xs: 5, md: 9 }, pb: { xs: 11, md: 13 },
      }}>
        <Container maxWidth="md" sx={{ textAlign: 'center' }}>
          <Chip label="PDF · EN" sx={{ bgcolor: BRAND.lime, color: BRAND.ink, mb: 3, fontWeight: 800 }} />
          <Typography variant="h3" component="h1"
            sx={{ fontSize: { xs: 26, sm: 34, md: 44 }, lineHeight: { xs: 1.7, md: 1.6 }, mb: { xs: 2.5, md: 3 }, maxWidth: 760, mx: 'auto', textWrap: 'balance' }}>
            {c.app.heroTitle}
          </Typography>
          <Typography sx={{ opacity: 0.88, fontSize: { xs: 15.5, md: 18 }, lineHeight: 2, maxWidth: 600, mx: 'auto', textWrap: 'pretty' }}>
            {c.app.heroSubtitle}
          </Typography>
        </Container>
      </Box>

      <Container maxWidth="md" sx={{ mt: { xs: -7, md: -8 }, pb: 6 }}>
        <Card className="tq-accent">
          <CardContent sx={{ p: { xs: 2.5, md: 4 } }}>
            {/* drop zone */}
            <Box
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
              onClick={() => input.current?.click()}
              role="button" tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') input.current?.click(); }}
              sx={(t) => ({
                border: `2px dashed ${drag ? t.palette.primary.main : alpha(t.palette.primary.main, 0.35)}`,
                bgcolor: drag ? alpha(t.palette.primary.main, 0.08) : alpha(t.palette.primary.main, 0.03),
                borderRadius: 4, p: { xs: 3, md: 5 }, textAlign: 'center', cursor: 'pointer',
                transition: 'all .15s ease', '&:hover': { bgcolor: alpha(t.palette.primary.main, 0.07) },
              })}>
              <input ref={input} type="file" accept="application/pdf,.pdf" hidden data-testid="file-input"
                onChange={(e) => pick(e.target.files?.[0])} />
              {file ? (
                <Stack sx={{ alignItems: "center" }} spacing={1}>
                  <PictureAsPdfIcon color="primary" sx={{ fontSize: 48 }} />
                  <Typography variant="h6" dir="ltr" sx={{ wordBreak: 'break-all' }}>{file.name}</Typography>
                  <Typography color="text.secondary">{file.size >= 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`}</Typography>
                </Stack>
              ) : (
                <Stack sx={{ alignItems: "center" }} spacing={1}>
                  <UploadFileIcon color="primary" sx={{ fontSize: 52 }} />
                  <Typography variant="h6">{c.app.dropHere}</Typography>
                  <Typography color="text.secondary">{c.app.or}</Typography>
                  <Button variant="outlined">{c.app.choose}</Button>
                </Stack>
              )}
            </Box>

            {/* options */}
            <Typography sx={{ fontWeight: 800, mt: 4, mb: 1.5 }}>{c.app.levels}</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, gap: 1.2 }}>
              {([1, 2, 3, 4] as Level[]).map((l) => {
                const offline = l <= 2;
                const on = levels.includes(l);
                return (
                  <Box key={l} component="button" type="button"
                    onClick={() => { setInfo(l); toggleLevel(l); }}
                    data-testid={`level-${l}`}
                    sx={(t) => ({
                      position: 'relative', textAlign: 'start', font: 'inherit', cursor: 'pointer',
                      p: 1.6, minHeight: 84, borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: 0.6,
                      border: `1.5px solid ${on ? t.palette.primary.main : t.palette.divider}`,
                      bgcolor: on ? alpha(t.palette.primary.main, t.palette.mode === 'dark' ? 0.18 : 0.06) : 'transparent',
                      color: 'text.primary',
                      transition: 'border-color .2s, background-color .2s',
                    })}>
                    <Stack direction="row" sx={{ alignItems: 'center', width: '100%' }}>
                      <Box sx={{ width: 26, height: 26, borderRadius: 99, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 13,
                        bgcolor: on ? 'primary.main' : 'action.hover', color: on ? 'primary.contrastText' : 'text.secondary' }}>
                        {on ? <CheckIcon sx={{ fontSize: 16 }} /> : l}
                      </Box>
                      <Box sx={{ flex: 1 }} />
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4, fontSize: 11, fontWeight: 700, px: 0.9, py: 0.2, borderRadius: 99,
                        bgcolor: offline ? alpha(BRAND.lime, 0.55) : alpha(BRAND.violetMid, 0.14), color: offline ? BRAND.ink : 'primary.main' }}>
                        {offline ? <OfflineIcon sx={{ fontSize: 13 }} /> : <CloudIcon sx={{ fontSize: 13 }} />}
                        {offline ? c.app.offlineBadge : c.app.onlineBadge}
                      </Box>
                    </Stack>
                    <Typography sx={{ fontWeight: 800, fontSize: 14.5, lineHeight: 1.5 }}>{c.level[l].name}</Typography>
                  </Box>
                );
              })}
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, minHeight: 24 }}>
              {info ? `${info}. ${c.level[info].name}: ${c.level[info].desc}` : c.app.levelHint}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 1, p: 1.5, borderRadius: '14px', bgcolor: alpha(BRAND.violetMid, 0.06), alignItems: 'flex-start' }}>
              <InfoIcon fontSize="small" color="primary" sx={{ mt: 0.3 }} />
              <Typography variant="body2" color="text.secondary">{c.app.levelsNote}</Typography>
            </Stack>
            {!online && levels.some((l) => l > 2) && (
              <Alert severity="warning" sx={{ mt: 1.5 }}>{c.app.noInternet}</Alert>
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 3, alignItems: { sm: 'center' } }}>
              <FormControl fullWidth size="small" sx={{ maxWidth: { sm: 300 } }}>
                <InputLabel id="dialect">{c.app.dialect}</InputLabel>
                <Select labelId="dialect" label={c.app.dialect} value={dialect} onChange={(e) => setDialect(e.target.value as Dialect)}>
                  {(['us', 'uk', 'ca', 'au'] as Dialect[]).map((d) => <MenuItem key={d} value={d}>{c.dialect[d]}</MenuItem>)}
                </Select>
              </FormControl>
              <FormControlLabel control={<Switch checked={medical} onChange={(e) => setMedical(e.target.checked)} />} label={c.app.medical} />
            </Stack>

            <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, mt: 4, pt: 3, borderTop: 1, borderColor: 'divider' }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flex: 1, color: 'text.secondary', justifyContent: { xs: 'center', sm: 'flex-start' } }}>
                <LockIcon fontSize="small" />
                <Typography variant="body2">{c.app.privacy}</Typography>
              </Stack>
              <Button size="large" variant="contained" color="secondary" disabled={!file || levels.length === 0} onClick={start}
                startIcon={<PlayArrowIcon />} sx={{ px: 4, py: 1.3, fontSize: 17, width: { xs: '100%', sm: 'auto' } }} data-testid="start">
                {c.app.start}
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
}
