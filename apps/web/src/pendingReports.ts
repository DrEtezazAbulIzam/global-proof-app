/**
 * Reports approved without a connection: exported at once (with their QR code), kept here and
 * registered on the server as soon as the device is online again, so the QR code then verifies.
 */
import { ApiError, api, currentUser } from './api';
import { load, save } from './storage';

type Payload = Parameters<typeof api.registerReport>[0];
const KEY = 'pendingReports';

export function queueReport(p: Payload) {
  const q = load<Payload[]>(KEY, []).filter((x) => x.reference !== p.reference);
  save(KEY, [...q, p]);
}

export function pendingCount() { return load<Payload[]>(KEY, []).length; }

let running = false;
export async function flushPendingReports() {
  if (running || !navigator.onLine || !currentUser()) return;
  running = true;
  try {
    for (const p of load<Payload[]>(KEY, [])) {
      try {
        await api.registerReport(p);
      } catch (e) {
        // offline again or the server is down: try later; anything else (e.g. already registered) is dropped
        if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) break;
      }
      save(KEY, load<Payload[]>(KEY, []).filter((x) => x.reference !== p.reference));
    }
  } finally { running = false; }
}

export function startPendingSync() {
  flushPendingReports();
  window.addEventListener('online', () => { flushPendingReports(); });
}
