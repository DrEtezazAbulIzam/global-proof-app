/**
 * Consistency checks (copy editing, PES D2; MQM Style/Inconsistent).
 *
 *  1. Dialect: spellings from the other variety of English (colour vs color).
 *     For British English, -ize and -ise are both accepted (Oxford spelling),
 *     so only a MIX of the two is flagged, never one used consistently.
 *  2. Variant forms of the same term in one document (email / e-mail,
 *     decision-making / decision making), flagged where the minority form is used.
 *  3. Capitalisation of the same word mid-sentence (Government / government).
 */
import type { Dialect, Finding } from '../types.js';

type Raw = Omit<Finding, 'id'>;

// US -> UK pairs that are not covered by the -ize/-ise rule
const US_UK: [string, string][] = [
  ['color', 'colour'], ['colors', 'colours'], ['colored', 'coloured'],
  ['behavior', 'behaviour'], ['behaviors', 'behaviours'], ['favor', 'favour'], ['favorite', 'favourite'],
  ['honor', 'honour'], ['humor', 'humour'], ['labor', 'labour'], ['neighbor', 'neighbour'],
  ['center', 'centre'], ['centers', 'centres'], ['centered', 'centred'], ['fiber', 'fibre'],
  ['liter', 'litre'], ['meter', 'metre'], ['theater', 'theatre'],
  ['defense', 'defence'], ['offense', 'offence'], ['license', 'licence'], ['practice', 'practise'],
  ['analyze', 'analyse'], ['analyzed', 'analysed'], ['paralyze', 'paralyse'], ['catalog', 'catalogue'],
  ['dialog', 'dialogue'], ['traveled', 'travelled'], ['traveling', 'travelling'], ['traveler', 'traveller'],
  ['canceled', 'cancelled'], ['labeled', 'labelled'], ['modeling', 'modelling'], ['fulfill', 'fulfil'],
  ['enroll', 'enrol'], ['gray', 'grey'], ['aluminum', 'aluminium'], ['tumor', 'tumour'],
  ['anemia', 'anaemia'], ['anesthesia', 'anaesthesia'], ['hemorrhage', 'haemorrhage'], ['edema', 'oedema'],
  ['esophagus', 'oesophagus'], ['pediatric', 'paediatric'], ['orthopedic', 'orthopaedic'],
  ['program', 'programme'], ['programs', 'programmes'], ['gynecology', 'gynaecology'], ['estrogen', 'oestrogen'],
];
const usToUk = new Map(US_UK);
const ukToUs = new Map(US_UK.map(([a, b]) => [b, a]));
// "program" is also British for computer software, so never flag programme -> program in UK texts
const UK_KEEP_US = new Set(['program', 'programs', 'practice', 'license']);

/** A correct spelling in another variety of English (colour, programme…): a consistency matter, not a misspelling. */
export function isDialectVariant(word: string): boolean {
  const w = word.toLowerCase();
  return ukToUs.has(w) || usToUk.has(w);
}

/**
 * Which variety of English the document itself is written in, from the spellings it uses (colour/color,
 * -ise/-ize verbs…). Used when the reviewer leaves the variety on "from the document": the minority form is then
 * the inconsistency, not the author's whole choice.
 */
export function detectDialect(text: string): Dialect {
  return dialectEvidence(text).dialect;
}

/** How many spellings of each variety the document uses. */
export function dialectEvidence(text: string): { dialect: Dialect; uk: number; us: number } {
  let uk = 0, us = 0;
  for (const m of text.matchAll(/[A-Za-z]+/g)) {
    const w = m[0].toLowerCase();
    if (ukToUs.has(w) && !UK_KEEP_US.has(ukToUs.get(w)!)) uk++;
    else if (usToUk.has(w) && !UK_KEEP_US.has(w)) us++;
  }
  for (const m of text.matchAll(IZE)) {
    const stem = m[1];
    const asIse = `${stem}ise`.toLowerCase();
    if (ISE_ONLY.has(asIse) || [...ISE_ONLY].some((b) => asIse.endsWith(b)) || stem.length < 3) continue;
    if (m[2] === 'is') uk++; else us++;
  }
  return { dialect: uk > us ? 'uk' : 'us', uk, us };
}

