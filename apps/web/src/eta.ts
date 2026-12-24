import { load } from './storage';
import type { RunProgress } from './engine';

/**
 * Honest time left. Each stage's speed (seconds per page) is measured on this device and remembered, so the
 * estimate for the next file comes from how fast this phone really is. Inside a stage that reports its own steps
 * (the main model, sentence by sentence) the time left comes from the speed seen so far in that stage.
 */
const ORDER = ['extract', 'harper', 'gector', 'rules'] as const;
type Stage = (typeof ORDER)[number];
// first-time guesses for a mid-range phone, replaced by what this device measures
const DEVICE: Record<Stage, number> = { extract: 0.4, harper: 2.5, gector: 9, rules: 0.6 };
// the server (measured: a 14-page article in about 23 seconds)
const SERVER: Record<Stage, number> = { extract: 0.05, harper: 0.3, gector: 1.2, rules: 0.1 };
let DEFAULT = DEVICE;
let KEY = 'globalproof:stageSpeed';
let onServer = false;
/** where the check runs: the speeds of the server and of this device are learned apart */
export function etaSource(where: 'server' | 'device') {
  onServer = where === 'server';
  DEFAULT = onServer ? SERVER : DEVICE;
  KEY = onServer ? 'globalproof:stageSpeed:server' : 'globalproof:stageSpeed';
}

function measured(): Partial<Record<Stage, number>> {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
}
/**
 * Before any stage was measured on this device: the guesses scaled to how long whole checks took here before
 * (seconds per page of the checks kept on this device), so even the first estimate fits this phone.
 */
function scaledDefaults(): Record<Stage, number> {
  if (onServer) return DEFAULT;
  try {
    const xs = (load<{ pages: number; check?: number }[]>('savedChecks', [])).filter((x) => x.check && x.pages);
    if (!xs.length) return DEFAULT;
    const spp = xs.reduce((a, x) => a + x.check!, 0) / xs.reduce((a, x) => a + x.pages, 0);
    const guess = DEFAULT.extract + DEFAULT.harper + DEFAULT.gector + DEFAULT.rules;
    const k = spp / guess;
    return { extract: DEFAULT.extract * k, harper: DEFAULT.harper * k, gector: DEFAULT.gector * k, rules: DEFAULT.rules * k };
  } catch { return DEFAULT; }
}

