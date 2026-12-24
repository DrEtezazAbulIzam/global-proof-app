/**
 * Run the device engine, as the app runs it with the variety set to automatic, (Light level: levels 1 and 2) on plain texts and write the corrected texts.
 * Input: JSONL lines {"id", "text"}. Output: JSONL lines {"id", "hyp", "n"}.
 * The first suggestion of each finding is applied; overlapping findings keep the earliest.
 *
 * Usage: npx tsx test/gec/run.ts in.jsonl out.jsonl [--no-gector]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { harperFor, gectorNode, lexiconNode } from '../engines.js';
import { checkDocument } from '../../src/check.js';
import { withServerRules } from '../serverlt.js';
import { detectDialect } from '../../src/rules/consistency.js';
import type { DocText, Finding } from '../../src/types.js';

export function textDoc(text: string): DocText {
  const lines = new Int32Array(text.length * 2);
  let line = 0;
  for (let i = 0; i < text.length; i++) { lines[2 * i] = 1; lines[2 * i + 1] = line; if (text[i] === '\n') line++; }
  return { text, boxes: new Array(text.length).fill(null), lines, pages: 1,
    pageSizes: [{ width: 595, height: 842 }], words: text.split(/\s+/).filter(Boolean).length };
}

export function apply(text: string, f: Finding[]): string {
  const edits = f.filter((x) => x.suggestions?.length).sort((a, b) => a.start - b.start || a.end - b.end);
  let out = '', at = 0;
  for (const e of edits) {
    if (e.start < at) continue;
    out += text.slice(at, e.start) + e.suggestions[0];
    at = e.end;
  }
  return out + text.slice(at);
}

async function main() {
  const [inp, outp] = process.argv.slice(2);
  const useGector = !process.argv.includes('--no-gector');
  const rows = readFileSync(inp, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { id: string; text: string });
  const engines = { harper: (await harperFor('us')) as never, gector: useGector ? await gectorNode() : undefined, lexicon: await lexiconNode() };
  const out: string[] = [];
  const t0 = performance.now();
  for (const [i, r] of rows.entries()) {
    const doc = textDoc(r.text);
    const opt = { dialect: detectDialect(r.text), dialectAuto: true, levels: [1, 2], domains: [] } as never;
    const f = await withServerRules(doc, await checkDocument(doc, engines, opt), opt, engines.lexicon);
    out.push(JSON.stringify({ id: r.id, hyp: apply(r.text, f), n: f.length,
      f: f.map((x) => ({ s: x.start, e: x.end, p: x.problem, fix: x.suggestions?.[0], code: x.code, lvl: x.level, prob: x.params?.p })) }));
    if ((i + 1) % 25 === 0) process.stderr.write(`${i + 1}/${rows.length} ${((performance.now() - t0) / 1000).toFixed(0)}s\n`);
  }
  writeFileSync(outp, out.join('\n') + '\n');
  console.log(`${rows.length} texts, ${((performance.now() - t0) / 1000).toFixed(1)}s`);
}

if (process.argv[1]?.endsWith('run.ts')) await main();
