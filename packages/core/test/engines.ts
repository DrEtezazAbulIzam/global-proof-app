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
