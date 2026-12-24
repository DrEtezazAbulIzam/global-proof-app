/**
 * Online, the check runs on the server (the same engines as on the device): the app sends the document's text and
 * positions, the server checks it as a job of its own. When the connection drops the job goes on there, and the
 * app keeps waiting and reads the result as soon as the connection is back. Only when the document could not be
 * sent at all, or the server could not check it, does the check run on the device instead (it never just stops).
 */
import { toWire, type CheckOptions, type DocText, type Finding } from '@global-proof/core';
import { ApiError, call, callBytes } from './api';
import type { RunProgress } from './engine';

interface Job { id: string; status: 'queued' | 'running' | 'done' | 'error'; progress: RunProgress; error: string; findings: Finding[]; model: boolean; ahead?: number }

const PENDING = 'globalproof:serverCheck';
/** a check that nobody started within this time (nothing ahead of it) runs on the device instead */
const START_WITHIN = 45_000;
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function gzip(text: string): Promise<{ body: BodyInit; gz: boolean }> {
  try {
    if (typeof CompressionStream === 'undefined') throw new Error('none');
    const s = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    return { body: await new Response(s).blob(), gz: true };
  } catch { return { body: text, gz: false }; }
}

async function createJob(doc: DocText, opt: CheckOptions): Promise<Job> {
  const { dictionary, domains, dialect, dialectAuto, levels, depth } = opt;
  const withoutModel = (opt as { withoutModel?: boolean }).withoutModel;
  const { body, gz } = await gzip(JSON.stringify({ doc: toWire(doc), opt: { dictionary, domains, dialect, dialectAuto, levels, depth, withoutModel } }));
  const r = await callBytes('/check-jobs', { method: 'POST', body,
    headers: { 'Content-Type': 'application/json', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) } });
  return r.json();
}

export type ServerCheckResult = { findings: Finding[]; model: boolean } | null;

/**
 * The check on the server. null: it could not be done there (not sent, or the server failed): check on the device.
 * `stopped()` ends the wait (the user stopped the check); the job is then removed from the server.
 */
export async function checkOnServer(doc: DocText, opt: CheckOptions, onProgress: (p: RunProgress) => void,
                                    stopped: () => boolean): Promise<ServerCheckResult> {
  let job: Job;
  try { job = await createJob(doc, opt); } catch { return null; }
  try { localStorage.setItem(PENDING, job.id); } catch { /* full */ }
  onProgress({ ...job.progress, server: true } as RunProgress);
  let failures = 0;
  // the server took the document but nobody started it (its worker not running): check on the device
  const sent = Date.now();
  let started = false;
  try {
    for (;;) {
      if (stopped()) { void call(`/check-jobs/${job.id}`, { method: 'DELETE' }).catch(() => {}); return null; }
      await sleep(failures ? Math.min(5000, 1000 + failures * 1000) : 1000);
      if (stopped()) continue;
      let j: Job;
      try {
        j = await call<Job>(`/check-jobs/${job.id}`);
        failures = 0;
      } catch (e) {
        // the job was removed on the server: check on the device
        if (e instanceof ApiError && (e.status === 404 || e.status === 401)) return null;
        // no connection (or the server is restarting): the job goes on there; keep waiting, and say so
        failures++;
        onProgress({ ...job.progress, server: true, waiting: true } as RunProgress);
        continue;
      }
      job = j;
      if (j.status === 'done') {
        onProgress({ stage: 'done', done: 1, total: 1, server: true } as RunProgress); // the time each stage took is learned
        void call(`/check-jobs/${j.id}`, { method: 'DELETE' }).catch(() => {});
        return { findings: j.findings, model: j.model };
      }
      if (j.status === 'error') return null;
      if (j.status === 'running') started = true;
      if (!started && !j.ahead && Date.now() - sent > START_WITHIN) {
        void call(`/check-jobs/${j.id}`, { method: 'DELETE' }).catch(() => {});
        return null;
      }
      onProgress({ ...(j.progress?.stage ? j.progress : { stage: 'extract', done: 0, total: 1 }), server: true, ahead: j.ahead } as RunProgress);
    }
  } finally {
    try { localStorage.removeItem(PENDING); } catch { /* none */ }
  }
}