const IZE = /\b([A-Za-z]{3,}?)(iz|is)(e|es|ed|ing|ation|ations)\b/g;
// common words where -ise is the only spelling (not -ize)
const ISE_ONLY = new Set(['advertise', 'advise', 'arise', 'comprise', 'compromise', 'concise', 'demise', 'despise',
  'devise', 'disguise', 'enterprise', 'excise', 'exercise', 'expertise', 'franchise', 'improvise', 'merchandise',
  'precise', 'premise', 'revise', 'rise', 'supervise', 'surmise', 'surprise', 'televise', 'wise', 'promise',
  'noise', 'raise', 'praise', 'poise', 'cruise', 'chemise', 'paradise', 'treatise', 'otherwise', 'likewise',
  'clockwise', 'concise', 'incise', 'circumcise', 'reprise', 'size', 'prize', 'seize', 'capsize', 'baize']);

function base(word: string) { return word.toLowerCase(); }
function caseLike(src: string, to: string) {
  return src[0] === src[0].toUpperCase() ? to.charAt(0).toUpperCase() + to.slice(1) : to;
}

function finding(text: string, start: number, end: number, suggestion: string, code: string,
                 params: Record<string, string>): Raw {
  return {
    start, end, problem: text.slice(start, end), suggestions: [suggestion], code, params,
    source: 'consistency', mqm: 'style/inconsistent', level: 2, severity: 'minor',
  };
}

export function dialectRule(text: string, dialect: Dialect): Raw[] {
  const out: Raw[] = [];
  const british = dialect === 'uk' || dialect === 'au';
  for (const m of text.matchAll(/[A-Za-z]+/g)) {
    const w = m[0], lw = base(w), s = m.index ?? 0;
    // part of a name written in capitals (an agency, a journal, a centre): its spelling is the name's own
    if (/^[A-Z]/.test(w) && (/^[^A-Za-z.!?]{1,3}[A-Z]/.test(text.slice(s + w.length, s + w.length + 4))
      || /[A-Z][a-z]*[^A-Za-z.!?]{1,3}$/.test(text.slice(Math.max(0, s - 25), s)))) continue;
    if (british) {
      const uk = usToUk.get(lw);
      if (uk && !UK_KEEP_US.has(lw))
        out.push(finding(text, s, s + w.length, caseLike(w, uk), 'consistency.dialect', { problem: w, suggestion: caseLike(w, uk), dialect }));
    } else {
      const us = ukToUs.get(lw);
      if (us) out.push(finding(text, s, s + w.length, caseLike(w, us), 'consistency.dialect', { problem: w, suggestion: caseLike(w, us), dialect }));
    }
  }
  // -ize / -ise
  const ize: [number, number, string, string][] = [], ise: [number, number, string, string][] = [];
  for (const m of text.matchAll(IZE)) {
    const w = m[0], stem = m[1], s = m.index ?? 0;
    const asIse = `${stem}ise`.toLowerCase(), asIze = `${stem}ize`.toLowerCase();
    // also with a prefix: unsupervised, revised, enterprises…
    if (ISE_ONLY.has(asIse) || [...ISE_ONLY].some((b) => asIse.endsWith(b)) || stem.length < 3) continue;
    const other = m[2] === 'iz' ? `${stem}is${m[3]}` : `${stem}iz${m[3]}`;
    (m[2] === 'iz' ? ize : ise).push([s, s + w.length, w, other]);
    void asIze;
  }
  if (dialect === 'us' || dialect === 'ca') {
    for (const [s, e, w, other] of ise) out.push(finding(text, s, e, other, 'consistency.dialect', { problem: w, suggestion: other, dialect }));
  } else if (ize.length && ise.length) {
    // Oxford (-ize) or -ise are both British; flag the minority form only
    const minority = ize.length < ise.length ? ize : ise;
    for (const [s, e, w, other] of minority) out.push(finding(text, s, e, other, 'consistency.izeIse', { problem: w, suggestion: other }));
  }
  return out;
}

