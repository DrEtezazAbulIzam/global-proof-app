/**
 * GECToR (tag, not rewrite) on ONNX Runtime - level 2 grammar engine.
 *
 * Port of global-proof-lab/engines/gector_wasm.mjs, validated there against the
 * Python reference (98.9% identical tags on the held-out set).
 * The caller supplies the ONNX session, tokenizer, labels and verb dictionary,
 * so the same code runs in Node (tests), the browser and Capacitor apps.
 */
import { classifyGector } from '../classify.js';
import type { Finding } from '../types.js';

export interface GectorLabels {
  id2label: Record<string, string>;
  keep_label: string;
  d_label2id: Record<string, number>;
  incorrect_label: string;
  max_length: number;
}
export interface TensorLike { data: ArrayLike<number>; dims: readonly number[] }
export interface OrtLike {
  Tensor: new (type: 'int64', data: BigInt64Array, dims: number[]) => unknown;
}
export interface SessionLike {
  run(feeds: Record<string, unknown>): Promise<Record<string, TensorLike>>;
}
export interface TokenizerLike {
  encode(text: string, options?: { add_special_tokens?: boolean }): number[];
}

export interface GectorDeps {
  ort: OrtLike;
  session: SessionLike;
  tokenizer: TokenizerLike;
  labels: GectorLabels;
  /** verb-form dictionary text (grammarly/gector data/verb-form-vocab.txt). */
  verbVocab?: string;
}

