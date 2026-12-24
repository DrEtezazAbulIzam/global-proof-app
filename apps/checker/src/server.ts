/**
 * The check on the server: the same engines as the app (Harper, GECToR, rules, dictionaries), run on the document
 * the app sends (its text and positions, see core/wire.ts). Used whenever the device is online.
 *
 *   POST /check   {doc: WireDoc, opt: CheckOptions}  ->  NDJSON: {"progress": {...}} lines, then {"findings": [...]}
 *   GET  /health  ->  {"ok": true, "model": true}
 *
 * MODEL_DIR: the GECToR folder (model.int8.onnx, tokenizer, labels.json, verb-form-vocab.txt)
 * DICT_DIR:  en-us/en-gb Hunspell files and medical-words.txt
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { LocalLinter, Dialect } from 'harper.js';
import { binary } from 'harper.js/binary';
import * as ort from 'onnxruntime-web/wasm';
import { AutoTokenizer, env } from '@huggingface/transformers';
import {
  checkDocument, fromWire, Gector, makeLexicon, tuneHarper,
  type CheckOptions, type Dialect as D, type Lexicon, type WireDoc,
} from '@global-proof/core';

const PORT = Number(process.env.PORT ?? 8090);
const MODEL_DIR = (process.env.MODEL_DIR ?? '/models/gector-roberta-base-5k').replace(/\/?$/, '/');
const DICT_DIR = (process.env.DICT_DIR ?? '/srv/dict').replace(/\/?$/, '/');
const THREADS = Number(process.env.CHECK_THREADS ?? 2);

// ONNX Runtime's WebAssembly files, from its own package
const require = createRequire(import.meta.url);
ort.env.wasm.wasmPaths = require.resolve('onnxruntime-web/wasm').replace(/[^/]+$/, '');
ort.env.wasm.numThreads = THREADS;

let gectorP: Promise<Gector | undefined> | undefined;
function gector() {
  gectorP ??= (async () => {
    env.localModelPath = MODEL_DIR.replace(/[^/]+\/$/, '');
    env.allowRemoteModels = false;
    env.allowLocalModels = true;
    env.useFSCache = false; // the image runs as an unprivileged user: nothing is written
    const name = MODEL_DIR.replace(/\/$/, '').split('/').pop()!;
    const tokenizer = await AutoTokenizer.from_pretrained(name);
    const session = await ort.InferenceSession.create(new Uint8Array(readFileSync(MODEL_DIR + 'model.int8.onnx')), { executionProviders: ['wasm'] });
    return new Gector({
      ort: ort as never, session: session as never, tokenizer: tokenizer as never,
      labels: JSON.parse(readFileSync(MODEL_DIR + 'labels.json', 'utf8')),
      verbVocab: readFileSync(MODEL_DIR + 'verb-form-vocab.txt', 'utf8'),
    });
  })().catch((e) => { console.error('model not loaded:', e); gectorP = undefined; return undefined; });
  return gectorP;
}

let lex: Lexicon | undefined;
function lexicon() {
  if (lex) return lex;
  const r = (n: string) => readFileSync(DICT_DIR + n, 'utf8');
  let med = '';
  try { med = r('medical-words.txt'); } catch { /* none */ }
  return (lex = makeLexicon([{ aff: r('en-us.aff'), dic: r('en-us.dic') }, { aff: r('en-gb.aff'), dic: r('en-gb.dic') }], med));
}

const harpers = new Map<D, Promise<LocalLinter>>();
function harperFor(dialect: D) {
  if (!harpers.has(dialect)) {
    const d = dialect === 'uk' ? Dialect.British : dialect === 'au' ? Dialect.Australian : dialect === 'ca' ? Dialect.Canadian : Dialect.American;
    harpers.set(dialect, (async () => {
      const l = new LocalLinter({ binary, dialect: d });
      await l.setup();
      await tuneHarper(l as never);
      return l;
    })());
  }
  return harpers.get(dialect)!;
}

// one check at a time: the engines are not shared between two documents at once
let queue: Promise<unknown> = Promise.resolve();

createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    void gector().then((g) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, model: !!g })); });
    return;
  }
  if (req.method !== 'POST' || req.url !== '/check') { res.writeHead(404); res.end(); return; }
  const parts: Buffer[] = [];
  req.on('data', (c: Buffer) => parts.push(c));
  req.on('end', () => {
    let body: { doc: WireDoc; opt: CheckOptions };
    try { body = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { res.writeHead(400); res.end(); return; }
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
    const line = (o: unknown) => res.write(JSON.stringify(o) + '\n');
    queue = queue.then(async () => {
      try {
        const doc = fromWire(body.doc);
        const opt = { ...body.opt, levels: (body.opt.levels ?? [1, 2]).filter((l) => l === 1 || l === 2) } as CheckOptions;
        const useModel = opt.levels.includes(2) && !(opt as { withoutModel?: boolean }).withoutModel;
        const [harper, g] = await Promise.all([harperFor(opt.dialect), useModel ? gector() : undefined]);
        let last = 0;
        const findings = await checkDocument(doc, { harper: harper as never, gector: g, lexicon: lexicon() }, opt, (p) => {
          const t = Date.now();
          if (t - last > 400 || p.stage === 'done') { last = t; line({ progress: p }); }
        });
        line({ findings, model: !!g });
      } catch (e) {
        console.error('check failed:', e);
        line({ error: 'failed' });
      }
      res.end();
    });
  });
}).listen(PORT, () => {
  console.log(`checker on :${PORT}`);
  void gector(); // load the model at start, not with the first check
});
