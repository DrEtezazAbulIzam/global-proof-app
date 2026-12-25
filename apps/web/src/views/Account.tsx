import Serial from '../components/Serial';
import { useEffect, useState } from 'react';
import { Alert, Button, Card, CardContent, Chip, Container, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Stack, TextField, Typography, alpha } from '@mui/material';
import DeleteIcon from '@mui/icons-material/PersonRemoveRounded';
import { go } from '../route';
import PersonIcon from '@mui/icons-material/ManageAccountsRounded';
import KeyIcon from '@mui/icons-material/KeyRounded';
import PageHeader from '../components/PageHeader';
import DrawIcon from '@mui/icons-material/DrawRounded';
import SignatureEditor from '../components/SignatureEditor';
import ScoringEditor from '../components/ScoringEditor';
import ReportSettingsEditor from '../components/ReportSettingsEditor';
import ReportIcon from '@mui/icons-material/ArticleOutlined';
import ScoreIcon from '@mui/icons-material/CalculateOutlined';
import DevicesIcon from '@mui/icons-material/DevicesRounded';
import { remembered, api, type Device } from '../api';
import PasswordField from '../components/PasswordField';
import OfflineCard from '../components/OfflineCard';
import { useI18n } from '../i18n';
import { useUser } from '../useUser';
import { useErrorText } from './Auth';

const LOCALES = { ar: 'ar-SY-u-nu-latn', en: 'en-GB', tr: 'tr-TR' } as const;

export default function Account() {
  const { c, f, lang } = useI18n();
  const user = useUser();
  const errText = useErrorText();
  const [name, setName] = useState(user?.name ?? '');
  const [devices, setDevices] = useState<Device[]>([]);
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [delErr, setDelErr] = useState('');

  const loadDevices = () => remembered<Device[]>('/devices').then((r) => setDevices(r.data)).catch((e) => setMsg({ ok: false, text: errText(e) }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadDevices(); }, []);
  const fmt = (d: string) => new Intl.DateTimeFormat(LOCALES[lang], { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d));

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 2.5, md: 4 } }}>
      <PageHeader icon={<PersonIcon />} title={c.acct.account} subtitle={user?.email} />
      {msg && <Alert severity={msg.ok ? 'success' : 'error'} sx={{ mb: 2 }} onClose={() => setMsg(null)}>{msg.text}</Alert>}

      <Card className="tq-accent" sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>{c.acct.profile}</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField size="small" fullWidth label={c.acct.name} value={name} onChange={(e) => setName(e.target.value)} />
            <Button variant="contained" onClick={() => api.updateMe({ name, language: lang }).then(() => setMsg({ ok: true, text: c.app.saved }))
              .catch((e) => setMsg({ ok: false, text: errText(e) }))}>{c.app.save}</Button>
          </Stack>
        </CardContent>
      </Card>

      <OfflineCard />

      <Card sx={{ mb: 2 }} data-testid="signature-card">
        <CardContent>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
            <DrawIcon color="primary" /><Typography variant="h6">{c.app.signatureSection}</Typography>
          </Stack>
          <SignatureEditor />
        </CardContent>
      </Card>

      <Card sx={{ mb: 2 }} data-testid="report-settings-card">
        <CardContent>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
            <ReportIcon color="primary" /><Typography variant="h6">{c.app.reportSettings}</Typography>
          </Stack>
          <ReportSettingsEditor />
        </CardContent>
      </Card>

      <Card sx={{ mb: 2 }} data-testid="scoring-card">
        <CardContent>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
            <ScoreIcon color="primary" /><Typography variant="h6">{c.app.scoringTitle}</Typography>
          </Stack>
          <ScoringEditor />
        </CardContent>
      </Card>

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
            <DevicesIcon color="primary" /><Typography variant="h6">{c.acct.devices}</Typography>
          </Stack>
          {devices.slice(0, 5).map((d, i) => (
            <div key={d.id}>
              {i > 0 && <Divider />}
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', py: 1.2, flexWrap: 'wrap', rowGap: 1 }}>
                <Serial n={i + 1} />
                <Stack sx={{ flex: 1, minWidth: 0, alignItems: 'flex-start' }}>
                  <Typography sx={{ fontWeight: 700 }}>{d.name}</Typography>
                  {d.current && <Chip size="small" color="secondary" label={c.acct.thisDevice} sx={{ my: 0.25 }} />}
                  <Typography variant="caption" color="text.secondary">{f(c.acct.lastSeen, { date: fmt(d.last_seen) })}</Typography>
                </Stack>
                {!d.current && (
                  <Button size="small" color="inherit" onClick={() => api.removeDevice(d.id).then(loadDevices)}>{c.acct.signOutDevice}</Button>
                )}
              </Stack>
            </div>
          ))}
          {devices.length > 5 && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>{f(c.app.lastDevices, { n: 5 })} · {devices.length}</Typography>
          )}
          {devices.length > 1 && (
            <Button fullWidth variant="outlined" color="error" sx={{ mt: 2 }}
              onClick={() => api.removeOtherDevices().then(loadDevices).catch((e) => setMsg({ ok: false, text: errText(e) }))}>
              {c.app.signOutOthers}
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
            <KeyIcon color="primary" /><Typography variant="h6">{c.acct.changePassword}</Typography>
          </Stack>
          <Stack spacing={1.5}>
            <PasswordField size="small" label={c.acct.currentPassword} value={oldPw} autoComplete="current-password" onChange={(e) => setOldPw(e.target.value)} />
            <PasswordField size="small" autoComplete="new-password" label={c.acct.newPassword} helperText={c.acct.passwordHint} value={newPw}
              onChange={(e) => setNewPw(e.target.value)} />
            <Button variant="outlined" disabled={newPw.length < 8 || !oldPw}
              onClick={() => api.changePassword(oldPw, newPw).then(() => { setOldPw(''); setNewPw(''); setMsg({ ok: true, text: c.app.saved }); loadDevices(); })
                .catch((e) => setMsg({ ok: false, text: errText(e) }))}>{c.acct.changePassword}</Button>
          </Stack>
        </CardContent>
      </Card>

      <Card sx={{ mt: 2, borderColor: (t) => alpha(t.palette.error.main, 0.35) }} data-testid="delete-card">
        <CardContent>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
            <DeleteIcon color="error" /><Typography variant="h6">{c.acct.deleteTitle}</Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{c.acct.deleteHint}</Typography>
          <Button variant="outlined" color="error" onClick={() => { setDelOpen(true); setDelPw(''); setDelErr(''); }} data-testid="delete-account">
            {c.acct.deleteButton}
          </Button>
        </CardContent>
      </Card>

      <Dialog open={delOpen} onClose={() => setDelOpen(false)} maxWidth="xs">
        <DialogTitle>{c.acct.deleteTitle}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>{c.acct.deleteConfirm}</Typography>
          <PasswordField autoFocus fullWidth size="small" label={c.acct.currentPassword} value={delPw}
            onChange={(e) => setDelPw(e.target.value)} slotProps={{ htmlInput: { 'data-testid': 'delete-password' } }} />
          {delErr && <Alert severity="error" sx={{ mt: 2 }}>{delErr}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDelOpen(false)}>{c.acct.cancel}</Button>
          <Button color="error" variant="contained" disabled={!delPw} data-testid="delete-confirm"
            onClick={() => api.deleteAccount(delPw).then(() => { setDelOpen(false); go('/'); }).catch((e) => setDelErr(errText(e)))}>
            {c.acct.deleteButton}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
