import { FS } from './theme';
import { shareSaved } from './saveFile';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, ButtonBase, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Snackbar, Typography } from '@mui/material';
import { durationText } from './views/Checking';
import { modelCached } from './engine';
import type { CheckOptions, DocText, Finding, Level } from '@global-proof/core';
import TopBar from './components/TopBar';
import Home, { type QueueOptions } from './views/Home';
import type { QueueItem } from './views/Checking';
import Checking, { etaText, wholePercent } from './views/Checking';
import { learnServerStep, planServer } from './eta';
import { etaBegin, etaDone, etaSource } from './eta';
import { checkOnServer } from './serverCheck';
import { depthOf, shownLevel } from './selection';
import { detectDialect, properNames, touchesName } from '@global-proof/core';
import Review from './views/Review';
import Report from './views/Report';
import { CheckStopped, openPdf, readPdf, runCheck, stopCheck, type PdfDocument, type RunProgress } from './engine';
import { useI18n } from './i18n';
import { load } from './storage';
import Auth from './views/Auth';
import History from './views/History';
import Account from './views/Account';
import Support from './views/Support';
import Impersonate from './views/Impersonate';
import UpdateChecker from './components/UpdateChecker';
import BackgroundCheck from './components/BackgroundCheck';
import { notify, lightStatusBar, keepAlive, releaseAlive } from './notify';
import { saveCheck, loadCheck, checkSignature, index as savedIndex } from './savedChecks';
import { fetchCheck, syncLibrary } from './library';
import { fetchZones, proseOnly, type Zones } from './zones';
import ModelPrefetch from './components/ModelPrefetch';
import BottomNav, { BOTTOM_NAV_HEIGHT, useBottomNav } from './components/BottomNav';
import Standards from './views/Standards';
import MyStats from './views/MyStats';
import Write from './views/Write';
import { go, useRoute } from './route';
import { backOpen, useBackStep, useHardwareBack } from './back';
import { useUser } from './useUser';
import { api, currentUser, isEmbedded, isImpersonated, type StyleResult } from './api';
import type { Selection } from './selection';
import { startAddedLevels, startServerLevels, toFindings, type ServerState } from './serverLevels';
import { wordSha256 } from './word';

export type Status = 'pending' | 'accepted' | 'rejected';

export interface Session {
  /** the paper's structure from GROBID (online): only its prose is proofread */
  zones?: Zones | null;
  fileName: string;
  bytes: Uint8Array;
  /** a Word file converted to PDF on the server: the original's fingerprint (the report records it) */
  sourceSha256?: string;
  pdf: PdfDocument;
  doc: DocText;
  findings: Finding[];
  status: Record<string, Status>;
  edits: Record<string, string>;
  /** the reviewer's own words for why each finding is an error (in place of the engine's explanation) */
  notes?: Record<string, string>;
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
  /** how long the check took (seconds): levels 1-2 on this device, levels 3-4 on the server */
  /** findings the model judged not to be errors (removed from the list) */
  setAside?: number;
  /** findings LanguageTool found and the model confirmed (added) */
  confirmedByRules?: number;
  timing?: { check: number; platform: string; serverStartedAt?: number; server?: number };
  /** every time the report was exported (PDF or Word): its versions */
  exports?: { at: string; kind: 'pdf' | 'word' }[];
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

/** android / ios / web: stored with each report to compare checking times by device type */
function platformName(): string {
  if (!import.meta.env.VITE_NATIVE) return 'web';
  return /iphone|ipad|ios/i.test(navigator.userAgent) ? 'ios' : 'android';
}

function newReference() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rnd = Array.from(crypto.getRandomValues(new Uint8Array(4))).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `GP-${ymd}-${rnd}`;
}

