import { FS } from '../theme';
import Serial from '../components/Serial';
import { DataTable, ViewToggle, useView, type Column } from '../components/DataTable';
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, Container, Dialog, IconButton, Tooltip, DialogActions, DialogContent, DialogTitle, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/SearchRounded';
import OpenInNewIcon from '@mui/icons-material/OpenInNewRounded';
import HistoryIcon from '@mui/icons-material/HistoryEduRounded';
import PageHeader from '../components/PageHeader';
import { api, type ReportRecord } from '../api';
import { useI18n } from '../i18n';
import { useErrorText } from './Auth';
import { deleteCheck, listChecks, type SavedSummary } from '../savedChecks';
import { syncLibrary } from '../library';
import { useUser } from '../useUser';
import { go } from '../route';
import FileIcon from '@mui/icons-material/PictureAsPdfRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import MarkedIcon from '@mui/icons-material/RateReviewRounded';
import ReportIcon from '@mui/icons-material/AssignmentRounded';
import OpenIcon from '@mui/icons-material/FolderOpenRounded';

/** status colours of the start stripe, the same on cards and table rows */
const STRIPE = { done: '#703E98', checking: '#D9730D', passed: '#9AB000', revoked: '#E5484D' };

export default function History() {
  const { c, f, lang } = useI18n();
  const errText = useErrorText();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<ReportRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ReportRecord | null>(null);
  const user = useUser();
  const [files, setFiles] = useState<SavedSummary[] | null>(null);
  const [delFile, setDelFile] = useState<SavedSummary | null>(null);
  useEffect(() => {
    if (!user) return;
    const refresh = () => { listChecks(user.email).then(setFiles); };
    refresh(); syncLibrary();
    window.addEventListener('gp-library', refresh);
    return () => window.removeEventListener('gp-library', refresh);
  }, [user]);
  const needNet = new URLSearchParams(location.hash.split('?')[1] ?? '').has('offline');
  const openFailed = new URLSearchParams(location.hash.split('?')[1] ?? '').has('openFailed');
  const shownFiles = files?.filter((x) => !q || `${x.fileName} ${x.reference}`.toLowerCase().includes(q.toLowerCase())) ?? [];
  const [view, setView] = useView('library');
  const openRef = (x: SavedSummary, v?: string) => go(`/open?ref=${encodeURIComponent(x.reference)}${v ? `&view=${v}` : ''}`);
  const fileCols: Column<SavedSummary>[] = [
    { key: 'file', label: c.app.colFile, sort: (x) => x.fileName.toLowerCase(),
      render: (x) => <Box dir="ltr" sx={{ fontWeight: 700, textAlign: 'start', wordBreak: 'break-word', minWidth: 140 }}>{x.fileName}</Box> },
    { key: 'date', label: c.app.colDate, sort: (x) => x.savedAt, nowrap: true, render: (x) => <bdi>{when(x.savedAt)}</bdi> },
    { key: 'errors', label: c.app.colErrors, sort: (x) => x.errors ?? 0,
      render: (x) => <Box component="span" sx={{ color: '#D9730D', fontWeight: 800 }}>{x.reviewing ? '—' : x.errors}</Box> },
    { key: 'versions', label: c.app.reportVersions, sort: (x) => x.exports?.length ?? 0,
      render: (x) => <Box component="span" sx={{ color: '#703E98', fontWeight: 800 }}>{x.exports?.length ?? 0}</Box> },
    { key: 'status', label: c.app.colStatus, sort: (x) => (x.reviewing ? 0 : 1), nowrap: true,
      render: (x) => <Chip size="small" label={x.reviewing ? c.app.stillChecking : c.app.statusDone}
        sx={{ fontWeight: 700, color: '#fff', bgcolor: x.reviewing ? STRIPE.checking : STRIPE.done }} /> },
    { key: 'actions', label: c.app.colActions, nowrap: true, render: (x) => (
      <Box sx={{ display: 'flex', gap: 0.25 }}>
        <Tooltip title={c.app.openFile}><IconButton size="small" color="primary" data-testid="t-open-check" onClick={() => openRef(x)}><OpenIcon /></IconButton></Tooltip>
        <Tooltip title={c.app.openOriginal}><IconButton size="small" data-testid="t-open-plain" onClick={() => openRef(x, 'file')}><FileIcon /></IconButton></Tooltip>
        <Tooltip title={c.app.openCorrected}><IconButton size="small" data-testid="t-open-marked" onClick={() => openRef(x, 'marked')}><MarkedIcon /></IconButton></Tooltip>
        <Tooltip title={c.app.openReport}><IconButton size="small" data-testid="t-open-report" onClick={() => openRef(x, 'report')}><ReportIcon /></IconButton></Tooltip>
        <Tooltip title={c.app.deleteFile}><IconButton size="small" color="error" onClick={() => setDelFile(x)}><DeleteIcon /></IconButton></Tooltip>
      </Box>) },
  ];
  const reportStripe = (r: ReportRecord) => (r.revoked ? STRIPE.revoked : r.passed ? STRIPE.passed : STRIPE.done);
  const reportCols: Column<ReportRecord>[] = [
    { key: 'file', label: c.app.colFile, sort: (r) => r.file_name.toLowerCase(),
      render: (r) => <Box dir="ltr" sx={{ fontWeight: 700, textAlign: 'start', wordBreak: 'break-word', minWidth: 140 }}>{r.file_name}</Box> },
    { key: 'ref', label: c.report.reference, sort: (r) => r.reference, nowrap: true, render: (r) => <Box dir="ltr" sx={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: FS.tiny }}>{r.reference}</Box> },
    { key: 'date', label: c.app.colDate, sort: (r) => r.report_date, nowrap: true, render: (r) => <bdi>{r.report_date}</bdi> },
    { key: 'reviewer', label: c.report.reviewer, sort: (r) => r.reviewer_name ?? '', render: (r) => r.reviewer_name },
    { key: 'score', label: c.report.qualityScore, sort: (r) => r.score, render: (r) => <Box component="span" sx={{ fontWeight: 800, color: r.passed ? '#5E7A00' : '#703E98' }}>{r.score}</Box> },
    { key: 'status', label: c.app.colStatus, sort: (r) => (r.revoked ? 0 : r.passed ? 2 : 1), nowrap: true,
      render: (r) => <Chip size="small" sx={{ fontWeight: 700, color: '#fff', bgcolor: reportStripe(r) }}
        label={r.revoked ? c.acct.withdrawn : r.passed ? c.report.pass : c.report.fail} /> },
    { key: 'actions', label: c.app.colActions, nowrap: true, render: (r) => (
      <Box sx={{ display: 'flex', gap: 0.25 }}>
        {files?.some((x) => x.reference === r.reference) && (
          <Tooltip title={c.app.openTheFile}><IconButton size="small" color="primary" onClick={() => go(`/open?ref=${encodeURIComponent(r.reference)}`)}><OpenIcon /></IconButton></Tooltip>)}
        <Tooltip title={c.acct.verifyPage}><IconButton size="small" href={r.verify_url} target="_blank" rel="noopener"><OpenInNewIcon /></IconButton></Tooltip>
        {!r.revoked && <Tooltip title={c.acct.withdraw}><IconButton size="small" color="error" onClick={() => setConfirm(r)}><DeleteIcon /></IconButton></Tooltip>}
      </Box>) },
  ];
  const when = (iso: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SY-u-nu-latn' : lang === 'tr' ? 'tr-TR' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

  useEffect(() => {
    const t = setTimeout(() => {
      // without a connection: the last list received (q empty), with a note
      api.reportsKept(q).then((r) => { setItems(r.data.items); setError(r.savedAt ? f(c.app.offlineSavedAt, { date: new Date(r.savedAt).toLocaleString(lang === 'ar' ? 'ar-SY-u-nu-latn' : lang) }) : null); })
        .catch((e) => setError(errText(e)));
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <Container maxWidth={view === 'table' ? 'lg' : 'md'} sx={{ py: { xs: 2.5, md: 4 } }}>
      <PageHeader icon={<HistoryIcon />} title={c.acct.history} />
      <TextField fullWidth size="small" placeholder={c.acct.search} value={q} onChange={(e) => setQ(e.target.value)} sx={{ mb: 2 }}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> } }} />
      <Box sx={{ mb: 2.5 }}><ViewToggle value={view} onChange={setView} labels={{ cards: c.app.viewCards, table: c.app.viewTable }} /></Box>

      {/* checked files kept on this device: open again, change the report, export again */}
      <Typography variant="h6" sx={{ fontWeight: 800, mb: 0.5 }}>{c.app.myFiles}</Typography>
      {needNet && <Alert severity="info" sx={{ mb: 1.5 }}>{c.app.libraryNeedsNet}</Alert>}
      {openFailed && <Alert severity="error" sx={{ mb: 1.5 }}>{c.app.openFailed}</Alert>}
      {files && shownFiles.length === 0 && <Typography color="text.secondary" sx={{ mb: 3 }}>{c.app.noFiles}</Typography>}
      {view === 'table' && shownFiles.length > 0 && (
        <Box sx={{ mb: 4 }}><DataTable testid="files-table" rows={shownFiles} columns={fileCols} rowKey={(x) => x.reference}
          stripe={(x) => (x.reviewing ? STRIPE.checking : STRIPE.done)} /></Box>)}
      {view === 'cards' && <Stack spacing={1.5} sx={{ mb: 4 }}>
        {shownFiles.map((x, i) => (
          <Card key={x.reference} data-testid="saved-check" sx={{ borderInlineStart: `5px solid ${x.reviewing ? STRIPE.checking : STRIPE.done}` }}>
            <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
              <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
                <Serial n={i + 1} />
                <Box sx={{ width: 44, height: 44, borderRadius: '14px', display: { xs: 'none', sm: 'grid' }, placeItems: 'center', bgcolor: '#EFE8F5', color: 'primary.main', flexShrink: 0 }}><FileIcon /></Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography dir="ltr" noWrap sx={{ fontWeight: 700, textAlign: 'start' }}>{x.fileName}</Typography>
                  <Typography variant="body2" color="text.secondary"><bdi>{when(x.savedAt)}</bdi></Typography>
                  {x.reviewing
                    ? <Typography variant="body2" sx={{ fontWeight: 800, color: '#B26A00' }} data-testid="still-checking">{c.app.stillChecking}</Typography>
                    : <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {c.app.errorsFoundLabel}: <Box component="span" sx={{ color: '#D9730D', fontWeight: 800 }}>{x.errors}</Box>
                    </Typography>}
                  {/* the report versions: each export on its own line */}
                  {!!x.exports?.length && (
                    <Box sx={{ mt: 0.75 }} data-testid="report-versions">
                      <Typography variant="body2" sx={{ fontWeight: 800 }}>
                        {c.app.reportVersions}: <Box component="span" sx={{ color: '#703E98' }}>{x.exports.length}</Box>
                      </Typography>
                      {x.exports.map((e, k) => (
                        <Typography key={k} variant="body2" color="text.secondary" sx={{ display: 'flex', gap: 1 }}>
                          <Box component="span" sx={{ fontWeight: 800, color: e.kind === 'pdf' ? '#D32F2F' : '#1F6FEB', minWidth: 46 }}>
                            {e.kind === 'pdf' ? 'PDF' : 'Word'}
                          </Box>
                          <bdi>{when(e.at)}</bdi>
                        </Typography>
                      ))}
                    </Box>
                  )}
                </Box>
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, mt: 1.25 }}>
                <Button variant="contained" size="small" sx={{ borderRadius: '14px' }} data-testid="open-check"
                  onClick={() => go(`/open?ref=${encodeURIComponent(x.reference)}`)}>{c.app.openFile}</Button>
                <Button variant="outlined" size="small" sx={{ borderRadius: '14px' }} startIcon={<FileIcon />} data-testid="open-plain"
                  onClick={() => go(`/open?ref=${encodeURIComponent(x.reference)}&view=file`)}>{c.app.openOriginal}</Button>
                <Button variant="outlined" size="small" sx={{ borderRadius: '14px' }} startIcon={<MarkedIcon />} data-testid="open-marked-file"
                  onClick={() => go(`/open?ref=${encodeURIComponent(x.reference)}&view=marked`)}>{c.app.openCorrected}</Button>
                <Button variant="outlined" size="small" sx={{ borderRadius: '14px' }} startIcon={<ReportIcon />} data-testid="open-report"
                  onClick={() => go(`/open?ref=${encodeURIComponent(x.reference)}&view=report`)}>{c.app.openReport}</Button>
                <Button size="small" color="error" startIcon={<DeleteIcon />} sx={{ gridColumn: '1 / -1', justifySelf: 'end' }}
                  onClick={() => setDelFile(x)}>{c.app.deleteFile}</Button>
              </Box>
            </CardContent>
          </Card>
        ))}
      </Stack>}

      <Typography variant="h6" sx={{ fontWeight: 800, mb: 1.5 }}>{c.app.issuedReports}</Typography>
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}
      {items && items.length === 0 && <Typography color="text.secondary">{c.acct.noReports}</Typography>}
      {view === 'table' && !!items?.length && (
        <DataTable testid="reports-table" rows={items} columns={reportCols} rowKey={(r) => r.reference} stripe={reportStripe} />)}
      {view === 'cards' && <Stack spacing={1.5}>
        {items?.map((r, i) => (
          <Card key={r.reference} data-testid="history-item" sx={{ borderInlineStart: `5px solid ${reportStripe(r)}` }}>
            <CardContent sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap', py: 2 }}>
              <Serial n={i + 1} />
              <Box sx={{ flex: 1, minWidth: { xs: 'calc(100% - 44px)', sm: 220 } }}>
                <Typography dir="ltr" sx={{ fontWeight: 700, textAlign: 'start', wordBreak: 'break-word' }}>{r.file_name}</Typography>
                <Typography variant="body2" color="text.secondary" dir="ltr" sx={{ textAlign: 'start' }}>{r.reference}</Typography>
                <Typography variant="body2" color="text.secondary"><bdi>{r.report_date}</bdi></Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{r.reviewer_name}</Typography>
              </Box>
              <Chip label={`${c.report.qualityScore}: ${r.score}`} color={r.passed ? 'secondary' : 'default'} />
              {r.revoked && <Chip label={c.acct.withdrawn} color="error" variant="outlined" />}
              {/* the checked file itself, from this device (works offline); the verification page needs the internet */}
              {files?.some((x) => x.reference === r.reference) && (
                <Button size="small" variant="contained" onClick={() => go(`/open?ref=${encodeURIComponent(r.reference)}`)}>{c.app.openTheFile}</Button>
              )}
              <Button size="small" endIcon={<OpenInNewIcon />} href={r.verify_url} target="_blank" rel="noopener">{c.acct.verifyPage}</Button>
              {!r.revoked && (
                <Button size="small" color="error" onClick={() => setConfirm(r)} data-testid="withdraw">{c.acct.withdraw}</Button>
              )}
            </CardContent>
          </Card>
        ))}
      </Stack>}

      <Dialog open={!!delFile} onClose={() => setDelFile(null)} maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>{c.app.deleteFile}</DialogTitle>
        <DialogContent><Typography sx={{ lineHeight: 1.8 }}>{c.app.deleteFileText}</Typography></DialogContent>
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 2.5, gap: 1 }}>
          <Button color="inherit" onClick={() => setDelFile(null)}>{c.app.cancel}</Button>
          <Button variant="contained" color="error" onClick={async () => {
            const x = delFile!; setDelFile(null);
            await deleteCheck(x.reference); setFiles((xs) => xs?.filter((y) => y.reference !== x.reference) ?? null);
          }}>{c.app.deleteFile}</Button>
        </DialogActions>
      </Dialog>

      {/* cancelling keeps the report; only its verification page changes */}
      <Dialog open={!!confirm} onClose={() => setConfirm(null)} maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>{c.acct.withdrawTitle}</DialogTitle>
        <DialogContent><Typography sx={{ lineHeight: 1.8 }}>{c.acct.withdrawText}</Typography></DialogContent>
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 2.5, gap: 1 }}>
          <Button color="inherit" onClick={() => setConfirm(null)}>{c.acct.keepReport}</Button>
          <Button variant="contained" color="error" data-testid="confirm-withdraw" onClick={async () => {
            const r = confirm!; setConfirm(null);
            try {
              const res = await api.withdrawReport(r.reference);
              setItems((xs) => (res.freed ? xs?.filter((x) => x.reference !== r.reference)
                : xs?.map((x) => (x.reference === r.reference ? { ...x, revoked: true } : x))) ?? null);
            } catch (e) { setError(errText(e)); }
          }}>{c.acct.withdraw}</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
