/**
 * A large general English dictionary (Hunspell en-US + en-GB, from SCOWL; MIT/BSD), so a correct word that the
 * main checker does not know (a rare or technical word in any field) is not reported as a spelling mistake.
 */
import nspell from 'nspell';

export type Lexicon = (word: string) => boolean;

export function makeLexicon(dicts: { aff: string; dic: string }[]): Lexicon {
  const spells = dicts.map((d) => nspell(d.aff, d.dic));
  return (word: string) => {
    const w = word.replace(/[’]/g, "'");
    return spells.some((s) => s.correct(w) || s.correct(w.toLowerCase()));
  };
}
