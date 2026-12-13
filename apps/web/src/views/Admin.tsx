import { useEffect, useState } from 'react';
import { Box, Button, Card, CardContent, Chip, Container, InputAdornment, Stack, Tab, Tabs, TextField, Typography, alpha } from '@mui/material';
import AdminIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import SearchIcon from '@mui/icons-material/SearchRounded';
import { api, type AdminTicket, type AdminUser } from '../api';
import PageHeader from '../components/PageHeader';
import { useI18n } from '../i18n';
import { useUser } from '../useUser';

/** Administration: numbers at a glance, users (disable, make admin) and support messages. */
export default function Admin() {
  const { c } = useI18n();
  const me = useUser();
  const [tab, setTab] = useState<'users' | 'tickets'>('users');
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [tickets, setTickets] = useState<AdminTicket[]>([]);
  const [q, setQ] = useState('');
  const fmt = (d: string) => new Date(d).toLocaleDateString('en-GB');

  const load = () => {
    api.adminStats().then(setStats).catch(() => {});
    api.adminTickets().then(setTickets).catch(() => {});
  };
  useEffect(load, []);
  useEffect(() => { const t = setTimeout(() => api.adminUsers(q).then(setUsers).catch(() => {}), 250); return () => clearTimeout(t); }, [q]);

  if (me?.role !== 'admin') return null;
  const tiles: [string, number | undefined][] = [
    [c.app.users, stats?.users], [c.app.reportsCount, stats?.reports], [c.app.activeDevices, stats?.active_devices], [c.app.openTickets, stats?.open_tickets],
  ];
  return (
    <Container maxWidth="md" sx={{ py: 4 }} className="tq-page">
      <PageHeader icon={<AdminIcon />} title={c.app.admin} />
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1.5, mb: 3 }} data-testid="admin-stats">
        {tiles.map(([label, v]) => (
          <Box key={label} sx={{ flex: '1 1 140px', p: 2, borderRadius: '16px', bgcolor: (t) => alpha(t.palette.primary.main, 0.06) }}>
            <Typography sx={{ fontSize: 13, opacity: 0.8 }}>{label}</Typography>
            <Typography sx={{ fontSize: 28, fontWeight: 800 }}>{v ?? '—'}</Typography>
          </Box>
        ))}
      </Stack>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab value="users" label={c.app.users} />
        <Tab value="tickets" label={`${c.app.tickets} (${tickets.filter((t) => t.status === 'open').length})`} />
      </Tabs>

      {tab === 'users' && (
        <>
          <TextField fullWidth size="small" placeholder={c.acct.search} value={q} onChange={(e) => setQ(e.target.value)} sx={{ mb: 2 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> } }} />
          <Stack spacing={1.2}>
            {users.map((u) => (
              <Card key={u.id}><CardContent sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap', py: '14px !important' }}>
                <Box sx={{ flex: 1, minWidth: 200 }}>
                  <Typography sx={{ fontWeight: 800 }}>{u.name || '—'} {u.role === 'admin' && <Chip size="small" label="admin" color="secondary" sx={{ ml: 1 }} />}</Typography>
                  <Typography variant="body2" color="text.secondary" dir="ltr" sx={{ textAlign: 'start' }}>{u.email}</Typography>
                  <Typography variant="caption" color="text.secondary">{c.app.reportsCount}: {u.reports} · {c.acct.devices}: {u.devices} · {fmt(u.created_at)}</Typography>
                </Box>
                {u.disabled && <Chip size="small" color="error" label={c.app.disable} />}
                {u.id !== me.id && (
                  <Stack direction="row" spacing={1}>
                    <Button size="small" color={u.disabled ? 'primary' : 'error'}
                      onClick={() => api.adminUpdateUser(u.id, { disabled: !u.disabled }).then(() => setUsers((xs) => xs.map((x) => x.id === u.id ? { ...x, disabled: !u.disabled } : x)))}>
                      {u.disabled ? c.app.enable : c.app.disable}
                    </Button>
                    {u.role !== 'admin' && (
                      <Button size="small" onClick={() => api.adminUpdateUser(u.id, { role: 'admin' }).then(() => setUsers((xs) => xs.map((x) => x.id === u.id ? { ...x, role: 'admin' } : x)))}>{c.app.makeAdmin}</Button>
                    )}
                  </Stack>
                )}
              </CardContent></Card>
            ))}
          </Stack>
        </>
      )}

      {tab === 'tickets' && (
        <Stack spacing={1.2}>
          {tickets.map((t) => (
            <Card key={t.id} sx={{ opacity: t.status === 'open' ? 1 : 0.7 }}><CardContent>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
                <Typography sx={{ fontWeight: 800, flex: 1 }}>{t.subject}</Typography>
                <Chip size="small" label={t.status === 'open' ? c.app.statusOpen : c.app.statusClosed} color={t.status === 'open' ? 'secondary' : 'default'} />
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t.name} · <span dir="ltr">{t.email}</span> · {fmt(t.created_at)}</Typography>
              <Typography sx={{ whiteSpace: 'pre-wrap', mb: 1.5 }}>{t.message}</Typography>
              <Stack direction="row" spacing={1}>
                <Button size="small" variant="outlined" href={`mailto:${t.email}?subject=${encodeURIComponent('Re: ' + t.subject)}`}>{c.acct.email}</Button>
                <Button size="small" onClick={() => api.adminUpdateTicket(t.id, { status: t.status === 'open' ? 'closed' : 'open' }).then(load)}>
                  {t.status === 'open' ? c.app.resolve : c.app.reopen}
                </Button>
              </Stack>
            </CardContent></Card>
          ))}
        </Stack>
      )}
    </Container>
  );
}
