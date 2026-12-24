/**
 * Browser wiring: pdf.js on the page; the check itself runs in a Web Worker (checkWorker.ts),
 * so scrolling, tapping and moving between pages keep working while a file is checked.
 */
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { extractPdf, type CheckOptions, type DocText, type Finding } from '@global-proof/core';
import { modelCached, prefetchModel, runCheckHere, setLocalModels, type RunProgress } from './checkEngine';

export { MODEL_ROOT, modelCached, prefetchModel, deleteModel, type RunProgress } from './checkEngine';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfDocument = pdfjs.PDFDocumentProxy;

export async function openPdf(bytes: Uint8Array): Promise<PdfDocument> {
  // pdf.js takes ownership of the buffer it is given, so pass a copy
  const base = new URL(`${import.meta.env.BASE_URL}pdfjs/`, document.baseURI).href;
  return pdfjs.getDocument({
    data: bytes.slice(), verbosity: 0,
    standardFontDataUrl: `${base}standard_fonts/`, cMapUrl: `${base}cmaps/`, cMapPacked: true,
  }).promise;
}

/** Glyph widths from the browser's own font engine, so underlines sit under the right letters. */
let measureCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined;
const measure = (text: string, family: string): number[] => {
  if (measureCtx === undefined) {
    try {
      measureCtx = typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(1, 1).getContext('2d') : document.createElement('canvas').getContext('2d');
    } catch { measureCtx = null; }
  }
  if (!measureCtx) return [];
  measureCtx.font = `100px ${family || 'serif'}`;
  return text.split('').map((ch) => measureCtx!.measureText(ch).width);
};

export async function readPdf(pdf: PdfDocument): Promise<DocText> {
  return extractPdf(pdf as never, { measure });
}


let worker: Worker | null = null;
let nextId = 1;
function getWorker(): Worker | null {
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./checkWorker.ts', import.meta.url), { type: 'module' });
    return worker;
  } catch { return null; }
}

/** Thrown by a check that the person stopped. */
export class CheckStopped extends Error { constructor() { super('stopped'); } }
let stopCurrent: (() => void) | null = null;

/** Stop the check now: the worker is ended (its models load again on the next check). */
export function stopCheck() {
  stopCurrent?.();
}

/** Check a document off the main thread (falls back to the page if workers are unavailable). */
export async function runCheck(doc: DocText, opt: CheckOptions, onProgress: (p: RunProgress) => void): Promise<Finding[]> {
  // phones: the model lives in the app's own files; downloaded there once (with progress), then read offline
  let local: string | undefined;
  const files = await import('./modelFiles');
  // "check now without downloading": no model, no download
  const useModel = opt.levels.includes(2) && !(opt as { withoutModel?: boolean }).withoutModel;
  if (files.nativeFiles() && useModel) {
    local = await files.localModelRoot();
    if (!local && navigator.onLine) {
      await files.saveModelToDevice((got, total) => onProgress({ stage: 'extract', done: 0, total: 1, download: { got, total } })).catch(() => {});
      local = await files.localModelRoot();
    }
  }
  if (!files.nativeFiles() && useModel && navigator.onLine && !(await modelCached())) {
    await prefetchModel((got, total) => onProgress({ stage: 'extract', done: 0, total: 1, download: { got, total } })).catch(() => {});
  }
  const w = getWorker();
  if (!w) { if (local) setLocalModels(local); return runCheckHere(doc, opt, onProgress); }
  const id = nextId++;
  return new Promise((resolve, reject) => {
    stopCurrent = () => {
      stopCurrent = null;
      w.terminate();
      if (worker === w) worker = null;
      reject(new CheckStopped());
    };
    const onMsg = (e: MessageEvent) => {
      const m = e.data as { id: number; progress?: RunProgress; findings?: Finding[]; error?: string };
      if (m.id !== id) return;
      if (m.progress) { onProgress(m.progress); return; }
      w.removeEventListener('message', onMsg);
      stopCurrent = null;
      if (m.error !== undefined) reject(new Error(m.error)); else resolve(m.findings ?? []);
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ id, doc, opt, local, base: new URL(import.meta.env.BASE_URL, document.baseURI).href });
  });
}
