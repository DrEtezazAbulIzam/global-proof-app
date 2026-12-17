import type { MyStats } from './api';
/**
 * Checks saved on this device (IndexedDB): the PDF, the findings and every choice made in review.
 * A saved check is opened again from History to change the report and export it again,
 * without uploading and checking the same file again.
 *
 * Kept light on purpose: the extracted text (large) is not stored but read again from the PDF on opening,
 * and the list shown in History is a small index in local storage (no need to load every saved PDF).
 */
import type { Session } from './App';
import { load, save } from './storage';

export type SavedCheck = Omit<Session, 'pdf' | 'doc'> & { savedAt: string; owner: string; pages: number };
export interface SavedSummary {
  reference: string; fileName: string; savedAt: string; errors: number; pages: number; owner: string;
  /** for the statistics without a connection */
  words?: number; byLevel?: Record<string, number>; bySeverity?: Record<string, number>; check?: number; server?: number;
}

const DB = 'global-proof-checks', STORE = 'checks', KEEP = 30, INDEX = 'savedChecks';

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => {
      if (r.result.objectStoreNames.contains(STORE)) r.result.deleteObjectStore(STORE); // v1 stored the whole text
      r.result.createObjectStore(STORE, { keyPath: 'reference' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}
function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) => new Promise<T>((ok, fail) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => { ok(r.result); db.close(); };
    t.onerror = () => { fail(t.error); db.close(); };
  }));
}

const index = () => load<SavedSummary[]>(INDEX, []);

/** What changes the saved check (server progress ticks do not): used to skip needless saves. */
export function checkSignature(s: Session): string {
  return [s.reference, s.findings.length, Object.values(s.status).join(''), JSON.stringify(s.edits), JSON.stringify(s.selection),
    JSON.stringify(s.excluded ?? {}), s.server?.status ?? ''].join('|');
}

export async function saveCheck(s: Session, owner: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { pdf: _pdf, doc, ...rest } = s;
  const savedAt = new Date().toISOString();
  await tx('readwrite', (st) => st.put({ ...rest, owner, savedAt, pages: doc.pages } as SavedCheck));
  const kept = s.findings.filter((f) => s.status[f.id] !== 'rejected');
  const byLevel: Record<string, number> = {}, bySeverity: Record<string, number> = {};
  for (const f of kept) { byLevel[f.level] = (byLevel[f.level] ?? 0) + 1; bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1; }
  const sum: SavedSummary = { reference: s.reference, fileName: s.fileName, savedAt, owner, pages: doc.pages,
    errors: kept.filter((f) => f.severity !== 'neutral').length, words: doc.words, byLevel, bySeverity,
    check: s.timing?.check, server: s.timing?.server };
  const list = [sum, ...index().filter((x) => x.reference !== s.reference)];
  // keep the newest checks only (each holds its PDF)
  for (const old of list.slice(KEEP)) await tx('readwrite', (st) => st.delete(old.reference)).catch(() => {});
  save(INDEX, list.slice(0, KEEP));
}

export async function listChecks(owner: string): Promise<SavedSummary[]> {
  return index().filter((x) => x.owner === owner);
}

export const loadCheck = (reference: string) => tx<SavedCheck | undefined>('readonly', (st) => st.get(reference));
export async function deleteCheck(reference: string): Promise<void> {
  await tx('readwrite', (st) => st.delete(reference)).catch(() => {});
  save(INDEX, index().filter((x) => x.reference !== reference));
}

/** Statistics from the checks kept on this device: shown when the server cannot be reached and has nothing kept. */
export function localStats(owner: string): MyStats {
  const xs = index().filter((x) => x.owner === owner);
  const by_level: Record<string, number> = {}, by_severity: Record<string, number> = {};
  for (const x of xs) {
    for (const [k, n] of Object.entries(x.byLevel ?? {})) by_level[k] = (by_level[k] ?? 0) + n;
    for (const [k, n] of Object.entries(x.bySeverity ?? {})) by_severity[k] = (by_severity[k] ?? 0) + n;
  }
  const errors = xs.reduce((a, x) => a + x.errors, 0), pages = xs.reduce((a, x) => a + x.pages, 0), words = xs.reduce((a, x) => a + (x.words ?? 0), 0);
  const timed = xs.filter((x) => x.check !== undefined);
  const served = xs.filter((x) => x.server !== undefined);
  const tPages = timed.reduce((a, x) => a + x.pages, 0);
  return {
    checks: { count: xs.length, pages, words, errors, by_level, by_severity },
    check: timed.length ? {
      count: timed.length, avg_seconds: Math.round(timed.reduce((a, x) => a + x.check!, 0) / timed.length),
      per_page_seconds: tPages ? Math.round((timed.reduce((a, x) => a + x.check!, 0) / tPages) * 10) / 10 : null,
      fastest: Math.min(...timed.map((x) => x.check!)), slowest: Math.max(...timed.map((x) => x.check!)),
      server_avg_seconds: served.length ? Math.round(served.reduce((a, x) => a + x.server!, 0) / served.length) : null,
      by_platform: {},
    } : undefined,
    reports: 0, pages, words, errors, per_1000: 0, avg_score: 0, passed: 0, by_level, by_severity, months: [],
  };
}
