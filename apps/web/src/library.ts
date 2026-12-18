/**
 * The library: every checked file of the account, on the server, so each device of the account sees all of them.
 *
 * A check is always saved on this device first (works offline). When there is a connection it is uploaded
 * (the PDF once, the saved check whenever it changes); checks saved on other devices are listed here and
 * downloaded when opened. Removals made offline are sent when the connection is back.
 */
import { call, callBytes, currentUser } from './api';
import { DELETES, index, keepCheck, loadCheck, saveIndex, type SavedCheck, type SavedSummary } from './savedChecks';
import { load, save } from './storage';

interface LibraryItem {
  reference: string; file_name: string; pages: number; errors: number; saved_at: string; has_pdf: boolean;
  summary: { words?: number; byLevel?: Record<string, number>; bySeverity?: Record<string, number>; check?: number; server?: number; reviewing?: boolean;
    exports?: { at: string; kind: 'pdf' | 'word' }[] };
}

let running: Promise<void> | null = null;

/** Upload what changed here, list what the other devices saved. Safe to call often. */
export function syncLibrary(): Promise<void> {
  running ??= run().catch(() => {}).finally(() => { running = null; });
  return running;
}

async function run(): Promise<void> {
  const owner = currentUser()?.email;
  if (!owner || !navigator.onLine) return;
  // 1. removals made while offline
  for (const ref of load<string[]>(DELETES, [])) {
    await call(`/library/${encodeURIComponent(ref)}`, { method: 'DELETE' });
    save(DELETES, load<string[]>(DELETES, []).filter((x) => x !== ref));
  }
  let server = await call<LibraryItem[]>('/library');
  // 2. uploads: everything saved here that the library does not have yet
  for (const x of index().filter((y) => y.owner === owner && y.here !== false && y.synced !== y.savedAt)) {
    const rec = await loadCheck(x.reference);
    if (!rec) continue;
    const on = server.find((s) => s.reference === x.reference);
    if (on && on.saved_at > x.savedAt) continue;     // changed on another device later: that copy wins (step 3)
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { bytes: _b, ...check } = rec;
    const r = await call<{ ok: boolean; has_pdf?: boolean }>(`/library/${encodeURIComponent(x.reference)}`, {
      method: 'PUT',
      body: JSON.stringify({ file_name: x.fileName, pages: x.pages, errors: x.errors, saved_at: x.savedAt, check,
        summary: { words: x.words, byLevel: x.byLevel, bySeverity: x.bySeverity, check: x.check, server: x.server, reviewing: x.reviewing, exports: x.exports } }),
    });
    if (r.has_pdf === false) {
      await callBytes(`/library/${encodeURIComponent(x.reference)}/pdf`, { method: 'PUT', body: rec.bytes as BodyInit, headers: { 'Content-Type': 'application/pdf' } });
    }
    saveIndex(index().map((y) => (y.reference === x.reference ? { ...y, synced: x.savedAt } : y)));
  }
  server = await call<LibraryItem[]>('/library');
  // 3. what the other devices saved (or changed), and what they removed
  const there = new Set(server.map((s) => s.reference));
  let list = index().filter((y) => y.owner !== owner || !y.synced || there.has(y.reference));
  for (const s of server) {
    const mine = list.find((y) => y.reference === s.reference && y.owner === owner);
    const fields: SavedSummary = { reference: s.reference, fileName: s.file_name, savedAt: s.saved_at, errors: s.errors, pages: s.pages,
      owner, ...s.summary, synced: s.saved_at };
    if (!mine) list.push({ ...fields, here: false });
    else if (s.saved_at > mine.savedAt) list = list.map((y) => (y === mine ? { ...fields, here: mine.here, newer: true } : y));
  }
  list.sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1));
  saveIndex(list);
}

/** Bring a check from the library to this device (opening a file saved on another device). */
export async function fetchCheck(reference: string): Promise<SavedCheck> {
  const owner = currentUser()?.email ?? '';
  const ref = encodeURIComponent(reference);
  const check = await call<Omit<SavedCheck, 'bytes'>>(`/library/${ref}`);
  const local = await loadCheck(reference);
  const bytes = local?.bytes ?? new Uint8Array(await (await callBytes(`/library/${ref}/pdf`)).arrayBuffer());
  const entry = index().find((x) => x.reference === reference);
  const rec = { ...check, bytes, owner, savedAt: entry?.savedAt ?? new Date().toISOString(), pages: entry?.pages ?? check.pages } as SavedCheck;
  await keepCheck(rec);
  return rec;
}
