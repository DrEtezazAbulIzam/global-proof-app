/**
 * The checking engines: Harper (WebAssembly), GECToR (ONNX Runtime Web) and the core rules.
 * Runs inside a Web Worker (checkWorker.ts) so the app stays responsive during a check;
 * the model is downloaded once and kept in the Cache Storage for offline use.
 */
import * as ort from 'onnxruntime-web/wasm';
import { LocalLinter, Dialect } from 'harper.js';
import { binary } from 'harper.js/binary';
import { AutoTokenizer, env } from '@huggingface/transformers';
import { makeLexicon, type Lexicon,
  checkDocument, Gector, tuneHarper,
  type CheckOptions, type DocText, type Finding, type Progress, type Dialect as D, type GectorLabels,
} from '@global-proof/core';

export const MODEL_ROOT = (import.meta.env.VITE_MODEL_ROOT as string | undefined) ?? '/models/v1/';
const MODEL = 'gector-roberta-base-5k';
const CACHE = 'global-proof-models-v1';

// resolved against the page, so it also works with the relative base of the native app
/** Where the ONNX Runtime files are (the page tells the worker, which has no document). */
let assetBase = '';
/** phones: the model's folder in the app's own files (see modelFiles.ts); read from there, never downloaded again */
let localRoot: string | undefined;
export function configureEngine(base: string, local?: string) {
  assetBase = base;
  ort.env.wasm.wasmPaths = new URL('ort/', base).href;
  setLocalModels(local);
}
export function setLocalModels(local?: string) {
  if (!local || local === localRoot) return;
  localRoot = local;
  env.allowLocalModels = false;
  env.allowRemoteModels = true;
  env.remoteHost = local;
  env.remotePathTemplate = '{model}/';
  env.useBrowserCache = false;
  gectorPromise = undefined;
}

/** The general English dictionary (shipped with the app, so it works offline); a failure just means no dictionary. */
let lexiconPromise: Promise<Lexicon | undefined> | undefined;
function lexicon() {
  lexiconPromise ??= (async () => {
    const get = async (n: string) => (await fetch(new URL(`dict/${n}`, assetBase || self.location.href).href)).text();
    const [ua, ud, ga, gd, med] = await Promise.all(['en-us.aff', 'en-us.dic', 'en-gb.aff', 'en-gb.dic', 'medical-words.txt'].map(get));
    return makeLexicon([{ aff: ua, dic: ud }, { aff: ga, dic: gd }], med);
  })().catch(() => undefined);
  return lexiconPromise;
}
if (typeof document !== 'undefined') configureEngine(new URL(import.meta.env.BASE_URL, document.baseURI).href);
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

/** fetch with Cache Storage, so the model works offline after the first download. */
async function fetchCached(url: string, onProgress?: (got: number, total: number) => void): Promise<Uint8Array> {
  if (localRoot && url.startsWith(MODEL_ROOT)) {
    const r = await fetch(localRoot + url.slice(MODEL_ROOT.length));
    if (r.ok) return new Uint8Array(await r.arrayBuffer());
  }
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
  const files = await import('./modelFiles');
  if (files.nativeFiles()) return !!(await files.localModelRoot());
  try { return !!(await (await caches.open(CACHE)).match(`${MODEL_ROOT}${MODEL}/model.int8.onnx`)); } catch { return false; }
}

/** Remove the offline model from this device (frees about 150 MB). */
export async function deleteModel(): Promise<void> {
  prefetchPromise = undefined;
  await (await import('./modelFiles')).removeModelFromDevice();
  try { await caches.delete(CACHE); } catch { /* none */ }
  try { await caches.delete('transformers-cache'); } catch { /* none */ }
}

/** Download the offline model files ahead of time (right after sign-in), without starting the model. */
let prefetchPromise: Promise<void> | undefined;
export function prefetchModel(onProgress?: (got: number, total: number) => void): Promise<void> {
  prefetchPromise ??= (async () => {
    const files = await import('./modelFiles');
    if (files.nativeFiles()) { await files.saveModelToDevice(onProgress); return; }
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
      await tuneHarper(l as never);
      return l;
    })());
  }
  return harpers.get(dialect)!;
}

export interface RunProgress extends Progress {
  /** model download, bytes */
  download?: { got: number; total: number };
}

export async function runCheckHere(doc: DocText, opt: CheckOptions, onProgress: (p: RunProgress) => void): Promise<Finding[]> {
  const needGector = opt.levels.includes(2);
  const [harper, gector, lex] = await Promise.all([
    harperFor(opt.dialect),
    // without a connection and without the model on the device, the check goes on without it (never stops)
    needGector ? loadGector((got, total) => onProgress({ stage: 'extract', done: 0, total: 1, download: { got, total } })).catch(() => undefined) : undefined,
    lexicon(),
  ]);
  return checkDocument(doc, { harper: harper as never, gector, lexicon: lex }, opt, onProgress);
}
