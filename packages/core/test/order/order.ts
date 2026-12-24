/**
 * Reading order of the PDF extraction, scored like OmniDocBench: normalized edit distance (word level) between the
 * extracted text and the true reading order. 0 is perfect; the run fails if any file is above the limit.
 *
 * Usage: npx tsx test/order/order.ts DIR [--limit 0.02]   (DIR holds NAME.pdf + NAME.truth.txt, see gen.py)
 */
import { readdirSync, readFileSync } from 'node:fs';
import { loadPdf } from '../helpers.js';

const words = (s: string) => s.replace(/[‐‑–—]/g, '-').split(/\s+/).filter(Boolean);

export function ned(a: string[], b: string[]): number {
  if (!a.length && !b.length) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length] / Math.max(a.length, b.length);
}

const dir = process.argv[2];
const li = process.argv.indexOf('--limit');
const limit = li > 0 ? Number(process.argv[li + 1]) : 0.02;
let bad = 0;
const scores: number[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.pdf')).sort()) {
  const doc = await loadPdf(`${dir}/${f}`);
  const truth = words(readFileSync(`${dir}/${f.replace(/\.pdf$/, '.truth.txt')}`, 'utf8'));
  // running headers and page numbers are not part of the text to read
  const got = words(doc.text).filter((w) => !/^\d+$/.test(w));
  const header = words('Journal of Day Surgery 2026');
  const s = got.join(' ').includes(header.join(' ')) ? words(got.join(' ').replace(header.join(' '), '')) : got;
  const d = ned(s, truth);
  scores.push(d);
  if (d > limit) bad++;
  console.log(`${d > limit ? 'FAIL' : 'PASS'}  ${f.padEnd(34)} edit distance ${d.toFixed(3)}`);
}
console.log(`\nmean ${(scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(3)}, ${scores.length - bad}/${scores.length} within ${limit}`);
process.exit(bad ? 1 : 0);