/** email / e-mail / e mail and decision-making / decision making in the same document. */
const FUNCTION_WORDS = new Set(['that', 'is', 'are', 'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'which',
  'who', 'it', 'this', 'these', 'those', 'was', 'were', 'be', 'by', 'with', 'as', 'at', 'from', 'but']);

export function variantRule(text: string): Raw[] {
  const out: Raw[] = [];
  const forms = new Map<string, Map<string, [number, number, string][]>>(); // key -> form -> occurrences
  const add = (key: string, form: string, s: number, e: number, w: string) => {
    if (!forms.has(key)) forms.set(key, new Map());
    const f = forms.get(key)!;
    if (!f.has(form)) f.set(form, []);
    f.get(form)!.push([s, e, w]);
  };
  for (const m of text.matchAll(/\b([A-Za-z]+)-([A-Za-z]+)\b/g)) {
    const a = m[1].toLowerCase(), b = m[2].toLowerCase(), s = m.index ?? 0;
    // a hyphen used as a dash ("systems-that is the…") is not a compound word
    if (FUNCTION_WORDS.has(a) || FUNCTION_WORDS.has(b)) continue;
    add(a + b, 'hyphen', s, s + m[0].length, m[0]);
  }
  const keys = new Set(forms.keys());
  for (const m of text.matchAll(/\b([A-Za-z]+) ([A-Za-z]+)\b/g)) {
    const k = (m[1] + m[2]).toLowerCase();
    if (keys.has(k)) add(k, 'open', m.index ?? 0, (m.index ?? 0) + m[0].length, m[0]);
  }
  for (const m of text.matchAll(/\b[A-Za-z]{4,}\b/g)) {
    const k = m[0].toLowerCase();
    if (keys.has(k)) add(k, 'closed', m.index ?? 0, (m.index ?? 0) + m[0].length, m[0]);
  }
  for (const [, f] of forms) {
    if (f.size < 2) continue;
    const ranked = [...f.entries()].sort((x, y) => y[1].length - x[1].length);
    const [, majority] = ranked[0];
    const preferred = majority[0][2];
    const preferredForm = ranked[0][0];
    for (const [form, occ] of ranked.slice(1))
      for (const [s, e, w] of occ) {
        // a closed word (comorbidities, multicenter, socioeconomic) is standard: never suggest splitting it
        if (form === 'closed') continue;
        // "real-time imaging" (a modifier before a noun) and "in real time" (a noun) are both correct
        const nextWordM = /^\s+([A-Za-z]+)/.exec(text.slice(e, e + 25));
        const nextIsWord = !!nextWordM && !/^(at|in|on|of|for|to|and|or|with|by|from|is|are|was|were|be|as|than|that|which)$/i.test(nextWordM[1]);
        if (form === 'hyphen' && preferredForm === 'open' && nextIsWord) continue;
        if (form === 'open' && preferredForm === 'hyphen' && !nextIsWord) continue;
        const sug = w[0] === w[0].toLowerCase() ? preferred.toLowerCase() : preferred;
        out.push(finding(text, s, e, sug, 'consistency.variant', { problem: w, suggestion: sug }));
      }
  }
  return out;
}

