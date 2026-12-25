import type { LtMatch } from '@global-proof/core';
/**
 * Client for the Global-Proof API (global-proof-api), same origin under /api/.
 * Checking works without an account; the account adds report registration
 * (QR verification), history, devices and support.
 */
import type { Scoring } from '@global-proof/core';
import { load, save } from './storage';

export const API = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';

export interface User {
  id: number; email: string; name: string; role: 'user' | 'admin'; language: string; email_verified: boolean;
  /** e-signature (data URL), set once in the account; cached with the session for offline use */
  signature?: string | null;
  /** own quality-score settings; null = platform default */
  scoring?: Scoring | null;
  /** report settings: template, letterhead, name shown on reports; null = defaults */
  report_prefs?: ReportPrefs | null;
}
export interface Letterhead { logo: string | null; name: string; name2: string; unit: string }
export interface ReportPrefs {
  template: 'academic' | 'standard'; letterhead: Letterhead | null; display_name: string;
  /** language of the academic report (English by default) */
  language?: 'en' | 'ar' | 'tr';
  /** verification QR code on reports; null = the platform default */
  qr?: boolean | null;
}
export interface ReportSettings { qr: boolean; allow_user: boolean }
export interface Device { id: number; name: string; platform: string; created_at: string; last_seen: string; current: boolean }
export interface ReportRecord {
  reference: string; file_name: string; file_sha256: string; pages: number; words: number; dialect: string;
  reviewer_name: string; report_date: string; score: number; passed: boolean; counts: Record<string, unknown>;
  shown: Record<string, [number, number]>; created_at: string; revoked: boolean; verify_url: string;
  scoring?: Scoring | null;
  check_seconds?: number | null; server_seconds?: number | null; check_platform?: string | null;
  feedback?: Record<string, [number, number]>;
  /** a test report (numbered apart: GP-T-…) */
  trial?: boolean;
}

export interface CheckTimes {
  count: number; avg_seconds: number | null; per_page_seconds: number | null; fastest: number | null; slowest: number | null;
  server_avg_seconds: number | null; by_platform: Record<string, { count: number; avg_seconds: number }>;
}

export interface CheckTotals { count: number; pages: number; words: number; errors: number; by_level: Record<string, number>; by_severity: Record<string, number> }
export interface MyStats {
  checks?: CheckTotals;
  check?: CheckTimes;
  feedback?: Record<string, { found: number; dismissed: number }>;
  reports: number; pages: number; words: number; errors: number; per_1000: number; avg_score: number; passed: number;
  by_level: Record<string, number>; by_severity: Record<string, number>;
  months: { month: string; reports: number; pages: number; errors: number }[];
}
export interface StyleResult {
  type?: 'verdict'; id?: string; real?: boolean;
  paragraph: number; start: number; end: number; level: 2 | 3 | 4; kind: string;
  problem: string; suggestion: string | null; note: string;
}
export interface StyleJob {
  id: string; status: 'queued' | 'running' | 'done' | 'error'; progress: number; total: number; verified?: boolean;
  levels: number[]; error: string; results: StyleResult[]; ahead?: number;
}

interface Tokens { access_token: string; refresh_token: string; user: User }

export class ApiError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}

let tokens: Tokens | null = load<Tokens | null>('session', null);
const listeners = new Set<(u: User | null) => void>();
export const currentUser = () => tokens?.user ?? null;
export function onUser(fn: (u: User | null) => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
function setTokens(t: Tokens | null) {
  tokens = t;
  save('session', t);
  listeners.forEach((fn) => fn(t?.user ?? null));
}

/** The administration opened the app as this user (from the dashboard): take that session over. */
export function adoptSession(t: Tokens, impersonated = true) {
  save('impersonated', impersonated);
  setTokens(t);
}
/** The app shown inside the admin dashboard (its own bars are hidden there). */
export const isEmbedded = () => { try { return sessionStorage.getItem('globalproof:embed') === '1' || window.self !== window.top; } catch { return true; } };
export const isImpersonated = () => !!tokens && load<boolean>('impersonated', false);

function deviceName() {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Device';
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return [br, os].filter(Boolean).join(' · ');
}
const platform = () => ((window as unknown as { Capacitor?: { getPlatform(): string } }).Capacitor?.getPlatform?.() ?? 'web');

async function raw(path: string, init: RequestInit = {}, auth = false): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (auth && tokens) headers.set('Authorization', `Bearer ${tokens.access_token}`);
  try {
    return await fetch(API + path, { ...init, headers });
  } catch {
    throw new ApiError('offline', 0);
  }
}

