/**
 * Error types of the Global-Proof specification ("أنواع الأخطاء"), in its order:
 * the MQM Linguistic Conventions types plus consistency and spacing.
 * Level 3 findings are "style" and level 4 findings are "structure".
 */
import type { Finding } from './types.js';

export const CATEGORIES = [
  'spelling', 'agreement', 'tense', 'articles', 'prepositions', 'number', 'punctuation',
  'capitalization', 'pronouns', 'missing-repeated', 'spacing', 'consistency',
  'word-choice', 'clarity', 'style', 'structure',
] as const;
export type Category = (typeof CATEGORIES)[number];

const ARTICLES = new Set(['a', 'an', 'the']);
const PREPOSITIONS = new Set([
  'about', 'above', 'across', 'after', 'against', 'along', 'among', 'around', 'at', 'before', 'behind', 'below',
  'beneath', 'beside', 'besides', 'between', 'beyond', 'by', 'despite', 'down', 'during', 'except', 'for', 'from',
  'in', 'inside', 'into', 'like', 'near', 'of', 'off', 'on', 'onto', 'out', 'outside', 'over', 'past', 'per',
  'since', 'through', 'throughout', 'to', 'toward', 'towards', 'under', 'underneath', 'until', 'unto', 'up',
  'upon', 'via', 'with', 'within', 'without',
]);
const PRONOUNS = new Set([
  'i', 'me', 'my', 'mine', 'myself', 'we', 'us', 'our', 'ours', 'ourselves', 'you', 'yours', 'yourself',
  'yourselves', 'he', 'him', 'his', 'himself', 'she', 'her', 'hers', 'herself', 'it', 'itself', 'they', 'them',
  'theirs', 'themselves', 'who', 'whom', 'whose', 'which', 'that', 'this', 'these', 'those', 'one', 'oneself',
]);
// sound-alike words: the specification lists these under spelling
const HOMOPHONES: string[][] = [
  ['your', "you're"], ['its', "it's"], ['their', 'there', "they're"], ['whose', "who's"], ['then', 'than'],
  ['to', 'too', 'two'], ['affect', 'effect'], ['lose', 'loose'], ['accept', 'except'],
];
// forms of the same verb that differ only by person / number (subject–verb agreement)
const AGREEMENT_PAIRS: string[][] = [
  ['is', 'are', 'am'], ['was', 'were'], ['has', 'have'], ['does', 'do'], ["doesn't", "don't"],
  ["isn't", "aren't"], ["wasn't", "weren't"], ["hasn't", "haven't"],
];

// determiners that change with number: this books → these books
const NUMBER_PAIRS: string[][] = [['this', 'these'], ['that', 'those'], ['much', 'many'], ['less', 'fewer']];
const BE = new Set(['be', 'been', 'being', 'is', 'are', 'was', 'were', 'am']);

