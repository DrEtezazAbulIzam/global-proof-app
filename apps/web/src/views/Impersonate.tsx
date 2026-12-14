import { useEffect, useState } from 'react';
import { Alert, CircularProgress, Container } from '@mui/material';
import { adoptSession } from '../api';
import { useI18n } from '../i18n';

/** Opened from the admin dashboard ("sign in as this user"): the session comes in the address, once. */
export default function Impersonate({ data, self = false, embed = false, onDone }: { data: string | null; self?: boolean; embed?: boolean; onDone: () => void }) {
  const { c, setLang } = useI18n();
  const [bad, setBad] = useState(false);
  useEffect(() => {
    try {
      const t = JSON.parse(decodeURIComponent(escape(atob(data ?? ''))));
      if (!t?.access_token || !t?.user) throw new Error('bad');
      // self: the administrator's own session for checking files inside the dashboard (no "signed in as" banner)
      adoptSession(t, !self);
      if (embed) { try { sessionStorage.setItem('globalproof:embed', '1'); } catch { /* private mode */ } }
      if (['ar', 'en', 'tr'].includes(t.user.language)) setLang(t.user.language);   // the user's own language
      history.replaceState(null, '', location.pathname);   // the token does not stay in the address bar or history
      onDone();
    } catch { setBad(true); }
  }, [data, self, embed, onDone, setLang]);
  return (
    <Container maxWidth="sm" sx={{ py: 6, textAlign: 'center' }}>
      {bad ? <Alert severity="error">{c.acct.err_invalid_or_expired_link}</Alert> : <CircularProgress />}
    </Container>
  );
}
