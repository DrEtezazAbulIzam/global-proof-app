import { hunks, tokens } from './wordDiff';

/**
 * Rewordings that change nothing worth a reader's time, which the model still proposes: "compared with" -> "compared
 * to" (both correct), or one word added inside brackets after a figure ("(0/36)" -> "(0/36 patients)").
 */
export function needlessRewrite(orig: string, sug: string): boolean {
  const a = tokens(orig), b = tokens(sug);
  const hs = hunks(a, b);
  return hs.length > 0 && hs.every((h) => {
    const R = a.slice(h.aFrom, h.aTo).map((t) => t.t.toLowerCase()).join(' ');
    const A = b.slice(h.bFrom, h.bTo).map((t) => t.t.toLowerCase()).join(' ');
    if (((R === 'with' && A === 'to') || (R === 'to' && A === 'with')) && a[h.aFrom - 1]?.t.toLowerCase() === 'compared') return true;
    return !R && h.bTo - h.bFrom === 1 && a[h.aFrom]?.t === ')';
  });
}
