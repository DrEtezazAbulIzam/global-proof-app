import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, Container, Dialog, DialogActions, DialogContent, DialogTitle, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/SearchRounded';
import OpenInNewIcon from '@mui/icons-material/OpenInNewRounded';
import HistoryIcon from '@mui/icons-material/HistoryEduRounded';
import PageHeader from '../components/PageHeader';
import { api, type ReportRecord } from '../api';
import { useI18n } from '../i18n';
import { useErrorText } from './Auth';

export default function History() {
  const { c } = useI18n();
  const errText = useErrorText();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<ReportRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ReportRecord | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      api.reports(q).then((r) => { setItems(r.items); setError(null); }).catch((e) => setError(errText(e)));
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <PageHeader icon={<HistoryIcon />} title={c.acct.history} />
      <TextField fullWidth size="small" placeholder={c.acct.search} value={q} onChange={(e) => setQ(e.target.value)} sx={{ mb: 2 }}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> } }} />
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}
      {items && items.length === 0 && <Typography color="text.secondary">{c.acct.noReports}</Typography>}
      <Stack spacing={1.5}>
        {items?.map((r) => (
          <Card key={r.reference} data-testid="history-item"
            sx={{ borderInlineStart: `5px solid ${r.revoked ? '#E5484D' : r.passed ? '#9AB000' : '#703E98'}` }}>
            <CardContent sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap', py: 2 }}>
              <Box sx={{ flex: 1, minWidth: { xs: '100%', sm: 220 } }}>
                <Typography dir="ltr" sx={{ fontWeight: 700, textAlign: 'start', wordBreak: 'break-word' }}>{r.file_name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  <span dir="ltr">{r.reference}</span> · {r.report_date} · {r.reviewer_name}
                </Typography>
              </Box>
              <Chip label={`${c.report.qualityScore}: ${r.score}`} color={r.passed ? 'secondary' : 'default'} />
              {r.revoked && <Chip label={c.acct.withdrawn} color="error" variant="outlined" />}
              <Button size="small" endIcon={<OpenInNewIcon />} href={r.verify_url} target="_blank" rel="noopener">{c.acct.open}</Button>
              {!r.revoked && (
                <Button size="small" color="error" onClick={() => setConfirm(r)} data-testid="withdraw">{c.acct.withdraw}</Button>
              )}
            </CardContent>
          </Card>
        ))}
      </Stack>

      {/* cancelling keeps the report; only its verification page changes */}
      <Dialog open={!!confirm} onClose={() => setConfirm(null)} maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>{c.acct.withdrawTitle}</DialogTitle>
        <DialogContent><Typography color="text.secondary" sx={{ lineHeight: 1.8 }}>{c.acct.withdrawText}</Typography></DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          <Button color="inherit" onClick={() => setConfirm(null)}>{c.acct.keepReport}</Button>
          <Button variant="contained" color="error" data-testid="confirm-withdraw" onClick={async () => {
            const r = confirm!; setConfirm(null);
            try {
              await api.withdrawReport(r.reference);
              setItems((xs) => xs?.map((x) => (x.reference === r.reference ? { ...x, revoked: true } : x)) ?? null);
            } catch (e) { setError(errText(e)); }
          }}>{c.acct.withdraw}</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
