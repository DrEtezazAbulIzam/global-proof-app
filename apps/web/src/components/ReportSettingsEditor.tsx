import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, FormControlLabel, MenuItem, Radio, RadioGroup, Stack, Switch, TextField, Typography } from '@mui/material';
import UploadIcon from '@mui/icons-material/UploadRounded';
import type { Letterhead } from '../api';
import { useI18n } from '../i18n';
import FitA4 from './FitA4';
import { LetterheadBlock } from './AcademicReport';
import { logoSrc, shrinkImage, useReportPrefs } from '../reportPrefs';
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
  const [language, setLanguage] = useState(prefs.language);
  const [qr, setQr] = useState(prefs.qr);
  const [lh, setLh] = useState<Letterhead>({ logo: prefs.letterhead.logo, name: prefs.letterhead.name, name2: prefs.letterhead.name2, unit: prefs.letterhead.unit });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { setTemplate(prefs.template); setName(prefs.displayName); setLanguage(prefs.language); setQr(prefs.qr); },
    [prefs.template, prefs.displayName, prefs.language, prefs.qr]);

  const D = prefs.defaultLetterhead;
  const isDefault = (lh.logo ?? null) === (D.logo ?? null) && lh.name === D.name && lh.name2 === D.name2 && lh.unit === D.unit;
  const run = async (letterhead: Letterhead | null) => {
    setBusy(true); setMsg(null);
    try {
      await save({ template, display_name: name.trim(), letterhead, language, ...(prefs.qrAllowUser ? { qr } : {}) });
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
          <TextField select label={c.app.reportLanguage} value={language} helperText={c.app.reportLanguageNote}
            onChange={(e) => setLanguage(e.target.value as typeof language)} slotProps={{ htmlInput: { 'data-testid': 'report-language' } }}>
            <MenuItem value="en">{c.app.reportLangEn}</MenuItem>
            <MenuItem value="ar">{c.app.reportLangAr}</MenuItem>
            <MenuItem value="tr">{c.app.reportLangTr}</MenuItem>
          </TextField>
          <Box>
            <FormControlLabel disabled={!prefs.qrAllowUser} label={c.app.showQr}
              control={<Switch checked={qr} onChange={(e) => setQr(e.target.checked)} slotProps={{ input: { 'data-testid': 'show-qr-setting' } as object }} />} />
            {!prefs.qrAllowUser && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{c.app.qrLocked}</Typography>}
          </Box>
          <TextField label={c.app.displayName} helperText={c.app.displayNameHint} multiline minRows={2} value={name}
            onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { dir: 'auto', 'data-testid': 'display-name' } }} />
        </>
      )}

      <Box>
        <Stack direction="row" sx={{ alignItems: 'center', mb: 1.5, flexWrap: 'wrap', gap: 1 }}>
          <Typography sx={{ fontWeight: 700 }}>{c.app.letterhead}</Typography>
          <Chip size="small" label={isDefault ? c.app.defaultLetterhead : c.app.customLetterhead} color={isDefault ? 'default' : 'secondary'}
            sx={{ maxWidth: '100%', height: 'auto', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.25 } }} />
        </Stack>
        {/* the letterhead as it appears at the top of the report, changing with every field */}
        <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1, mb: 2, bgcolor: '#fff' }} data-testid="letterhead-preview">
          <FitA4>
            <Box sx={{ p: 3 }}>
              <LetterheadBlock lh={{ ...lh, logoSrc: logoSrc(lh) }} lang={language} reference={`GP-01-${String(new Date().getFullYear()).slice(2)}`} date={new Date().toLocaleDateString('en-GB')} unit={lh.unit} />
            </Box>
          </FitA4>
        </Box>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', mb: 2 }}>
          <Box component="img" src={logoSrc(lh) || undefined} alt="" sx={{ width: 72, height: 72, objectFit: 'contain', bgcolor: '#fff', borderRadius: 2, border: 1, borderColor: 'divider', p: 0.5 }} />
          <Button variant="outlined" size="small" startIcon={<UploadIcon />} onClick={() => file.current?.click()}>{c.app.changeLogo}</Button>
          {lh.logo !== '' && <Button size="small" color="inherit" onClick={() => setLh({ ...lh, logo: '' })} data-testid="no-logo">{c.app.noLogo}</Button>}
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
          <Button disabled={busy} onClick={() => { setLh({ ...D }); run(null); }} data-testid="reset-letterhead">{c.app.resetLetterhead}</Button>
        )}
      </Stack>
    </Stack>
  );
}