// tokens: contractions split as in training data (don't -> do n't)
const TOKEN = /[A-Za-z]+?(?=n't\b)|n't\b|'(?:s|re|ll|ve|d|m)\b|[A-Za-z0-9]+(?:[-.][A-Za-z0-9]+)*|[^\sA-Za-z0-9]/g;
const SENT = /[^.!?]+(?:[.!?]+["'”]?|$)/g;

export interface Tok { t: string; s: number; e: number }

export function sentences(text: string): Tok[][] {
  const out: Tok[][] = [];
  for (const m of text.matchAll(SENT)) {
    const base = m.index ?? 0;
    const toks: Tok[] = [];
    for (const w of m[0].matchAll(TOKEN)) toks.push({ t: w[0], s: base + (w.index ?? 0), e: base + (w.index ?? 0) + w[0].length });
    if (toks.length) out.push(toks);
  }
  return out;
}

export class Gector {
  private keepId: number;
  private verbDecode = new Map<string, string>();
  constructor(private deps: GectorDeps) {
    const l = deps.labels.id2label;
    this.keepId = Number(Object.keys(l).find((k) => l[k] === deps.labels.keep_label));
    if (deps.verbVocab) {
      // lines look like "go_goes:VB_VBZ"
      for (const line of deps.verbVocab.split('\n')) {
        const [words, tags] = line.trim().split(':');
        if (!words || !tags) continue;
        const [w1, w2] = words.split('_');
        const key = `${w1}_${tags}`;
        if (!this.verbDecode.has(key)) this.verbDecode.set(key, w2); // first entry wins, as in gector
      }
    }
  }

  private encodeWords(words: string[]) {
    const ids: number[] = [], wordIds: number[] = [];
    words.forEach((w, wi) => {
      // added tokens such as $START are matched without a leading space
      const t = this.deps.tokenizer.encode(w.startsWith('$') ? w : ' ' + w, { add_special_tokens: false });
      for (const x of t) { ids.push(x); wordIds.push(wi); }
    });
    const n = this.deps.labels.max_length;
    return { ids: ids.slice(0, n), wordIds: wordIds.slice(0, n) };
  }

  /** The model's probability for each tag of the last run (before the keep bias). */
  lastProbs: number[][] = [];

  /** One tag per token for every sentence. */
  async tag(sents: string[][], keepConfidence = 0.6, batch = 16, onBatch?: (done: number, total: number) => void): Promise<string[][]> {
    const { ort, session, labels } = this.deps;
    const order = sents.map((_, i) => i).sort((a, b) => sents[a].length - sents[b].length);
    const out: string[][] = new Array(sents.length);
    this.lastProbs = new Array(sents.length);
    // progress in work, not sentences: short sentences come first, so counting sentences ran ahead of the time
    const cost = (b: number) => { const idx = order.slice(b, b + batch); return idx.length * Math.max(...idx.map((i) => sents[i].length)); };
    let totalWork = 0;
    for (let b = 0; b < order.length; b += batch) totalWork += cost(b);
    let doneWork = 0;
    for (let b = 0; b < order.length; b += batch) {
      const idx = order.slice(b, b + batch);
      const enc = idx.map((i) => this.encodeWords(sents[i]));
      const T = Math.max(1, ...enc.map((e) => e.ids.length));
      const ids = new BigInt64Array(idx.length * T).fill(1n);
      const mask = new BigInt64Array(idx.length * T);
      enc.forEach((e, r) => e.ids.forEach((x, j) => { ids[r * T + j] = BigInt(x); mask[r * T + j] = 1n; }));
      const res = await session.run({
        input_ids: new ort.Tensor('int64', ids, [idx.length, T]),
        attention_mask: new ort.Tensor('int64', mask, [idx.length, T]),
      });
      const L = res.logits_labels.dims[2];
      const ll = res.logits_labels.data;
      enc.forEach((e, r) => {
        const tags: string[] = [];
        const probs: number[] = [];
        e.wordIds.forEach((w, j) => {
          if (j > 0 && e.wordIds[j - 1] === w) return; // first sub-word of each word
          const o = (r * T + j) * L;
          let mx = -Infinity;
          for (let k = 0; k < L; k++) mx = Math.max(mx, ll[o + k]);
          let sum = 0;
          const p = new Float64Array(L);
          for (let k = 0; k < L; k++) { p[k] = Math.exp(ll[o + k] - mx); sum += p[k]; }
          let best = 0;
          const raw = new Float64Array(L);
          for (let k = 0; k < L; k++) {
            p[k] /= sum;
            raw[k] = p[k];
            if (k === this.keepId) p[k] += keepConfidence;
            if (p[k] > p[best]) best = k;
          }
          tags.push(labels.id2label[String(best)]);
          probs.push(raw[best]);
        });
        out[idx[r]] = tags;
        this.lastProbs[idx[r]] = probs;
      });
      doneWork += cost(b);
      onBatch?.(doneWork, totalWork);
    }
    return out;
  }

  suggestion(tag: string, word: string): string {
    if (tag === '$DELETE') return '';
    if (tag.startsWith('$REPLACE_')) return tag.slice(9);
    if (tag.startsWith('$APPEND_')) {
      const add = tag.slice(8);
      // a clitic or closing mark joins the word ("year" + 's → "year's", not "year 's")
      return /^(['’][a-z]*|n['’]t|[,.;:!?%)\]])$/i.test(add) ? word + add : `${word} ${add}`;
    }
    if (tag === '$TRANSFORM_CASE_CAPITAL') return word.charAt(0).toUpperCase() + word.slice(1);
    if (tag === '$TRANSFORM_CASE_LOWER') return word.toLowerCase();
    if (tag === '$TRANSFORM_CASE_UPPER') return word.toUpperCase();
    if (tag.startsWith('$TRANSFORM_AGREEMENT_PLURAL')) return word + 's';
    if (tag.startsWith('$TRANSFORM_AGREEMENT_SINGULAR')) return word.endsWith('s') ? word.slice(0, -1) : word;
    if (tag.startsWith('$TRANSFORM_VERB_')) return this.verbDecode.get(`${word}_${tag.slice(16)}`) ?? word;
    if (tag === '$MERGE_HYPHEN') return `${word}-`;
    return word;
  }

  async lint(text: string, keepConfidence = 0.6, onProgress?: (done: number, total: number) => void):
    Promise<Omit<Finding, 'id'>[]> {
    const sents = sentences(text);
    // one sentence per run: the int8 model sets its activation scale over the whole batch, so a sentence's verdict
    // changed with the sentences batched beside it ("The patients was followed" was found alone, missed in a paper)
    const tags = await this.tag(sents.map((s) => ['$START', ...s.map((x) => x.t)]), keepConfidence, 1,
      (d, t) => onProgress?.(d, t));
    const out: Omit<Finding, 'id'>[] = [];
    sents.forEach((toks, si) => {
      tags[si].forEach((tag, i) => {
        if (tag === '$KEEP' || tag === '<OOV>' || tag === '<PAD>') return;
        if (i > toks.length) return;
        // GECToR cannot tell proper nouns from common nouns: only trust
        // "capitalise this word" at the start of a sentence
        if ((tag === '$TRANSFORM_CASE_CAPITAL' || tag === '$TRANSFORM_CASE_UPPER') && i > 1) return;
        const tk = toks[Math.max(0, i - 1)]; // a tag on $START refers to the first token
        // an addition tagged on $START goes before the first word
        const sug = i === 0 && tag.startsWith('$APPEND_') ? `${tag.slice(8)} ${tk.t}` : this.suggestion(tag, tk.t);
        if (sug === tk.t) return; // a tag that changes nothing (a merge the text already has)
        const c = classifyGector(tag, tk.t, sug);
        out.push({
          start: tk.s, end: tk.e, problem: text.slice(tk.s, tk.e), suggestions: [sug],
          code: c.code, params: { ...c.params, p: (this.lastProbs[si]?.[i] ?? 1).toFixed(3) }, engineMessage: tag,
          source: 'gector', mqm: c.mqm, level: c.level, severity: c.severity,
        });
      });
    });
    return out;
  }
}
