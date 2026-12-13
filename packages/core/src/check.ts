/**
 * checkDocument: DocText -> findings, ready for review and the report.
 *
 * Pipeline (validated in global-proof-lab, held-out set: 94% recall / 94% precision
 * with Harper + GECToR int8):
 *   Harper -> GECToR (only where Harper found nothing) -> consistency rules
 *   -> level filter -> locate (page, line, rectangles, sentence) -> sort.
 */
import { runHarper, type HarperLinterLike } from './engines/harper.js';
import type { Gector } from './engines/gector.js';
import { consistencyRules, isDialectVariant } from './rules/consistency.js';
import { mechanicsRules } from './rules/mechanics.js';
import { domainWords } from './rules/domains.js';
import type { CheckOptions, DocText, Finding, Location, ProgressFn } from './types.js';

type Raw = Omit<Finding, 'id'>;

export interface Engines {
  harper: HarperLinterLike;
  gector?: Gector;
}

const overlaps = (a: Raw, b: Raw) => a.start < b.end && b.start < a.end;

export function sentenceBounds(text: string, at: number): [number, number] {
  let s = at;
  while (s > 0 && !/[.!?]/.test(text[s - 1]) && !(text[s - 1] === '\n' && text[s - 2] === '\n')) s--;
  while (s < at && /\s/.test(text[s])) s++;
  let e = at;
  while (e < text.length && !/[.!?]/.test(text[e]) && !(text[e] === '\n' && text[e + 1] === '\n')) e++;
  while (e < text.length && /[.!?"'”]/.test(text[e])) e++;
  return [s, e];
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
  return {
    page, line, rects: [...byLine.values()],
    sentence: doc.text.slice(ss, se).replace(/\s+/g, ' '),
    sentenceStart: doc.text.slice(ss, start).replace(/\s+/g, ' ').length,
  };
}

export async function checkDocument(doc: DocText, engines: Engines, opt: CheckOptions,
                                    onProgress?: ProgressFn): Promise<Finding[]> {
  const words = [...domainWords(opt.domains), ...(opt.dictionary ?? [])];
  if (words.length && engines.harper.importWords) await engines.harper.importWords(words);

  onProgress?.({ stage: 'harper', done: 0, total: 1 });
  const harper = await runHarper(engines.harper, doc.text);
  onProgress?.({ stage: 'harper', done: 1, total: 1 });

  // British / American spellings are correct words: the consistency rules report them (level 2) with the right
  // suggestion, so the spelling checker must not call them misspellings (programme → "programmed")
  let all: Raw[] = harper.filter((f) => !(f.mqm === 'linguistic/spelling' && isDialectVariant(f.problem)));
  // deterministic level-1 rules fill gaps left by Harper
  for (const x of mechanicsRules(doc.text)) {
    const hit = all.filter((y) => overlaps(x, y));
    // a clear-cut rule wins over a style remark on the same words ("an another": an error, not redundancy)
    if (hit.length && hit.every((y) => y.level === 3)) all = all.filter((y) => !hit.includes(y));
    if (!all.some((y) => overlaps(x, y))) all.push(x);
  }
  if (engines.gector && opt.levels.includes(2)) {
    const g = await engines.gector.lint(doc.text, opt.gectorKeepConfidence ?? 0.7,
      (done, total) => onProgress?.({ stage: 'gector', done, total }));
    const accepted = new Set(words.map((w) => w.toLowerCase()));
    // the model splits "it's" into "it" + "'s": a fix "it" → "its" must replace the whole "it's"
    for (const x of g) {
      const after = doc.text.slice(x.end, x.end + 2);
      if (/^['’]s$/.test(after) && x.suggestions[0]?.toLowerCase() === `${x.problem.toLowerCase()}s`) {
        x.end += 2; x.problem = doc.text.slice(x.start, x.end); x.params = { ...x.params, problem: x.problem };
        x.code = 'harper.spelling'; x.mqm = 'linguistic/spelling';
      }
    }
    all.push(...g.filter((x) => !all.some((y) => overlaps(x, y)))
      // never "correct" a word the user or a domain list has accepted
      .filter((x) => !(x.code === 'gector.replace' && accepted.has(x.problem.toLowerCase()))));
  }

  onProgress?.({ stage: 'rules', done: 0, total: 1 });
  if (opt.levels.includes(2)) {
    const rules = consistencyRules(doc.text, opt.dialect);
    all.push(...rules.filter((x) => !all.some((y) => overlaps(x, y))));
  }
  onProgress?.({ stage: 'rules', done: 1, total: 1 });

  all = all.filter((f) => opt.levels.includes(f.level));
  all.sort((a, b) => a.start - b.start || a.end - b.end);
  const out = all.map((f, i) => ({ ...f, id: `f${i + 1}`, location: locate(doc, f.start, f.end) }));
  onProgress?.({ stage: 'done', done: 1, total: 1 });
  return out;
}
