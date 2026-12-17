/**
 * Known errors put into clean published text (scripts in /tmp/rt/inj.py): is each one found, and is a person's
 * name (Arabic and English names in every sentence) never changed? Run: npx tsx test/inject.ts /tmp/rt/inj0
 */
import { readFileSync } from 'node:fs';
import { loadPdf } from './helpers.js';
import { checkDocument } from '../src/check.js';
import { dialectEvidence } from '../src/rules/consistency.js';
import { harperFor, gectorNode, lexiconNode } from './engines.js';

const by: Record<string, [number, number]> = {};
const missed: string[] = [], nameHits: string[] = [];
for (const base of process.argv.slice(2)) {
  const doc = await loadPdf(`${base}.pdf`);
  const key = JSON.parse(readFileSync(`${base}.json`, 'utf8')) as { kind: string; bad: string; names: string[]; sentence: string }[];
  const dialect = dialectEvidence(doc.text).dialect;
  const fs = await checkDocument(doc, { harper: (await harperFor(dialect)) as never, gector: await gectorNode(), lexicon: await lexiconNode() },
    { levels: [1, 2], dialect, dialectAuto: true, domains: ['medical'] } as never);
  const flat = doc.text.replace(/\s+/g, ' ');
  let from = 0;
  for (const k of key) {
    // the sentence's place in the text, then the error inside it
    const head = k.sentence.slice(0, 40).replace(/\s+/g, ' ');
    let at = flat.indexOf(head, from);
    if (at < 0) at = flat.indexOf(head);
    if (at < 0) { missed.push(`[not located] ${head}`); continue; }
    from = at + 1;
    // map flat offset back to text offset
    let ti = 0, fi = 0;
    while (fi < at && ti < doc.text.length) { if (/\s/.test(doc.text[ti])) { while (ti + 1 < doc.text.length && /\s/.test(doc.text[ti + 1])) ti++; } ti++; fi++; }
    const sentEnd = ti + k.sentence.length + 40;
    const region = doc.text.slice(ti, sentEnd).replace(/\s+/g, ' ');
    const rel = region.indexOf(k.bad);
    const bs = ti + Math.max(0, rel), be = bs + k.bad.length + 4;
    const hit = rel >= 0 && fs.some((f) => f.start < be && f.end > bs - 1);
    by[k.kind] ??= [0, 0];
    by[k.kind][1]++;
    if (hit) by[k.kind][0]++; else missed.push(`[${k.kind}] ${k.bad} | ${region.slice(Math.max(0, rel - 40), rel + 40)}`);
    for (const f of fs) if (f.start >= ti && f.start < sentEnd && k.names.some((n) => f.problem.includes(n) && !(f.suggestions[0] ?? '').includes(n)))
      nameHits.push(`${f.code} ${f.problem} -> ${f.suggestions[0]}`);
  }
}
const tot = Object.values(by).reduce((a, [h, n]) => [a[0] + h, a[1] + n], [0, 0]);
console.log(JSON.stringify({ found: tot[0], of: tot[1], by }, null, 1));
console.log('NAMES CHANGED:', nameHits.length, nameHits.slice(0, 20));
console.log('MISSED:', missed.slice(0, 40).join('\n'));
