/**
 * A download that survives the phone: when the app goes to the background the browser can pause or drop the
 * connection, and the download used to stay stuck (at 21%). Here a download that stops moving for a while, or
 * fails, starts again from where it stopped (an HTTP Range request), until it is complete.
 */
export interface Piece { bytes: Uint8Array; got: number; total: number }

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Stream `url` to `onChunk`, resuming after stalls. `from`: bytes already kept (a resumed file).
 * Returns the total size. Gives up only after many tries in a row with nothing received.
 */
export async function resumableDownload(url: string, onChunk: (chunk: Uint8Array, got: number, total: number) => Promise<void> | void,
  from = 0, stallMs = 15000): Promise<number> {
  let got = from, total = 0, idle = 0;
  for (;;) {
    const ctrl = new AbortController();
    let last = Date.now();
    const watch = setInterval(() => { if (Date.now() - last > stallMs) ctrl.abort(); }, 2000);
    const before = got;
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: got ? { Range: `bytes=${got}-` } : {}, cache: 'no-store' });
      if (got && res.status === 200) throw new Error('range_ignored');   // the server sent the whole file: not resumable
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const len = Number(res.headers.get('content-length')) || 0;
      total = total || (len ? got + len : 0);
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        last = Date.now();
        got += value.length;
        await onChunk(value, got, total);
      }
      clearInterval(watch);
      if (!total || got >= total) return got;
    } catch (e) {
      clearInterval(watch);
      if ((e as Error).message === 'range_ignored' || /^HTTP 4/.test((e as Error).message)) throw e;
    }
    // stopped (background, network): try again from where it is, a little later
    idle = got > before ? 0 : idle + 1;
    if (idle > 40) throw new Error('download_stalled');
    await sleep(Math.min(10000, 1500 * (idle + 1)));
  }
}

/** The whole file in memory (the web: then kept in the browser cache). */
export async function downloadAll(url: string, onProgress?: (got: number, total: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Uint8Array[] = [];
  const size = await resumableDownload(url, (c, got, total) => { chunks.push(c); onProgress?.(got, total); });
  const buf = new Uint8Array(new ArrayBuffer(size));
  let o = 0;
  for (const c of chunks) { buf.set(c, o); o += c.length; }
  return buf;
}
