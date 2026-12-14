import { useEffect, useState } from 'react';
import { Button, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import OfflineIcon from '@mui/icons-material/OfflinePinRounded';
import { useI18n } from '../i18n';
import { save } from '../storage';
import { startOfflineDownload } from './ModelPrefetch';

/** Account page: is offline checking on this device? Download it or free the space. */
export default function OfflineCard() {
  const { c } = useI18n();
  const [ready, setReady] = useState<boolean | null>(null);
  const refresh = () => import('../engine').then((e) => e.modelCached()).then(setReady);
  useEffect(() => {
    refresh();
    const on = () => refresh();
    window.addEventListener('gp-offline-ready', on);
    return () => window.removeEventListener('gp-offline-ready', on);
  }, []);
  if (ready === null) return null;
  return (
    <Card sx={{ mb: 2 }} data-testid="offline-card">
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
          <OfflineIcon color="primary" /><Typography variant="h6" sx={{ flex: 1 }}>{c.app.offlineAskTitle}</Typography>
          <Chip size="small" color={ready ? 'success' : 'default'} label={ready ? c.app.offlineOn : c.app.offlineOff} />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5, lineHeight: 1.8 }}>
          {ready ? c.app.offlineOnHint : c.app.offlineOffHint}
        </Typography>
        {ready
          ? <Button color="error" variant="outlined" data-testid="offline-delete" onClick={async () => {
              await (await import('../engine')).deleteModel(); save('offlineModel', 'later'); refresh();
            }}>{c.app.offlineDelete}</Button>
          : <Button variant="contained" data-testid="offline-download" disabled={!navigator.onLine}
              onClick={startOfflineDownload}>{c.app.offlineDownload}</Button>}
      </CardContent>
    </Card>
  );
}
