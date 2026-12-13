/**
 * Client for the Global-Proof API (tadqeeq-server), same origin under /api/.
 * Checking works without an account; the account adds report registration
 * (QR verification), history, devices and support.
 */
import { load, save } from './storage';

export const API = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';

export interface User {
  id: number; email: string; name: string; role: 'user' | 'admin'; language: string; email_verified: boolean;
  /** e-signature (data URL), set once in the account; cached with the session for offline use */
  signature?: string | null;
}
export interface Device { id: number; name: string; platform: string; created_at: string; last_seen: string; current: boolean }
export interface ReportRecord {
  reference: string; file_name: string; file_sha256: string; pages: number; words: number; dialect: string;
  reviewer_name: string; report_date: string; score: number; passed: boolean; counts: Record<string, unknown>;
  shown: Record<string, [number, number]>; created_at: string; revoked: boolean; verify_url: string;
}

export interface MyStats {
  reports: number; pages: number; words: number; errors: number; per_1000: number; avg_score: number; passed: number;
  by_level: Record<string, number>; by_severity: Record<string, number>;
  months: { month: string; reports: number; pages: number; errors: number }[];
}
export interface AdminUser extends User { disabled: boolean; reports: number; devices: number; created_at: string }
export interface AdminTicket {
  id: number; name: string; email: string; subject: string; message: string; status: string;
  admin_note: string; created_at: string; user_id: number | null;
}
export interface StyleResult {
  paragraph: number; start: number; end: number; level: 3 | 4; kind: string;
  problem: string; suggestion: string | null; note: string;
}
export interface StyleJob {
  id: string; status: 'queued' | 'running' | 'done' | 'error'; progress: number; total: number;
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

const post = <T>(path: string, body: unknown, auth = false) => call<T>(path, { method: 'POST', body: JSON.stringify(body) }, auth);

export const api = {
  register: (email: string, password: string, name: string, language: string) =>
    post('/auth/register', { email, password, name, language }),
  verifyEmail: (token: string) => post('/auth/verify-email', { token }),
  resendVerification: (email: string) => post('/auth/resend-verification', { email }),
  async login(email: string, password: string): Promise<{ signedOutDevice: string | null }> {
    const t = await post<Tokens & { signed_out_device: string | null }>('/auth/login',
      { email, password, device_name: deviceName(), platform: platform() });
    setTokens({ access_token: t.access_token, refresh_token: t.refresh_token, user: t.user });
    return { signedOutDevice: t.signed_out_device };
  },
  async logout() {
    try { await call('/auth/logout', { method: 'POST' }); } catch { /* offline: forget locally anyway */ }
    setTokens(null);
  },
  forgot: (email: string) => post('/auth/forgot', { email }),
  reset: (token: string, password: string) => post('/auth/reset', { token, password }),
  async me() {
    const u = await call<User>('/me');
    if (tokens) setTokens({ ...tokens, user: u });
    return u;
  },
  async updateMe(body: { name?: string; language?: string; signature?: string }) {
    const u = await call<User>('/me', { method: 'PATCH', body: JSON.stringify(body) });
    if (tokens) setTokens({ ...tokens, user: u });
    return u;
  },
  changePassword: (old_password: string, new_password: string) => post('/me/password', { old_password, new_password }, true),
  devices: () => call<Device[]>('/devices'),
  styleHealth: () => call<{ available: boolean }>('/style/health', {}, false),
  createStyleJob: (body: { paragraphs: { id: number; text: string }[]; levels: number[]; lang: string; dialect: string; consent: boolean }) =>
    post<StyleJob>('/style/jobs', body, true),
  styleJob: (id: string) => call<StyleJob>(`/style/jobs/${id}`),
  deleteStyleJob: (id: string) => call(`/style/jobs/${id}`, { method: 'DELETE' }),
  myStats: () => call<MyStats>('/me/stats'),
  adminStats: () => call<Record<string, number>>('/admin/stats'),
  adminUsers: (q = '') => call<AdminUser[]>(`/admin/users?q=${encodeURIComponent(q)}`),
  adminUpdateUser: (id: number, body: { disabled?: boolean; role?: 'user' | 'admin' }) =>
    call<User>(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  adminTickets: (status = '') => call<AdminTicket[]>(`/admin/tickets?status=${status}`),
  adminUpdateTicket: (id: number, body: { status?: string; admin_note?: string }) =>
    call(`/admin/tickets/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  removeOtherDevices: () => call<{ ok: boolean; signed_out: number }>('/devices', { method: 'DELETE' }),
  removeDevice: (id: number) => call(`/devices/${id}`, { method: 'DELETE' }),
  registerReport: (r: Omit<ReportRecord, 'created_at' | 'revoked' | 'verify_url'>) => post<ReportRecord>('/reports', r, true),
  reports: (q = '', offset = 0) => call<{ total: number; items: ReportRecord[] }>(`/reports?q=${encodeURIComponent(q)}&offset=${offset}`),
  withdrawReport: (ref: string) => call(`/reports/${encodeURIComponent(ref)}`, { method: 'DELETE' }),
  support: (b: { name: string; email: string; subject: string; message: string }) => post<{ id: number }>('/support', b, !!tokens),
};

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
