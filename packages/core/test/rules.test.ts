import { describe, expect, it } from 'vitest';
import { dialectRule, variantRule, capitalisationRule } from '../src/rules/consistency.js';
import { lowercaseSentenceStart } from '../src/rules/mechanics.js';
import { classifyGector, classifyHarper } from '../src/classify.js';
import { sampleFindings, qualityScore, normalizeScoring, DEFAULT_SCORING } from '../src/report.js';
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
  it('follows the specification by default: weights 10/5/1/0, penalty per 100 words', () => {
    // 10 minor + 2 major + 1 critical = 10 + 10 + 10 = 30 points over 2000 words -> 1.5 per 100 words
    const q = qualityScore([...fake(10, 1, 'minor', 1), ...fake(2, 2, 'major', 1), ...fake(1, 2, 'critical', 1)], 2000);
    expect(q.penaltyPoints).toBe(30);
    expect(q.normalizedPenalty).toBe(1.5);
    expect(q.score).toBe(98.5);
    expect(q.pass).toBe(false); // pass from 99: at most 1 point per 100 words
    expect(q.scoring.weights.critical).toBe(10);
    // 10 minor errors in 1000 words -> 1 point per 100 words -> 99, just passes
    expect(qualityScore(fake(10, 1, 'minor', 1), 1000).pass).toBe(true);
  });
  it('uses custom weights, per-1000 counting and pass score', () => {
    const q = qualityScore([...fake(10, 1, 'minor', 1), ...fake(2, 2, 'major', 1)], 2000,
      { weights: { critical: 25, major: 5, minor: 1, neutral: 0 }, per: 1000, passScore: 95 });
    expect(q.normalizedPenalty).toBe(10);
    expect(q.score).toBe(90);
    expect(q.pass).toBe(false);
  });
  it('ignores invalid settings', () => {
    const sc = normalizeScoring({ per: 7, passScore: 400, weights: { critical: -1 } as never });
    expect(sc).toEqual(DEFAULT_SCORING);
  });
});

import { singularSubjectAgreement, possessiveConfusion, whichForPerson, objectPronounSubject, spaceBeforePunct, articleAnother } from '../src/rules/mechanics.js';
const fixes = (rs: { problem: string; suggestions: string[] }[]) => rs.map((x) => `${x.problem}->${x.suggestions[0]}`);

describe('clear-cut grammar rules', () => {
  it('singular subject with a plural verb', () => {
    expect(fixes(singularSubjectAgreement('It was real, but the scene on the screen are generated.'))).toEqual(['are->is']);
    expect(fixes(singularSubjectAgreement('Assessment are an essential part of training.'))).toEqual(['are->is']);
    expect(fixes(singularSubjectAgreement('The results of the test are clear. The rich are different. The data are noisy. The team have won.'))).toEqual([]);
  });
  it("they're / it's before a noun", () => {
    expect(fixes(possessiveConfusion("without understanding they're treatment plan and it's own logic. They're going home."))).toEqual(["they're->their", "it's->its"]);
  });
  it('which for a person, object pronoun as subject, article before another, space before punctuation', () => {
    expect(fixes(whichForPerson('name one person which will compare them. The system which runs is fine.'))).toEqual(['which->who']);
    expect(fixes(objectPronounSubject('The nurse and me repeat it. Give it to John and me tomorrow.'))).toEqual(['me->I']);
    expect(fixes(articleAnother('Reconciliation is an another area.'))).toEqual(['an another->another']);
    expect(fixes(spaceBeforePunct('A question : do they help ? Time: 10:30.'))).toEqual([' :->:', ' ?->?']);
  });
});

describe('plural subject with a singular verb', () => {
  it('finds "Historians has" and "the participants was", not names or nouns inside a phrase', async () => {
    const { patternRules } = await import('../src/check.js');
    const { lexiconNode } = await import('./engines.js');
    const lex = await lexiconNode();
    const fix = (t: string) => patternRules(t, lex).filter((x) => x.code === 'harper.agreement').map((x) => `${x.problem}>${x.suggestions[0]}`);
    expect(fix('Historians has long debated it.')).toEqual(['has>have']);
    expect(fix('The participants was given a diary.')).toEqual(['was>were']);
    expect(fix('Our relationship with our parents is close.')).toEqual([]);
    expect(fix('The number of patients has increased.')).toEqual([]);
    expect(fix('Myers has shown this. Statistics is hard.')).toEqual([]);
  });
});

describe('heading dot, citation placement, two groups', () => {
  it('flags "3.1 .Study Design" but not decimals', async () => {
    const { headingNumberDot } = await import('../src/rules/mechanics.js');
    expect(headingNumberDot('Intro text.\n3.1 .Study Design\nBody').map((f) => f.params?.problem)).toEqual(['3.1 .']);
    expect(headingNumberDot('mean was 3.1 . Then')).toEqual([]);
  });
  it('flags the minority citation style, ignoring "et al."', async () => {
    const { citationPlacement } = await import('../src/check.js');
    const t = 'One fact.[1] Two facts.[2] Three facts.[3] A different one [4]. Smith et al. [5] showed it.';
    const r = citationPlacement(t);
    expect(r.map((f) => f.code)).toEqual(['rule.citation.after']);
    expect(r[0].params?.problem).toBe('one [4].');
    expect(r[0].params?.fix).toBe('one.[4]');
    expect(t.slice(0, r[0].start) + r[0].suggestions[0] + t.slice(r[0].end)).toContain('A different one.[4] Smith');
    // a PDF saved from Word with right-to-left paragraphs: citations moved after the full stop at paragraph ends only
    const rtl = 'Risk of recurrence.[2 ,1]\n\nDressing changes.[3]\n\nTreatment success.[4]\n\nAll cases.]5[\n\nSimple disease [6]. More text here.';
    expect(citationPlacement(rtl)).toEqual([]);
    const b = citationPlacement('One fact [1]. Two facts [2]. Three [3]. Odd one.[4] End.');
    expect(b.map((f) => [f.code, f.params?.fix])).toEqual([['rule.citation.before', 'one [4].']]);
  });
  it('flags "the highest" only with two groups', async () => {
    const { twoGroupSuperlative } = await import('../src/rules/mechanics.js');
    const two = 'Patients were divided into two groups (A and C). The highest infection rate was in group A compared with group C.';
    expect(twoGroupSuperlative(two).map((f) => [f.problem, f.suggestions[0], f.severity, f.params.optIn])).toEqual([['The highest', 'A higher', 'minor', undefined]]);
    expect(twoGroupSuperlative('Patients were divided into two groups, then three groups. The highest rate was in group A compared with group C.')).toEqual([]);
  });
});
