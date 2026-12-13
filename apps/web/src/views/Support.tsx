import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Container, Stack, TextField, Typography } from '@mui/material';
import MailIcon from '@mui/icons-material/MailOutlineRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import SupportIcon from '@mui/icons-material/SupportAgentRounded';
import InfoIcon from '@mui/icons-material/InfoOutlined';
import PageHeader from '../components/PageHeader';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useUser } from '../useUser';
import { useErrorText } from './Auth';
import { load, save } from '../storage';

/** Support contacts. The developer's credit appears here only — never on the main screens. */
export const SUPPORT = {
  whatsapp: '963934618750',
  whatsappDisplay: '+963 934 618 750',
  developer: 'MedTechLE',
  developerUrl: 'https://medtechle.elcdt.com/',
};
export const APP_VERSION = '1.0.0';

/** On a phone WhatsApp opens directly in the app; on a computer, WhatsApp Web / Desktop. */
const ON_PHONE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const whatsappHref = (n: string) => (ON_PHONE ? `whatsapp://send?phone=${n}` : `https://wa.me/${n}`);
const showNumber = (n: string) => `+${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6, 9)} ${n.slice(9)}`.trim();

/** Contact details set in the admin dashboard, kept on the device for offline use. */
function useContact() {
  const [ct, setCt] = useState(() => load<{ email: string; whatsapp: string }>('contact', { email: '', whatsapp: '' }));
  useEffect(() => { api.contactSettings().then((x) => { setCt(x); save('contact', x); }).catch(() => {}); }, []);
  return { email: ct.email, whatsapp: ct.whatsapp || SUPPORT.whatsapp };
}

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
  const contact = useContact();

  return (
    <Container maxWidth="sm" sx={{ py: 4 }}>
      <PageHeader icon={<SupportIcon />} title={c.acct.supportTitle} />

      <Card className="tq-accent" sx={{ mb: 2 }}>
        <CardContent>
          <Button fullWidth size="large" variant="contained" color="secondary" startIcon={<WhatsAppIcon />} sx={{ py: 1.5, flexWrap: 'wrap' }}
            href={whatsappHref(contact.whatsapp)} {...(ON_PHONE ? {} : { target: '_blank', rel: 'noopener' })} data-testid="whatsapp">
            <Box component="span" sx={{ display: 'inline-flex', gap: 1 }}>
              <span>{c.acct.whatsapp}</span><bdi dir="ltr">{showNumber(contact.whatsapp)}</bdi>
            </Box>
          </Button>
          {contact.email && (
            <Button fullWidth size="large" variant="outlined" startIcon={<MailIcon />} sx={{ py: 1.3, mt: 1.5, flexWrap: 'wrap' }}
              href={`mailto:${contact.email}`} data-testid="contact-email">
              <Box component="span" sx={{ display: 'inline-flex', gap: 1, flexWrap: 'wrap', justifyContent: 'center' }}>
                <span>{c.acct.emailUs}</span><bdi dir="ltr">{contact.email}</bdi>
              </Box>
            </Button>
          )}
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
          <Typography color="text.secondary">Global-Proof · {f(c.acct.version, { v: APP_VERSION })}</Typography>
          {/* developer: logo, name and website */}
          <Box component="a" href={SUPPORT.developerUrl} target="_blank" rel="noopener" data-testid="developer"
            sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, borderRadius: '14px', textDecoration: 'none', color: 'inherit',
              border: '1.5px solid', borderColor: (t) => (t.palette.mode === 'dark' ? 'rgba(255,255,255,.16)' : '#CDBFDD') }}>
            <Box component="img" src={`${import.meta.env.BASE_URL}medtechle-logo.png`} alt="MedTechLE"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
              sx={{ width: 48, height: 48, objectFit: 'contain', borderRadius: '10px', bgcolor: '#fff', flexShrink: 0 }} />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" color="text.secondary">© {new Date().getFullYear()} {c.acct.developedBy}</Typography>
              <Typography sx={{ fontWeight: 800 }}>{SUPPORT.developer}</Typography>
              <Typography variant="body2" color="primary" dir="ltr" sx={{ textAlign: 'start' }}>{SUPPORT.developerUrl.replace(/^https:\/\/|\/$/g, '')}</Typography>
            </Box>
          </Box>
        </CardContent>
      </Card>
    </Container>
  );
}
