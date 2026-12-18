/**
 * A medium-edit suggestion often carries small objective fixes along with the rewording (a missing "to", "vas
 * deferent" → "deferens", "the surgeon, will"). Those are errors, not style: they are split out of the suggestion
 * and shown with the light-level errors. Only narrow, mechanical cases count; anything else stays a suggestion.
 */
import type { Finding, MqmType } from '@global-proof/core';
import { hunks, tokens, type Tok } from './wordDiff';

const FUNC = new Set(['a', 'an', 'the', 'to', 'of', 'for', 'in', 'on', 'at', 'with', 'by', 'from', 'into', 'as']);
const AUX = new Set(['will', 'would', 'can', 'could', 'should', 'must', 'may', 'might', 'shall', 'is', 'are', 'was', 'were', 'has', 'have', 'had']);
const isWord = (t?: Tok) => !!t && /[A-Za-z]/.test(t.t);
const lc = (t: Tok) => t.t.toLowerCase();

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}
const agreementPair = (a: string, b: string) => {
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  return l === s + 's' || l === s + 'es' || l === s + 'd' || l === s + 'ed';
};

export interface Fix { start: number; end: number; problem: string; suggestion: string; mqm: MqmType; severity: Finding['severity'] }

/**
 * The objective fixes in one suggestion (offsets relative to the original text), and whether anything else
 * (real rewording) is left in it.
 */
export function objectiveFixes(original: string, suggestion: string): { fixes: Fix[]; rest: boolean } {
  const a = tokens(original), b = tokens(suggestion);
  const fixes: Fix[] = [];
  let rest = false;
  for (const h of hunks(a, b)) {
    const R = a.slice(h.aFrom, h.aTo), A = b.slice(h.bFrom, h.bTo);
    const prev = a[h.aFrom - 1], next = a[h.aTo];
    const fix = (start: number, end: number, sug: string, mqm: MqmType, severity: Finding['severity']) =>
      fixes.push({ start, end, problem: original.slice(start, end), suggestion: sug, mqm, severity });
    // a missing article or preposition between two words: "proximal the" → "proximal to the"
    if (!R.length && A.length === 1 && FUNC.has(lc(A[0])) && isWord(prev) && isWord(next) && h.bFrom > 0) {
      fix(prev.start, next.end, original.slice(prev.start, prev.end) + ' ' + A[0].t + original.slice(prev.end, next.end), 'linguistic/grammar', 'major');
      continue;
    }
    // one word too many: "the patient to empties" → "the patient empties"
    if (!A.length && R.length === 1 && FUNC.has(lc(R[0])) && isWord(prev) && isWord(next)) {
      fix(prev.start, next.end, original.slice(prev.start, prev.end) + original.slice(R[0].end, next.end), 'linguistic/grammar', 'major');
      continue;
    }
    // a comma between the subject and its verb: "the surgeon, will" → "the surgeon will"
    if (!A.length && R.length === 1 && R[0].t === ',' && isWord(prev) && next && AUX.has(lc(next))) {
      fix(prev.start, next.end, original.slice(prev.start, prev.end) + original.slice(R[0].end, next.end), 'linguistic/punctuation', 'minor');
      continue;
    }
    if (R.length === 1 && A.length === 1 && isWord(R[0]) && isWord(A[0]) && !/\d/.test(R[0].t + A[0].t)) {
      const r = R[0].t, s = A[0].t;
      // a name written in lower case inside the sentence: "foley" → "Foley" (not the first word of the rewording)
      if (r.toLowerCase() === s.toLowerCase()) {
        if (h.aFrom > 0 && h.bFrom > 0 && r[0] === r[0].toLowerCase() && s[0] !== s[0].toLowerCase() && r.slice(1) === s.slice(1)) {
          fix(R[0].start, R[0].end, s, 'linguistic/capitalization', 'minor');
          continue;
        }
      } else if (agreementPair(r.toLowerCase(), s.toLowerCase())) {
        // the verb or noun form: "it enable" → "it enables"
        fix(R[0].start, R[0].end, s, 'linguistic/agreement', 'major');
        continue;
      } else if (r.length >= 5 && s.length >= 5 && editDistance(r.toLowerCase(), s.toLowerCase()) <= 2 && r[0].toLowerCase() === s[0].toLowerCase()) {
        // a misspelt word: "vas deferent" → "vas deferens"
        fix(R[0].start, R[0].end, s, 'linguistic/spelling', 'major');
        continue;
      }
    }
    rest = true;
  }
  return { fixes, rest };
}
