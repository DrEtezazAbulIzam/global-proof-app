/**
 * Device findings plus LanguageTool (a local server on :8010), on PDFs: what LanguageTool adds.
 * Run: npx tsx test/withlt.ts file.pdf …   (LanguageTool server: java -cp "lib/*" org.languagetool.server.HTTPServer --port 8010)
 */
import { loadPdf } from './helpers.js';
import { checkDocument, masked, ruleFindings } from '../src/check.js';
import { dialectEvidence } from '../src/rules/consistency.js';
import { harperFor, gectorNode, lexiconNode } from './engines.js';
import type { LtMatch } from '../src/engines/languagetool.js';

const LANG = { us: 'en-US', uk: 'en-GB' } as const;
async function lt(text: string, dialect: 'us' | 'uk'): Promise<LtMatch[]> {
  const out: LtMatch[] = [];
  for (let at = 0; at < text.length; at += 20000) {
    const piece = text.slice(at, at + 20000);
    const r = await fetch('http://127.0.0.1:8010/v2/check', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ text: piece, language: LANG[dialect], disabledCategories: 'TYPOGRAPHY,STYLE,REDUNDANCY,PLAIN_ENGLISH,WIKIPEDIA,REPETITIONS_STYLE' }) });
    const j = await r.json() as { matches: { offset: number; length: number; replacements: { value: string }[]; message: string; rule: { id: string; issueType: string; category: { id: string } } }[] };
    for (const m of j.matches) out.push({ offset: at + m.offset, length: m.length, replacements: m.replacements.slice(0, 3).map((x) => x.value), rule: m.rule.id, category: m.rule.category.id, issue: m.rule.issueType, message: m.message });
  }
  return out;
}

for (const path of process.argv.slice(2)) {
  const doc = await loadPdf(path);
  const dialect = dialectEvidence(doc.text).dialect;
  const opt = { levels: [1, 2], dialect, dialectAuto: true, domains: ['medical'] } as never;
  const lex = await lexiconNode();
  const dev = await checkDocument(doc, { harper: (await harperFor(dialect)) as never, gector: await gectorNode(), lexicon: lex }, opt);
  const matches = await lt(masked(doc).text, dialect);
  const extra = ruleFindings(doc, matches, dev, opt, lex);
  console.log(`== ${path} device ${dev.length} + languagetool ${extra.length} (raw matches ${matches.length})`);
  for (const f of extra) console.log(`  ${f.params.rule} [${f.problem}] -> ${f.suggestions[0]} | ${doc.text.slice(Math.max(0, f.start - 45), f.end + 30).replace(/\s+/g, ' ')}`);
}
