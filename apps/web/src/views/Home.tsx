import { useRef, useState } from 'react';
import {
  Box, Button, Card, CardContent, Checkbox, Chip, Container, FormControl, FormControlLabel, FormGroup,
  InputLabel, MenuItem, Select, Stack, Switch, Typography, alpha,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFileRounded';
import LockIcon from '@mui/icons-material/LockOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrowRounded';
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
                  <Typography color="text.secondary">{(file.size / 1024 / 1024).toFixed(1)} MB</Typography>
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
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ mt: 3 }}>
              <Box sx={{ flex: 1 }}>
                <Typography variant="subtitle2" color="text.secondary" gutterBottom>{c.app.levels}</Typography>
                <FormGroup>
                  {([1, 2] as Level[]).map((l) => (
                    <FormControlLabel key={l}
                      control={<Checkbox checked={levels.includes(l)} onChange={() => toggleLevel(l)} />}
                      label={<span><b>{l}. {c.level[l].name}</b> — <Typography component="span" variant="body2" color="text.secondary">{c.level[l].desc}</Typography></span>} />
                  ))}
                  {([3, 4] as Level[]).map((l) => (
                    <FormControlLabel key={l} disabled control={<Checkbox checked={false} />}
                      label={<span><b>{l}. {c.level[l].name}</b> — <Typography component="span" variant="body2" color="text.secondary">{c.level[l].desc}</Typography></span>} />
                  ))}
                </FormGroup>
              </Box>
              <Stack sx={{ minWidth: 240 }} spacing={2}>
                <FormControl fullWidth size="small">
                  <InputLabel id="dialect">{c.app.dialect}</InputLabel>
                  <Select labelId="dialect" label={c.app.dialect} value={dialect} onChange={(e) => setDialect(e.target.value as Dialect)}>
                    {(['us', 'uk', 'ca', 'au'] as Dialect[]).map((d) => <MenuItem key={d} value={d}>{c.dialect[d]}</MenuItem>)}
                  </Select>
                </FormControl>
                <FormControlLabel control={<Switch checked={medical} onChange={(e) => setMedical(e.target.checked)} />} label={c.app.medical} />
              </Stack>
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: "center",  mt: 3 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center",  flex: 1, color: 'text.secondary' }}>
                <LockIcon fontSize="small" />
                <Typography variant="body2">{c.app.privacy}</Typography>
              </Stack>
              <Button size="large" variant="contained" color="secondary" disabled={!file} onClick={start}
                startIcon={<PlayArrowIcon />} sx={{ px: 4, py: 1.3, fontSize: 17 }} data-testid="start">
                {c.app.start}
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
}
