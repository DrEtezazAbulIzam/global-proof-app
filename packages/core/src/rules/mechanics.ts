/**
 * Deterministic mechanics rules (level 1): clear-cut errors that need no model.
 */
import type { Finding } from '../types.js';

type Raw = Omit<Finding, 'id'>;

// words after which a full stop does not end the sentence
const ABBREV = new Set(['e.g', 'i.e', 'etc', 'vs', 'cf', 'al', 'approx', 'ca', 'fig', 'figs', 'no', 'nos', 'vol',
  'pp', 'p', 'ch', 'sec', 'eq', 'ref', 'mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'jr', 'sr', 'inc', 'ltd', 'co',
  'dept', 'univ', 'min', 'max', 'mg', 'ml', 'kg', 'cm', 'mm']);

/** A sentence that starts with a lower-case letter. */
export function lowercaseSentenceStart(text: string): Raw[] {
  const out: Raw[] = [];
  for (const m of text.matchAll(/([A-Za-z.]+)?([.!?]+)(["'”)]?)(\s+)([a-z][a-z']*)/g)) {
    const prevWord = (m[1] ?? '').replace(/\.$/, '').toLowerCase();
    if (m[2] === '.' && (ABBREV.has(prevWord) || /^[a-z]$/i.test(prevWord) || /\.[a-z]$/i.test(prevWord))) continue;
    const word = m[5];
    const s = (m.index ?? 0) + m[0].length - word.length;
    const fixed = word.charAt(0).toUpperCase() + word.slice(1);
    out.push({
      start: s, end: s + word.length, problem: word, suggestions: [fixed],
      code: 'rule.sentenceCapital', params: { problem: word, suggestion: fixed },
      source: 'rule', mqm: 'linguistic/capitalization', level: 1, severity: 'minor',
    });
  }
  // the very first word of each paragraph
  for (const m of text.matchAll(/(?:^|\n\n)([a-z][a-z']*)/g)) {
    const word = m[1];
    const s = (m.index ?? 0) + m[0].length - word.length;
    const fixed = word.charAt(0).toUpperCase() + word.slice(1);
    out.push({
      start: s, end: s + word.length, problem: word, suggestions: [fixed],
      code: 'rule.sentenceCapital', params: { problem: word, suggestion: fixed },
      source: 'rule', mqm: 'linguistic/capitalization', level: 1, severity: 'minor',
    });
  }
  return out;
}

export function mechanicsRules(text: string): Raw[] {
  return lowercaseSentenceStart(text);
}
