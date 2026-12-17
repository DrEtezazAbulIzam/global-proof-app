import { tuneHarper } from '../src/engines/harper.js';
/** Node versions of the engines, for tests and benchmarks. */
import { readFileSync } from 'node:fs';
import { LocalLinter, Dialect } from 'harper.js';
import { binary } from 'harper.js/binary';
import * as ort from 'onnxruntime-web';
import { AutoTokenizer, env } from '@huggingface/transformers';
import { Gector } from '../src/engines/gector.js';
import { LAB } from './helpers.js';
import type { Dialect as D } from '../src/types.js';

export const MODEL_DIR = process.env.GLOBAL_PROOF_MODEL_DIR ?? `${LAB}/engines/models/gector-roberta-base-5k/`;

export async function harperFor(dialect: D) {
  const l = new LocalLinter({ binary, dialect: dialect === 'uk' ? Dialect.British : dialect === 'au'
    ? Dialect.Australian : dialect === 'ca' ? Dialect.Canadian : Dialect.American });
  await l.setup();
  await tuneHarper(l as never);
  return l;
}

let gector: Gector | undefined;
export async function gectorNode(threads = 2) {
  if (gector) return gector;
  env.localModelPath = MODEL_DIR.replace(/[^/]+\/$/, '');
  env.allowRemoteModels = false;
  const name = MODEL_DIR.replace(/\/$/, '').split('/').pop()!;
  const tokenizer = await AutoTokenizer.from_pretrained(name);
  ort.env.wasm.numThreads = threads;
  const session = await ort.InferenceSession.create(MODEL_DIR + 'model.int8.onnx', { executionProviders: ['wasm'] });
  gector = new Gector({
    ort: ort as never, session: session as never, tokenizer: tokenizer as never,
    labels: JSON.parse(readFileSync(MODEL_DIR + 'labels.json', 'utf8')),
    verbVocab: readFileSync(`${LAB}/engines/data/verb-form-vocab.txt`, 'utf8'),
  });
  return gector;
}

/** The general dictionary, read from the installed packages. */
let lex: ((w: string) => boolean) | undefined;
export async function lexiconNode() {
  if (lex) return lex;
  const { readFileSync } = await import('node:fs');
  const { makeLexicon } = await import('../src/engines/lexicon.js');
  const root = new URL('../../../node_modules/', import.meta.url).pathname;
  const read = (pkg: string) => {
    const dir = `${root}${pkg}/`;
    return { aff: readFileSync(dir + 'index.aff', 'utf8'), dic: readFileSync(dir + 'index.dic', 'utf8') };
  };
  const med = new URL('../../../apps/web/public/dict/medical-words.txt', import.meta.url).pathname;
  let extra = '';
  try { extra = readFileSync(med, 'utf8'); } catch { /* not built yet */ }
  return (lex = makeLexicon([read('dictionary-en'), read('dictionary-en-gb')], process.env.NO_MED ? '' : extra));
}
