import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Container, Link, Stack, TextField, Typography } from '@mui/material';
import LockIcon from '@mui/icons-material/LockPersonRounded';
import PersonAddIcon from '@mui/icons-material/PersonAddAlt1Rounded';
import KeyIcon from '@mui/icons-material/KeyRounded';
import MarkEmailIcon from '@mui/icons-material/MarkEmailReadRounded';
import PageHeader from '../components/PageHeader';
import { api, ApiError } from '../api';
import PasswordField from '../components/PasswordField';
import { useI18n } from '../i18n';
import { go } from '../route';

type Mode = 'signin' | 'signup' | 'forgot' | 'reset' | 'verify';

export function useErrorText() {
  const { c } = useI18n();
  return (e: unknown) => {
    const code = e instanceof ApiError ? e.code : String(e);
    if (code === 'offline') return c.acct.offline;
    const key = `err_${code}` as keyof typeof c.acct;
    // an unknown code is never shown raw
    return (c.acct[key] as string | undefined) ?? c.acct.err_generic;
  };
}

export default function Auth({ mode, token, onDone }: { mode: Mode; token?: string | null; onDone: () => void }) {
  const { c, f, lang } = useI18n();
  const errText = useErrorText();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);

  useEffect(() => { setError(null); setInfo(null); setUnverified(false); }, [mode]);
  useEffect(() => {
    if (mode !== 'verify' || !token) return;
    api.verifyEmail(token).then((r) => setInfo(r?.approved === false ? c.acct.err_pending_approval : c.acct.emailVerified)).catch((e) => setError(errText(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, token]);

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null); setInfo(null);
    try { await fn(); } catch (e) {
      setError(errText(e));
      if (e instanceof ApiError && e.code === 'email_not_verified') setUnverified(true);
    } finally { setBusy(false); }
  }

  const title = { signin: c.acct.signIn, signup: c.acct.signUp, forgot: c.acct.forgot, reset: c.acct.setPassword, verify: c.acct.signIn }[mode];

  return (
    <Container maxWidth="xs" sx={{ py: { xs: 3, md: 7 } }}>
      <PageHeader center title={title}
        icon={mode === 'signup' ? <PersonAddIcon /> : mode === 'forgot' || mode === 'reset' ? <KeyIcon /> : mode === 'verify' ? <MarkEmailIcon /> : <LockIcon />}
        subtitle={mode === 'signin' ? c.acct.optional : undefined} />
      <Card className="tq-accent">
        <CardContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {info && <Alert severity="success" sx={{ mb: 2 }}>{info}</Alert>}

          <Box component="form" onSubmit={(e) => {
            e.preventDefault();
            if (mode === 'signin' || mode === 'verify') run(async () => {
              const r = await api.login(email, password);
              if (r.signedOutDevice) alert(f(c.acct.signedOutOther, { device: r.signedOutDevice }));
              onDone();
            });
            if (mode === 'signup') run(async () => { const r = await api.register(email, password, name, lang); setInfo(f(r?.approval ? c.acct.verifySentApproval : c.acct.verifySent, { email })); });
            if (mode === 'forgot') run(async () => { await api.forgot(email); setInfo(c.acct.resetSent); });
            if (mode === 'reset') run(async () => { await api.reset(token ?? '', password); setInfo(c.acct.passwordChanged); go('/signin'); });
          }}>
            <Stack spacing={2}>
              {mode === 'signup' && (
                <TextField label={c.acct.name} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
              )}
              {mode !== 'reset' && (
                <TextField label={c.acct.email} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                  autoComplete="email" slotProps={{ htmlInput: { dir: 'ltr', 'data-testid': 'email' } }} />
              )}
              {mode !== 'forgot' && (
                <PasswordField label={mode === 'reset' ? c.acct.newPassword : c.acct.password} value={password}
                  onChange={(e) => setPassword(e.target.value)} required
                  helperText={mode === 'signup' || mode === 'reset' ? c.acct.passwordHint : undefined}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  slotProps={{ htmlInput: { minLength: mode === 'signin' ? 1 : 8, dir: 'ltr', 'data-testid': 'password' } }} />
              )}
              <Button type="submit" variant="contained" size="large" disabled={busy} data-testid="auth-submit">
                {mode === 'signup' ? c.acct.signUp : mode === 'forgot' ? c.acct.sendLink : mode === 'reset' ? c.acct.setPassword : c.acct.signIn}
              </Button>
            </Stack>
          </Box>

          {unverified && (
            <Button sx={{ mt: 1 }} onClick={() => run(async () => { await api.resendVerification(email); setInfo(f(c.acct.verifySent, { email })); })}>
              {c.acct.resend}
            </Button>
          )}
          <Stack spacing={1} sx={{ mt: 3 }}>
            {(mode === 'signin' || mode === 'verify') && <>
              <Link component="button" onClick={() => go('/forgot')} sx={{ alignSelf: 'flex-start' }}>{c.acct.forgot}</Link>
              <Typography variant="body2">{c.acct.noAccount} <Link component="button" onClick={() => go('/signup')}>{c.acct.signUp}</Link></Typography>
            </>}
            {(mode === 'signup' || mode === 'forgot') && (
              <Typography variant="body2">{c.acct.haveAccount} <Link component="button" onClick={() => go('/signin')}>{c.acct.signIn}</Link></Typography>
            )}
          </Stack>
        </CardContent>
      </Card>
    </Container>
  );
}
