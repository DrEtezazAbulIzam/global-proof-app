/**
 * Harper (Apache-2.0) - fast rule-based checker, used for level 1 and part of level 2.
 * The caller creates the linter (LocalLinter in Node/tests, WorkerLinter in the app)
 * so that the core stays environment-independent.
 */
import { classifyHarper } from '../classify.js';
import type { Finding } from '../types.js';

export interface HarperLintLike {
  span(): { start: number; end: number };
  lint_kind(): string;
  message(): string;
  get_problem_text(): string;
  /** kind(): 0 replace, 1 remove, 2 insert after the problem text */
  suggestions(): { get_replacement_text(): string; kind?(): number }[];
}
export interface HarperLinterLike {
  lint(text: string, options?: { language?: string }): Promise<HarperLintLike[]>;
  importWords?(words: string[]): Promise<void>;
}

/**
 * Harper's settings for proofreading: its "long sentence" note covers the whole sentence and hides every other
 * finding inside it (a misspelling in a long academic sentence was never reported), so it is turned off;
 * sentence length is a style matter for level 3.
 */
export async function tuneHarper(linter: { getLintConfig(): Promise<Record<string, unknown>>; setLintConfig(c: Record<string, unknown>): Promise<void> }) {
  try {
    const cfg = await linter.getLintConfig();
    await linter.setLintConfig({ ...cfg, LongSentences: false });
  } catch { /* an older Harper: keep its defaults */ }
}

export async function runHarper(linter: HarperLinterLike, text: string, live = false): Promise<Omit<Finding, 'id'>[]> {
  const lints = await linter.lint(text);
  return lints.map((l) => {
    const { start, end } = l.span();
    const problem = text.slice(start, end);
    // an insertion is shown and applied as the words with the addition ("For example" → "For example,"),
    // never as the bare mark that would replace them
    let suggestions = l.suggestions().map((s) => {
      const kind = s.kind?.();
      return kind === 2 ? problem + s.get_replacement_text() : kind === 1 ? '' : s.get_replacement_text();
    }).slice(0, 8);
    // typos are usually two swapped letters ("detials" → "details"): rank by Damerau distance
    if (suggestions.length > 1 && /^[A-Za-z]+$/.test(problem)) {
      const sorted = (w: string) => w.toLowerCase().split('').sort().join('');
      const key = sorted(problem);
      suggestions = suggestions.map((w, k) => ({ w, k, d: damerau(problem.toLowerCase(), w.toLowerCase()), same: sorted(w) === key ? 0 : 1 }))
        .sort((x, y) => x.d - y.d || x.same - y.same || x.k - y.k).map((x) => x.w);
    }
    suggestions = suggestions.slice(0, 3);
    // a doubled full stop ("organ..") is a typo for one, not an ellipsis
    if (/^\.\.$/.test(problem)) suggestions = ['.'];
    const c = classifyHarper(l.lint_kind(), problem, suggestions[0]);
    return {
      start, end, problem, suggestions,
      code: c.code, params: c.params, engineMessage: l.message(),
      source: 'harper' as const, mqm: c.mqm, level: c.level, severity: c.severity,
    };
  })
    // a lower-case title ("dr. Hansen") is a capitalisation matter, handled by the rules, not a misspelling
    .filter((f) => !(f.code === 'harper.spelling' && /^(dr|mr|mrs|ms|prof)$/i.test(f.problem)))
    // a word is never split in two by the fix ("surgeon" → "surge on", "splitted" → "split ted"): the rules handle real slips
    // (typed text: the word is still marked, without that split)
    .map((f) => {
      if (!live || !/^[A-Za-z]+$/.test(f.problem)) return f;
      const keep = f.suggestions.filter((x) => !(/\s/.test(x) && x.replace(/\s+/g, '').toLowerCase() === f.problem.toLowerCase()));
      return keep.length === f.suggestions.length ? f : { ...f, suggestions: keep, code: 'harper.spelling', mqm: 'linguistic/spelling' as const,
        params: { ...f.params, problem: f.problem, suggestion: keep[0] ?? '' } };
    })
    .filter((f) => !(f.suggestions[0] && /\s/.test(f.suggestions[0]) && /^[A-Za-z]+$/.test(f.problem)
      && f.suggestions[0].replace(/\s+/g, '').toLowerCase() === f.problem.toLowerCase()))
    // a vague "possible error" with nothing to suggest helps nobody: leave it out
    .filter((f) => !(f.code === 'harper.miscellaneous' && f.suggestions.length === 0))
    // joining two correct words into one ("key points" → "keypoints") is a preference, not an error
    .filter((f) => !(f.code === 'harper.wordChoice' && /\s/.test(f.problem)
      && f.suggestions[0]?.toLowerCase() === f.problem.replace(/\s+/g, '').toLowerCase() && f.suggestions[0].toLowerCase() !== 'cannot'));
}

/** Optimal string alignment distance: insert, delete, substitute, swap two neighbours = 1 each. */
export function damerau(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
