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

const raw = (s: number, problem: string, fixed: string, code: string, mqm: Raw['mqm'], level: 1 | 2, severity: Raw['severity']): Raw => ({
  start: s, end: s + problem.length, problem, suggestions: [fixed], code, params: { problem, suggestion: fixed, rule: '1' },
  source: 'rule', mqm, level, severity,
});
const caseAs = (src: string, w: string) => (src[0] === src[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w);

/** A lower-case title before a name: "dr. Hansen" → "Dr. Hansen". */
export function titleCase(text: string): Raw[] {
  const out: Raw[] = [];
  for (const m of text.matchAll(/(?<![A-Za-z.])(dr|mr|mrs|ms|prof)\.(?=\s+[A-Z])/g)) {
    const w = m[1], fixed = w[0].toUpperCase() + w.slice(1);
    out.push(raw(m.index ?? 0, w, fixed, 'harper.capitalization', 'linguistic/capitalization', 1, 'minor'));
  }
  return out;
}

/** A space before a colon, semicolon, question or exclamation mark: "question :". */
export function spaceBeforePunct(text: string): Raw[] {
  const out: Raw[] = [];
  for (const m of text.matchAll(/([A-Za-z0-9)\]])( +)([:;?!])(?=\s|$)/g)) {
    const s = (m.index ?? 0) + m[1].length;
    out.push(raw(s, m[2] + m[3], m[3], 'harper.formatting', 'linguistic/punctuation', 1, 'minor'));
  }
  return out;
}

/** An article in front of "another": "an another area" → "another area". */
export function articleAnother(text: string): Raw[] {
  const out: Raw[] = [];
  for (const m of text.matchAll(/\b(an?|the)\s+(another)\b/gi)) {
    out.push(raw(m.index ?? 0, m[0], caseAs(m[0], m[2]), 'gector.article', 'linguistic/grammar', 2, 'minor'));
  }
  return out;
}

// words that follow a possessive and cannot follow "they are / it is / you are"
const POSSESSED = /^(own|[a-z]+(ment|tion|sion|ness|ity|ance|ence|ship|hood|ure|age)s?)$/;
const NOT_NOUN = /^(going|being|not|also|still|all|both|just|only|really|very|so|too|more|most|less|here|there|now|ready|able|sure|likely|aware|due|safe)$/;