/** Every finished check counts in the statistics, even with no report: counts and times only, never the text. */
/** The model's verdicts on the device's (and LanguageTool's) findings: not errors are set aside, confirmed rule findings join. */
function judged(s: Session, results: StyleResult[]): Session {
  const notErrors = new Set(results.filter((r) => r.type === 'verdict' && r.real === false).map((r) => r.id!));
  const confirmed = new Set(results.filter((r) => r.type === 'verdict' && r.real === true).map((r) => r.id!));
  const fromRules = proseOnly((s.server?.candidates ?? []).filter((x) => x.severity !== 'neutral' && confirmed.has(x.id) && !s.findings.some((y) => y.start < x.end && x.start < y.end)), s.zones);
  const findings = [...s.findings.filter((x) => !notErrors.has(x.id)), ...fromRules.map(shownLevel)].sort((a, b) => a.start - b.start);
  const status = { ...s.status };
  notErrors.forEach((id) => { delete status[id]; });
  fromRules.forEach((x) => { status[x.id] = 'pending'; });
  return { ...s, findings, status, setAside: (s.setAside ?? 0) + notErrors.size, confirmedByRules: (s.confirmedByRules ?? 0) + fromRules.length };
}

function recordCheck(uid: string, doc: { pages: number; words: number }, findings: { level: number; severity: string }[], t: { check?: number; server?: number }) {
  if (!currentUser() || isImpersonated()) return;
  const counts: Record<string, Record<string, number>> = {};
  for (const x of findings) {
    const lv = (counts[String(x.level)] ??= {});
    lv[x.severity] = (lv[x.severity] ?? 0) + 1;
  }
  api.recordCheck({ uid, pages: doc.pages, words: doc.words, counts, check_seconds: t.check ?? null, server_seconds: t.server ?? null, platform: platformName() }).catch(() => {});
}

