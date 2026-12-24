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
  /** the server is still reviewing it (the results come when it finishes, on any device) */
  reviewing?: boolean;
  /** the report versions exported (PDF, Word) */
  exports?: { at: string; kind: 'pdf' | 'word' }[];
  /** the library (server): the savedAt last uploaded; equal to savedAt = in the library */
  synced?: string;
  /** false = only in the library (saved on another device, or removed from this one to free space) */
  here?: boolean;
  /** the library has a newer copy (changed on another device): fetched when opened */
  newer?: boolean;
}

const DB = 'global-proof-checks', STORE = 'checks', KEEP = 30, LIST = 2000, INDEX = 'savedChecks';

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

export const index = () => load<SavedSummary[]>(INDEX, []);
export const saveIndex = (xs: SavedSummary[]) => { save(INDEX, xs.slice(0, LIST)); window.dispatchEvent(new Event('gp-library')); };

/** What changes the saved check (server progress ticks do not): used to skip needless saves. */
export function checkSignature(s: Session): string {
  return [s.reference, s.findings.length, Object.values(s.status).join(''), JSON.stringify(s.edits), JSON.stringify(s.notes ?? {}), JSON.stringify(s.selection),
    JSON.stringify(s.excluded ?? {}), s.server?.status ?? '', s.exports?.length ?? 0].join('|');
}

export async function saveCheck(s: Session, owner: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { pdf: _pdf, doc, ...rest } = s;
  const savedAt = new Date().toISOString();
  await tx('readwrite', (st) => st.put({ ...rest, owner, savedAt, pages: doc.pages } as SavedCheck));
  const kept = s.findings.filter((f) => s.status[f.id] !== 'rejected');
  const byLevel: Record<string, number> = {}, bySeverity: Record<string, number> = {};
  for (const f of kept) { byLevel[f.level] = (byLevel[f.level] ?? 0) + 1; bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1; }
  const before = index().find((x) => x.reference === s.reference);
  const sum: SavedSummary = { reference: s.reference, fileName: s.fileName, savedAt, owner, pages: doc.pages,
    errors: kept.filter((f) => f.severity !== 'neutral').length, words: doc.words, byLevel, bySeverity,
    check: s.timing?.check, server: s.timing?.server, synced: before?.synced, here: true,
    reviewing: s.server?.status === 'queued' || s.server?.status === 'running', exports: s.exports };
  const list = [sum, ...index().filter((x) => x.reference !== s.reference)];
  // this device keeps the PDFs of the newest checks only; older ones stay in the library (once uploaded)
  let local = 0;
  for (const x of list) {
    if (x.here === false) continue;
    if (++local > KEEP && x.synced === x.savedAt) {
      await tx('readwrite', (st) => st.delete(x.reference)).catch(() => {});
      x.here = false;
    }
  }
  saveIndex(list);
}

/** Store a check fetched from the library on this device. */
export async function keepCheck(c: SavedCheck): Promise<void> {
  await tx('readwrite', (st) => st.put(c));
  saveIndex(index().map((x) => (x.reference === c.reference ? { ...x, here: true, newer: false, savedAt: c.savedAt, synced: c.savedAt } : x)));
}

export async function listChecks(owner: string): Promise<SavedSummary[]> {
  return index().filter((x) => x.owner === owner);
}

export const loadCheck = (reference: string) => tx<SavedCheck | undefined>('readonly', (st) => st.get(reference));
export async function deleteCheck(reference: string): Promise<void> {
  await tx('readwrite', (st) => st.delete(reference)).catch(() => {});
  const was = index().find((x) => x.reference === reference);
  // removed from the library too: now, or when the connection is back
  if (was?.synced) save(DELETES, [...new Set([...load<string[]>(DELETES, []), reference])]);
  saveIndex(index().filter((x) => x.reference !== reference));
}
export const DELETES = 'libraryDeletes';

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
