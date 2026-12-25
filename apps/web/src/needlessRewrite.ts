import { hunks, tokens } from './wordDiff';

/**
 * Rewordings that change nothing worth a reader's time, which the model still proposes: "compared with" -> "compared
 * to" (both correct), or one word added inside brackets after a figure ("(0/36)" -> "(0/36 patients)").
 */
export function needlessRewrite(orig: string, sug: string): boolean {
  const a = tokens(orig), b = tokens(sug);
  const hs = hunks(a, b);
  // a whole new sentence added (often the paper's own next sentence, "… [4]. Therefore, …"): content, not a
  // clearer wording, so the suggestion is not shown at all
  if (hs.some((h) => h.aTo === h.aFrom && h.bTo - h.bFrom >= 4 && /^[A-Z]/.test(b[h.bFrom]?.t ?? '')
    && /[.!?]$/.test(b[h.bFrom - 1]?.t ?? '') && b.slice(h.bFrom, h.bTo).some((t) => /[.!?]/.test(t.t)))) return true;
  return hs.length > 0 && hs.every((h) => {
    const R = a.slice(h.aFrom, h.aTo).map((t) => t.t.toLowerCase()).join(' ');
    const A = b.slice(h.bFrom, h.bTo).map((t) => t.t.toLowerCase()).join(' ');
    if (((R === 'with' && A === 'to') || (R === 'to' && A === 'with')) && a[h.aFrom - 1]?.t.toLowerCase() === 'compared') return true;
    return !R && h.bTo - h.bFrom === 1 && a[h.aFrom]?.t === ')';
  });
}

const NUM = /^(?:two|three|four|five|six|seven|eight|nine|ten|both|several|multiple|many|various|\d+)$/i;
/**
 * A number fix that makes a noun singular right after a plural number ("the two relevant comparison groups" ->
 * "group"): wrong, so it is not shown.
 */
export function wrongSingular(text: string, start: number, problem: string, suggestion: string): boolean {
  const p = problem.trim().toLowerCase(), s = suggestion.trim().toLowerCase();
  if (!(p.endsWith('s') && (p === s + 's' || p === s + 'es' || (p.endsWith('ies') && p.slice(0, -3) + 'y' === s)))) return false;
  const before = text.slice(Math.max(0, start - 60), start).split(/[^A-Za-z0-9]+/).filter(Boolean).slice(-4);
  return before.some((w) => NUM.test(w));
}
