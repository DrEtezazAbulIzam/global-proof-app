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

// comparatives that take "than" (more ... then → than), within a few words
const COMPARATIVE = /\b(more|less|fewer|rather|other|better|worse|greater|larger|smaller|higher|lower|longer|shorter|faster|slower|easier|harder|earlier|later)\b/i;

/** "then" used where a comparison needs "than": "more documents then they can read". */
export function thenThan(text: string): Raw[] {
  const out: Raw[] = [];
  for (const m of text.matchAll(/\bthen\b/gi)) {
    const at = m.index ?? 0;
    // look back to the start of the clause, at most four words
    const before = text.slice(Math.max(0, at - 60), at).split(/[.;:!?,\n]/).pop() ?? '';
    const words = before.trim().split(/\s+/).filter(Boolean).slice(-4);
    if (!words.some((w) => COMPARATIVE.test(w))) continue;
    if (/^(and|but|or|if|since|until|when)$/i.test(words[words.length - 1] ?? '')) continue; // "if more ..., then ..."
    const fixed = m[0][0] === 'T' ? 'Than' : 'than';
    out.push({
      start: at, end: at + 4, problem: m[0], suggestions: [fixed],
      code: 'harper.miscellaneous', params: { problem: m[0], suggestion: fixed },
      source: 'rule', mqm: 'linguistic/grammar', level: 2, severity: 'major',
    });
  }
  return out;
}

// nouns that are usually owned: "the readers time" → "the reader's time"
const OWNED = new Set(['time', 'attention', 'needs', 'safety', 'health', 'life', 'name', 'rights', 'privacy', 'comfort',
  'experience', 'perspective', 'decision', 'consent', 'condition', 'family', 'responsibility', 'trust', 'view', 'role',
  'performance', 'progress', 'skills', 'ability', 'confidence', 'records', 'feedback', 'well-being', 'wellbeing']);

/** A missing possessive apostrophe after "the": "the readers time". */
export function missingApostrophe(text: string): Raw[] {
  const out: Raw[] = [];
  for (const m of text.matchAll(/\b(the|a|each|every|this|that)\s+([a-z]+[^s\W]s)\s+([a-z-]+)\b/gi)) {
    const word = m[2], next = m[3].toLowerCase();
    if (!OWNED.has(next) || /(ss|us|is|ics|ous)$/i.test(word)) continue;
    const s = (m.index ?? 0) + m[0].indexOf(word, m[1].length);
    const fixed = `${word.slice(0, -1)}'s`; // the reader's; "the readers'" is offered second
    out.push({
      start: s, end: s + word.length, problem: word, suggestions: [fixed, `${word}'`],
      code: 'rule.apostrophe', params: { problem: word, suggestion: fixed },
      source: 'rule', mqm: 'linguistic/punctuation', level: 1, severity: 'minor',
    });
  }
  return out;
}

export function mechanicsRules(text: string): Raw[] {
  return [...lowercaseSentenceStart(text), ...thenThan(text), ...missingApostrophe(text)];
}