let refreshing: Promise<boolean> | null = null;
async function refresh(): Promise<boolean> {
  if (!tokens) return false;
  refreshing ??= (async () => {
    const r = await raw('/auth/refresh', { method: 'POST', body: JSON.stringify({ refresh_token: tokens!.refresh_token }) });
    if (!r.ok) { if (r.status === 401) setTokens(null); return false; }
    setTokens(await r.json());
    return true;
  })().finally(() => { refreshing = null; });
  return refreshing;
}

export async function call<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  let r = await raw(path, init, auth);
  if (r.status === 401 && auth && tokens && (await refresh())) r = await raw(path, init, auth);
  if (!r.ok) {
    let code = `http_${r.status}`;
    try {
      const j = await r.json();
      code = typeof j.detail === 'string' ? j.detail : 'invalid_input';
    } catch { /* not JSON */ }
    throw new ApiError(code, r.status);
  }
  return r.status === 204 ? (undefined as T) : r.json();
}

/**
 * A GET that also works offline: every answer is kept on the device, and without a connection the last one is
 * returned (with the time it was received), so the screens that show the server's data still show it.
 */
export interface Remembered<T> { data: T; savedAt: string | null }
export async function remembered<T>(path: string): Promise<Remembered<T>> {
  const key = `globalproof:cache:${currentUser()?.email ?? ''}:${path}`;
  try {
    const data = await call<T>(path);
    try { localStorage.setItem(key, JSON.stringify({ data, at: new Date().toISOString() })); } catch { /* full */ }
    return { data, savedAt: null };
  } catch (e) {
    if (e instanceof ApiError && e.status !== 0 && e.status < 500) throw e;
    const kept = localStorage.getItem(key);
    if (kept) { const j = JSON.parse(kept) as { data: T; at: string }; return { data: j.data, savedAt: j.at }; }
    throw e;
  }
}

/** Signed-in request with a binary body or answer (the library's PDFs). */
export async function callBytes(path: string, init: RequestInit = {}): Promise<Response> {
  let r = await raw(path, init, true);
  if (r.status === 401 && tokens && (await refresh())) r = await raw(path, init, true);
  if (!r.ok) throw new ApiError(`http_${r.status}`, r.status);
  return r;
}

const post = <T>(path: string, body: unknown, auth = false) => call<T>(path, { method: 'POST', body: JSON.stringify(body) }, auth);

