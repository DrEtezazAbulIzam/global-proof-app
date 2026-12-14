import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Snackbar } from '@mui/material';
import type { CheckOptions, DocText, Finding, Level } from '@global-proof/core';
import TopBar from './components/TopBar';
import Home from './views/Home';
import Checking from './views/Checking';
import Review from './views/Review';
import Report from './views/Report';
import { openPdf, readPdf, runCheck, type PdfDocument, type RunProgress } from './engine';
import { useI18n } from './i18n';
import { load } from './storage';
import Auth from './views/Auth';
import History from './views/History';
import Account from './views/Account';
import Support from './views/Support';
import Impersonate from './views/Impersonate';
import UpdateChecker from './components/UpdateChecker';
import ModelPrefetch from './components/ModelPrefetch';
import BottomNav, { BOTTOM_NAV_HEIGHT, useBottomNav } from './components/BottomNav';
import Standards from './views/Standards';
import MyStats from './views/MyStats';
import Write from './views/Write';
import { go, useRoute } from './route';
import { useUser } from './useUser';
import { api, currentUser } from './api';
import type { Selection } from './selection';
import { startServerLevels, toFindings, type ServerState } from './serverLevels';

export type Status = 'pending' | 'accepted' | 'rejected';

export interface Session {
  fileName: string;
  bytes: Uint8Array;
  pdf: PdfDocument;
  doc: DocText;
  findings: Finding[];
  status: Record<string, Status>;
  edits: Record<string, string>;
  options: CheckOptions;
  reference: string;
  /** what goes into the report, per level (see selection.ts) */
  selection: Selection;
  /** error kinds left out of the report, per level (e.g. spacing) */
  excluded?: Partial<Record<Level, string[]>>;
  /** levels 3-4 job on the server, if asked for */
  server?: ServerState;
  /** pages with (almost) no text layer — usually images or scans; they cannot be checked */
  textlessPages: number[];
}

type Stage = 'home' | 'checking' | 'review' | 'report';

/** Pages whose text layer is (almost) empty: images or scanned pages. */
function textless(doc: DocText): number[] {
  const chars = new Array<number>(doc.pages).fill(0);
  for (let i = 0; i < doc.text.length; i++) {
    if (doc.boxes[i] && /\S/.test(doc.text[i])) chars[doc.lines[2 * i] - 1]++;
  }
  return chars.map((n, i) => (n < 20 ? i + 1 : 0)).filter(Boolean);
}

function newReference() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rnd = Array.from(crypto.getRandomValues(new Uint8Array(4))).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `GP-${ymd}-${rnd}`;
}

