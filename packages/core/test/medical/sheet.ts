/**
 * Step 1 of building the medical reference set: check a real article and write a review sheet (CSV, opens in Excel).
 * A reviewer marks each finding in the "verdict" column (1 = a real error, 0 = not an error) and adds every error the
 * app missed on a new row (left context, error, right context, type, level), then keys.ts turns the sheet into an
 * answer key that test/bench.ts scores (precision and recall).
 *
 * Usage: npx tsx test/medical/sheet.ts article.pdf article.review.csv
 */
import { writeFileSync } from 'node:fs';
import { loadPdf } from '../helpers.js';
import { harperFor, gectorNode, lexiconNode } from '../engines.js';
import { checkDocument } from '../../src/check.js';
import { detectDialect } from '../../src/rules/consistency.js';

const [file, out] = process.argv.slice(2);
const doc = await loadPdf(file);
const dialect = detectDialect(doc.text);
const f = await checkDocument(doc, { harper: (await harperFor(dialect)) as never, gector: await gectorNode(), lexicon: await lexiconNode() },
  { levels: [1, 2], dialect, dialectAuto: true, domains: ['medical'] } as never);
const q = (s: string) => `"${String(s ?? '').replace(/\s+/g, ' ').replace(/"/g, '""')}"`;
const rows = [['n', 'page', 'left', 'error', 'right', 'suggestion', 'type', 'level', 'verdict', 'note'].join(',')];
f.forEach((x, i) => {
  const l = doc.text.slice(Math.max(0, x.start - 40), x.start);
  const r = doc.text.slice(x.end, x.end + 40);
  rows.push([i + 1, x.location?.page ?? '', q(l), q(x.problem), q(r), q(x.suggestions?.[0] ?? ''), q(x.mqm), x.level, '', ''].join(','));
});
rows.push(['missed', '', q('(copy about 40 characters before the error)'), q('(the error)'), q('(about 40 characters after)'),
  q('(the correction)'), q('spelling | grammar | punctuation | ...'), 1, 1, ''].join(','));
writeFileSync(out, '\uFEFF' + rows.join('\n') + '\n');
writeFileSync(out.replace(/\.csv$/, '') + '.meta.json', JSON.stringify({ document: file.split('/').pop(), dialect }, null, 1));
console.log(`${f.length} findings → ${out}`);
