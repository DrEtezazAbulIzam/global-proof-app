import { describe, expect, it } from 'vitest';
import { harperFor, gectorNode, lexiconNode } from './engines.js';
import { checkDocument } from '../src/check.js';
import { textDoc } from './gec/run.js';

// From the review of 20 published medical articles (PubMed Central, CC BY): correct text that was flagged, and slips
// the journals let through, which must still be found.
async function check(text: string) {
  const engines = { harper: (await harperFor('us')) as never, gector: await gectorNode(), lexicon: await lexiconNode() };
  return checkDocument(textDoc(text), engines, { dialect: 'us', dialectAuto: true, levels: [1, 2], domains: ['medical'] } as never);
}

describe('published medical writing', () => {
  it('leaves correct medical text alone', async () => {
    const ok = [
      'Blood pressure was at least 130/85 mmHg, and specific serum IgE was at least 3.5 kU/L.',
      'Ceralasertib increased granulocytic MDSCs (gMDSC) and reduced monocytic MDSCs (mMDSCs).',
      'The antibody atezolizumab was given with carboplatin and etoposide.',
      'Scans were taken with an intraoral scanner (iTero Element 5D, Align Technologies).',
      'The rate of change is shown in Figure 1B and Figure 2B.',
      'With complex care needs must be met by professionals, and we studied how baseline amyloid predicts decline.',
      'Adherence to prescribed care is critical and may contribute to improved patient outcomes.',
      'Deidentified participant data will be shared, and noninfected wounds were treated.',
      'We observed treatment effect heterogeneity in this trial.',
      'There were six patients, all of whom had metastatic tumors.',
      'Sampling in part A occurred after a single dose, as shown in Figure 1, A and B.',
      'The clustering coefficient of node i is the number of triangles that node i is part of.',
      'The p-Chk1 level fell after treatment, ie, the drug worked.',
      'In addition to PET imaging, each individual underwent testing.',
      'The median frequency was 5 (0-16) days/month, and the treatment effect was seen on the CSMS 0-6 and the TCRS 0-24.',
      'Thirty-one inpatients were recruited in the hospital.',
    ];
    for (const t of ok) expect((await check(t)).map((f) => `${f.problem} → ${f.suggestions[0]}`), t).toEqual([]);
  }, 120000);

  it('still finds the slips the journals let through', async () => {
    const bad: [string, string][] = [
      ['The modified full analyisis set comprised 818 patients.', 'analyisis'],
      ['The needle lenght varied from 5 to 20 cm.', 'lenght'],
      ['This was observed in a RCT in European patients.', 'a'],
      ['It is used among patients in order obtain the optimal benefits.', 'in order obtain'],
      ['Data were analyzed by Kuroda et al.. In addition, the maneuver was used.', '..'],
    ];
    for (const [t, p] of bad) expect((await check(t)).some((f) => f.problem === p), t).toBe(true);
  }, 120000);
});

describe('misspellings next to an abbreviation or at a sentence start', () => {
  it('finds "HS paitents" and "Whereas prevvious", keeps Latin species names', async () => {
    const f1 = await check('Trust in the source of health information for HS paitents can lead to poor adherence.');
    expect(f1.some((f) => f.problem === 'paitents')).toBe(true);
    const f2 = await check('Whereas prevvious work has largely used Medicare data, we did not.');
    expect(f2.some((f) => f.problem === 'prevvious')).toBe(true);
    expect((await check('The fossil of Homo floresiensis was found on the island.')).length).toBe(0);
  }, 120000);
});

describe('its, their, plurals and agreement in clinical writing', () => {
  it('finds the slips', async () => {
    const cases: [string, string, string][] = [
      ["The disorder likely contributes to it's underdiagnosis.", "it's", 'its'],
      ['The knee was stable after there robotic revision surgery.', 'there', 'their'],
      ['We compared the variance between two group, using Bartlett’s test.', 'group', 'groups'],
      ['Two third (n = 818) of the patients were European.', 'third', 'thirds'],
      ['Hence, only 23 participants has device compliance data.', 'has', 'have|had'],
      ['HS patients has previously reported concerns.', 'has', 'have'],
    ];
    for (const [t, p, fix] of cases) expect((await check(t)).some((f) => f.problem === p && fix.split('|').includes(f.suggestions[0])), t).toBe(true);
  }, 120000);
  it('leaves correct text alone', async () => {
    const ok = ["It's been shown that it's important.", 'We found that there were two groups.', 'Two sample t tests were used and both groups were compared.',
      'The relationship between friends and their parents is close.', 'The species is rare.', 'Two hundred patients were followed for three years.'];
    for (const t of ok) expect((await check(t)).map((f) => `${f.problem} → ${f.suggestions[0]}`), t).toEqual([]);
  }, 120000);
});

describe('pairs and fixed terms are not plurals', () => {
  it('leaves "both baseline and on-treatment" and "multiple imputation" alone', async () => {
    for (const t of ['Differences were seen in both baseline and on-treatment biopsies.', 'Both univariate and multivariate models were used.',
      'We used multiple imputation (MI) and multiple regression; p = 0.002.'])
      expect((await check(t)).filter((f) => f.code === 'gector.number').map((f) => f.problem), t).toEqual([]);
  }, 120000);
});
