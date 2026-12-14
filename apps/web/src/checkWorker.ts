/// <reference lib="webworker" />
/** Runs a check away from the page (see engine.ts). */
import { configureEngine, runCheckHere } from './checkEngine';

let configured = false;
self.onmessage = async (e: MessageEvent) => {
  const { id, doc, opt, base } = e.data;
  if (!configured) { configureEngine(base); configured = true; }
  try {
    let last = 0;
    const findings = await runCheckHere(doc, opt, (progress) => {
      // at most ~10 updates a second
      const now = Date.now();
      if (now - last > 100 || progress.stage === 'done') { last = now; (self as unknown as Worker).postMessage({ id, progress }); }
    });
    (self as unknown as Worker).postMessage({ id, findings });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