const words = (s: string): string[] => s.toLowerCase().replace(/[’‘]/g, "'").match(/[a-z']+/g) ?? [];
const same = (groups: string[][], a: string, b: string) => groups.some((g) => g.includes(a) && g.includes(b));
const PUNCT_ONLY = /^[^\sA-Za-z0-9]*$/;

/** Words removed and added between the problem and the first suggestion. */
function diff(f: Finding): { removed: string[]; added: string[] } {
  const a = words(f.problem);
  const b = words(f.suggestions[0] ?? '');
  const added = b.filter((w, i) => w !== a[i] || a.length !== b.length);
  const removed = a.filter((w, i) => w !== b[i] || a.length !== b.length);
  return { removed: removed.filter((w) => !b.includes(w)), added: added.filter((w) => !a.includes(w)) };
}

/** Verb-form change on the same stem (finish → finished, go → going, write → written). */
function sameStemVerbChange(a: string, b: string): boolean {
  if (a === b || a.length < 2 || b.length < 2) return false;
  const strip = (w: string) => w.replace(/(ing|ed|en|es|s|d)$/, '');
  const sa = strip(a), sb = strip(b);
  return sa.length >= 2 && (sa === sb || sa.startsWith(sb) || sb.startsWith(sa));
}

export function categoryOf(f: Finding): Category {
  // contextual grammar from the server names its type
  if (f.code.startsWith('llm.grammar.')) {
    const k = f.code.slice('llm.grammar.'.length) as Category;
    if ((CATEGORIES as readonly string[]).includes(k)) return k;
  }
  // the medium edit: an ambiguous or awkward sentence
  if (f.code.startsWith('llm.clarity')) return 'clarity';
  if (f.level === 4 || f.mqm === 'structure/organization') return 'structure';
  if (f.level === 3 || f.mqm === 'style/awkward' || f.mqm === 'style/register') return 'style';

  const suggestion = f.suggestions[0] ?? '';
  // spacing: the error is white space, or only the spaces change; but one word split in two ("with out") is spelling
  if (f.problem.trim() === '' || (f.problem.replace(/\s+/g, '') === suggestion.replace(/\s+/g, '') && f.problem !== suggestion)) {
    return /[A-Za-z]\s+[A-Za-z]/.test(f.problem) && !/[A-Za-z]\s+[A-Za-z]/.test(suggestion) ? 'spelling' : 'spacing';
  }
  if (f.source === 'consistency' || f.mqm === 'style/inconsistent' || f.mqm === 'terminology/inconsistent' || f.mqm === 'locale/convention') {
    return 'consistency';
  }
  if (f.mqm === 'linguistic/capitalization' || f.code === 'gector.case'
    || (suggestion && suggestion.toLowerCase() === f.problem.toLowerCase() && suggestion !== f.problem)) {
    return 'capitalization';
  }
  if (f.mqm === 'linguistic/punctuation') return 'punctuation';
  if (PUNCT_ONLY.test(f.problem.trim()) && PUNCT_ONLY.test(suggestion.trim())) return 'punctuation';

  // the spelling engine's findings stay spelling (programme → program is not a tense change)
  if (f.mqm === 'linguistic/spelling') return 'spelling';
  // repeated or missing words
  if (f.code === 'harper.repetition' || f.code === 'gector.missingWord' || f.code === 'gector.delete') return 'missing-repeated';

  const { removed, added } = diff(f);
  const one = (xs: string[], set: Set<string>) => xs.length > 0 && xs.every((w) => set.has(w));
  const a = removed[0] ?? '', b = added[0] ?? '';

  if (f.code === 'gector.missingArticle' || f.code === 'gector.article'
    || (one(added, ARTICLES) && removed.length === 0) || (one(removed, ARTICLES) && added.length === 0)
    || (one(removed, ARTICLES) && one(added, ARTICLES))) return 'articles';

  if (removed.length === 1 && added.length === 1 && same(HOMOPHONES, a, b)) return 'spelling';
  if (removed.length === 1 && added.length === 1 && same(AGREEMENT_PAIRS, a, b)) return 'agreement';
  if (removed.length === 1 && added.length === 1 && same(NUMBER_PAIRS, a, b)) return 'number';
  // a form of "be" after "to" or a modal ("to is" → "to be"): verb form
  if (removed.length === 1 && added.length === 1 && BE.has(a) && BE.has(b)) return 'tense';
  if (f.mqm === 'linguistic/agreement' && f.code !== 'gector.number') return 'agreement';
  if (f.code === 'gector.number') return 'number';

  // every changed word is a preposition (or a pronoun): interested on → in; Me and him → He and I
  const only = (set: Set<string>) => (removed.length + added.length > 0)
    && (removed.length === 0 || one(removed, set)) && (added.length === 0 || one(added, set));
  if (only(PREPOSITIONS)) return 'prepositions';
  if (only(PRONOUNS)) return 'pronouns';

  if (f.code === 'gector.verbForm' || (removed.length === 1 && added.length === 1 && sameStemVerbChange(a, b))) {
    // a noun gaining or losing a plural ending is singular / plural, not tense
    if (b === `${a}s` || a === `${b}s` || b === `${a}es` || a === `${b}es`) return f.code === 'gector.verbForm' ? 'agreement' : 'number';
    return 'tense';
  }
  if (f.code === 'gector.delete' || (removed.length === 1 && added.length === 0) || (added.length === 1 && removed.length === 0)) {
    return 'missing-repeated';
  }
  return 'word-choice';
}
