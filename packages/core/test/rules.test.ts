import { describe, expect, it } from 'vitest';
import { dialectRule, variantRule, capitalisationRule } from '../src/rules/consistency.js';
import { lowercaseSentenceStart } from '../src/rules/mechanics.js';
import { classifyGector, classifyHarper } from '../src/classify.js';
import { sampleFindings, qualityScore } from '../src/report.js';
import { sentenceBounds } from '../src/check.js';
import type { Finding, Level, Severity } from '../src/types.js';

describe('dialect consistency', () => {
  it('flags British spellings in an American document', () => {
    const f = dialectRule('The colour of the centre was analysed.', 'us');
    expect(f.map((x) => x.suggestions[0])).toEqual(['color', 'center', 'analyzed']);
  });
  it('flags American spellings in a British document but keeps "program"', () => {
    const f = dialectRule('The color of the program.', 'uk');
    expect(f.map((x) => x.problem)).toEqual(['color']);
  });
  it('accepts consistent Oxford -ize in British English', () => {
    expect(dialectRule('We organize and recognize. They realize it.', 'uk')).toHaveLength(0);
  });
  it('flags the minority form when -ize and -ise are mixed in British English', () => {
    const f = dialectRule('We organise, recognise and realise it, then we organize.', 'uk');
    expect(f.map((x) => x.problem)).toEqual(['organize']);
  });
  it('never treats -ise-only words as dialect errors', () => {
    expect(dialectRule('Exercise and advise; a surprise.', 'us')).toHaveLength(0);
  });
});

describe('variant forms', () => {
  it('flags the minority variant of the same term', () => {
    const f = variantRule('Send an email. Read the email. Reply by e-mail.');
    expect(f).toHaveLength(1);
    expect(f[0].problem).toBe('e-mail');
    expect(f[0].suggestions[0]).toBe('email');
  });
});

describe('capitalisation consistency', () => {
  it('ignores headings and flags a clear minority', () => {
    const t = 'Patient Safety\n\nThe hospital improved safety. The hospital trained staff. ' +
      'Every hospital reported data. The Hospital board met.';
    const f = capitalisationRule(t);
    expect(f.map((x) => x.problem)).toEqual(['Hospital']);
  });
});

describe('sentence capital', () => {
  it('flags a lower-case sentence start but not after abbreviations', () => {
    const f = lowercaseSentenceStart('He left. she stayed. Use tools, e.g. scissors. See Fig. 2.');
    expect(f.map((x) => x.problem)).toEqual(['she']);
  });
});

describe('classification', () => {
  it('maps GECToR tags to MQM, level and severity', () => {
    expect(classifyGector('$TRANSFORM_VERB_VB_VBZ', 'go', 'goes')).toMatchObject({ mqm: 'linguistic/word-form', level: 2, severity: 'major' });
    expect(classifyGector('$REPLACE_an', 'a', 'an')).toMatchObject({ code: 'gector.article', severity: 'minor' });
    expect(classifyGector('$DELETE', ',', '')).toMatchObject({ mqm: 'linguistic/punctuation', level: 1 });
    expect(classifyGector('$APPEND_,', 'However', 'However ,')).toMatchObject({ code: 'gector.appendPunct' });
  });
  it('maps Harper kinds', () => {
    expect(classifyHarper('Spelling', 'teh', 'the')).toMatchObject({ level: 1, mqm: 'linguistic/spelling' });
    expect(classifyHarper('Agreement', 'go', 'goes')).toMatchObject({ level: 2, severity: 'major' });
    expect(classifyHarper('Style', 'x', 'y')).toMatchObject({ level: 3, severity: 'neutral' });
  });
});

describe('sentence bounds', () => {
  it('returns the sentence around an offset', () => {
    const t = 'First one. Second sentence here! Third.';
    const [s, e] = sentenceBounds(t, t.indexOf('sentence'));
    expect(t.slice(s, e)).toBe('Second sentence here!');
  });
});

function fake(n: number, level: Level, severity: Severity, step: number): Finding[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `${level}-${i}`, start: i * step, end: i * step + 3, problem: 'x', suggestions: [], code: 'c', params: {},
    source: 'rule', mqm: 'linguistic/spelling', level, severity,
  }));
}

describe('sampling', () => {
  const findings = [...fake(20, 1, 'minor', 500), ...fake(6, 2, 'major', 1500)];
  it('returns the requested count, reports the total, and spreads over the document', () => {
    const [l1, l2] = sampleFindings(findings, { 1: 5, 2: 3 }, 10_000, 7);
    expect(l1.total).toBe(20);
    expect(l1.shown).toHaveLength(5);
    expect(l2.shown).toHaveLength(3);
    // one pick from each fifth of the document
    l1.shown.forEach((f, i) => expect(Math.floor(f.start / 2000)).toBe(i));
  });
  it('is reproducible with the same seed and caps at the number available', () => {
    const a = sampleFindings(findings, { 1: 5 }, 10_000, 3)[0].shown.map((f) => f.id);
    const b = sampleFindings(findings, { 1: 5 }, 10_000, 3)[0].shown.map((f) => f.id);
    expect(a).toEqual(b);
    expect(sampleFindings(findings, { 2: 50 }, 10_000)[1].shown).toHaveLength(6);
  });
  it('prefers the most severe error within a part of the document', () => {
    const mix = [...fake(4, 1, 'minor', 10), { ...fake(1, 1, 'critical', 0)[0], id: 'crit', start: 25 }];
    expect(sampleFindings(mix, { 1: 1 }, 100)[0].shown[0].id).toBe('crit');
  });
});

describe('quality score', () => {
  it('computes penalty per 1000 words and pass/fail', () => {
    const q = qualityScore([...fake(10, 1, 'minor', 1), ...fake(2, 2, 'major', 1)], 2000, { passThreshold: 15 });
    expect(q.penaltyPoints).toBe(20);
    expect(q.normalizedPenalty).toBe(10);
    expect(q.score).toBe(90);
    expect(q.pass).toBe(true);
  });
});
