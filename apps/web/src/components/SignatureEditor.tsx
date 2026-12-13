import { useState } from 'react';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useUser } from '../useUser';
import { useErrorText } from '../views/Auth';
import SignaturePad from './SignaturePad';

/** Draw or upload the reviewer's signature once; it is saved in the account. */
export default function SignatureEditor({ onSaved }: { onSaved?: () => void }) {
  const { c } = useI18n();
  const user = useUser();
  const errText = useErrorText();
  const [draft, setDraft] = useState<string | null>(user?.signature ?? null);
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = (draft ?? null) !== (user?.signature ?? null);

  return (
    <Stack spacing={1.5}>
      <Typography variant="body2" color="text.secondary">{c.app.signatureHint}</Typography>
      <SignaturePad value={draft} onChange={(v) => { setDraft(v); setState(null); }} label={false} />
      {state && <Alert severity={state.ok ? 'success' : 'error'}>{state.text}</Alert>}
      <Button variant="contained" disabled={!changed || busy} data-testid="save-signature"
        onClick={async () => {
          setBusy(true);
          try {
            await api.updateMe({ signature: draft ?? '' });
            setState({ ok: true, text: c.app.saved });
            onSaved?.();
          } catch (e) { setState({ ok: false, text: errText(e) }); } finally { setBusy(false); }
        }}>
        {c.app.save}
      </Button>
    </Stack>
  );
}