export default function App() {
  const { c, f, lang } = useI18n();
  const [stage, setStage] = useState<Stage>('home');
  const stageRef = useRef<Stage>('home');
  stageRef.current = stage;
  const [session, setSession] = useState<Session | null>(null);
  const [progress, setProgress] = useState<RunProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  // several files: checked one after another; each goes into the library as soon as it is done
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const batchRun = useRef(0);
  // the checker not on this device yet: ask once per check whether to download it (about 150 MB) or check without it
  const [modelAsk, setModelAsk] = useState<((v: 'download' | 'without' | null) => void) | null>(null);
  const askModel = () => new Promise<'download' | 'without' | null>((ok) => setModelAsk(() => ok));
  const [fileName, setFileName] = useState<string>('');
  const fileNameRef = useRef('');
  const startedAt = useRef(Date.now());
  // re-read the time left every second, also while a long step sends no news
  const [, setTick] = useState(0);
  useEffect(() => {
    if (stage !== 'checking') return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [stage]);
  fileNameRef.current = fileName;
  const route = useRoute();
  const phone = useBottomNav();
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const routeRef = useRef('/');
  routeRef.current = route.path;
  // the route before this one: a file opened from the library goes back to the library
  const prevPath = useRef('/');
  const lastPath = useRef(route.path);
  useEffect(() => { prevPath.current = lastPath.current; lastPath.current = route.path; }, [route.path]);
  // the person may be on another page or in another app when a check finishes: tell them
  const announce = useCallback((title: string) => {
    notify('Global-Proof', title); // a phone notification every time a check (or levels 3-4) finishes
    if (routeRef.current !== '/' || document.visibilityState !== 'visible') setDoneMsg(title);
  }, []);
  useEffect(() => { lightStatusBar(); }, []);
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
        // the verdicts come first: the findings are shown only once the model has judged them
        if (j.status !== 'done' && j.verified) {
          setSession((s) => {
            if (!s || s.server?.jobId !== jobId || s.server.verified) return s;
            const v = judged(s, j.results);
            return { ...v, server: { ...v.server!, verified: true, status: 'running', progress: j.progress, total: j.total } };
          });
        }
        if (j.status === 'done') {
          setSession((s0) => {
            if (!s0 || s0.server?.jobId !== jobId) return s0;
            const s = s0.server?.verified ? s0 : judged(s0, j.results);
            const kept = s.findings;
            // names are never corrected, by the server either
            const names = properNames(s.doc.text);
            const extra = proseOnly(toFindings(s.doc, j.results, kept).map(shownLevel).filter((x) => !touchesName(x, names)), s.zones);
            const status = { ...s.status };
            extra.forEach((x) => { status[x.id] = 'pending'; });
            const timing = s.timing?.serverStartedAt ? { ...s.timing, server: Math.round((Date.now() - s.timing.serverStartedAt) / 1000) } : s.timing;
            if (timing?.server) learnServerStep(timing.server, j.total);
            recordCheck(s.reference, s.doc, [...kept, ...extra], { server: timing?.server });
            return { ...s, findings: [...kept, ...extra], status, timing, server: { ...s.server!, verified: true, status: 'done', progress: j.total, total: j.total } };
          });
          announce(f(c.app.bgDone, { name: fileNameRef.current }));
          return;
        }
        setSession((s) => (s && s.server?.jobId === jobId
          ? { ...s, server: { ...s.server, status: j.status === 'error' ? 'error' : j.status, progress: j.progress, total: j.total, ahead: j.ahead } } : s));
        if (j.status !== 'error') setTimeout(tick, 3000);
      } catch (e) {
        if (stop) return;
        // the job is gone (removed after a month): the review starts again
        if ((e as { status?: number }).status === 404) {
          setSession((s) => (s && s.server?.jobId === jobId ? { ...s, server: { ...s.server, status: 'unavailable' } } : s));
          return;
        }
        setTimeout(tick, 6000); // offline for a moment: keep trying
      }
    };
    tick();
    return () => { stop = true; };
  }, [jobId, jobActive]);

  // the judgement is in (or the server cannot give it): show the results
  const serverStatus = session?.server?.status;
  useEffect(() => {
    if (stage === 'checking' && session && !(serverStatus === 'queued' || serverStatus === 'running')) setStage('review');
  }, [stage, session, serverStatus]);

  // Android: keep working in the background while a check (or levels 3-4 on the server) is running
  // (a queue of files keeps it too, also while a finished file is open)
  const queued = queue.length > 0;
  const qIndex = queue.findIndex((x) => x.status === 'checking') + 1;
  const busyPct = (stage === 'checking' || queued) && progress ? Math.floor(wholePercent(progress, queued ? null : session?.server, startedAt.current, session?.timing?.serverStartedAt) / 5) * 5 : null;
  useEffect(() => {
    if (stage === 'checking' || queued) keepAlive(queued ? `${f(c.app.fileOf, { i: qIndex, n: queue.length })} · ${f(c.app.bgChecking, { name: fileName })}` : f(c.app.bgChecking, { name: fileName }),
      `${busyPct ?? 0}% · ${etaText(c, f, progress, queued ? null : session?.server, session?.timing?.serverStartedAt)}`);
    else releaseAlive();
  }, [stage, busyPct, jobActive, fileName, c, f, queued, qIndex]);

  // every check is kept on this device: it can be opened again from History, changed and exported again
  const savedSig = useRef('');
  useEffect(() => {
    if (!session || !user) return;
    const sig = checkSignature(session);
    if (sig === savedSig.current) return; // nothing that matters changed (e.g. a progress tick)
    const t = setTimeout(() => { savedSig.current = sig; saveCheck(session, user.email).then(() => syncLibrary()).catch(() => {}); }, 1500);
    return () => clearTimeout(t);
  }, [session, user]);
  // History → open a saved check
  const openRef = route.path === '/open' ? route.query.get('ref') : null;
  const openView = route.path === '/open' ? route.query.get('view') : null;
  const [firstView, setFirstView] = useState<'file' | 'plain' | null>(null);
  // where Back from an opened file leads: the library, the running queue, or Home
  const backTo = useRef<'home' | 'library' | 'queue'>('home');
  const queueRef = useRef<QueueItem[]>([]);
  queueRef.current = queue;
  useEffect(() => {
    if (!openRef) return;
    backTo.current = prevPath.current === '/history' ? 'library' : queueRef.current.length ? 'queue' : 'home';
    (async () => {
      try {
        let saved = await loadCheck(openRef);
        // saved on another device, or changed there: from the library (needs the internet once)
        if (!saved || savedIndex().find((x) => x.reference === openRef)?.newer) {
          saved = await fetchCheck(openRef).catch(() => saved);
        }
        // #/open is only a passing step: replaced, so Back never opens the file again
        if (!saved) { go('/history?offline=1', true); return; }
        const pdf = await openPdf(saved.bytes);
        const doc = await readPdf(pdf); // the text is read again from the PDF (not stored)
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { savedAt: _a, owner: _o, pages: _p, ...rest } = saved;
        setFileName(saved.fileName);
        savedSig.current = checkSignature({ ...rest, pdf, doc });
        setSession({ ...rest, findings: rest.findings.map(shownLevel), pdf, doc });
        if (rest.server?.status === 'queued' || rest.server?.status === 'running') {
          setFileName(rest.fileName); startedAt.current = Date.now();
          planServer(0, 1); setProgress({ stage: 'done', done: 1, total: 1 } as RunProgress); setStage('checking'); go('/', true); return;
        }
        // from the library: straight to the file, the file with its corrections, or the report
        if (openView === 'report') setStage('report');
        else { setFirstView(openView === 'file' ? 'plain' : openView === 'marked' ? 'file' : null); setStage('review'); }
        go('/', true);
      } catch (e) { console.error('open', e); go('/history?openFailed=1', true); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRef, openView]);

  // the library: on start, when the connection comes back, and every two minutes
  useEffect(() => {
    if (!user) return;
    syncLibrary();
    const on = () => { syncLibrary(); };
    window.addEventListener('online', on);
    const t = setInterval(on, 120000);
    return () => { window.removeEventListener('online', on); clearInterval(t); };
  }, [user]);

  // levels 3-4 could not start (offline, or the AI server was down): try again, by hand or when back online
  const retrying = useRef(false);
  const retryServer = useCallback(async () => {
    const s = session;
    if (!s || retrying.current || !(s.server?.status === 'unavailable' || s.server?.status === 'error')) return;
    retrying.current = true;
    try {
      const server = await startServerLevels(s.doc, s.options.levels, lang, s.options.dialect, s.findings, s.options);
      if (server) setSession((x) => (x && x.reference === s.reference ? { ...x, server } : x));
    } finally { retrying.current = false; }
  }, [session, lang]);
  // online means the server review, always: when the connection comes back, and every minute while it is unavailable
  useEffect(() => {
    window.addEventListener('online', retryServer);
    const t = setInterval(() => { if (navigator.onLine) retryServer(); }, 60000);
    return () => { window.removeEventListener('online', retryServer); clearInterval(t); };
  }, [retryServer]);

  /** A higher level for the file already checked: only the new level runs (on the server), nothing is uploaded
   *  again and the choices made so far stay; the same check, so the report keeps its number. */
  const [adding, setAdding] = useState(false);
  const addLevel = useCallback(async (to: 2 | 3) => {
    const s = session;
    if (!s || adding) return;
    const from = depthOf(s.options);
    if (to <= from) return;
    setAdding(true);
    try {
      const server = await startAddedLevels(s.doc, from, to, lang, s.options.dialect);
      if (!server || server.status === 'unavailable' || server.status === 'error') { setError(c.app.addLevelFailed); return; }
      setSession((x) => (x && x.reference === s.reference
        ? { ...x, options: { ...x.options, depth: to }, server,
          // the time of the earlier server work is kept: the check time shown then includes both
          timing: { ...(x.timing ?? { check: 0, platform: platformName() }), serverStartedAt: Date.now() - (x.timing?.server ?? 0) * 1000 } } : x));
    } finally { setAdding(false); }
  }, [session, adding, lang, c]);

  const run = useRef(0);
  /** Stop the check now and go back to choosing a file; nothing is saved or sent. */
  function stop() {
    run.current++;
    batchRun.current++;
    setQueue([]);
    stopCheck();
    // the server's part too: nothing is kept
    const job = session?.server?.jobId;
    if (job) api.deleteStyleJob(job).catch(() => {});
    setSession(null);
    releaseAlive();
    setProgress(null);
    setStage('home');
  }

  async function start(file: File, options: CheckOptions, batch?: { notify: boolean }): Promise<{ reference: string; errors: number } | null> {
    const me = ++run.current;
    setError(null);
    // in a queue the files go to the library one by one; the screen (the queue, or a file opened meanwhile) stays
    if (!batch) { setSession(null); setStage('checking'); }
    startedAt.current = Date.now();
    setFileName(file.name);
    setProgress({ stage: 'extract', done: 0, total: 1 });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      // online: the paper's structure is read on the server while the device checks
      const zonesP = navigator.onLine && currentUser()
        ? Promise.race([fetchZones(bytes).catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), 60000))]) : Promise.resolve(null);
      const pdf = await openPdf(bytes);
      const doc = await readPdf(pdf);
      if (doc.words < 15 * doc.pages) throw new Error(c.app.scannedPdf);
      const dictionary = load<string[]>('dictionary', []);
      // "from the document": the variety of English the author writes in
      const dialect = (options.dialect as string) === 'auto' ? detectDialect(doc.text) : options.dialect;
      const opts = { ...options, dialect, dialectAuto: (options.dialect as string) === 'auto', dictionary };
      etaBegin(doc.pages, opts.levels.includes(2) ? [] : ['gector']);
      if (me !== run.current) return null;
      // the whole check is one: the server's part is counted in the time and the progress from the start
      planServer(navigator.onLine && currentUser() ? doc.pages : 0, depthOf(opts));
      // only errors are shown: findings the engines are unsure of ("neutral") are left out
      // online: the check runs on the server, and goes on there if the connection drops; on the device only when
      // the document could not be sent or the server could not check it (it never just stops)
      const checkP = (async () => {
        if (navigator.onLine && currentUser()) {
          etaSource('server');
          const r = await checkOnServer(doc, opts, setProgress, () => me !== run.current);
          if (r) return r.findings;
          if (me !== run.current) throw new CheckStopped();
        }
        etaSource('device');
        etaBegin(doc.pages, opts.levels.includes(2) ? [] : ['gector']);
        // online without the model on this device: no surprise download of the model, the check goes on without it
        const noModel = navigator.onLine && opts.levels.includes(2) && !(await modelCached());
        return runCheck(doc, noModel ? { ...opts, withoutModel: true } as CheckOptions : opts, setProgress);
      })();
      const [deviceFound, zones] = await Promise.all([checkP.finally(() => etaDone()), zonesP]);
      // (notes the reviewer adds by hand, such as section numbers, are shown: unticked)
      const findings = proseOnly(deviceFound.map(shownLevel).filter((x) => x.severity !== 'neutral' || x.params?.optIn), zones);
      if (me !== run.current) return null;
      const status: Record<string, Status> = {};
      findings.forEach((x) => { status[x.id] = 'pending'; });
      const checkSeconds = Math.round((Date.now() - startedAt.current) / 1000);
      const server = await startServerLevels(doc, opts.levels, lang, opts.dialect, findings, opts);
      if (me !== run.current) return null;
      const reference = newReference();
      recordCheck(reference, doc, findings, { check: checkSeconds });
      const next: Session = { zones, fileName: file.name, bytes, sourceSha256: wordSha256(file), pdf, doc, findings, status, edits: {}, options: opts, reference, selection: {}, server, textlessPages: textless(doc),
        timing: { check: checkSeconds, platform: platformName(), serverStartedAt: server ? Date.now() : undefined } };
      if (!batch) setSession(next);
      // into the library at once (with the server's job): if the connection drops now, the server still finishes,
      // and this phone (when back online) or any other device of the account opens the finished result
      const owner = currentUser()?.email;
      if (owner) {
        if (!batch) savedSig.current = checkSignature(next);
        await saveCheck(next, owner).then(() => syncLibrary()).catch(() => {});
      }
      // several files: the next one starts; this one is in the library (the server finishes its part there)
      if (batch) {
        if (batch.notify) announce(f(c.app.qFileDone, { name: file.name }));
        return { reference, errors: findings.length };
      }
      // with the internet the results come only when everything is finished (the model judged every finding)
      if (!(server && (server.status === 'queued' || server.status === 'running'))) setStage('review');
      // one "finished" notification only, when everything is done: with levels 3-4 still running on the server,
      // the ongoing notification says so instead (levels 1-2 ready, 3-4 continuing)
      if (!server) announce(f(c.app.bgDone, { name: file.name }));
      return { reference, errors: findings.length };
    } catch (e) {
      if (e instanceof CheckStopped || me !== run.current) return null;
      if (batch) return null;
      setError(e instanceof Error ? e.message : String(e));
      setStage('home');
      return null;
    }
  }

  /** One file: as before. Several: one after another in the chosen order, each into the library when done. */
  async function startMany(files: { file: File; pages: number }[], options: CheckOptions, q: QueueOptions) {
    // online the check runs on the server (nothing to download); offline it runs here with what this device has
    if (files.length === 1) { setQueue([]); await start(files[0].file, options); return; }
    const items: QueueItem[] = files.map((x) => ({ name: x.file.name, pages: x.pages, status: 'waiting' as const, file: x.file }));
    if (q.order === 'short') items.sort((a, b) => a.pages - b.pages);
    if (q.order === 'long') items.sort((a, b) => b.pages - a.pages);
    const me = ++batchRun.current;
    setQueue(items);
    setSession(null);
    setStage('checking');
    let last: string | null = null;
    for (let i = 0; i < items.length; i++) {
      if (me !== batchRun.current) return;
      setQueue((qs) => qs.map((x, k) => (k === i ? { ...x, status: 'checking' } : x)));
      const r = await start(items[i].file, options, { notify: q.notify === 'each' });
      if (me !== batchRun.current) return;
      setQueue((qs) => qs.map((x, k) => (k === i ? { ...x, status: r ? 'done' : 'failed', reference: r?.reference, errors: r?.errors } : x)));
      if (r) last = r.reference;
    }
    announce(f(c.app.queueDone, { n: items.length }));
    releaseAlive();
    setProgress(null);
    setQueue([]);
    // still watching the queue: on to the library or the last file; a file opened meanwhile stays open
    if (stageRef.current === 'checking') {
      setStage('home');
      if (q.after === 'last' && last) go(`/open?ref=${encodeURIComponent(last)}`);
      else go('/history');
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
    : p === '/impersonate' ? <Impersonate data={route.query.get('s')} self={route.query.get('self') === '1'} embed={route.query.get('embed') === '1'} onDone={() => go('/')} />
    : p === '/reset-password' ? <Auth mode="reset" token={token} onDone={() => go('/')} />
    : p === '/verify-email' ? <Auth mode="verify" token={token} onDone={() => go('/')} />
    : p === '/support' ? <Support />
    : p === '/standards' ? <Standards />
    // an account is required for everything else: each report belongs to one reviewer
    : !user ? <Auth mode="signin" onDone={() => go(p === '/signin' ? '/' : p)} />
    : p === '/history' ? <History />
    : p === '/open' ? <Box sx={{ display: 'grid', placeItems: 'center', py: 10 }}><CircularProgress /></Box>
    : p === '/stats' ? <MyStats />
    : p === '/write' ? <Write />
    : p === '/account' ? <Account />
    : null;

  // phones: bottom navigation for signed-in users, always (a check keeps running while the person moves around)
  const embedded = isEmbedded();
  const showNav = !embedded && phone && !!user && !['/signin', '/signup', '/forgot', '/reset-password', '/verify-email', '/impersonate'].includes(p);

  // Back, step by step (see back.ts): report → review → where the file came from (Home, the library, the queue);
  // a running check asks before stopping (Checking.tsx); open dialogs and menus close first
  const onMain = !page;
  useBackStep(onMain && !!session && (stage === 'review' || stage === 'report'), () => {
    const to = backTo.current;
    backTo.current = 'home';
    if (to === 'queue' && queueRef.current.length) { setSession(null); setStage('checking'); return; }
    reset();
    if (to === 'library') history.back(); // the library is the entry right before this file
  });
  useBackStep(onMain && !!session && stage === 'report', () => setStage('review'));
  // Android, on the first screen with nothing open: a first Back says so, a second one within 2 s closes the app
  const [exitHint, setExitHint] = useState(false);
  // a file saved into Documents/Global-Proof (app): where it went, and sharing it from there
  const [saved, setSaved] = useState<{ name: string; uri: string } | null>(null);
  useEffect(() => {
    const on = (e: Event) => setSaved((e as CustomEvent<{ name: string; uri: string }>).detail);
    window.addEventListener('gp-saved', on);
    return () => window.removeEventListener('gp-saved', on);
  }, []);
  useHardwareBack(() => routeRef.current === '/' && !backOpen(), () => setExitHint(true));

  return (
    <>
      {!embedded && <TopBar onHome={() => go('/')} />}
      <Box key={p + (page ? '' : stage)} className="tq-page" sx={{ pb: showNav ? `calc(${BOTTOM_NAV_HEIGHT + 16}px + env(safe-area-inset-bottom, 0px))` : 0 }}>
      {page}
      {!page && <>
      {stage === 'home' && <Home onStart={startMany} />}
      {stage === 'checking' && progress && <Checking progress={progress} fileName={fileName} startedAt={startedAt.current} onStop={stop} server={queue.length ? null : session?.server} serverStartedAt={session?.timing?.serverStartedAt} queue={queue} />}
      {stage === 'review' && session && (
        <Review session={session} onChange={setSession} onReport={() => setStage('report')} onNew={reset} onRetryServer={retryServer} onAddLevel={addLevel} adding={adding}
          firstView={firstView} onFirstViewShown={() => setFirstView(null)} />
      )}
      {stage === 'report' && session && (
        <Report session={session} onBack={() => setStage('review')}
          onExported={(kind) => setSession((s) => (s ? { ...s, exports: [...(s.exports ?? []), { at: new Date().toISOString(), kind }] } : s))} />
      )}
      </>}
      </Box>
      {showNav && <BottomNav path={p} />}
      {((page || p !== '/') && stage === 'checking' && progress || (queue.length > 0 && stage !== 'checking' && progress)) && (
        <BackgroundCheck aboveNav={showNav} pct={queue.length ? wholePercent(progress!, null, startedAt.current) : wholePercent(progress!, session?.server, startedAt.current, session?.timing?.serverStartedAt)}
          onOpen={() => { if (queue.length) setStage('checking'); go('/'); }}
          label={queue.length ? `${f(c.app.fileOf, { i: queue.findIndex((x) => x.status === 'checking') + 1, n: queue.length })} · ${f(c.app.bgChecking, { name: queue.find((x) => x.status === 'checking')?.name ?? fileName })}` : `${f(c.app.bgChecking, { name: fileName })}`}
          sub={queue.length ? etaText(c, f, progress, null) : etaText(c, f, progress, session?.server, session?.timing?.serverStartedAt)} />
      )}
      <Snackbar open={!!doneMsg} autoHideDuration={8000} onClose={() => setDoneMsg(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: showNav ? `calc(${BOTTOM_NAV_HEIGHT + 12}px + env(safe-area-inset-bottom, 0px)) !important` : undefined }}>
        <Alert severity="success" variant="filled" sx={{ borderRadius: 3, alignItems: 'center' }}
          action={<Button color="inherit" size="small" sx={{ fontWeight: 800 }} onClick={() => { setDoneMsg(null); go('/'); }}>{c.app.bgView}</Button>}>
          {doneMsg}
        </Alert>
      </Snackbar>
      <Dialog open={!!modelAsk} onClose={() => modelAsk?.(null)} maxWidth="xs" fullWidth data-testid="model-ask">
        <DialogTitle sx={{ fontWeight: 800 }}>{c.app.modelAskTitle}</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontWeight: 700 }}>{c.app.modelAskSize}</Typography>
          {(() => {
            // the connection's own estimate (Chrome on Android): megabits per second
            const mbps = (navigator as { connection?: { downlink?: number } }).connection?.downlink;
            return mbps ? <Typography sx={{ fontWeight: 700, color: '#0091FF' }}>{f(c.app.modelAskTime, { eta: durationText(c, f, (150 * 8) / mbps) })}</Typography> : null;
          })()}
          {([['download', c.app.modelAskDownload, c.app.modelAskDownloadSub, '#703E98'],
            ['without', c.app.modelAskWithout, f(c.app.modelAskWithoutSub, { pct: 84, full: 97 }), '#D9730D']] as const).map(([k, title, sub, col]) => (
            <ButtonBase key={k} onClick={() => modelAsk?.(k)} data-testid={`model-${k}`}
              sx={{ display: 'block', width: '100%', textAlign: 'start', mt: 1.5, p: 1.5, borderRadius: '16px', border: `2px solid ${col}`, borderInlineStartWidth: 6 }}>
              <Typography sx={{ fontWeight: 800, color: col }}>{title}</Typography>
              <Typography sx={{ fontSize: FS.small, color: 'text.secondary' }}>{sub}</Typography>
            </ButtonBase>
          ))}
        </DialogContent>
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 2 }}>
          <Button color="inherit" onClick={() => modelAsk?.(null)}>{c.app.cancel}</Button>
        </DialogActions>
      </Dialog>
      <UpdateChecker />
      <ModelPrefetch active={!embedded && !!user && !['/signin', '/signup', '/forgot', '/reset-password', '/verify-email'].includes(p)} aboveNav={showNav} />
      <Snackbar open={!!saved} autoHideDuration={7000} onClose={() => setSaved(null)} data-testid="saved-file"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: showNav ? `calc(${BOTTOM_NAV_HEIGHT + 12}px + env(safe-area-inset-bottom, 0px)) !important` : undefined }}>
        <Alert severity="success" variant="filled" sx={{ borderRadius: 3, alignItems: 'center', fontWeight: 700 }}
          action={saved ? <Button color="inherit" size="small" sx={{ fontWeight: 800 }} onClick={() => { const s = saved; setSaved(null); shareSaved(s.uri, s.name).catch(() => {}); }}>{c.app.shareFile}</Button> : undefined}>
          {saved ? f(c.app.savedTo, { name: saved.name }) : ''}
        </Alert>
      </Snackbar>
      <Snackbar open={exitHint} autoHideDuration={2000} onClose={() => setExitHint(false)} data-testid="exit-hint"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: showNav ? `calc(${BOTTOM_NAV_HEIGHT + 12}px + env(safe-area-inset-bottom, 0px)) !important` : undefined }}>
        <Alert severity="info" variant="filled" sx={{ borderRadius: 3, alignItems: 'center', fontWeight: 700 }}>{c.app.backToExit}</Alert>
      </Snackbar>
      <Snackbar open={!!error} onClose={() => setError(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="error" variant="filled" onClose={() => setError(null)}>
          {error === c.app.scannedPdf ? error : f(c.app.error, { message: error ?? '' })}
        </Alert>
      </Snackbar>
    </>
  );
}
