/**
 * checkDocument: DocText -> findings, ready for review and the report.
 *
 * Pipeline (validated in global-proof-lab, held-out set: 94% recall / 94% precision
 * with Harper + GECToR int8):
 *   Harper -> GECToR (only where Harper found nothing) -> consistency rules
 *   -> level filter -> locate (page, line, rectangles, sentence) -> sort.
 */
import { runHarper, type HarperLinterLike } from './engines/harper.js';
import { articleHeader } from './pdf/header.js';
import type { Gector } from './engines/gector.js';
import { fromLanguageTool, type LtMatch } from './engines/languagetool.js';
import { consistencyRules, dialectEvidence, isDialectVariant } from './rules/consistency.js';
import { mechanicsRules } from './rules/mechanics.js';
import { domainWords } from './rules/domains.js';
import type { CheckOptions, DocText, Finding, Location, ProgressFn } from './types.js';

type Raw = Omit<Finding, 'id'>;

export interface Engines {
  harper: HarperLinterLike;
  gector?: Gector;
  /** a large general dictionary: a word it knows is not a spelling mistake */
  lexicon?: (word: string) => boolean;
}

const overlaps = (a: Raw, b: Raw) => a.start < b.end && b.start < a.end;

// a sentence ends at . ! ? followed by a space or the end; not inside "3.1", "10.5%" or a misplaced ".Study"
const ends = (text: string, i: number) => /[.!?]/.test(text[i] ?? '') && (i + 1 >= text.length || /\s/.test(text[i + 1]));
export function sentenceBounds(text: string, at: number): [number, number] {
  let s = at;
  while (s > 0 && !ends(text, s - 1) && !(text[s - 1] === '\n' && text[s - 2] === '\n')) s--;
  while (s < at && /\s/.test(text[s])) s++;
  let e = at;
  while (e < text.length && !ends(text, e) && !(text[e] === '\n' && text[e + 1] === '\n')) e++;
  while (e < text.length && /[.!?"'”]/.test(text[e])) e++;
  return [s, e];
}

/**
 * Parts of a paper that are not prose and must not be checked: the reference list, links, DOIs,
 * ISSNs, e-mail addresses and letter-spaced headings ("A R T I C L E  I N F O").
 */
export function skipZones(text: string): [number, number][] {
  const z: [number, number][] = [];
  const add = (re: RegExp) => { for (const m of text.matchAll(re)) z.push([m.index ?? 0, (m.index ?? 0) + m[0].length]); };
  // the publisher's lines: "Received: 5 January 2020 / Accepted: … / Published online: 19 February 2020", "© Springer …", DOI
  add(/[^\n]*\b(?:Received|Accepted|Revised|Published online|Available online|First published)\b\s*:?[^\n]*\b(?:19|20)\d{2}\b[^\n]*/g);
  add(/(?:^|\n)[ \t]*(?:©|\(c\)|Copyright\b|DOI\b|doi:|https?:\/\/doi)[^\n]*/gi);
  // the reference list: from its heading to the end (or to an appendix)
  // (the heading may share its line with the first entry: "REFERENCES [1] …")
  const ref = /(?:^|\n)[ \t]*(?:[IVXLC]+\.?|\d+\.?)?[ \t]*(?:references|bibliography|works cited|literature cited|reference list|cited literature)[ \t]*:?[ \t]*(?=\n|$|\[1\]|1\.\s)/gi;
  let m: RegExpExecArray | null; let last: RegExpExecArray | null = null;
  while ((m = ref.exec(text))) last = m;
  if (last && (last.index ?? 0) > text.length * 0.3) {
    const from = last.index ?? 0;
    const tail = text.slice(from + last[0].length);
    const app = /\n\n[ \t]*(?:appendix|appendices|supplementary)\b/i.exec(tail);
    z.push([from, app ? from + last[0].length + app.index : text.length]);
  }
  // a link broken across two printed lines keeps going after the break when it ended on / or - ("…/for-patients/ preparing-for-your-surgery/")
  add(/\b(?:https?:\/\/|www\.)[^\s)\]]+(?:(?<=[\/\-.])\s[a-z0-9][^\s)\]]*)*/gi);
  add(/\b(?:doi|DOI|Doi)\s*:?\s*(?:https?:\/\/\S+|10\.\d{4,9}\/\S+)?/g);
  add(/\b10\.\d{4,9}\/[^\s)\]]+/g);
  add(/\b(?:[EeOoPp]-?\s?|Online\s+|Print\s+)?ISSN(?:\s*No\.?)?\s*[:\-]?\s*\d{4}\s*-\s*\d{3}[\dXx]/g);
  // e-mail addresses, also when the layout breaks them over two lines ("ola.ham9@" / "gmail.com")
  add(/\b[\w.+-]+@\s*[\w-]+(?:\s*\.\s*[\w-]+)+\b/g);
  add(/\b[\w.+-]+@(?=\s|$)/g);
  // people and institutions: author lists, affiliations and addresses anywhere (front matter, acknowledgements…)
  for (const blk of affiliationBlocks(text)) z.push(blk);
  for (const r of referenceEntries(text)) z.push(r);
  add(/\b(?:[A-Z] ){3,}[A-Z]\b/g);
  // tables: cells are read as broken text; from the caption to the abbreviations line (or the next paragraph)
  // a caption starts its own line; "as shown in Table 2. We then…" is a sentence of the text, checked like the rest
  for (const t of text.matchAll(/(?<=^|\n)[ \t]*Table\s+\d+[:.][^\n]*/g)) {
    const from = t.index ?? 0;
    const rest = text.slice(from, from + 8000);
    const abbr = /\bAbbreviations?:[^\n]*/.exec(rest);
    const end = abbr ? abbr.index + abbr[0].length : (rest.indexOf('\n\n', t[0].length) + 1 || rest.length);
    z.push([from, from + end]);
  }
  // journal boilerplate: licence notice, author block before the title, article metadata
  add(/\b(?:open\s+)?access article (?:distributed )?under the (?:terms of the )?CC[ -]BY[^\n.]{0,40}/gi);
  add(/Copyright\s*©[\s\S]{0,260}?(?:licenses\/[^\s)]*\)?|licen[cs]e\b)/g);
  add(/\b(?:Article History|Publication Issue|Page Number|Received|Revised|Accepted|Published|Keywords?|Corresponding author)\s*:[^\n.]{0,60}/g);
  // the author line under the title (only near the start: "Dr." in the text itself is checked)
  for (const a of text.slice(0, Math.max(1500, text.length * 0.08)).matchAll(/\b(?:Mr|Mrs|Ms|Miss|Dr|Prof)\.\s[^\n]{0,300}/g))
    z.push([a.index ?? 0, (a.index ?? 0) + a[0].length]);
  return z;
}

const INSTITUTION = /\b(?:University|Universit[éy]|Faculty|Department|Dept\.?|Hospital|College|Institute|School of|Center|Centre|Ministry|Republic|Clinic|Laborator(?:y|ies)|Foundation|Medical Center|Health Sciences?)\b/;
const DEGREE = /\b(?:MD|PhD|MSc|MBBS|MBChB|BSc|MPH|MS|RN|DDS|DMD|PharmD|FRCS|FACS|MRCP|Prof\.?|Dr\.?)\b/;
/**
 * Lists of people and institutions are never proofread: author names with degrees, affiliations in parentheses,
 * addresses, the acknowledgements' name lists. A piece (between ; and line ends) counts when it names an
 * institution or a degree and is mostly capitalised words (names), so ordinary sentences that mention
 * a university are still checked.
 */
