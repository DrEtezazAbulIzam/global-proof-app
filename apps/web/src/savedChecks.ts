/**
 * Checks saved on this device (IndexedDB): the PDF, the findings and every choice made in review.
 * A saved check is opened again from History to change the report and export it again,
 * without uploading and checking the same file again.
 */
import type { Session } from './App';

export type SavedCheck = Omit<Session, 'pdf'> & { savedAt: string; owner: string };
export interface SavedSummary { reference: string; fileName: string; savedAt: string; errors: number; pages: number }

const DB = 'global-proof-checks', STORE = 'checks', KEEP = 30;

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'reference' });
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

export async function saveCheck(s: Session, owner: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { pdf: _pdf, ...rest } = s;
  await tx('readwrite', (st) => st.put({ ...rest, owner, savedAt: new Date().toISOString() } as SavedCheck));
  // keep the newest checks only (each holds its PDF)
  const all = await listChecks(owner);
  for (const old of all.slice(KEEP)) await deleteCheck(old.reference);
}

export async function listChecks(owner: string): Promise<SavedSummary[]> {
  try {
    const all = await tx<SavedCheck[]>('readonly', (st) => st.getAll());
    return all.filter((x) => x.owner === owner).sort((a, b) => b.savedAt.localeCompare(a.savedAt))
      .map((x) => ({ reference: x.reference, fileName: x.fileName, savedAt: x.savedAt, pages: x.doc.pages,
        errors: x.findings.filter((f) => x.status[f.id] !== 'rejected').length }));
  } catch { return []; }
}

export const loadCheck = (reference: string) => tx<SavedCheck | undefined>('readonly', (st) => st.get(reference));
export const deleteCheck = (reference: string) => tx('readwrite', (st) => st.delete(reference)).then(() => undefined);
