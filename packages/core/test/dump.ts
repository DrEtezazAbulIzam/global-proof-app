// Dump all findings for one PDF (for reviewing precision by hand). Usage: npx tsx test/dump.ts file.pdf out.json
import { writeFileSync } from 'node:fs';
import { loadPdf } from './helpers.js';
import { harperFor, gectorNode, lexiconNode } from './engines.js';
import { checkDocument } from '../src/check.js';
import { detectDialect } from '../src/rules/consistency.js';
const [file, out] = process.argv.slice(2);
const doc = await loadPdf(file);
const f = await checkDocument(doc, { harper: (await harperFor('us')) as never, gector: await gectorNode(), lexicon: await lexiconNode() }, { levels: [1, 2], dialect: process.env.DIALECT ?? detectDialect(doc.text), dialectAuto: !process.env.DIALECT, domains: ['medical'] } as never);
const rows = f.map((x) => {
  const s = Math.max(0, x.start - 40), e = Math.min(doc.text.length, x.end + 40);
  return { p: x.params?.p, cat: x.mqm, code: x.code, lvl: x.level, sev: x.severity, src: x.source, msg: x.engineMessage, bad: doc.text.slice(x.start, x.end), fix: x.suggestions?.[0], ctx: doc.text.slice(s, e).replace(/\s+/g, ' '), page: x.location };
});
writeFileSync(out, JSON.stringify(rows, null, 1));
console.log(rows.length);