export default function App() {
  const { c, f, lang } = useI18n();
  const [stage, setStage] = useState<Stage>('home');
  const [session, setSession] = useState<Session | null>(null);
  const [progress, setProgress] = useState<RunProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const route = useRoute();
  const phone = useBottomNav();
  // refresh the profile (name, signature) from the server when online; offline keeps the cached copy
  useEffect(() => { if (currentUser()) api.me().catch(() => {}); }, []);
  // every new screen starts at the top
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, [stage, route.path]);
  const user = useUser();

  // levels 3-4: poll the server job, then add its findings to the session
  const jobId = session?.server?.jobId;
  const jobActive = session?.server?.status === 'queued' || session?.server?.status === 'running';
  useEffect(() => {
    if (!jobId || !jobActive) return;
    let stop = false;
    const tick = async () => {
      try {
        const j = await api.styleJob(jobId);
        if (stop) return;
        if (j.status === 'done') {
          setSession((s) => {
            if (!s || s.server?.jobId !== jobId) return s;
            const extra = toFindings(s.doc, j.results, s.findings);
            const status = { ...s.status };
            extra.forEach((x) => { status[x.id] = 'pending'; });
            return { ...s, findings: [...s.findings, ...extra], status, server: { ...s.server, status: 'done', progress: j.total, total: j.total } };
          });
          api.deleteStyleJob(jobId).catch(() => {});
          return;
        }
        setSession((s) => (s && s.server?.jobId === jobId
          ? { ...s, server: { ...s.server, status: j.status === 'error' ? 'error' : j.status, progress: j.progress, total: j.total, ahead: j.ahead } } : s));
        if (j.status !== 'error') setTimeout(tick, 3000);
      } catch {
        if (!stop) setTimeout(tick, 6000); // offline for a moment: keep trying
      }
    };
    tick();
    return () => { stop = true; };
  }, [jobId, jobActive]);

  // levels 3-4 could not start (offline, or the AI server was down): try again, by hand or when back online
  const retrying = useRef(false);
  const retryServer = useCallback(async () => {
    const s = session;
    if (!s || retrying.current || !(s.server?.status === 'unavailable' || s.server?.status === 'error')) return;
    retrying.current = true;
    try {
      const server = await startServerLevels(s.doc, s.options.levels, lang, s.options.dialect);
      if (server) setSession((x) => (x && x.reference === s.reference ? { ...x, server } : x));
    } finally { retrying.current = false; }
  }, [session, lang]);
  useEffect(() => {
    window.addEventListener('online', retryServer);
    return () => window.removeEventListener('online', retryServer);
  }, [retryServer]);

  async function start(file: File, options: CheckOptions) {
    setError(null);
    setStage('checking');
    setFileName(file.name);
    setProgress({ stage: 'extract', done: 0, total: 1 });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pdf = await openPdf(bytes);
      const doc = await readPdf(pdf);
      if (doc.words < 15 * doc.pages) throw new Error(c.app.scannedPdf);
      const dictionary = load<string[]>('dictionary', []);
      const opts = { ...options, dictionary };
      const findings = await runCheck(doc, opts, setProgress);
      const status: Record<string, Status> = {};
      findings.forEach((x) => { status[x.id] = 'pending'; });
      const server = await startServerLevels(doc, opts.levels, lang, opts.dialect);
      setSession({ fileName: file.name, bytes, pdf, doc, findings, status, edits: {}, options: opts, reference: newReference(), selection: {}, server, textlessPages: textless(doc) });
      setStage('review');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStage('home');
    }
  }

  function reset() {
    setSession(null);
    setStage('home');
  }

  const p = route.path;
  const token = route.query.get('token');
  const page =
    p === '/signin' || p === '/signup' || p === '/forgot' ? <Auth mode={p.slice(1) as 'signin'} onDone={() => go('/')} />
    : p === '/impersonate' ? <Impersonate data={route.query.get('s')} onDone={() => go('/')} />
    : p === '/reset-password' ? <Auth mode="reset" token={token} onDone={() => go('/')} />
    : p === '/verify-email' ? <Auth mode="verify" token={token} onDone={() => go('/')} />
    : p === '/support' ? <Support />
    : p === '/standards' ? <Standards />
    // an account is required for everything else: each report belongs to one reviewer
    : !user ? <Auth mode="signin" onDone={() => go(p === '/signin' ? '/' : p)} />
    : p === '/history' ? <History />
    : p === '/stats' ? <MyStats />
    : p === '/write' ? <Write />
    : p === '/account' ? <Account />
    : null;

  // phones: bottom navigation for signed-in users (not while a file is being checked)
  const showNav = phone && !!user && stage !== 'checking' && !['/signin', '/signup', '/forgot', '/reset-password', '/verify-email', '/impersonate'].includes(p);

  return (
    <>
      <TopBar onHome={stage === 'checking' ? undefined : () => go('/')} />
      <Box key={p + (page ? '' : stage)} className="tq-page" sx={{ pb: showNav ? `calc(${BOTTOM_NAV_HEIGHT + 16}px + env(safe-area-inset-bottom, 0px))` : 0 }}>
      {page}
      {!page && <>
      {stage === 'home' && <Home onStart={start} />}
      {stage === 'checking' && progress && <Checking progress={progress} fileName={fileName} />}
      {stage === 'review' && session && (
        <Review session={session} onChange={setSession} onReport={() => setStage('report')} onNew={reset} onRetryServer={retryServer} />
      )}
      {stage === 'report' && session && (
        <Report session={session} onBack={() => setStage('review')} />
      )}
      </>}
      </Box>
      {showNav && <BottomNav path={p} />}
      <UpdateChecker />
      <ModelPrefetch active={!!user && !['/signin', '/signup', '/forgot', '/reset-password', '/verify-email'].includes(p)} aboveNav={showNav} />
      <Snackbar open={!!error} onClose={() => setError(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="error" variant="filled" onClose={() => setError(null)}>
          {error === c.app.scannedPdf ? error : f(c.app.error, { message: error ?? '' })}
        </Alert>
      </Snackbar>
    </>
  );
}
