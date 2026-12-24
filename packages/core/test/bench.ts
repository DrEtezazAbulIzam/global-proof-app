/**
 * Benchmark @global-proof/core against the global-proof-lab answer keys
 * (same matching rules as global-proof-lab/tools/benchmark.py).
 *
 * Usage: npx tsx test/bench.ts [generated|heldout|/path/to/folder] [--no-gector] [--json out.json]
 * A folder path scores any set of PDFs with *.key.json answer keys (e.g. the reviewed medical set).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadPdf, LAB } from './helpers.js';
import { harperFor, gectorNode, lexiconNode } from './engines.js';
import { checkDocument } from '../src/check.js';
import { withServerRules } from './serverlt.js';
import { detectDialect } from '../src/rules/consistency.js';
import type { Finding } from '../src/types.js';

interface KeyError { left: string; erroneous: string; right: string; type: string; level: number }

function esc(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function pat(s: string) { return s.trim() ? s.split(/\s+/).filter(Boolean).map(esc).join('\\s+') : ''; }

export function locateKey(text: string, e: KeyError): [number, number] | null {
  let { left, right } = e;
  const bad = e.erroneous;
  if (left.includes(' ') && left.length >= 30) left = left.slice(left.indexOf(' ') + 1);
  if (right.includes(' ') && right.length >= 30) right = right.slice(0, right.lastIndexOf(' '));
  const lead = /^\s/.test(bad) || /\s$/.test(left) || !left ? '\\s*' : '';
  const trail = /\s$/.test(bad) || /^\s/.test(right) || !right ? '\\s*' : '';
  const m = new RegExp(`${pat(left)}${lead}(${pat(bad)})${trail}${pat(right)}`, 'd').exec(text);
  if (!m || !m.indices?.[1]) return null;
  let [s, en] = m.indices[1];
  if (bad.startsWith(' ')) s = Math.max(0, s - 1);
  return [s, en];
}

const ov = (a: [number, number], b: [number, number]) => a[0] < b[1] + 1 && b[0] < a[1] + 1;

async function main() {
  const set = process.argv[2] ?? 'heldout';
  const useGector = !process.argv.includes('--no-gector');
  const dir = set.includes('/') ? set : `${LAB}/testset/${set}`;
  let caught = 0, total = 0, fa = 0, unloc = 0, words = 0, pages = 0, ms = 0;
  const byLevel: Record<number, [number, number]> = {};
  const fas: string[] = [], misses: string[] = [];
  for (const k of readdirSync(dir).filter((f) => f.endsWith('.key.json')).sort()) {
    const key = JSON.parse(readFileSync(`${dir}/${k}`, 'utf8'));
    const doc = await loadPdf(`${dir}/${key.document}`);
    const t0 = performance.now();
    // "auto": the variety is read from the document, as the app does by default
    const auto = key.dialect === 'auto';
    const dialect = auto ? detectDialect(doc.text) : key.dialect;
    const opt = { dialect, dialectAuto: auto, levels: [1, 2], domains: ['medical'],
      gectorKeepConfidence: Number(process.env.GLOBAL_PROOF_KEEP ?? 0.7) } as never;
    const lexicon = await lexiconNode();
    const findings: Finding[] = await withServerRules(doc, await checkDocument(doc, {
      harper: await harperFor(dialect), gector: useGector ? await gectorNode() : undefined, lexicon,
    }, opt), opt, lexicon);
    ms += performance.now() - t0;
    words += doc.words; pages += doc.pages;
    const used = new Set<number>();
    for (const e of key.errors as KeyError[]) {
      const span = locateKey(doc.text, e);
      if (!span) { unloc++; continue; }
      total++;
      byLevel[e.level] ??= [0, 0];
      byLevel[e.level][1]++;
      const hits = findings.map((f, i) => (ov([f.start, f.end], span) ? i : -1)).filter((i) => i >= 0);
      if (hits.length) { caught++; byLevel[e.level][0]++; hits.forEach((i) => used.add(i)); }
      else misses.push(`${key.document} ${e.type}: "${e.erroneous}"`);
    }
    findings.forEach((f, i) => {
      if (!used.has(i)) { fa++; fas.push(`${key.document} p${f.location?.page} l${f.location?.line} [${f.code}] "${f.problem}" -> "${f.suggestions[0]}"`); }
    });
  }
  const res = {
    set, engine: useGector ? 'harper+gector-int8+rules' : 'harper+rules',
    recall: caught / total, precision: caught / (caught + fa), caught, total, falseAlarms: fa, unlocated: unloc,
    byLevel, pages, words, msPer25Pages: (ms / pages) * 25,
  };
  console.log(JSON.stringify(res, null, 1));
  console.log('\nMissed:\n' + misses.join('\n'));
  console.log('\nFalse alarms:\n' + fas.join('\n'));
  const j = process.argv.indexOf('--json');
  if (j > 0) writeFileSync(process.argv[j + 1], JSON.stringify(res, null, 1));
}

main();
