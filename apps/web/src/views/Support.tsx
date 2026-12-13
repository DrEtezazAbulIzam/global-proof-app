import { useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Container, Divider, Stack, TextField, Typography } from '@mui/material';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import SupportIcon from '@mui/icons-material/SupportAgentRounded';
import InfoIcon from '@mui/icons-material/InfoOutlined';
import PageHeader from '../components/PageHeader';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useUser } from '../useUser';
import { useErrorText } from './Auth';

/** Support contacts. The developer's credit appears here only — never on the main screens. */
export const SUPPORT = {
  whatsapp: '963934618750',
  whatsappDisplay: '+963 934 618 750',
  developer: 'MedTechLE',
  developerUrl: 'https://medtechle.elcdt.com/',
};
export const APP_VERSION = '1.0.0';

export default function Support() {
  const { c, f } = useI18n();
  const user = useUser();
  const errText = useErrorText();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <Container maxWidth="sm" sx={{ py: 4 }}>
      <PageHeader icon={<SupportIcon />} title={c.acct.supportTitle} />

      <Card className="tq-accent" sx={{ mb: 2 }}>
        <CardContent>
          <Button fullWidth size="large" variant="contained" color="secondary" startIcon={<WhatsAppIcon />} sx={{ py: 1.5, flexWrap: 'wrap' }}
            href={`https://wa.me/${SUPPORT.whatsapp}`} target="_blank" rel="noopener">
            <Box component="span" sx={{ display: 'inline-flex', gap: 1 }}>
              <span>{c.acct.whatsapp}</span><bdi dir="ltr">{SUPPORT.whatsappDisplay}</bdi>
            </Box>
          </Button>
        </CardContent>
      </Card>

      <Card sx={{ mb: 2 }}>
        <CardContent>
          {state && <Alert severity={state.ok ? 'success' : 'error'} sx={{ mb: 2 }}>{state.text}</Alert>}
          <Box component="form" onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await api.support({ name, email, subject, message });
              setState({ ok: true, text: c.acct.sent }); setSubject(''); setMessage('');
            } catch (err) { setState({ ok: false, text: errText(err) }); } finally { setBusy(false); }
          }}>
            <Stack spacing={1.5}>
              <TextField size="small" label={c.acct.name} value={name} onChange={(e) => setName(e.target.value)} required />
              <TextField size="small" type="email" label={c.acct.email} value={email} onChange={(e) => setEmail(e.target.value)} required
                slotProps={{ htmlInput: { dir: 'ltr' } }} />
              <TextField size="small" label={c.acct.subject} value={subject} onChange={(e) => setSubject(e.target.value)} required />
              <TextField label={c.acct.message} value={message} onChange={(e) => setMessage(e.target.value)} required multiline minRows={4} />
              <Button type="submit" variant="contained" disabled={busy}>{c.acct.send}</Button>
            </Stack>
          </Box>
        </CardContent>
      </Card>

      {/* about: the only place where the developer is credited */}
      <Card>
        <CardContent>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
            <InfoIcon color="primary" /><Typography variant="h6">{c.acct.about}</Typography>
          </Stack>
          <Typography color="text.secondary">Tadqeeq · {f(c.acct.version, { v: APP_VERSION })}</Typography>
          <Divider sx={{ my: 2 }} />
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Typography variant="body2" color="text.secondary">{c.acct.developedBy}</Typography>
            <Box component="a" href={SUPPORT.developerUrl} target="_blank" rel="noopener" sx={{ display: 'inline-flex', bgcolor: '#fff', borderRadius: 2, p: 0.8 }}>
              <Box component="img" src={`${import.meta.env.BASE_URL}about/developer.png`} alt={SUPPORT.developer} sx={{ height: 36 }} />
            </Box>
          </Stack>
        </CardContent>
      </Card>
    </Container>
  );
}
