import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, FormControlLabel, Radio, RadioGroup, Stack, TextField, Typography } from '@mui/material';
import UploadIcon from '@mui/icons-material/UploadRounded';
import type { Letterhead } from '../api';
import { useI18n } from '../i18n';
import { DEFAULT_LETTERHEAD, DEFAULT_LOGO, shrinkImage, useReportPrefs } from '../reportPrefs';
import { useErrorText } from '../views/Auth';

/**
 * Report settings of the account: default layout, the name shown on reports and the letterhead
 * (logo, institution names, faculty). The letterhead starts as the University of Aleppo one.
 */
export default function ReportSettingsEditor({ onSaved, letterheadOnly = false }: { onSaved?: () => void; letterheadOnly?: boolean }) {
  const { c } = useI18n();
  const errText = useErrorText();
  const { prefs, save } = useReportPrefs();
  const [template, setTemplate] = useState(prefs.template);
  const [name, setName] = useState(prefs.displayName);
  const [lh, setLh] = useState<Letterhead>({ logo: prefs.letterhead.logo, name: prefs.letterhead.name, name2: prefs.letterhead.name2, unit: prefs.letterhead.unit });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { setTemplate(prefs.template); setName(prefs.displayName); }, [prefs.template, prefs.displayName]);

  const isDefault = !lh.logo && lh.name === DEFAULT_LETTERHEAD.name && lh.name2 === DEFAULT_LETTERHEAD.name2 && !lh.unit;
  const run = async (letterhead: Letterhead | null) => {
    setBusy(true); setMsg(null);
    try {
      await save({ template, display_name: name.trim(), letterhead });
      setMsg({ ok: true, text: c.app.saved }); onSaved?.();
    } catch (e) { setMsg({ ok: false, text: errText(e) }); } finally { setBusy(false); }
  };

  return (
    <Stack spacing={2} data-testid="report-settings">
      {!letterheadOnly && (
        <>
          <Box>
            <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{c.app.templateLabel}</Typography>
            <RadioGroup value={template} onChange={(e) => setTemplate(e.target.value as typeof template)}>
              <FormControlLabel value="academic" control={<Radio />} label={c.app.templateAcademic} data-testid="tpl-academic" />
              <FormControlLabel value="standard" control={<Radio />} label={c.app.templateStandard} data-testid="tpl-standard" />
            </RadioGroup>
          </Box>
          <TextField label={c.app.displayName} helperText={c.app.displayNameHint} multiline minRows={2} value={name}
            onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { dir: 'auto', 'data-testid': 'display-name' } }} />
        </>
      )}

      <Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
          <Typography sx={{ fontWeight: 700 }}>{c.app.letterhead}</Typography>
          <Chip size="small" label={isDefault ? c.app.defaultLetterhead : c.app.customLetterhead} color={isDefault ? 'default' : 'secondary'} />
        </Stack>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', mb: 2 }}>
          <Box component="img" src={lh.logo || DEFAULT_LOGO} alt="" sx={{ width: 72, height: 72, objectFit: 'contain', bgcolor: '#fff', borderRadius: 2, border: 1, borderColor: 'divider', p: 0.5 }} />
          <Button variant="outlined" size="small" startIcon={<UploadIcon />} onClick={() => file.current?.click()}>{c.app.changeLogo}</Button>
          <input ref={file} type="file" accept="image/png,image/jpeg" hidden data-testid="logo-input"
            onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { const logo = await shrinkImage(f); setLh((x) => ({ ...x, logo })); } }} />
        </Stack>
        <Stack spacing={1.5}>
          <TextField size="small" label={c.app.lhName} value={lh.name} onChange={(e) => setLh({ ...lh, name: e.target.value })} slotProps={{ htmlInput: { dir: 'auto', 'data-testid': 'lh-name' } }} />
          <TextField size="small" label={c.app.lhName2} value={lh.name2} onChange={(e) => setLh({ ...lh, name2: e.target.value })} slotProps={{ htmlInput: { dir: 'auto' } }} />
          <TextField size="small" label={c.app.lhUnit} value={lh.unit} onChange={(e) => setLh({ ...lh, unit: e.target.value })} slotProps={{ htmlInput: { dir: 'auto', 'data-testid': 'lh-unit' } }} />
        </Stack>
      </Box>

      {msg && <Alert severity={msg.ok ? 'success' : 'error'}>{msg.text}</Alert>}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Button variant="contained" disabled={busy} onClick={() => run(isDefault ? null : lh)} data-testid="save-report-settings">{c.app.save}</Button>
        {!isDefault && (
          <Button disabled={busy} onClick={() => { setLh({ ...DEFAULT_LETTERHEAD }); run(null); }} data-testid="reset-letterhead">{c.app.resetLetterhead}</Button>
        )}
      </Stack>
    </Stack>
  );
}