export const api = {
  register: (email: string, password: string, name: string, language: string) =>
    post<{ ok: boolean; approval?: boolean }>('/auth/register', { email, password, name, language }),
  verifyEmail: (token: string) => post<{ ok: boolean; approved?: boolean }>('/auth/verify-email', { token }),
  resendVerification: (email: string) => post('/auth/resend-verification', { email }),
  async login(email: string, password: string): Promise<{ signedOutDevice: string | null }> {
    const t = await post<Tokens & { signed_out_device: string | null }>('/auth/login',
      { email, password, device_name: deviceName(), platform: platform() });
    setTokens({ access_token: t.access_token, refresh_token: t.refresh_token, user: t.user });
    return { signedOutDevice: t.signed_out_device };
  },
  async deleteAccount(password: string) {
    await call('/me', { method: 'DELETE', body: JSON.stringify({ password }) });
    setTokens(null);
  },
  scoringHistory: () => call<{ id: number; action: 'set' | 'reset'; value: Scoring | null; created_at: string; by: string }[]>('/me/scoring/history'),
  async logout() {
    try { await call('/auth/logout', { method: 'POST' }); } catch { /* offline: forget locally anyway */ }
    save('impersonated', false);
    setTokens(null);
  },
  forgot: (email: string) => post('/auth/forgot', { email }),
  reset: (token: string, password: string) => post('/auth/reset', { token, password }),
  async me() {
    const u = await call<User>('/me');
    if (tokens) setTokens({ ...tokens, user: u });
    return u;
  },
  async updateMe(body: { name?: string; language?: string; signature?: string; scoring?: Scoring; scoring_reset?: boolean; report_prefs?: ReportPrefs }) {
    const u = await call<User>('/me', { method: 'PATCH', body: JSON.stringify(body) });
    if (tokens) setTokens({ ...tokens, user: u });
    return u;
  },
  changePassword: (old_password: string, new_password: string) => post('/me/password', { old_password, new_password }, true),
  devices: () => call<Device[]>('/devices'),
  styleHealth: () => call<{ available: boolean }>('/style/health', {}, false),
  rulesCheck: (text: string, dialect: string) => post<{ matches: LtMatch[] }>('/rules/check', { text, dialect }, true),
  createStyleJob: (body: { paragraphs: { id: number; text: string }[]; levels: number[]; lang: string; dialect: string; consent: boolean; verify?: { id: string; sentence: string; problem: string; suggestion: string }[] }) =>
    post<StyleJob>('/style/jobs', body, true),
  styleJob: (id: string) => call<StyleJob>(`/style/jobs/${id}`),
  deleteStyleJob: (id: string) => call(`/style/jobs/${id}`, { method: 'DELETE' }),
  scoringSettings: () => call<Scoring & { allow_user: boolean }>('/settings/scoring', {}, false),
  reportSettings: () => call<ReportSettings>('/settings/report', {}, false),
  contactSettings: () => call<{ email: string; whatsapp: string }>('/settings/contact', {}, false),
  letterheadSettings: () => call<{ letterhead: Letterhead | null }>('/settings/letterhead', {}, false),
  myStats: () => call<MyStats>('/me/stats'),
  myStatsKept: () => remembered<MyStats>('/me/stats'),
  recordCheck: (b: { uid: string; pages: number; words: number; counts: Record<string, Record<string, number>>; check_seconds: number | null; server_seconds: number | null; platform: string }) => post<{ ok: boolean }>('/checks', b, true),
  removeOtherDevices: () => call<{ ok: boolean; signed_out: number }>('/devices', { method: 'DELETE' }),
  removeDevice: (id: number) => call(`/devices/${id}`, { method: 'DELETE' }),
  registerReport: (r: Omit<ReportRecord, 'created_at' | 'revoked' | 'verify_url'>) => post<ReportRecord>('/reports', r, true),
  /** the number this check's report has, or will have when issued (GP-EA-01-26); nothing is reserved */
  nextReport: (check: string, date: string, trial: boolean) =>
    call<{ reference: string; issued: boolean }>(`/reports/next?check=${encodeURIComponent(check)}&date=${date}&trial=${trial}`),
  reports: (q = '', offset = 0) => call<{ total: number; items: ReportRecord[] }>(`/reports?q=${encodeURIComponent(q)}&offset=${offset}`),
  reportsKept: (q = '') => remembered<{ total: number; items: ReportRecord[] }>(`/reports?q=${encodeURIComponent(q)}&offset=0`),
  /** freed: it was the latest report, its number goes to the next one (it is gone from the list) */
  withdrawReport: (ref: string) => call<{ ok: boolean; freed?: boolean }>(`/reports/${encodeURIComponent(ref)}`, { method: 'DELETE' }),
  support: (b: { name: string; email: string; subject: string; message: string }) => post<{ id: number }>('/support', b, !!tokens),
};

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
