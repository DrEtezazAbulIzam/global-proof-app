import { describe, expect, it } from 'vitest';
import { affiliationBlocks, referenceEntries, skipZones } from '../src/check';

const inZone = (text: string, zones: [number, number][], word: string, nth = 0) => {
  let i = -1; for (let k = 0; k <= nth; k++) i = text.indexOf(word, i + 1);
  return zones.some(([a, b]) => i >= a && i + word.length <= b);
};

describe('names, affiliations and references are never proofread', () => {
  const ack = `ACKNOWLEDGMENTS
We acknowledge the investigators who contributed to collecting data and recording patients' follow-up details.
Aleppo University Hospital Team
Ezzeddin Dabbagh, MD (Faculty of Medicine, University of Aleppo, Aleppo University Hospital, Aleppo, Syrian Arab Republic, ezzalldin.da@
gmail.com); Ola Hamdan, MD (Faculty of Medicine, University of Aleppo, Aleppo University Hospital, Aleppo, Syrian Arab Republic, ola.ham9@
gmail.com); Wael Alkhaleel, MD (Department of Surgery, Faculty of Medicine, Aleppo University Hospital, University of Aleppo, Aleppo, Syrian Arab Republic).`;
  it('affiliations, author names and broken e-mails', () => {
    const z = skipZones(ack);
    expect(inZone(ack, z, 'Aleppo, Aleppo')).toBe(true);
    expect(inZone(ack, z, 'ham9')).toBe(true);
    expect(inZone(ack, z, 'Ezzeddin Dabbagh')).toBe(true);
    // the ordinary sentence is still checked
    expect(inZone(ack, z, 'We acknowledge the investigators')).toBe(false);
  });
  it('a sentence that only mentions a university is still checked', () => {
    const t = 'The study was done at the University of Aleppo and the results was clear.';
    expect(affiliationBlocks(t)).toEqual([]);
  });
  const refs = `5. Zhu H, Liu D, Zhou D, et al. Effectiveness of no drainage after elective day-case laparoscopic cholecystectomy. Langenbecks Arch Surg. 2023;408(1):112.
6. Yang J, Liu Y, Yan P, et al. Comparison of laparoscopic cholecystectomy with and without abdominal drainage in patients with non-complicated benign gallbladder disease: a protocol for systematic review and meta-analysis. Medicine. 2020;99(20):
e20070.
7. Gurusamy KS, Samraj K, Mullerat P, Davidson BR. Routine abdominal drainage for uncomplicated laparoscopic cholecystectomy. Cochrane Database Syst Rev. 2007;(4):Cd006004.`;
  it('reference entries without a heading', () => {
    const z = referenceEntries(refs);
    expect(inZone(refs, z, 'e20070')).toBe(true);
    expect(inZone(refs, z, 'Gurusamy KS')).toBe(true);
    expect(inZone(refs, z, 'Zhu H')).toBe(true);
  });
  it('ordinary text with a year is not a reference', () => {
    const t = 'In 2020 the hospital treated 99 patients. They was discharged early.';
    expect(referenceEntries(t)).toEqual([]);
  });
});