function learned(): Record<Stage, number> {
  return { ...scaledDefaults(), ...measured() };
}
function remember(stage: Stage, secPerPage: number) {
  if (!isFinite(secPerPage) || secPerPage <= 0) return;
  try {
    const m = measured();
    const old = m[stage];
    m[stage] = old ? old * 0.4 + secPerPage * 0.6 : secPerPage; // the first measurement replaces the guess
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch { /* storage unavailable: keep the guesses */ }
}

let run: { pages: number; t0: number; stage: Stage; stageT0: number; withSteps: boolean; skipped: Set<Stage>; lastPct: number } | null = null;

/** Called when the device part of a check starts; `skip` are stages that will not run (e.g. no model). */
export function etaBegin(pages: number, skip: Stage[] = []) {
  const now = Date.now();
  run = { pages: Math.max(1, pages), t0: now, stage: 'extract', stageT0: now, withSteps: false, skipped: new Set(skip), lastPct: 0 };
}

function track(p: RunProgress) {
  if (!run) return;
  if (p.download) { run.stageT0 = Date.now(); run.t0 = Date.now(); return; } // a first-time model download is not checking time
  const st = (p.stage === 'done' ? null : p.stage) as Stage | null;
  if (st !== run.stage) {
    const now = Date.now();
    remember(run.stage, (now - run.stageT0) / 1000 / run.pages);
    if (!st) { run = null; return; }
    // stages jumped over did not run this time
    for (let i = ORDER.indexOf(run.stage) + 1; i < ORDER.indexOf(st); i++) run.skipped.add(ORDER[i]);
    run.stage = st; run.stageT0 = now; run.withSteps = false;
  }
  if (p.total > 1 && p.done > 0) run.withSteps = true;
}

/** The check finished: the last stage's time is learned too (the screen may never have shown "done"). */
export function etaDone() {
  if (run) track({ stage: 'done', done: 1, total: 1 } as RunProgress);
}

/** Seconds left, or null while there is nothing to go on yet. */
function secondsLeft(p: RunProgress): number | null {
  if (!run) return null;
  const sp = learned();
  const now = Date.now();
  const inStage = (now - run.stageT0) / 1000;
  let cur: number;
  if (run.withSteps && p.total > 1 && p.done > 0 && inStage > 2) cur = (inStage / p.done) * (p.total - p.done);
  else cur = Math.max(sp[run.stage] * run.pages - inStage, sp[run.stage] * run.pages * 0.15);
  let later = 0;
  for (let i = ORDER.indexOf(run.stage) + 1; i < ORDER.length; i++) if (!run.skipped.has(ORDER[i])) later += sp[ORDER[i]] * run.pages;
  return cur + later;
}

/** One number for the whole run, by time (never goes back). */
export function checkPercent(p: RunProgress): number {
  if (p.stage === 'done') return 100;
  track(p);
  if (!run) return 0;
  const left = secondsLeft(p) ?? 0;
  const spent = (Date.now() - run.t0) / 1000;
  const pct = Math.min(99, Math.round((spent / Math.max(1, spent + left)) * 100));
  run.lastPct = Math.max(run.lastPct, pct);
  return run.lastPct;
}

export function etaSeconds(p: RunProgress | null): number | null {
  if (!p || p.download || p.stage === 'done') return null;
  track(p);
  return secondsLeft(p);
}

/*
 * The whole check, as one: the device's part, then the server's review (the model judging every finding,
 * and with level 3 the style and structure). One progress and one time left for everything.
 * The server's speed is learned on this device: seconds per page (before the job starts) and per step (while it runs).
 */
const STEP_KEY = 'globalproof:serverStepSeconds', PAGE_KEY = 'globalproof:serverPageSeconds';
const num = (k: string, d: number) => { try { return Number(localStorage.getItem(k)) || d; } catch { return d; } };
const setNum = (k: string, v: number) => { try { localStorage.setItem(k, String(Math.round(v * 10) / 10)); } catch { /* full */ } };
const stepSeconds = () => num(STEP_KEY, 4);
let plan = { pages: 0, depth: 1 };
const DEFAULT_PAGE = [0, 3, 8, 40];
const pageKey = () => `${PAGE_KEY}:d${plan.depth}`;
/** after a server review: its measured speed, for the next estimate */
export function learnServerStep(seconds: number, steps: number) {
  if (!steps || seconds <= 0) return;
  setNum(STEP_KEY, (stepSeconds() + seconds / steps) / 2);
  if (plan.pages) setNum(pageKey(), (num(pageKey(), DEFAULT_PAGE[plan.depth]) + seconds / plan.pages) / 2);
}
/** the server's part that will follow the device's (pages = 0: none, e.g. offline) */
export function planServer(pages: number, depth: number) { plan = { pages, depth: Math.min(3, Math.max(1, depth)) }; whole = 0; }
const serverGuess = () => plan.pages * num(pageKey(), DEFAULT_PAGE[plan.depth]);
let whole = 0;
export interface ServerProgress { status: string; progress: number; total: number; ahead?: number }
/** seconds left for the whole check: what is left on the device, then the server's part */
export function wholeSecondsLeft(p: RunProgress | null, server: ServerProgress | null | undefined, serverStartedAt?: number): number | null {
  if (server && (server.status === 'queued' || server.status === 'running')) {
    const done = server.progress, total = Math.max(1, server.total);
    const seen = serverStartedAt && done > 0 ? (Date.now() - serverStartedAt) / 1000 / done : 0;
    // before the first steps: this file's expected time spread over its steps; then what is seen
    const prior = plan.pages ? serverGuess() / total : stepSeconds();
    const per = seen ? (seen * done + prior * 3) / (done + 3) : prior;
    return Math.max(3, (total - done) * per + (server.ahead ?? 0) * total * per * 0.5);
  }
  // between the two parts (the device finished, the server's part is being sent)
  if (p?.stage === 'done') return plan.pages ? serverGuess() : null;
  const dev = etaSeconds(p);
  if (dev === null) return null;
  return dev + serverGuess();
}
/** one percentage for the whole check, never going back */
export function wholePercent(p: RunProgress | null, server: ServerProgress | null | undefined, startedAt: number, serverStartedAt?: number): number {
  const left = wholeSecondsLeft(p, server, serverStartedAt);
  if (left === null) return whole;
  const spent = (Date.now() - startedAt) / 1000;
  whole = Math.max(whole, Math.min(99, Math.round((spent / Math.max(1, spent + left)) * 100)));
  return whole;
}

/**
 * Before a check starts: the expected time for these pages, from this device's measured speed and, online, the
 * server's measured speed for the chosen depth (light, medium, heavy).
 */
export function estimateSeconds(pages: number, depth: number, withServer: boolean): number {
  const st = learned();
  const device = pages * (st.extract + st.harper + st.gector + st.rules);
  const d = Math.min(3, Math.max(1, depth));
  const server = withServer ? pages * num(`${PAGE_KEY}:d${d}`, DEFAULT_PAGE[d]) : 0;
  return device + server;
}
