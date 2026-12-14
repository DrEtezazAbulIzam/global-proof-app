/**
 * Browser wiring of @global-proof/core: pdf.js, Harper (WebAssembly) and GECToR
 * (ONNX Runtime Web). Everything runs on the device; the model is downloaded
 * once from /models/v1/ and kept in the Cache Storage for offline use.
 */
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
// WebAssembly-only build (the default build also pulls the WebGPU/JSEP files)
import * as ort from 'onnxruntime-web/wasm';
import { LocalLinter, Dialect } from 'harper.js';
import { binary } from 'harper.js/binary';
import { AutoTokenizer, env } from '@huggingface/transformers';
import {
  extractPdf, checkDocument, Gector,
  type CheckOptions, type DocText, type Finding, type Progress, type Dialect as D, type GectorLabels,
} from '@global-proof/core';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export const MODEL_ROOT = (import.meta.env.VITE_MODEL_ROOT as string | undefined) ?? '/models/v1/';
const MODEL = 'gector-roberta-base-5k';
const CACHE = 'global-proof-models-v1';

// resolved against the page, so it also works with the relative base of the native app
ort.env.wasm.wasmPaths = new URL(`${import.meta.env.BASE_URL}ort/`, document.baseURI).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;

if (/^https?:\/\//.test(MODEL_ROOT)) {
  // native app: the model files come from the site, so use the library's "remote host" mode
  env.allowLocalModels = false;
  env.allowRemoteModels = true;
  env.remoteHost = MODEL_ROOT;
  env.remotePathTemplate = '{model}/';
} else {
  env.allowLocalModels = true;
  env.allowRemoteModels = false;
  env.localModelPath = MODEL_ROOT;
}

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

/** fetch with Cache Storage, so the model works offline after the first download. */
async function fetchCached(url: string, onProgress?: (got: number, total: number) => void): Promise<Uint8Array> {
  let cache: Cache | undefined;
  try { cache = await caches.open(CACHE); } catch { /* no Cache Storage (e.g. insecure context) */ }
  const hit = await cache?.match(url);
  if (hit) return new Uint8Array(await hit.arrayBuffer());
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${url}: HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress?.(got, total);
  }
  const buf = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) { buf.set(c, o); o += c.length; }
  try { await cache?.put(url, new Response(buf, { headers: { 'Content-Type': 'application/octet-stream' } })); } catch { /* quota */ }
  return buf;
}

/** Is the offline model already on this device? */
export async function modelCached(): Promise<boolean> {
  try { return !!(await (await caches.open(CACHE)).match(`${MODEL_ROOT}${MODEL}/model.int8.onnx`)); } catch { return false; }
}

/** Remove the offline model from this device (frees about 150 MB). */
export async function deleteModel(): Promise<void> {
  prefetchPromise = undefined;
  try { await caches.delete(CACHE); } catch { /* none */ }
  try { await caches.delete('transformers-cache'); } catch { /* none */ }
}

/** Download the offline model files ahead of time (right after sign-in), without starting the model. */
let prefetchPromise: Promise<void> | undefined;
export function prefetchModel(onProgress?: (got: number, total: number) => void): Promise<void> {
  prefetchPromise ??= (async () => {
    const base = `${MODEL_ROOT}${MODEL}/`;
    await Promise.all([
      fetchCached(`${base}model.int8.onnx`, onProgress),
      fetchCached(`${base}labels.json`),
      fetchCached(`${base}verb-form-vocab.txt`),
      AutoTokenizer.from_pretrained(MODEL),
    ]);
  })().catch((e) => { prefetchPromise = undefined; throw e; });
  return prefetchPromise;
}

let gectorPromise: Promise<Gector> | undefined;
export function loadGector(onProgress?: (got: number, total: number) => void): Promise<Gector> {
  gectorPromise ??= (async () => {
    const base = `${MODEL_ROOT}${MODEL}/`;
    const [model, labels, verbs, tokenizer] = await Promise.all([
      fetchCached(`${base}model.int8.onnx`, onProgress),
      fetchCached(`${base}labels.json`).then((b) => JSON.parse(new TextDecoder().decode(b)) as GectorLabels),
      fetchCached(`${base}verb-form-vocab.txt`).then((b) => new TextDecoder().decode(b)),
      AutoTokenizer.from_pretrained(MODEL),
    ]);
    const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
    return new Gector({ ort: ort as never, session: session as never, tokenizer: tokenizer as never, labels, verbVocab: verbs });
  })().catch((e) => { gectorPromise = undefined; throw e; });
  return gectorPromise;
}

const harpers = new Map<D, Promise<LocalLinter>>();
function harperFor(dialect: D) {
  if (!harpers.has(dialect)) {
    const d = dialect === 'uk' ? Dialect.British : dialect === 'au' ? Dialect.Australian
      : dialect === 'ca' ? Dialect.Canadian : Dialect.American;
    harpers.set(dialect, (async () => {
      const l = new LocalLinter({ binary, dialect: d });
      await l.setup();
      return l;
    })());
  }
  return harpers.get(dialect)!;
}

export interface RunProgress extends Progress {
  /** model download, bytes */
  download?: { got: number; total: number };
}

export async function runCheck(doc: DocText, opt: CheckOptions, onProgress: (p: RunProgress) => void): Promise<Finding[]> {
  const needGector = opt.levels.includes(2);
  const [harper, gector] = await Promise.all([
    harperFor(opt.dialect),
    needGector ? loadGector((got, total) => onProgress({ stage: 'extract', done: 0, total: 1, download: { got, total } })) : undefined,
  ]);
  return checkDocument(doc, { harper: harper as never, gector }, opt, onProgress);
}
