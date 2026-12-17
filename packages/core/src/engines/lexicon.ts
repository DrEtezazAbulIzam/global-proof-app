/**
 * A large general English dictionary (Hunspell en-US + en-GB, from SCOWL; MIT/BSD), so a correct word that the
 * main checker does not know (a rare or technical word in any field) is not reported as a spelling mistake.
 */
import nspell from 'nspell';

export type Lexicon = (word: string) => boolean;

/** `extra`: one lower-case word per line (the SPECIALIST Lexicon's biomedical words, NLM). */
export function makeLexicon(dicts: { aff: string; dic: string }[], extra = ''): Lexicon {
  const spells = dicts.map((d) => nspell(d.aff, d.dic));
  const more = new Set(extra.split('\n'));
  return (word: string) => {
    const w = word.replace(/[’]/g, "'");
    const known = (x: string) => more.has(x.toLowerCase()) || spells.some((s) => s.correct(x) || s.correct(x.toLowerCase()));
    if (known(w)) return true;
    // a plain plural of a known word (clades, dinosaurs): the dictionaries do not list every plural
    const stem = /^(.{4,})(?:es|s)$/.exec(w)?.[1];
    return !!stem && (known(stem) || known(w.slice(0, -1)));
  };
}
