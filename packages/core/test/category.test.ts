import { describe, expect, it } from 'vitest';
import { categoryOf } from '../src/category.js';
import type { Finding } from '../src/types.js';

const f = (problem: string, suggestion: string, extra: Partial<Finding> = {}): Finding => ({
  id: 'x', start: 0, end: problem.length, problem, suggestions: [suggestion], code: 'gector.replace', params: {},
  source: 'gector', mqm: 'linguistic/grammar', level: 2, severity: 'major', ...extra,
});

// the examples of the Global-Proof specification, one per error type
describe('error types of the specification', () => {
  it.each([
    ['recieve', 'receive', { code: 'harper.spelling', mqm: 'linguistic/spelling', level: 1 }, 'spelling'],
    ['your', "you're", {}, 'spelling'],
    ['programme', 'programmed', { code: 'harper.spelling', mqm: 'linguistic/spelling', level: 1 }, 'spelling'],
    ['its', "it's", {}, 'spelling'],
    ['there', 'their', {}, 'spelling'],
    ['students was', 'students were', {}, 'agreement'],
    ['was', 'were', { code: 'gector.verbForm', mqm: 'linguistic/word-form' }, 'agreement'],
    ['finish', 'finished', { code: 'gector.verbForm', mqm: 'linguistic/word-form' }, 'tense'],
    ['a elephant', 'an elephant', { code: 'harper.miscellaneous' }, 'articles'],
    ['is doctor', 'is a doctor', { code: 'gector.missingArticle' }, 'articles'],
    ['on', 'in', {}, 'prepositions'],
    ['book', 'books', { code: 'gector.number', mqm: 'linguistic/agreement' }, 'number'],
    [',', '.', { mqm: 'linguistic/punctuation', level: 1 }, 'punctuation'],
    ['i', 'I', { code: 'gector.case', mqm: 'linguistic/capitalization', level: 1 }, 'capitalization'],
    ['Me and him', 'He and I', {}, 'pronouns'],
    ['He going', 'He is going', { code: 'gector.missingWord' }, 'missing-repeated'],
    ['the the', 'the', { code: 'harper.repetition', level: 1 }, 'missing-repeated'],
    ['  ', ' ', { mqm: 'linguistic/punctuation', level: 1 }, 'spacing'],
    ['word ,', 'word,', { mqm: 'linguistic/punctuation', level: 1 }, 'spacing'],
    ['colour', 'color', { source: 'consistency', mqm: 'style/inconsistent' }, 'consistency'],
  ] as const)('%s → %s', (problem, suggestion, extra, want) => {
    expect(categoryOf(f(problem, suggestion, extra as Partial<Finding>))).toBe(want);
  });
  it('levels 3 and 4', () => {
    expect(categoryOf(f('x', 'y', { level: 3, mqm: 'style/awkward', source: 'server' }))).toBe('style');
    expect(categoryOf(f('x', '', { level: 4, mqm: 'structure/organization', source: 'server' }))).toBe('structure');
  });
});