export function affiliationBlocks(text: string): [number, number][] {
  const out: [number, number][] = [];
  // affiliations in parentheses: "(Faculty of Medicine, University of Aleppo, Aleppo, Syrian Arab Republic, x@y.com)"
  for (const m of text.matchAll(/\([^()]{8,400}\)/g)) if (INSTITUTION.test(m[0])) out.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  // pieces of a list: split at ; and at line ends, keep the separators' positions
  const re = /[^;\n]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const piece = m[0];
    if (!INSTITUTION.test(piece) && !DEGREE.test(piece)) continue;
    const words = piece.match(/[A-Za-z][A-Za-z'’.-]*/g) ?? [];
    if (words.length < 2) continue;
    const small = words.filter((w) => /^[a-z]/.test(w) && !/^(?:of|and|the|for|de|la|di|von|van|al|el|bin|ibn|at|in|&)$/.test(w)).length;
    // names and institutions: almost every word capitalised, no sentence verb
    if (small / words.length <= 0.15) out.push([m.index, m.index + piece.length]);
  }
  return out;
}

/**
 * Reference entries recognised by their shape, wherever they are (the "References" heading may be missing,
 * in a side column or read out of order): "6. Yang J, Liu Y, Yan P, et al. Title. Medicine. 2020;99(20):e20070."
 * An entry runs from its number (or its author list) to the next entry or the end of the paragraph.
 */
export function referenceEntries(text: string): [number, number][] {
  const out: [number, number][] = [];
  const AUTHORS = String.raw`(?:[A-Z][A-Za-z'’\-]+(?: [A-Z][A-Za-z'’\-]+)? [A-Z]{1,3}(?:,| et al\.|\.))`;
  const start = new RegExp(String.raw`(?:^|\n)[ \t]*(?:\[?\d{1,3}[.\]][ \t]+)?${AUTHORS}(?:[ \t\n]*${AUTHORS}){1,}`, 'g');
  const CITE = /\b(?:19|20)\d{2}\s*[;:]\s*\d*\s*(?:\(\s*[\dS-]+\s*\))?\s*:\s*[A-Za-z]{0,2}\d+|\bet al\.|\bdoi\b|\bpp?\.\s*\d/i;
  for (const m of text.matchAll(start)) {
    const from = (m.index ?? 0) + (m[0].startsWith('\n') ? 1 : 0);
    const rest = text.slice(from, from + 1500);
    // to the next entry or a blank line
    const next = /\n[ \t]*(?:\[?\d{1,3}[.\]][ \t]+[A-Z]|\n)/.exec(rest.slice(5));
    const end = next ? next.index + 5 : rest.length;
    if (CITE.test(rest.slice(0, end))) out.push([from, from + end]);
  }
  // a citation tail on its own (an entry split by the layout): "Medicine. 2020;99(20): e20070."
  for (const m of text.matchAll(/[^\n.]{0,80}\b(?:19|20)\d{2}\s*;\s*\d*\s*(?:\(\s*[\dS-]+\s*\))?\s*:\s*\n?\s*[A-Za-z]{0,2}\d+(?:\s*[-–]\s*\d+)?\.?/g))
    out.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  return out;
}

const NAME_LIKE = /^(?:[A-Z][a-z]*(?:[A-Z][a-z]*)*['’]?s?|[A-Z]{2,10}s?|(?:[A-Za-z]\.)+|[A-Za-z])$/;
/**
 * Unknown words that are almost always names, abbreviations or codes in academic papers:
 * capitalised words (author and place names), acronyms, initials, anything with a digit.
 * Misspelled ordinary words are lower-case and are still reported.
 */
export function nameLike(word: string): boolean {
  const w = word.replace(/[.,;:]+$/, (x) => (x.startsWith('.') ? '.' : ''));
  return /\d/.test(w) || NAME_LIKE.test(w) || /^doi$/i.test(w);
}

/** A British spelling whose American form is the suggestion (tumour → tumor, labelled → labeled, centre → center). */
function britishOf(word: string, suggestion?: string): boolean {
  if (!suggestion) return false;
  const w = word.toLowerCase(), s = suggestion.toLowerCase();
  const forms = [w.replace(/our/g, 'or'), w.replace(/ll(ed|ing|er|ers)$/, 'l$1'), w.replace(/tre(s|d)?$/, 'ter$1'),
    w.replace(/gement/, 'gment'), w.replace(/ae/g, 'e'), w.replace(/oe/g, 'e'), w.replace(/ogue$/, 'og'), w.replace(/ence$/, 'ense'),
    w.replace(/is(e|es|ed|ing|ation|ations)$/, 'iz$1').replace(/ys(e|es|ed|ing)$/, 'yz$1')];
  return forms.some((x) => x === s && x !== w);
}

/** British -ise/-yse and American -ize/-yze are both correct spellings (consistency rules handle the mix). */
function ukUsPair(a: string, b?: string): boolean {
  if (!b) return false;
  const x = a.toLowerCase(), y = b.toLowerCase();
  return x.length === y.length && [...x].every((c, i) => c === y[i] || (c === 's' && y[i] === 'z') || (c === 'z' && y[i] === 's'));
}

/** A capitalised word in the middle of a sentence is a name ("…College, North Canton"), not "There" at a start. */
/**
 * The authors and their affiliations on the first page: from the end of the article's title to the abstract.
 * Names ("Alaa aldin Etr") and addresses are never corrected.
 */
function frontMatter(doc: DocText): [number, number] | null {
  const { title } = articleHeader(doc);
  if (!title) return null;
  const head = doc.text.slice(0, 6000);
  const t = head.replace(/\s+/g, ' ').indexOf(title) >= 0 ? head.search(new RegExp(title.split(/\s+/).slice(-2).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'))) : -1;
  // the heading itself: "ABSTRACT", "Abstract:", "Summary" on its own line, not the word inside a sentence
  const abs = /(?:^|\n)[ \t]*(?:abstract|summary)[ \t]*(?::|\.|\n|$|\s(?=[A-Z]))/i.exec(head);
  if (t < 0 || !abs || abs.index <= t) return null;
  const from = t + title.split(/\s+/).slice(-2).join(' ').length;
  const between = head.slice(from, abs.index);
  // names and addresses, not prose: few full sentences in between
  if (abs.index - from > 2500 || (between.match(/[a-z]{3,}\. [A-Z]/g)?.length ?? 0) > 2) return null;
  return [from, abs.index];
}

/**
 * Citations placed both after the full stop ("cases.[5]") and before it ("disease [6].") in one document: the less
 * used placement is reported, so the document follows one style. Brackets read reversed from right-to-left pages
 * ("]5[") count too. The reference list itself is left out.
 */
export function citationPlacement(full: string): Raw[] {
  const refAt = full.search(/\n[ \t]*(?:references|bibliography)\b/i);
  const text = refAt > full.length * 0.3 ? full.slice(0, refAt) : full;
  const CITE = String.raw`(?:\[\s*\d{1,3}(?:\s*[,–-]\s*\d{1,3})*\s*\]|\]\s*\d{1,3}(?:\s*[,–-]\s*\d{1,3})*\s*\[)`;
  // "et al. [6]", "Fig. [3]": the full stop belongs to an abbreviation, not to the sentence
  const ABBR = /(?:^|[^A-Za-z])(?:al|etc|e\.g|i\.e|n\.s|vs|cf|Fig|Figs|fig|figs|No|Nos|Ref|Refs|ref|refs|Eq|Eqs|Suppl|ed|eds|Vol|vol|p|pp)$/;
  // a citation after the full stop at the very end of a paragraph is no sign of a style: a PDF saved from Word with
  // right-to-left paragraphs moves "risk [1, 2]." to "risk.[2 ,1]" there; only those inside paragraphs count
  const after = [...text.matchAll(new RegExp(String.raw`[A-Za-z)]\s?(\.)\s*${CITE}`, 'g'))]
    .filter((m) => !ABBR.test(text.slice(Math.max(0, (m.index ?? 0) - 12), (m.index ?? 0) + 1)))
    .filter((m) => !/^[ \t]*(\n|$)/.test(text.slice((m.index ?? 0) + m[0].length)));
  const before = [...text.matchAll(new RegExp(String.raw`[A-Za-z)]\s*${CITE}\s*(\.)`, 'g'))];
  const minority = after.length >= 3 && before.length >= 1 && after.length >= 2 * before.length ? { list: before, style: 'after' }
    : before.length >= 3 && after.length >= 1 && before.length >= 2 * after.length ? { list: after, style: 'before' } : null;
  if (!minority) return [];
  const first = (minority.style === 'after' ? after : before)[0];
  // brackets the PDF reversed ("]2 ,1[") are shown the right way round
  const tidy = (x: string) => x.replace(/\s+/g, ' ').trim().replace(/\]([\d,\s–-]+)\[/g, (_, n: string) => `[${n.trim()}]`);
  const example = tidy(text.slice(text.slice(0, first.index ?? 0).search(/\S*$/), (first.index ?? 0) + first[0].length));
  // the cited numbers and the spacing the rest of the document uses
  const citeOf = (x: string) => tidy((x.match(new RegExp(CITE)) ?? [''])[0]);
  const spaced = minority.style === 'after' ? /\.\s+[[\]]/.test(first[0]) : /[A-Za-z)]\s+[[\]]/.test(first[0]);
  return minority.list.map((m) => {
    const at = (m.index ?? 0) + 1; // just after the last letter of the word
    const end = (m.index ?? 0) + m[0].length;
    const cite = citeOf(m[0]);
    // 'after': the document writes "word.[4]"; 'before': "word [4]."
    const fix = minority.style === 'after' ? `.${spaced ? ' ' : ''}${cite}` : `${spaced ? ' ' : ''}${cite}.`;
    const from = text.slice(0, m.index ?? 0).search(/\S*$/);
    const word = text.slice(from, at);
    const shown = tidy(text.slice(from, end));
    return { start: at, end, problem: text.slice(at, end), suggestions: [fix], code: `rule.citation.${minority.style}`,
      params: { problem: shown, example, fix: word + fix }, source: 'consistency' as const, mqm: 'style/inconsistent' as const, level: 2 as const, severity: 'minor' as const };
  });
}


/** The character at `at` is the first of its printed line (the line of the previous letter is another). */
function startsPrintedLine(doc: DocText, at: number): boolean {
  let k = at - 1;
  while (k >= 0 && /\s/.test(doc.text[k])) k--;
  if (k < 0) return true;
  return doc.lines[2 * k] !== doc.lines[2 * at] || doc.lines[2 * k + 1] !== doc.lines[2 * at + 1];
}

function midSentence(text: string, at: number): boolean {
  const before = text.slice(Math.max(0, at - 4), at);
  return !/(^|[.!?:"“\n]\s*)$/.test(before) && at > 0;
}

/**
 * Punctuation the model adds after a word reads as "high -" or "AI ,": show it as the corrected text.
 * A hyphen joins the next word ("high stakes" → "high-stakes"); other marks attach with no space.
 */
function tidyGector(text: string, x: Raw) {
  if (x.code !== 'gector.appendPunct') return;
  const add = (x.params as Record<string, string>)?.add ?? '';
  if (add === '-') {
    const next = /^\s+([A-Za-z]+)/.exec(text.slice(x.end, x.end + 30));
    if (!next) return;
    x.end += next[0].length;
    x.problem = text.slice(x.start, x.end);
    x.suggestions = [`${text.slice(x.start, x.end - next[0].length)}-${next[1]}`];
  } else if (add) {
    x.suggestions = [`${x.problem}${add}`];
    // a comma after an opening phrase ("To date, …") is a matter of style: shown as a suggestion, not an error
    if (add === ',') x.severity = 'neutral';
  }
  x.params = { ...x.params, problem: x.problem, suggestion: x.suggestions[0] ?? '' };
}

const LATIN_EPITHET = /(ensis|ia|ii|ae|us|um|is|i|a|es|oides)$/;
const AUX = /^(was|were|is|are|be|been|has|have|had)$/i;
const FUNCTION = /^(at|in|on|of|for|to|and|or|with|by|from|is|are|was|were|be|as|than|that|which|the|a|an)$/i;

/** Small edit distance, to tell a slip (transmision) from a word the dictionary simply lacks (bushfires → backfires). */
function editDistance(a: string, b: string): number {
  a = a.toLowerCase(); b = b.toLowerCase();
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}

/**
 * Findings that, on edited published text, are false alarms: each line below comes from a reviewed case.
 */
function falseAlarm(text: string, f: Raw, engineKnows?: (w: string) => boolean): boolean {
  const before = text.slice(Math.max(0, f.start - 60), f.start);
  const after = text.slice(f.end, f.end + 30);
  const sug = f.suggestions[0];
  const prevWord = /([A-Za-z]+)\W*$/.exec(before)?.[1] ?? '';
  // "most of the sample was", "the majority of the group is": the verb agrees with the singular collective noun,
  // not with the plural after the verb ("was females")
  if (/^(was|is|has)$/i.test(f.problem) && /^(were|are|have)$/i.test(sug ?? '')
    && /\b(most|much|all|some|part|half|majority|rest|remainder|none)\s+of\s+(the|this|that|our|their|its)\s+(sample|group|cohort|population|study|team|staff|class|panel|series|population|total)\s*$/i.test(before)) return true;
  // what review of 20 published medical articles (PubMed Central) showed to be false alarms:
  // a figure panel or label letter read as a unit: "Figure 1B" → "byte"
  if (/^\s*bytes?$/i.test(sug ?? '')) return true;
  // "complex care needs must", "how baseline amyloid predicts", "time-resolved flow": a noun or a clause, not "needs to"
  if (f.code === 'harper.wordChoice' && sug && sug.toLowerCase() === `${f.problem.toLowerCase()} to`) return true;
  // "adherence to prescribed care", "contribute to improved outcomes": an adjective after the preposition "to"
  if (f.code === 'harper.wordChoice' && /^to [a-z]+ed$/i.test(f.problem) && sug && /^to [a-z]+$/i.test(sug) && /^\s+[a-z]/.test(after)) return true;
  // a prefixed medical term is not another word: deidentified (≠ unidentified), noninfected, nontolerable
  if (f.code === 'harper.wordChoice' && /^(non|de|un|in|dis|post|pre|anti|re)[a-z]{4,}$/i.test(f.problem) && sug && /^[a-z]+$/i.test(sug)
    && sug.slice(-5).toLowerCase() === f.problem.slice(-5).toLowerCase()) return true;
  // "treatment effect heterogeneity", "the side effect", "no effect": effect as a noun, not the verb affect
  if (/^effects?$/i.test(f.problem) && /^affects?$/i.test(sug ?? '') && !/\b(?:to|will|would|can|could|may|might|must|should|not|does|did|do|they|we|it|that|which|who)\s*$/i.test(before)) return true;
  // "the follow-up period extended for six months": the -ed word is the verb, no "was" is missing
  if (f.code === 'gector.missingWord' && sug && new RegExp(`^${f.problem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} (?:was|were|is|are)$`, 'i').test(sug)
    && /^\s+[a-z]+ed\s+(?:for|to|from|over|until|into|across|through|beyond|by|in|throughout)\b/.test(after)) return true;
  // "all of whom had": whom after a preposition is right
  if (/^whom$/i.test(f.problem) && /\b(?:of|to|with|for|by|from|among|about|whom)\s*$/i.test(before)) return true;
  // a capital A or B inside a sentence is a label, not an article: "part A", "Figure 1, A and B", "LSIDS-A", "protein 1A"
  if (f.code === 'harper.miscellaneous' && /^[AB]$/.test(f.problem) && midSentence(text, f.start)) return true;
  // the index i in a formula or a list: "node i", "Σ i =1", "i) the European Academy"
  if (f.code === 'harper.capitalization' && f.problem === 'i' && (/^\s*[)=,.;:]/.test(after) || /\b(?:node|provider|item|subject|participant|patient|study|group|class|unit|index|for|each|of)\s*$/i.test(before) || /[Σ∑=(]\s*$/.test(before))) return true;
  // the verb after an index letter is not "I am": "node i is part of", "item j is"
  if (/^(?:is|was|has)$/i.test(f.problem) && /\b[ijkn]\s+$/.test(before) && !/(?:^|[.!?]\s+)[ijkn]\s+$/.test(before)) return true;
  // a one-letter prefix with a hyphen: p-Chk1, p-value, t-test, z-score
  if (f.code === 'harper.capitalization' && /^[a-z]$/.test(f.problem) && /^-[A-Za-z0-9]/.test(after)) return true;
  // a space before a full stop that is followed by a citation at the end of a paragraph: "intervention .[2]" is how a
  // PDF saved from Word with right-to-left paragraphs shows "intervention [2]." — not in the author's text
  if (f.code === 'harper.formatting' && /^\s+$/.test(f.problem) && (/^\.\s*(?:\[[\d,\s–-]+\]|\][\d,\s–-]+\[)[ \t]*(\n|$)/.test(after) || /^\.[ \t]{3,}(\n|$)/.test(after))) return true; // (the citation may be blanked out here)
  // AMA style writes "ie," and "eg," without full stops
  if (f.code === 'harper.formatting' && /^(?:ie|eg),?$/i.test(f.problem)) return true;
  // a hyphen in a code or a number range when the document writes its ranges with hyphens (house style):
  // NCT 2014-004223-46, P/N 3910-00, "CSMS 0-6"; an en dash is suggested only where the document uses both
  if (f.code === 'harper.formatting' && f.problem === '-' && /\d$/.test(before) && /^\d/.test(after)) {
    const hy = (text.match(/\d-\d/g) ?? []).length, en = (text.match(/\d–\d/g) ?? []).length;
    if (hy >= 3 * en || /\d{3,}$/.test(before) || /^\d{3,}/.test(after)) return true;
  }
  // a comma inside a technical label: "PD ave,q1", "max,std", "Figure 3a,b"
  if (f.code === 'harper.punctuation' && f.problem === ',' && /(?:^|\s)[A-Za-z0-9]{1,4}$/.test(before) && /^[A-Za-z0-9]{1,4}(?:\s|[),.;]|$)/.test(after)) return true;
  // "In addition to PET imaging": a preposition, not an opening phrase that takes a comma
  if (f.code === 'harper.punctuation' && /^in addition$/i.test(f.problem) && /^\s+to\b/i.test(after)) return true;
  // a word in quotation marks is a label and keeps its capital: the "Significant" results, the "Deafness" case
  if (f.code === 'consistency.capitalisation' && /["“”']\s*$/.test(before)) return true;
  // inpatients / outpatients are patients of a kind, not a misspelling of "patients"
  if (f.source === 'gector' && /^(?:in|out)patients?$/i.test(f.problem)) return true;
  // spelling: a suggestion far from the word means the dictionary lacks a real word (bushfires → backfires,
  // icefloe → inflow); a possessive of another word is never the fix (dinos → din's, floresiensis → florescence's)
  if (f.mqm === 'linguistic/spelling' && f.source === 'harper' && sug) {
    if (/['’]s$/.test(sug) && !/['’]/.test(f.problem)) return true;
    if (/^[A-Za-z]+$/.test(f.problem) && /^[A-Za-z]+$/.test(sug) && editDistance(f.problem, sug) >= 3) return true;
  }
  // "an" before an acronym read letter by letter is right: an MIS, an HIV, an RCT, an FDA (and "a" before a USB, a UK…)
  if (f.code === 'harper.miscellaneous' && /^an?$/i.test(f.problem) && /^\s*[A-Z]{2,}\b/.test(after)) {
    const letter = after.trim()[0];
    const vowelSound = 'AEFHILMNORSX'.includes(letter);
    if (vowelSound === /^an$/i.test(f.problem)) return true;
  }
  // a panel letter in a figure caption is not an article: "(Right groin) A Exposed muscle", "B Iliopubic tract"
  if (f.code === 'harper.miscellaneous' && /^[AB]$/.test(f.problem) && /^\s+[A-Z][a-z]/.test(after) && /[).:]\s*$/.test(before)) return true;
  // a correct word is never split in two: surgeon → "surge on", roadmap → "road map"
  if (sug && /\s/.test(sug) && /^[A-Za-z]+$/.test(f.problem) && sug.replace(/\s+/g, '').toLowerCase() === f.problem.toLowerCase()) return true;
  // a numbered list item may start in lower case: "1. above the pubic bone; 2. medial to …"
  if (f.code === 'harper.capitalization' && /(?:^|\s)\d{1,2}[.)]\s*$/.test(before)) return true;
  // a heading or a short label line has no full stop: "Rule 7: Search for lipoma of the cord"
  if (f.code === 'gector.appendPunct') {
    const lineStart = before.lastIndexOf('\n') + 1;
    const line = (before.slice(lineStart) + f.problem).trim();
    if (/^\s*\n/.test(after) && (line.split(/\s+/).length <= 10 || /^(?:Rule|Step|Table|Fig\.?|Figure|Section|Chapter|Comment|Box)\s*\d*\s*[:.]/i.test(line))) return true;
  }
  // "equivalent to obliterated umbilical artery": after these words "to" is a preposition, the -ed word an adjective
  if (/^to \w+ed$/i.test(f.problem) && /\b(?:equivalent|similar|identical|due|related|compared|according|prior|close|adjacent|attached|referred|exposed|subjected|parallel|lateral|medial|superior|inferior|proximal|distal|anterior|posterior|opposite|next|leading|applied|limited|restricted|confined|secondary|lead)\s*$/i.test(before)) return true;
  // the end of a bracket before a new sentence is a layout join (captions, labels), not a missing full stop
  if (f.code === 'gector.appendPunct' && /\)$/.test(f.problem)) return true;
  // the species part of a Latin name after its genus (Homo floresiensis, Pan troglodytes troglodytes)
  const first = f.problem.split(/\s+/)[0];
  // (a capitalised dictionary word opening the sentence is not a genus: "Whereas prevvious work")
  const prevAt = f.start - before.length + before.lastIndexOf(prevWord);
  if (/^[a-z]{5,}$/.test(first) && /^[A-Z][a-z]{2,}$/.test(prevWord) && LATIN_EPITHET.test(first)
    && (midSentence(text, prevAt) || !engineKnows?.(prevWord.toLowerCase()))
    && ((f.mqm === 'linguistic/spelling' && !engineKnows?.(first)) || f.code === 'harper.repetition')) return true;
  // repetition on purpose ("really, really", "again and again" is not this): only words that repeat for emphasis
  if (f.code === 'harper.repetition' && /^(really|very|so|much|far|again|more|many),?\s+\1$/i.test(f.problem)) return true;
  // typography choices, not errors: ... for …, straight quotes
  if (f.code === 'harper.formatting' && (f.problem === '...' || /^["“”]$/.test(f.problem))) return true;
  // a lower-case word after an ellipsis continues the sentence
  if ((f.code === 'rule.sentenceCapital' || f.code === 'harper.capitalization') && /(\.\.\.|…)\s*["“]?\s*$/.test(before)) return true;
  // "It's long been" is "it has": not the possessive
  if (f.code === 'harper.agreement' && /^it['’]s$/i.test(f.problem) && /^\s+(long\s+)?been\b|^\s+(already|just|always|never|not)\s+\w+(ed|en)\b/i.test(after)) return true;
  // "a fungus that…": dropping the article is not a fix
  if (f.code === 'harper.agreement' && /^an?\s+[a-z]+$/i.test(f.problem) && sug && !/^an?\s/i.test(sug)) return true;
  // the subjunctive: "if he were younger"
  if (f.source === 'gector' && /^were$/i.test(f.problem) && sug === 'was' && /\b(if|as if|as though|wish|whether)\s+(he|she|it|i|the \w+)\s*$/i.test(before)) return true;
  // deleting a helping verb ("also, surprisingly, was found") almost always breaks the sentence
  if (f.code === 'gector.delete' && AUX.test(f.problem)) return true;
  // "from X to Y": to, not too
  if (f.code === 'harper.wordChoice' && /^to$/i.test(f.problem) && /\bfrom\b[^.;]{0,40}$/i.test(before)) return true;
  // a capitalised word turned into an acronym (Dea → DEA): a name, not a slip
  if (f.code === 'harper.capitalization' && /^[A-Z][a-z]+$/.test(f.problem) && sug === f.problem.toUpperCase()) return true;
  // a grammar note with nothing to change to
  if (f.code === 'harper.grammar' && !sug) return true;
  void FUNCTION;
  return false;
}

const COMMON_VERB = /^(come|comes|use|go|make|take|give|show|help|need|provide|allow|have|do|see|get|work|play|appear|seem|remain|become|live|die|grow|know|think|say|find|tell|ask|feel|try|leave|call|keep|let|begin|run|move|hold|bring|happen|write|sit|stand|lose|pay|meet|include|continue|set|learn|change|lead|understand|watch|follow|stop|create|speak|read|spend|open|walk|win|offer|remember|love|consider|buy|wait|serve|send|expect|build|stay|fall|cut|reach|kill|raise|pass|sell|decide|return|explain|hope|develop|carry|break|receive|agree|support|hit|produce|eat|cover|catch|draw|choose|cause|point|treat|report|describe|face|prefer|perform|apply|rely|depend|tend|are|were|can|could|will|would|should|may|might|must)$/;
const PRONOUN = /^(it|its|it's|they|them|their|theirs|he|him|his|she|her|hers|this|that|these|those|we|us|our|which|who|whom|whose)$/i;
const PREPOSITION = /^(in|on|at|of|for|to|with|by|from|into|onto|about|over|under|between|among|through|during|within|without|towards?|upon)$/i;

/**
 * Grammar patterns LanguageTool's rules catch that the device missed on real papers, written here so they work
 * offline: a modal verb with the wrong form ("can analyzed" → analyze, "can analyzes" → analyze) and a plural
 * noun with "that/which/who" and a singular verb ("systems that augments" → augment). The dictionary decides
 * the base form, so only real verbs are changed.
 */
export function patternRules(text: string, lexicon?: (w: string) => boolean): Raw[] {
  if (!lexicon) return [];
  const out: Raw[] = [];
  const known = (w: string) => w.length >= 3 && lexicon(w);
  const raw = (s: number, problem: string, fix: string): Raw => ({
    start: s, end: s + problem.length, problem, suggestions: [fix], code: 'gector.verbForm',
    params: { problem, suggestion: fix }, source: 'rule', mqm: 'linguistic/word-form', level: 2, severity: 'major',
  });
  const base = (w: string): string | null => {
    const tries = /ied$/.test(w) ? [w.slice(0, -3) + 'y'] : /ies$/.test(w) ? [w.slice(0, -3) + 'y']
      : /ed$/.test(w) ? [w.slice(0, -1), w.slice(0, -2), w.slice(0, -3)] : /(sh|ch|ss|x|z|o)es$/.test(w) ? [w.slice(0, -2)] : /s$/.test(w) ? [w.slice(0, -1)] : [];
    return tries.find((t) => t.length >= 4 && known(t) && !/(ed|s)$/.test(t) && !FUNCTION.test(t)) ?? null;
  };
  // can analyzed / will improves
  for (const m of text.matchAll(/\b(can|could|will|would|shall|should|may|might|must|cannot|to)\s+(not\s+)?([a-z]{4,})\b/g)) {
    const w = m[3];
    if (m[1] === 'to') continue;
    if (!/(ed|s)$/.test(w) || /(ss|us|is|ous)$/.test(w) || /^(always|perhaps|sometimes|also|thus|nevertheless|seems?|less|unless|nonetheless|has|was|does|is)$/.test(w)) continue;
    // "can be used", "will have increased": the next word belongs to a different verb
    const b = base(w);
    if (!b) continue;
    const s = (m.index ?? 0) + m[0].length - w.length;
    out.push(raw(s, w, b));
  }
  // Historians has / the participants was: a plural person or thing noun as the subject of a singular verb.
  // Only endings that are almost never surnames (-ians, -ists, -ents, -ants, -ors, -ees, -ives; not -ers: Rogers, Myers)
  const PLURAL_FIX: Record<string, string> = { has: 'have', is: 'are', was: 'were', does: 'do' };
  // the subject opens the sentence or clause, or follows a determiner, a number or an abbreviation:
  // "Historians has", "Previous studies has", "only 23 participants has", "HS patients has", "stated, participants was"
  for (const m of text.matchAll(/(?:^|[.!?]\s+(?:[A-Z][a-z]+\s+)?|,\s+|\b\d+\s+|\b[A-Z]{2,5}\s+|\b(?:[Tt]he|[Tt]hese|[Tt]hose|[Mm]any|[Mm]ost|[Aa]ll|[Ss]ome|[Oo]ur|[Tt]heir|[Bb]oth|[Ss]everal|[Oo]ther|[Ss]uch)\s+)([A-Za-z]+(?:ians|ists|ents|ants|ors|ees|ives|dies|gies|pies|ties))\s+(has|is|was|does)\b/gm)) {
    const noun = m[1], lower = noun.toLowerCase();
    const singular = /ies$/.test(lower) ? lower.slice(0, -3) + 'y' : lower.slice(0, -1);
    if (!known(lower) || !known(singular) || /^(species|series)$/.test(lower)) continue;
    // "the relationship with our parents is", "between friends and their parents is": the noun ends a prepositional
    // phrase (a preposition among the few words before it, in the same clause), the subject is earlier
    const lead = text.slice(Math.max(0, (m.index ?? 0) - 60), (m.index ?? 0) + m[0].indexOf(noun)).split(/[,.;:!?]/).pop() ?? '';
    if (lead.trim().split(/\s+/).slice(-4).some((w) => /^(?:of|with|for|to|in|on|from|by|about|among|between|than|like|without|under|over|after|before|during|against|toward|towards|including|amongst)$/i.test(w))) continue;
    // a capitalised word that also stands capitalised inside a sentence is a name (Wants, Lyons)
    if (/^[A-Z]/.test(noun) && new RegExp(`[a-z,;]\\s+${noun}\\b`).test(text)) continue;
    const verb = m[2], s = (m.index ?? 0) + m[0].length - verb.length;
    out.push({ start: s, end: s + verb.length, problem: verb, suggestions: [PLURAL_FIX[verb]], code: 'harper.agreement',
      params: { problem: verb, suggestion: PLURAL_FIX[verb] }, source: 'rule', mqm: 'linguistic/agreement', level: 2, severity: 'major' });
  }
  // "contributes to it's underdiagnosis": after a preposition only the possessive its can stand
  for (const m of text.matchAll(/\b(?:to|of|for|with|on|about|by|from|into|regarding|despite)\s+(it['’]s)\s+(?!been\b|not\b|also\b|just\b)[a-z]/gi)) {
    const s0 = (m.index ?? 0) + m[0].lastIndexOf(m[1]);
    out.push({ start: s0, end: s0 + m[1].length, problem: m[1], suggestions: ['its'], code: 'harper.miscellaneous',
      params: { problem: m[1], suggestion: 'its' }, source: 'rule', mqm: 'linguistic/spelling', level: 1, severity: 'major' });
  }
  // "regardless of there BMI", "after there robotic revision": after a preposition, there before a noun is their
  for (const m of text.matchAll(/\b(?:of|after|before|for|with|about|on|from|by|despite|during|regarding)\s+(there)\s+([a-z]+|\d+)/gi)) {
    if (/^(is|are|was|were|be|being|been|will|would|may|might|can|could|should|must|has|have|had|seems?|appears?|exists?|remains?|and|or|in|at|to|for|as|is)$/i.test(m[2])) continue;
    const s0 = (m.index ?? 0) + m[0].indexOf(m[1], m[0].length - m[1].length - m[2].length - 2);
    out.push({ start: s0, end: s0 + 5, problem: m[1], suggestions: [m[1][0] === 'T' ? 'Their' : 'their'], code: 'harper.miscellaneous',
      params: { problem: m[1], suggestion: 'their' }, source: 'rule', mqm: 'linguistic/spelling', level: 1, severity: 'major' });
  }
  // "two group,", "two third (n = 818)", "many dimension involved": a number before a singular noun
  // (not "both … and …", "multiple regression", "multiple imputation": a pair or a fixed term)
  for (const m of text.matchAll(/\b(two|three|four|five|six|seven|eight|nine|ten|several|many|few|various)\s+([a-z]{4,})(?=\s*[,.;:)(]|\s+(?:of|in|with|were|that|which|who|from|at|per|for|involved|included|studied|compared)\b)/gi)) {
    const n = m[2];
    if (/s$/.test(n) || /^(research|data|evidence|information|staff|personnel|equipment|software|feedback|advice|knowledge|people|children|women|criteria|sheep|fish|hundred|thousand|million|billion|dozen|percent|times|other|others|more|less|such|each|which|those|these|them|then|than|when|where|were|year|years)$/i.test(n)) continue;
    const plural = /(s|x|z|ch|sh)$/.test(n) ? n + 'es' : /[^aeiou]y$/.test(n) ? n.slice(0, -1) + 'ies' : n + 's';
    if (!known(n) || !known(plural) || /(ing|ed|ly|ive|ous|al|ful|less|able|ible|ic|ent|ant)$/.test(n)) continue;
    const s0 = (m.index ?? 0) + m[0].length - n.length;
    out.push({ start: s0, end: s0 + n.length, problem: n, suggestions: [plural], code: 'gector.number',
      params: { problem: n, suggestion: plural }, source: 'rule', mqm: 'linguistic/word-form', level: 2, severity: 'major' });
  }
  // systems that augments / models which performs
  for (const m of text.matchAll(/\b([a-z]{3,}[^s\W'])s\s+(that|which|who)\s+([a-z]{3,}[^s\W]s)\s+([a-z]+)/g)) {
    const noun = m[1] + 's', verb = m[3];
    // "cells come from", "charts that cardiologists use": the s-word is the subject of the next verb
    if (COMMON_VERB.test(m[4])) continue;
    if (!known(m[1]) || /^(is|has|was|does|means|news|series|species|this|thus|its|plus|focus|always|perhaps|sometimes|also)$/.test(verb)) continue;
    const b = base(verb);
    if (!b || !known(b)) continue;
    // the verb's place: after the noun and "that/which/who" (the match also holds the word after it)
    const s = (m.index ?? 0) + m[0].indexOf(verb, noun.length + m[2].length + 1);
    out.push(raw(s, verb, b));
  }
  return out;
}

/** "A ALT" → "AN": the suggestion keeps the word's own case (An), not all capitals. */
function fixCase(f: Raw) {
  const sug = f.suggestions[0];
  if (sug && /^an?$/i.test(f.problem) && /^an?$/i.test(sug) && f.problem[0] === 'A' && sug === sug.toUpperCase() && sug.length > 1) {
    f.suggestions = ['An']; f.params = { ...f.params, suggestion: 'An' };
  }
}

/** Model edits that are usually wrong in academic prose. */
function gectorDoubtful(text: string, x: Raw): boolean {
  const before = text.slice(Math.max(0, x.start - 160), x.start);
  const sug = x.suggestions[0] ?? '';
  if (x.code === 'gector.verbForm' || x.code === 'gector.number') {
    // a list item, not a verb: "reduce complications, hospital stay, and optimize…"
    if (x.code === 'gector.verbForm' && /^\s*,/.test(text.slice(x.end, x.end + 3))) return true;
    // a verb made singular to agree with the nearest noun, when a plural subject stands before a preposition
    // ("Applications of AI in surgery require", "adjustments of motion, force, and vision allow")
    // a noun after a quantifier or before its verb ("several clause are") is a real number error: keep it
    const nounLike = /\b(several|many|few|various|multiple|these|those|both|two|three|four|five|all|the|a|an)\s*$/i.test(before)
      || /^\s+(are|is|were|was|have|has)\b/i.test(text.slice(x.end, x.end + 8));
    if (!nounLike && (sug === `${x.problem}s` || sug === `${x.problem}es`)) {
      const clause = before.split(/[.;:!?]/).pop() ?? '';
      if (/\b[a-z]{3,}[^s\W]s\b.*\b(of|in|for|with|on|from|by|across|between)\b/i.test(clause)) return true;
      if (/\w+,\s+\w+,?\s+and\s+\w+\s*$/.test(clause)) return true; // "motion, force, and vision allow"
    }
  }
  // one pronoun for another (its → their, it → them): wrong in every reviewed case, the model cannot see
  // what the pronoun refers to
  if (x.code === 'gector.replace' && PRONOUN.test(x.problem) && PRONOUN.test(sug)) return true;
  // "from X to being", "beyond X to being": being is right after "to" there
  if (x.code === 'gector.replace' && /^being$/i.test(x.problem) && /\bto\s*$/.test(before)) return true;
  return false;
}

const isCapitalStart = (f: Raw) => (f.code === 'rule.sentenceCapital' || f.code === 'harper.capitalization')
  && /^[a-z]/.test(f.problem) && (f.suggestions[0] ?? '').toLowerCase() === f.problem.toLowerCase();

/**
 * The word starts a printed line and the text before it comes from another place on the page (a side box,
 * another column, far above or below): a reading-order artefact. A normal line wrap ends to the right of
 * where the next line starts, just above it.
 */
/** Side boxes and running titles read in between the text: a lower-case word after them is a layout join,
 * not a sentence written without a capital. */
function frontMatterLineStart(doc: DocText, at: number): boolean {
  const b = doc.boxes[at];
  if (!b) return false;
  let k = at - 1;
  while (k > 0 && /\s/.test(doc.text[k])) k--;
  const a = doc.boxes[k];
  if (!a) return false;
  // after a word or a comma on the line before, this is not a sentence start at all: the break is a layout join
  // (a stop may sit inside closing quotes or brackets: ...end." or ...end.)
  if ((a.page !== b.page || a.line !== b.line) && !/[.!?:]["”’')\]]*$/.test(doc.text.slice(Math.max(0, k - 3), k + 1))) return true;
  // a wide gap on the same printed line: the two words are in different boxes or columns
  if (a.page === b.page && a.line === b.line && b.x0 - a.x1 > 3 * Math.max(1, b.y1 - b.y0)) return true;
  // the "sentence" before is a running title or journal name, printed more than once
  const prev = (doc.text.slice(Math.max(0, k - 120), k).split(/[.!?]\s/).pop() ?? '').trim();
  if (prev.split(/\s+/).length < 3) return false;
  // a running title repeats on page after page (not just twice in the text)
  const pages = new Set<number>();
  for (let i = doc.text.indexOf(prev); i >= 0 && pages.size < 3; i = doc.text.indexOf(prev, i + 1)) pages.add(doc.lines[2 * i]);
  return pages.size >= 3;
}

function startsLineAfterStop(doc: DocText, at: number): boolean {
  let k = at - 1;
  while (k > 0 && /\s/.test(doc.text[k])) k--;
  const a = doc.boxes[k], b = doc.boxes[at];
  if (!a || !b) return false;
  if (a.page !== b.page) return false;
  if (a.line === b.line) return false;
  const h = Math.max(1, b.y1 - b.y0);
  return a.y0 > b.y0 + 1 || b.y0 - a.y1 > 2.5 * h || a.x1 < b.x0 + h;
}

interface PrintedLine { line: number; x0: number; x1: number; y0: number }
const pageLines = new WeakMap<DocText, Map<number, PrintedLine[]>>();
/** Every printed line of every page, with where it sits (built once per document). */
function linesOf(doc: DocText): Map<number, PrintedLine[]> {
  let m = pageLines.get(doc);
  if (m) return m;
  m = new Map();
  const seen = new Map<string, PrintedLine>();
  for (const b of doc.boxes) {
    if (!b) continue;
    const key = `${b.page}:${b.line}`;
    const l = seen.get(key);
    if (!l) {
      const nl = { line: b.line, x0: b.x0, x1: b.x1, y0: b.y0 };
      seen.set(key, nl);
      if (!m.has(b.page)) m.set(b.page, []);
      m.get(b.page)!.push(nl);
    } else { l.x0 = Math.min(l.x0, b.x0); l.x1 = Math.max(l.x1, b.x1); l.y0 = Math.min(l.y0, b.y0); }
  }
  pageLines.set(doc, m);
  return m;
}

/** The line number a reader would count: from the top of the column the line is in; and which column. */
function printedLine(doc: DocText, page: number, line: number): { line: number; column?: number } {
  const all = linesOf(doc).get(page) ?? [];
  const me = all.find((l) => l.line === line);
  if (!me) return { line };
  const overlap = (a: PrintedLine, b: PrintedLine) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 2;
  const sameColumn = all.filter((l) => overlap(l, me));
  // two columns: some line on the page sits wholly beside this one
  const beside = all.filter((l) => !overlap(l, me) && Math.abs(l.y0 - me.y0) < 400);
  let column: number | undefined;
  if (beside.length >= 3) column = beside.some((l) => l.x1 <= me.x0) ? 2 : 1;
  const rows = new Set(sameColumn.filter((l) => l.y0 < me.y0 - 1).map((l) => Math.round(l.y0)));
  return { line: rows.size + 1, column };
}

/**
 * Proper names in this document: words always written with a capital (never in lower case anywhere in it) that
 * no dictionary knows as an ordinary word, or that stand capitalised mid-sentence more than once.
 */
export function properNames(text: string, lexicon?: (w: string) => boolean, live = false): Set<string> {
  const lower = new Set<string>(), capMid = new Map<string, number>(), caps = new Set<string>();
  for (const m of text.matchAll(/[A-Za-z][A-Za-z'’]*[A-Za-z]/g)) {
    const w = m[0];
    if (w[0] === w[0].toLowerCase()) { lower.add(w.toLowerCase()); continue; }
    if (w === w.toUpperCase()) continue; // acronyms have their own handling
    caps.add(w);
    if (midSentence(text, m.index!)) capMid.set(w, (capMid.get(w) ?? 0) + 1);
  }
  const names = new Set<string>();
  // a name after its label or title: "Patient Name: Abdulkader Hamwi", "Dr. Rawan Kurdi", "Mr Smith"
  for (const m of text.matchAll(/\b(?:(?:patient|full|first|last|family|doctor|physician|referring|consultant|author|student|employee)?\s*name|patient|doctor|physician|surgeon|consultant|referred by|requested by|reported by|reviewed by|dr|mr|mrs|ms|miss|prof|professor|sheikh|eng)\b\.?\s*:?\s*((?:[A-Z][A-Za-z'’-]+\s*){1,4})/gi)) {
    for (const w of m[1].split(/\s+/)) if (/^[A-Z][A-Za-z'’-]+$/.test(w) && !/^(Age|Sex|Date|Gender|Test|Result|Unit|Dr|Mr|Mrs|Ms|Prof|The|And|Of|Name|Patient|ID|No)$/.test(w)) names.add(w);
  }
  for (const w of caps) {
    if (lower.has(w.toLowerCase())) continue;
    // an ordinary word in a title ("Across Centres") is not a name: a dictionary word needs to stand
    // capitalised mid-sentence more than once; a word no dictionary knows needs no more
    const known = lexicon ? lexicon(w.toLowerCase()) : true;
    // typed text: an unknown word with a capital only at the start of a sentence ("Hellok how are you") is a typo
    if ((!known && (!live || (capMid.get(w) ?? 0) >= 1)) || (capMid.get(w) ?? 0) >= 2) names.add(w);
  }
  return names;
}

/** True when a finding would change the letters of a name (a change of case only is still checked). */
export function touchesName(f: { problem: string; suggestions: string[] }, names: Set<string>): boolean {
  const sug = f.suggestions[0] ?? '';
  for (const m of f.problem.matchAll(/[A-Za-z][A-Za-z'’]*[A-Za-z]/g)) {
    if (!names.has(m[0])) continue;
    // the name kept exactly as written in the suggestion: the edit is about something else
    if (new RegExp(`(^|[^A-Za-z])${m[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z]|$)`).test(sug)) continue;
    return true;
  }
  return false;
}

export function locate(doc: DocText, start: number, end: number): Location {
  const i = Math.min(Math.max(0, start), doc.text.length - 1);
  const page = doc.lines[2 * i], line = doc.lines[2 * i + 1];
  const byLine = new Map<string, Location['rects'][number]>();
  for (let k = start; k < Math.max(end, start + 1) && k < doc.boxes.length; k++) {
    const b = doc.boxes[k];
    if (!b) continue;
    const key = `${b.page}:${b.line}`;
    const r = byLine.get(key);
    if (!r) byLine.set(key, { page: b.page, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 });
    else { r.x0 = Math.min(r.x0, b.x0); r.y0 = Math.min(r.y0, b.y0); r.x1 = Math.max(r.x1, b.x1); r.y1 = Math.max(r.y1, b.y1); }
  }
  // a finding on a space (e.g. "space before comma") has no box: use the neighbour
  if (!byLine.size) {
    for (const k of [start - 1, end]) {
      const b = doc.boxes[k];
      if (b) { byLine.set('n', { page: b.page, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }); break; }
    }
  }
  const [ss, se] = sentenceBounds(doc.text, start);
  const printed = printedLine(doc, page, line);
  return {
    page, line: printed.line, column: printed.column, rects: [...byLine.values()],
    sentence: doc.text.slice(ss, se).replace(/\s+/g, ' '),
    sentenceStart: doc.text.slice(ss, start).replace(/\s+/g, ' ').length,
  };
}

/** GP_KEEP: try another model threshold in development runs. */
function devKeep(): number | undefined {
  const v = typeof process !== 'undefined' ? process.env?.GP_KEEP : undefined;
  return v ? Number(v) : undefined;
}

/** GP_TRACE="words": shows, after each filter, whether a finding at those words is still there (development). */
function trace(where: string, all: Raw[], text: string) {
  const want = typeof process !== 'undefined' ? process.env?.GP_TRACE : undefined;
  if (!want) return;
  const at = text.indexOf(want);
  const hit = all.filter((f) => at >= 0 && f.start < at + want.length + 2 && f.end > at - 2).map((f) => `${f.code}[${f.problem}]`);
  console.error(where, hit);
}

/**
 * References, links, DOIs… blanked out (same length, so positions stay the same): the text every engine checks,
 * on the device and on the server.
 */
export function masked(doc: DocText): { zones: [number, number][]; text: string } {
  const fm = frontMatter(doc);
  const zones = [...skipZones(doc.text), ...(fm ? [fm] : [])].map(([a, b]) => {
    while (a > 0 && /\w/.test(doc.text[a - 1])) a--;
    while (b < doc.text.length && /\w/.test(doc.text[b])) b++;
    return [a, b] as [number, number];
  });
  // superscript citation numbers: "in men.1 A femoral hernia", "laparoscopic13" are read as "men. A", "laparoscopic"
  zones.push(...(doc.sups ?? []).map(([a, b]) => [a, b] as [number, number]));
  const chars = doc.text.split('');
  for (const [a, b] of zones) for (let k = a; k < b; k++) if (!/\s/.test(chars[k])) chars[k] = ' ';
  return { zones, text: chars.join('') };
}

/** A spelling finding that is not a slip: a variety's spelling, a name, a hyphenated prefix, a known word… */
/** WHO International Nonproprietary Names: common stems of drug names (INN stem book) */
const INN_STEM = /(?:mab|cept|tinib|nib|ciclib|lisib|parib|sertib|degib|zomib|vastatin|pril|sartan|olol|dipine|conazole|azole|mycin|micin|cillin|floxacin|cycline|previr|buvir|asvir|vir|glutide|tide|gliptin|gliflozin|parin|xaban|gatran|platin|taxel|rubicin|tecan|dronate|lukast|setron|tidine|prazole|oxetine|triptan|semide|thiazide|caine|curium|barbital|azepam|zolam|trexate|citabine|fovir)$/i;

function spellingDoubtful(doc: DocText, text: string, f: Raw, freq: Map<string, number>, lexicon?: (w: string) => boolean, live = false): boolean {
  if (f.mqm !== 'linguistic/spelling') return false;
  return isDialectVariant(f.problem) || (nameLike(f.problem) && !(live && /^[A-Z][a-z]+$/.test(f.problem) && !midSentence(text, f.start))) || ukUsPair(f.problem, f.suggestions[0])
    // a correct word with 's ("telehealth's"): the checker only suggests the bare word
    || f.suggestions[0]?.toLowerCase() === f.problem.toLowerCase().replace(/['’]s$/, '')
    // both spellings are in use: pre-processing / preprocessing
    || f.suggestions[0]?.toLowerCase() === f.problem.toLowerCase().replace(/-/g, '')
    // British spelling: a consistency matter, reported by the consistency rules
    || britishOf(f.problem, f.suggestions[0])
    // a prefix written with a hyphen (socio-economic, intra-individual) or a broken fragment (ng, al)
    || text[f.end] === '-' || /^[a-z]{1,2}$/.test(f.problem)
    // a unit after a number: 130/85 mmHg, 3.5 kU/L, 50,000/mmc
    || (f.problem.length <= 5 && /(?:\d\s?|\/)$/.test(text.slice(Math.max(0, f.start - 2), f.start)))
    // gene, cell and product names with capitals inside: mMDSCs, gMDSC, cBAF, iTero, eGFR, siRNA
    || /^[a-z]{1,3}[A-Z]/.test(f.problem)
    // a drug name built on a WHO INN stem: atezolizumab, osimertinib, ceralasertib, olaparib
    || (!f.suggestions[0] || editDistance(f.problem.toLowerCase(), f.suggestions[0].toLowerCase()) >= 3) && INN_STEM.test(f.problem)
    // a name with letters of another language: Hørsholm, Müller, Gómez
    || /[À-ÖØ-öø-ÿĀ-ž]/.test(f.problem)
    // the document's own vocabulary (three times or more) and the dictionaries
    || (freq.get(f.problem.toLowerCase()) ?? 0) >= 3 || !!lexicon?.(f.problem);
}

function vocabulary(text: string): Map<string, number> {
  const freq = new Map<string, number>();
  for (const m of text.matchAll(/[A-Za-z][A-Za-z'’-]*[A-Za-z]/g)) { const w = m[0].toLowerCase(); freq.set(w, (freq.get(w) ?? 0) + 1); }
  return freq;
}

const SHORT_WORDS = new Set(['a', 'an', 'as', 'at', 'be', 'by', 'do', 'go', 'he', 'if', 'in', 'is', 'it', 'me', 'my', 'no', 'of',
  'on', 'or', 'so', 'to', 'up', 'us', 'we', 'i', 'am', 'ok']);
/** A word broken by letter spacing in a display heading: a lone letter or two glued to it ("D iagnostic", "Recover y"). */
function spacedHeading(text: string, start: number, end: number): boolean {
  const before = /(?:^|\s)([A-Za-z]{1,2}) $/.exec(text.slice(Math.max(0, start - 4), start));
  const after = /^ ([A-Za-z]{1,2})(?:\s|$)/.exec(text.slice(end, end + 4));
  // two capitals are an abbreviation, a whole word: "HS paitents", "CT scans"
  const frag = (m: RegExpExecArray | null) => !!m && !SHORT_WORDS.has(m[1].toLowerCase()) && !/^[A-Z]{2}$/.test(m[1])
    && (m.index > 0 || start - 4 <= 0 || /\s/.test(text[start - 4] ?? ' ') || m[0].length === 4);
  return frag(before) || (!!after && !SHORT_WORDS.has(after[1].toLowerCase()));
}

/** The last filters every finding passes, from any engine (device or server). */
function finalFilter(doc: DocText, text: string, zones: [number, number][], all: Raw[], opt: CheckOptions, lexicon?: (w: string) => boolean): Raw[] {
  // the citation note covers the citation itself ("disease [6]."), which the masked zones blank out
  all = all.filter((f) => opt.levels.includes(f.level) && (f.code.startsWith('rule.citation.') || !zones.some(([a, b]) => f.start < b && a < f.end))
    // a lower-case word at the start of a printed line after a full stop at the end of the line above is usually
    // a layout artefact (side boxes, columns), not a sentence that starts with a small letter
    && !(isCapitalStart(f) && (startsLineAfterStop(doc, f.start) || frontMatterLineStart(doc, f.start)))
    // a word joined across a line break that the checker wants to split again where the hyphen was
    // ("anatomically-|accurate" read as "anatomicallyaccurate"): the hyphen was part of the word
    && !(doc.joins?.some((j) => j > f.start && j < f.end) && /typo|boundary|spelling/.test(f.code))
    // a heading set in spaced-out letters ("D iagnostic", "Exp ec tations", "Recover y"): a broken word, not a misspelling
    && !(f.mqm === 'linguistic/spelling' && spacedHeading(doc.text, f.start, f.end))
    // two labels of a chart or list glued together when read ("surgeryBariatric"): a layout artefact, not a misspelling
    && !(f.mqm === 'linguistic/spelling' && /^[a-z]{3,}[A-Z][a-z]{2,}$/.test(f.problem))
    // a capital after a run-in label ("Possible risks include—Return of the hernia", "operation—Your hernia")
    && !(/case|capitali[sz]ation/.test(f.code) && /^[A-Z]/.test(f.problem) && /[—:]\s*$/.test(doc.text.slice(Math.max(0, f.start - 2), f.start)))
    // a capital that starts a printed line follows a heading or a table cell ("1. Introduction" / "Pilonidal sinus…",
    // "(n) 22 25 55" / "Open excision"): not a capital inside a sentence
    && !(f.code === 'consistency.capitalisation' && startsPrintedLine(doc, f.start))
    // figure labels, table cells and other short pieces set apart on the page: only their spelling is checked
    && !(f.mqm !== 'linguistic/spelling' && f.code !== 'rule.headingDot' && doc.labels?.some(([a, b]) => f.start < b && a < f.end))
    // acronyms are not "corrected" in case (CDS → CDs)
    && !(/capitali[sz]ation|casing/.test(f.code) && /^[A-Z]{2,}$/.test(f.problem))
    // en dash suggested inside citation brackets [17-19]
    && !(f.code === 'harper.formatting' && f.problem === '-' && /\[[\d,\s–-]*$/.test(doc.text.slice(Math.max(0, f.start - 12), f.start)))
    // a place or person name "corrected" into another name (Canton → Guangzhou)
    && !(f.source !== 'gector' && f.mqm !== 'linguistic/spelling' && /^[A-Z][a-z]+$/.test(f.problem) && /^[A-Z][a-z]+$/.test(f.suggestions[0] ?? '')
      && f.suggestions[0]!.toLowerCase() !== f.problem.toLowerCase() && midSentence(doc.text, f.start)));
  // what careful review of professionally edited text showed to be false alarms
  all = all.filter((f) => !falseAlarm(text, f, lexicon));
  // the variety read from the document on thin evidence (one "analysed"): no variety findings
  if (opt.dialectAuto) {
    const ev = dialectEvidence(text);
    if (Math.max(ev.uk, ev.us) < 3) all = all.filter((f) => f.code !== 'consistency.dialect');
  }
  // a person's or place's name is never "corrected" by any engine (Abdulkader, Alsaleh, Josiah)
  const names = properNames(doc.text, lexicon, opt.live);
  return all.filter((f) => !touchesName(f, names));
}

/**
 * LanguageTool's findings from the server, made into findings of this document: the same filters as every other
 * engine, and only where nothing already stands. `existing` are the device findings.
 */
export function ruleFindings(doc: DocText, matches: LtMatch[], existing: Finding[], opt: CheckOptions, lexicon?: (w: string) => boolean): Finding[] {
  const { zones, text } = masked(doc);
  const freq = vocabulary(text);
  let all = fromLanguageTool(text, matches).filter((f) => !spellingDoubtful(doc, text, f, freq, lexicon));
  all = all.filter((x) => !existing.some((y) => y.start < x.end && x.start < y.end));
  all = finalFilter(doc, text, zones, all, opt, lexicon);
  all.sort((a, b) => a.start - b.start || a.end - b.end);
  return all.map((f, i) => ({ ...f, id: `r${i + 1}`, location: locate(doc, f.start, f.end) }));
}

export async function checkDocument(doc: DocText, engines: Engines, opt: CheckOptions,
                                    onProgress?: ProgressFn): Promise<Finding[]> {
  const words = [...domainWords(opt.domains), ...(opt.dictionary ?? [])];
  if (words.length && engines.harper.importWords) await engines.harper.importWords(words);

  const { zones, text } = masked(doc);

  onProgress?.({ stage: 'harper', done: 0, total: 1 });
  const harper = await runHarper(engines.harper, text, opt.live);
  // typed text: a word with no suggestion left gets the word one extra letter away from it ("youm" → "you")
  if (opt.live && engines.lexicon) for (const f of harper) {
    if (f.suggestions.length || !/^[A-Za-z]{3,}$/.test(f.problem)) continue;
    for (let i = f.problem.length - 1; i >= 0; i--) {
      const w = f.problem.slice(0, i) + f.problem.slice(i + 1);
      if (engines.lexicon(w.toLowerCase())) { f.suggestions = [w]; f.params = { ...f.params, problem: f.problem, suggestion: w }; break; }
    }
  }
  onProgress?.({ stage: 'harper', done: 1, total: 1 });

  // British / American spellings are correct words: the consistency rules report them (level 2) with the right
  // suggestion, so the spelling checker must not call them misspellings (programme → "programmed")
  const freq = vocabulary(text);
  trace('harper-raw', harper, text);
  harper.forEach(fixCase);
  let all: Raw[] = harper.filter((f) => !spellingDoubtful(doc, text, f, freq, engines.lexicon, opt.live)
    // a letter label in brackets is not an article: "Figure (A) AI"
    && !(f.code === 'harper.miscellaneous' && /^a$/i.test(f.problem) && doc.text[f.start - 1] === '('));
  // deterministic level-1 rules fill gaps left by Harper
  for (const x of mechanicsRules(text)) {
    const hit = all.filter((y) => overlaps(x, y));
    // a clear-cut rule wins over a style remark on the same words ("an another": an error, not redundancy),
    // and the heading-number rule over a bare "space before the full stop" on the same spot
    if (hit.length && (hit.every((y) => y.level === 3) || (x.code === 'rule.headingDot' && hit.every((y) => y.code === 'harper.formatting'))))
      all = all.filter((y) => !hit.includes(y));
    if (!all.some((y) => overlaps(x, y))) all.push(x);
  }
  trace('after-mechanics', all, text);
  if (engines.gector && opt.levels.includes(2)) {
    const g = await engines.gector.lint(text, opt.gectorKeepConfidence ?? devKeep() ?? 0.7,
      (done, total) => onProgress?.({ stage: 'gector', done, total }));
    trace('gector-raw', g as Raw[], text);
    const accepted = new Set(words.map((w) => w.toLowerCase()));
    // the model splits "it's" into "it" + "'s": a fix "it" → "its" must replace the whole "it's"
    for (const x of g) {
      const after = text.slice(x.end, x.end + 2);
      if (/^['’]s$/.test(after) && x.suggestions[0]?.toLowerCase() === `${x.problem.toLowerCase()}s`) {
        x.end += 2; x.problem = text.slice(x.start, x.end); x.params = { ...x.params, problem: x.problem };
        x.code = 'harper.spelling'; x.mqm = 'linguistic/spelling';
      }
    }
    for (const x of g) {
      tidyGector(text, x);
      // one preposition for another is right about half the time (interest for → in; in monitoring → with):
      // shown as a suggestion to review, not counted as an error
      if (x.code === 'gector.replace' && PREPOSITION.test(x.problem) && PREPOSITION.test(x.suggestions[0] ?? '')) x.severity = 'neutral';
    }
    all.push(...g.filter((x) => !all.some((y) => overlaps(x, y)) && !gectorDoubtful(text, x))
      // never "correct" a word the user or a domain list has accepted
      .filter((x) => !(x.code === 'gector.replace' && accepted.has(x.problem.toLowerCase()))));
  }

  // where the citation stands against the full stop: one way through the document (most papers: after or before)
  if (opt.levels.includes(2)) for (const x of citationPlacement(doc.text)) {
    // a spacing or punctuation note inside "disease [6]." is part of the same fix: the citation note replaces it
    const inside = (y: Raw) => overlaps(x, y) && y.start >= x.start - 1 && y.end <= x.end + 1;
    if (all.some((y) => overlaps(x, y) && !inside(y))) continue;
    for (let i = all.length - 1; i >= 0; i--) if (inside(all[i])) all.splice(i, 1);
    all.push(x);
  }
  onProgress?.({ stage: 'rules', done: 0, total: 1 });
  if (opt.levels.includes(2)) all.push(...patternRules(text, engines.lexicon).filter((x) => !all.some((y) => overlaps(x, y))));
  if (opt.levels.includes(2)) {
    const rules = consistencyRules(text, opt.dialect);
    all.push(...rules.filter((x) => !all.some((y) => overlaps(x, y))));
  }
  onProgress?.({ stage: 'rules', done: 1, total: 1 });

  trace('before-final', all, text);
  all = finalFilter(doc, text, zones, all, opt, engines.lexicon);
  trace('final', all, text);
  all.sort((a, b) => a.start - b.start || a.end - b.end);
  const out = all.map((f, i) => ({ ...f, id: `f${i + 1}`, location: locate(doc, f.start, f.end) }));
  onProgress?.({ stage: 'done', done: 1, total: 1 });
  return out;
}
