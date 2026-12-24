/**
 * Level 2 on the server, for the benchmarks: LanguageTool called the way the server's /rules/check calls it
 * (same disabled categories, same 20000-character pieces), its findings merged as the app merges them.
 * GP_LT=http://127.0.0.1:8010 turns it on.
 */
import { masked, ruleFindings } from '../src/check.js';
import type { CheckOptions, DocText, Finding } from '../src/types.js';
import type { LtMatch } from '../src/engines/languagetool.js';

const LANG: Record<string, string> = { us: 'en-US', uk: 'en-GB', ca: 'en-CA', au: 'en-AU' };
const DISABLED = 'TYPOGRAPHY,STYLE,REDUNDANCY,PLAIN_ENGLISH,WIKIPEDIA,REPETITIONS_STYLE';
export const ltUrl = process.env.GP_LT;

function chunks(text: string, size = 20000): [number, string][] {
  const out: [number, string][] = []; let at = 0;
  while (at < text.length) {
    let end = Math.min(text.length, at + size);
    if (end < text.length) for (const sep of ['\n\n', '\n', '. ']) {
      const k = text.lastIndexOf(sep, end); if (k > at + size / 2) { end = k + sep.length; break; }
    }
    out.push([at, text.slice(at, end)]); at = end;
  }
  return out;
}

export async function ltMatches(text: string, dialect: string): Promise<LtMatch[]> {
  const out: LtMatch[] = [];
  for (const [at, piece] of chunks(text)) {
    const body = new URLSearchParams({ text: piece, language: LANG[dialect] ?? 'en-US', disabledCategories: DISABLED, level: 'default' });
    const r = await fetch(`${ltUrl}/v2/check`, { method: 'POST', body });
    const j = await r.json() as { matches: any[] };
    for (const m of j.matches) out.push({ offset: at + m.offset, length: m.length,
      replacements: (m.replacements ?? []).slice(0, 3).map((x: any) => x.value), rule: m.rule?.id ?? '',
      category: m.rule?.category?.id ?? '', issue: m.rule?.issueType ?? '', message: m.message ?? '' });
  }
  return out;
}

/** The device findings plus LanguageTool's, as the app shows them after the server step. */
export async function withServerRules(doc: DocText, found: Finding[], opt: CheckOptions, lexicon?: (w: string) => boolean): Promise<Finding[]> {
  if (!ltUrl) return found;
  const m = await ltMatches(masked(doc).text, opt.dialect as string);
  const extra = ruleFindings(doc, m, found, opt, lexicon).filter((x) => opt.levels.includes(x.level));
  return [...found, ...extra].sort((a, b) => a.start - b.start);
}
