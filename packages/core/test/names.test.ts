import { describe, expect, it } from 'vitest';
import { properNames, touchesName } from '../src/check.js';

describe('proper names are never corrected', () => {
  const text = 'The study was led by Abdulkader Alsaleh in Aleppo. Abdulkader reviewed the data. Results Across Centres were similar.';
  const lexicon = (w: string) => ['the', 'study', 'centres', 'across', 'results', 'reviewed'].includes(w);
  const names = properNames(text, lexicon);
  it('finds the names', () => {
    expect(names.has('Abdulkader')).toBe(true);
    expect(names.has('Alsaleh')).toBe(true);
    expect(names.has('Centres')).toBe(false); // a title word, not a name
  });
  it('drops an edit to a name, keeps other edits', () => {
    expect(touchesName({ problem: 'Abdulkader', suggestions: ['Abdul Kader'] }, names)).toBe(true);
    expect(touchesName({ problem: 'Abdulkader reviewed', suggestions: ['Abdulkader reviews'] }, names)).toBe(false);
    expect(touchesName({ problem: 'Centres', suggestions: ['Centers'] }, names)).toBe(false);
  });
});

describe('names after a label or title', () => {
  it('takes the words after Patient Name:, Dr., Mr as names, even ordinary words', () => {
    const n = properNames('Patient Name: Grace Hope Hamwi\nAge: 45\nDr. Rose Will reviewed it.', () => true);
    for (const w of ['Grace', 'Hope', 'Hamwi', 'Rose', 'Will']) expect(n.has(w)).toBe(true);
    expect(n.has('Age')).toBe(false);
  });
});