/** "they're / it's / you're" before a noun: "they're treatment plan" → "their treatment plan". */
export function possessiveConfusion(text: string): Raw[] {
  const out: Raw[] = [];
  const fix: Record<string, string> = { "they're": 'their', "it's": 'its', "you're": 'your' };
  for (const m of text.matchAll(/\b(they're|it's|you're|they’re|it’s|you’re)\s+([a-z]+)\b/gi)) {
    const w = m[1].toLowerCase().replace('’', "'"), next = m[2].toLowerCase();
    if (NOT_NOUN.test(next) || !POSSESSED.test(next) || /ing$/.test(next)) continue;
    out.push(raw(m.index ?? 0, m[1], caseAs(m[1], fix[w]), 'harper.spelling', 'linguistic/spelling', 1, 'major'));
  }
  return out;
}

const PERSON = /^(person|people|man|woman|men|women|someone|anyone|everyone|somebody|anybody|patient|patients|student|students|doctor|doctors|nurse|nurses|teacher|teachers|staff|member|members|user|users|child|children|colleague|colleagues|participant|participants|employee|employees|manager|managers|author|authors|reader|readers|reviewer|reviewers)$/i;

/** "which" referring to a person: "one person which will compare" → "who". */
export function whichForPerson(text: string): Raw[] {
  const out: Raw[] = [];
  for (const m of text.matchAll(/\b([A-Za-z]+)\s+(which)\s+(will|would|can|could|should|must|is|are|was|were|has|have|had|[a-z]+s)\b/g)) {
    if (!PERSON.test(m[1])) continue;
    const s = (m.index ?? 0) + m[0].indexOf(m[2], m[1].length);
    out.push(raw(s, m[2], 'who', 'gector.replace', 'linguistic/grammar', 2, 'major'));
  }
  return out;
}

const SUBJ_VERB = /^(am|is|are|was|were|have|has|had|do|does|did|will|would|can|could|should|shall|must|may|might|went|go|repeat|agree|think|believe|know|need|want|work|plan|decided|said|met|wrote|made|took)$/i;

/** Object pronoun used as a subject: "the nurse and me repeat" → "the nurse and I". */
export function objectPronounSubject(text: string): Raw[] {
  const out: Raw[] = [];
  for (const m of text.matchAll(/\b(and)\s+(me)\s+([a-z]+)\b/gi)) {
    if (!SUBJ_VERB.test(m[3])) continue;
    const s = (m.index ?? 0) + m[0].indexOf(m[2], m[1].length);
    out.push(raw(s, m[2], 'I', 'gector.replace', 'linguistic/grammar', 2, 'major'));
  }
  return out;
}

// heads that look singular but take a plural verb
const PLURAL_HEADS = new Set(['rich', 'poor', 'young', 'old', 'elderly', 'injured', 'sick', 'wounded', 'dead', 'living',
  'unemployed', 'homeless', 'disabled', 'following', 'former', 'latter', 'majority', 'minority', 'remainder', 'rest',
  'police', 'staff', 'team', 'family', 'committee', 'government', 'public', 'crew', 'faculty', 'couple', 'pair', 'data',
  'media', 'criteria', 'phenomena', 'people', 'children', 'men', 'women', 'cattle', 'feet', 'teeth', 'mice', 'bacteria',
  'personnel', 'clergy', 'both', 'few', 'many', 'several', 'other', 'others', 'same', 'board', 'audience', 'class',
  'group', 'jury', 'band', 'army', 'number', 'variety', 'range', 'series', 'species', 'means', 'news', 'research']);
const PREP = 'of|on|in|at|for|with|from|to|behind|under|inside|near|above|below|between';
const DET = 'the|a|an|this|that|its|their|his|her|our|your|each|every|these|those|my';
const SING = { are: 'is', were: 'was', have: 'has' } as Record<string, string>;
const singularHead = (w: string) => w.length >= 3 && !PLURAL_HEADS.has(w.toLowerCase())
  && (!/s$/i.test(w) || /(ss|us|is|sis)$/i.test(w));

/**
 * A singular subject with a plural verb at the start of a clause:
 * "the scene on the screen are generated" → "is", "Assessment are an essential part" → "is".
 */
export function singularSubjectAgreement(text: string): Raw[] {
  const out: Raw[] = [];
  const clause = `(?:^|[.!?]\\s+|,\\s+(?:but|and|because|while|although|whereas|so)\\s+|\\b(?:but|because|while|although|whereas|since|when|if)\\s+)`;
  const withDet = new RegExp(`${clause}(The|This|That|Each|Every|A|An|the|this|that|each|every|a|an)\\s+([a-z]+)((?:\\s+(?:${PREP})\\s+(?:(?:${DET})\\s+)?[a-z]+)?)\\s+(are|were|have)\\b`, 'gm');
  for (const m of text.matchAll(withDet)) {
    if (!singularHead(m[2])) continue;
    const pp = m[3].trim().split(/\s+/);
    if (pp.length && /^(and|or)$/.test(pp[pp.length - 1])) continue;
    const verb = m[4], s = (m.index ?? 0) + m[0].length - verb.length;
    out.push(raw(s, verb, SING[verb], 'harper.agreement', 'linguistic/agreement', 2, 'major'));
  }
  const bare = /(?:^|[.!?]\s+)([A-Z][a-z]+(?:ment|tion|sion|ness|ity|ance|ence|ism))\s+(are|were|have)\b/gm;
  for (const m of text.matchAll(bare)) {
    const verb = m[2], s = (m.index ?? 0) + m[0].length - verb.length;
    out.push(raw(s, verb, SING[verb], 'harper.agreement', 'linguistic/agreement', 2, 'major'));
  }
  return out;
}

const rawRule = (start: number, end: number, problem: string, suggestion: string, code: string, mqm: Raw["mqm"], extra: Record<string, string> = {}): Raw => ({
  start, end, problem, suggestions: [suggestion], code, params: { problem, suggestion, rule: '1', ...extra },
  source: 'rule', mqm, level: 1, severity: 'minor',
});

/** The same word twice in a row: "to to", "and and", "of of" (not "had had", "that that"). */
export function doubledWord(text: string): Raw[] {
  const out: Raw[] = [];
  for (const m of text.matchAll(/\b([A-Za-z]+)\s+\1\b/g)) {
    const w = m[1];
    if (/^(had|that|bye|very|so|no|yes|now|well|ha|tut|pooh)$/i.test(w)) continue;
    // "what it is is": the second "is" is right
    if (/^is$/i.test(w) && /\bwhat\b[^.;]{0,40}$/i.test(text.slice(Math.max(0, (m.index ?? 0) - 45), m.index))) continue;
    // a Latin name: Pan troglodytes troglodytes, Gorilla gorilla
    if (w.length >= 5 && /[A-Z][a-z]+\s*$/.test(text.slice(Math.max(0, (m.index ?? 0) - 20), m.index))) continue;
    if (/^[A-Z]/.test(w) && w !== w.toLowerCase() && m[0].split(/\s+/)[1][0] === m[0][0] && /^[A-Z][a-z]+$/.test(w) && false) continue;
    const s = m.index ?? 0;
    out.push(rawRule(s, s + m[0].length, m[0], w, 'harper.repetition', 'linguistic/grammar'));
  }
  return out;
}

/** "it's" where "its" is meant: "it's current face", "it's own data" (it's + adjective + noun). */
export function itsForItIs(text: string): Raw[] {
  const out: Raw[] = [];
  const NOT = /^(not|been|being|a|an|the|very|so|too|also|just|now|still|really|quite|always|never|only|all|time|going|possible|important|clear|likely|unlikely|easy|hard|difficult|necessary|true|false|said|thought|hoped|expected|known|believed|worth|about|because|what|how|why|when|where|that|this|there|here|in|on|at|to|of|for|by|with|as|like|up|out|over|no|one|my|our|your|his|her|their|good|bad|great|better|best|worse|enough|more|less|most|almost|nearly|probably|certainly)$/i;
  for (const m of text.matchAll(/\b([Ii]t['’]s)\s+([a-z]+)\s+([a-z]+)\b/g)) {
    const [, its, w1, w2] = m;
    if (NOT.test(w1) || /(ly|ing|ed)$/.test(w1)) continue;
    if (/^(to|of|in|on|at|for|by|with|and|or|but|that|than|as|is|are|was|were|be|if|so|because|when|from|about)$/.test(w2)) continue;
    const s = m.index ?? 0;
    const fix = its[0] === 'I' ? 'Its' : 'its';
    out.push(rawRule(s, s + its.length, its, fix, 'harper.agreement', 'linguistic/grammar'));
  }
  return out;
}

/** The same word twice with only a comma between: "delivery, delivery". */
export function repeatedAcrossComma(text: string): Raw[] {
  const out: Raw[] = [];
  // only small words: "the, the", "and, and". A noun repeated across a comma starts the next item of a list
  // ("wound healing time, time to return to work"; "pregnant patients, patients treated with other techniques")
  for (const m of text.matchAll(/\b([A-Za-z]{2,}), \1\b/gi)) {
    if (!/^(the|and|of|to|in|on|for|with|that|this|is|was|are|were|an|or|by|as|at|from|which)$/i.test(m[1])) continue;
    // a capitalised word is a name: "Aleppo, Aleppo" (city, province), "New York, New York" — intended
    if (/^[A-Z]/.test(m[1])) continue;
    const s = m.index ?? 0;
    // a graded scale: "very mild, mild, moderate", "less severe, severe": the first word is qualified, the second is not
    if (/\b(?:very|mildly|moderately|extremely|less|more|most|least|slightly|highly|not)\s+$/i.test(text.slice(Math.max(0, s - 14), s))) continue;
    out.push(rawRule(s, s + m[0].length, m[0], m[1], 'harper.repetition', 'linguistic/grammar'));
  }
  return out;
}

/** Clear misspellings of everyday words that spell checkers accept: "a touch job", "AI-enable", "CNN-bases". */
export function knownSlips(text: string): Raw[] {
  const out: Raw[] = [];
  const pairs: [RegExp, (m: RegExpMatchArray) => string][] = [
    [/\b(a|is a|was a) touch (job|task|time|decision)\b/gi, (m) => m[0].replace(/touch/i, 'tough')],
    [/\b([A-Za-z]+)-enable (computing|technolog\w*|systems?|tools?|devices?|applications?|solutions?)\b/g, (m) => m[0].replace('-enable ', '-enabled ')],
    [/\b([A-Za-z]+)-bases\b/g, (m) => m[0].replace(/-bases$/, '-based')],
    [/\bwill (only |also |soon )?because\b/gi, (m) => m[0].replace(/because$/i, 'become')],
    [/\b([A-Z])- ray\b/g, (m) => `${m[1]}-ray`],
    [/\b(gross domestic) products\b/gi, (m) => `${m[1]} product`],
    // irregular verbs given a regular ending
    [/\b(splitted|teached|catched|buyed|thinked|bringed|choosed|spreaded|setted|putted|cutted|hitted)\b/gi,
      (m) => ({ splitted: 'split', teached: 'taught', catched: 'caught', buyed: 'bought', thinked: 'thought', bringed: 'brought',
        choosed: 'chose', spreaded: 'spread', setted: 'set', putted: 'put', cutted: 'cut', hitted: 'hit' } as Record<string, string>)[m[0].toLowerCase()]],
  ];
  for (const [re, fix] of pairs)
    for (const m of text.matchAll(re)) {
      const s = m.index ?? 0;
      out.push(rawRule(s, s + m[0].length, m[0], fix(m), 'gector.replace', 'linguistic/grammar'));
    }
  // "in order avoid injury" → "in order to avoid injury"
  for (const m of text.matchAll(/\bin order (avoid|prevent|achieve|obtain|reduce|minimi[sz]e|ensure|allow|facilitate|improve|identify|assess|evaluate|determine|maintain|provide|create|establish|perform|confirm|decrease|increase|limit|protect|preserve|expose|reach|keep|make|get|find|avoiding)\b/gi)) {
    const s = m.index ?? 0;
    out.push(rawRule(s, s + m[0].length, m[0], m[0].replace(/ order /i, (o) => `${o}to `), 'gector.replace', 'linguistic/grammar'));
  }
  // medical terms commonly slipped: the anatomical term and the eponym
  for (const [re, fix, mqm] of [[/\bvas deferent\b/gi, 'vas deferens', 'linguistic/spelling'], [/\bfoley(?= (catheter|balloon))/g, 'Foley', 'linguistic/capitalization']] as [RegExp, string, 'linguistic/spelling' | 'linguistic/capitalization'][]) {
    for (const m of text.matchAll(re)) {
      const s = m.index ?? 0;
      out.push(rawRule(s, s + m[0].length, m[0], m[0][0] === 'V' ? 'Vas deferens' : fix, 'gector.replace', mqm));
    }
  }
  // a numbered heading glued to its title: "III.WHAT IS AI"
  for (const m of text.matchAll(/\b([IVX]{1,4}|\d{1,2})\.([A-Z]{2,})/g)) {
    const s = m.index ?? 0;
    out.push(rawRule(s, s + m[0].length, m[0], `${m[1]}. ${m[2]}`, 'harper.formatting', 'linguistic/punctuation'));
  }
  return out;
}

export function mechanicsRules(text: string): Raw[] {
  return [...lowercaseSentenceStart(text), ...thenThan(text), ...missingApostrophe(text), ...spaceBeforePunct(text),
    ...articleAnother(text), ...possessiveConfusion(text), ...whichForPerson(text), ...objectPronounSubject(text),
    ...singularSubjectAgreement(text), ...titleCase(text), ...repeatedAcrossComma(text), ...doubledWord(text), ...itsForItIs(text), ...knownSlips(text), ...headingNumberDot(text), ...twoGroupSuperlative(text)];
}

/** "3.1 .Study Design", "4 .Statistical Results": a full stop after the space, before the heading's first word. */
export function headingNumberDot(text: string): Raw[] {
  const out: Raw[] = [];
  // at the start of a line, or a numbered sub-heading (3.1) run into the line before it
  for (const m of text.matchAll(/(?:(?:^|\n)[ \t]*(\d{1,2}(?:\.\d{1,2})*)|(?<=\s)(\d{1,2}(?:\.\d{1,2})+))([ \t]+\.)(?=[A-Z])/g)) {
    const num = m[1] ?? m[2], gap = m[3];
    const s = (m.index ?? 0) + m[0].length - gap.length;
    out.push({ start: s, end: s + gap.length, problem: gap, suggestions: [' '], code: 'rule.headingDot',
      // a layout note, not an error: Word's automatic numbering ("3.1.") in a paragraph set right to left shows its
      // full stop on the other side; the reviewer adds it to the report if wanted (optIn)
      params: { problem: `${num}${gap}`, suggestion: `${num} `, optIn: '1' }, source: 'rule', mqm: 'linguistic/punctuation', level: 1, severity: 'neutral' });
  }
  return out;
}

/**
 * A study of two groups: "the highest infection rate was recorded in the primary closure group, … compared with …
 * in the open excision group" compares two, so the comparative is right (higher). Only when the document compares
 * two groups and the sentence holds the comparison.
 */
const COMPARATIVE_OF: Record<string, string> = { highest: 'higher', lowest: 'lower', largest: 'larger', smallest: 'smaller', longest: 'longer',
  shortest: 'shorter', greatest: 'greater', best: 'better', worst: 'worse', fastest: 'faster', slowest: 'slower' };
export function twoGroupSuperlative(text: string): Raw[] {
  if (!/\b(?:two groups|both groups|the two (?:groups|techniques|methods|arms)|two-group|between the two)\b/i.test(text)) return [];
  if (/\b(?:three|four|five|six|several|multiple) (?:groups|arms|techniques|methods)\b/i.test(text)) return [];
  const out: Raw[] = [];
  // sentences end at a full stop before a capital (not the one in "13.64%")
  for (const m of text.matchAll(/[^\n]+?(?:[.!?](?=\s+[A-Z(\[]|\s*$)|(?=\n)|$)/g)) {
    const sent = m[0];
    if (!/\bgroups?\b/i.test(sent) || !/\b(?:compared with|compared to|versus|vs\.?|than)\b/i.test(sent)) continue;
    // "the highest … in the … group": a superlative naming one group of the two
    const sup = /\bthe (highest|lowest|largest|smallest|longest|shortest|greatest|best|worst|fastest|slowest)\b/i.exec(sent);
    if (!sup) continue;
    // "The highest rate" -> "A higher rate" (the article changes with it: "The higher rate" reads wrongly)
    const word = sup[1], fix = COMPARATIVE_OF[word.toLowerCase()];
    const s = (m.index ?? 0) + sup.index;
    const problem = sup[0];
    const suggestion = (problem[0] === 'T' ? 'A ' : 'a ') + fix;
    // a usage note, not an error: "the highest" for one of two groups is common in published papers;
    // the reviewer adds it to the report if wanted (optIn)
    out.push({ start: s, end: s + problem.length, problem, suggestions: [suggestion], code: 'rule.twoGroups',
      params: { problem, suggestion, optIn: '1' }, source: 'rule', mqm: 'linguistic/word-form', level: 2, severity: 'neutral' });
  }
  return out;
}