/** A word written both capitalised and lower-case in the middle of sentences. */
/** Ranges of headings: short paragraphs without a sentence ending (titles use Title Case). */
function headingRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  let pos = 0;
  for (const para of text.split('\n\n')) {
    const t = para.trim();
    if (t && !/[.!?:"'”]$/.test(t) && t.split(/\s+/).length <= 15) out.push([pos, pos + para.length]);
    pos += para.length + 2;
  }
  return out;
}

export function capitalisationRule(text: string): Raw[] {
  const out: Raw[] = [];
  const headings = headingRanges(text);
  const occ = new Map<string, { cap: [number, number, string][]; low: [number, number, string][] }>();
  for (const m of text.matchAll(/(?<![.!?:]\s|^|\n)\b([A-Za-z][a-z]{3,})\b/g)) {
    const w = m[1], s = m.index ?? 0;
    if (headings.some(([a, b]) => s >= a && s < b)) continue;
    // skip sentence starts and words after quotes or line starts
    const before = text.slice(Math.max(0, s - 3), s);
    if (/[.!?:"“•▪●◦\-–—]\s*$/.test(before) || s === 0) continue;
    // a sentence that ends with a citation number: "men.3 Inguinal hernias", "repair.16 Laparoscopic"
    if (/[.!?][\d,–-]{0,8}\s+$/.test(text.slice(Math.max(0, s - 12), s))) continue;
    // Title Case runs (titles of papers, names of systems, keywords) are not inconsistencies
    // (a capitalised word before it counts only if it is not itself the start of a sentence: "The Hospital board")
    const back = text.slice(Math.max(0, s - 40), s);
    const pm = /([A-Za-z]+)[^A-Za-z]{1,3}$/.exec(back);
    const prevWord = pm && !/(^|[.!?:"“]\s*|\n)$/.test(back.slice(0, pm.index)) ? pm[1] : '';
    const nextWord = /^[^A-Za-z]{1,3}([A-Za-z]+)/.exec(text.slice(s + w.length, s + w.length + 30))?.[1] ?? '';
    const capWord = (x: string) => /^[A-Z]/.test(x);
    // a numbered label: Zone 1, Zones 1 and 3, Rule 7, Figure 2, Table 3
    if (/^\s*\d/.test(text.slice(s + w.length, s + w.length + 4))) continue;
    // a capital after a closing bracket starts a caption or a label's text: "Fig. 6 (Right groin) Inferior dissection"
    if (w[0] === w[0].toUpperCase() && /\)\s*$/.test(back)) continue;
    if (w[0] === w[0].toUpperCase() && (capWord(prevWord) || capWord(nextWord))) continue;
    // a heading run into the text: the next word after "and/of/for…" is capitalised too ("Development and Validation")
    const nextContent = /^(?:[^A-Za-z]{1,3}(?:and|of|for|in|the|a|an|to|with|on|or|vs))*[^A-Za-z]{1,3}([A-Za-z]+)/
      .exec(text.slice(s + w.length, s + w.length + 40))?.[1] ?? '';
    if (w[0] === w[0].toUpperCase() && capWord(nextContent)) continue;
    const prevContent = /([A-Za-z]+)(?:[^A-Za-z]{1,3}(?:and|of|for|in|the|a|an|to|with|on|or|vs))+[^A-Za-z]{1,3}$/.exec(back)?.[1] ?? '';
    if (w[0] === w[0].toUpperCase() && capWord(prevContent)) continue;
    // headings run into the text ("Model Development and Validation An optimal…"): several capitalised words around
    if (w[0] === w[0].toUpperCase()) {
      const around = (text.slice(Math.max(0, s - 45), s) + ' ' + text.slice(s + w.length, s + w.length + 45)).split(/\s+/)
        .filter((x) => /^[A-Za-z]/.test(x) && !/^(and|of|for|in|the|a|an|to|with|on|or|vs)$/i.test(x));
      if (around.filter((x) => /^[A-Z]/.test(x)).length >= 3) continue;
    }
    const k = w.toLowerCase();
    if (!occ.has(k)) occ.set(k, { cap: [], low: [] });
    (w[0] === w[0].toUpperCase() ? occ.get(k)!.cap : occ.get(k)!.low).push([s, s + w.length, w]);
  }
  for (const [, { cap, low }] of occ) {
    if (!cap.length || !low.length) continue;
    // proper nouns are normally always capitalised; flag only the clear minority
    const minority = cap.length < low.length ? cap : low;
    const majority = cap.length < low.length ? low : cap;
    if (minority.length * 3 > majority.length) continue;
    // a lower-case word next to a name or title written with a capital (wood / Wood, science / the journal Science)
    // is the ordinary word: only a stray capital is flagged, never a missing one
    if (minority === low) continue;
    for (const [s, e, w] of minority)
      out.push(finding(text, s, e, majority[0][2], 'consistency.capitalisation', { problem: w, suggestion: majority[0][2] }));
  }
  return out;
}

export function consistencyRules(text: string, dialect: Dialect): Raw[] {
  return [...dialectRule(text, dialect), ...variantRule(text), ...capitalisationRule(text)];
}
