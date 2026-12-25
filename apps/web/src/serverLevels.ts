/**
 * Levels 3-4 run on the server: the app sends the paragraphs (text only), polls the job,
 * and turns the answers into ordinary findings with page/line locations.
 */
import { objectiveFixes } from './objectiveFixes';
import { needlessRewrite, wrongSingular } from './needlessRewrite';
import { locate, masked, ruleFindings, type CheckOptions, type Dialect, type DocText, type Finding, type Level } from '@global-proof/core';
import { api, currentUser, type StyleResult } from './api';

export interface ServerState {
  status: 'queued' | 'running' | 'done' | 'error' | 'unavailable';
  jobId?: string;
  progress: number;
  total: number;
  ahead?: number;
  /** LanguageTool's findings, waiting for the model's verdict: shown only if it agrees they are errors */
  candidates?: Finding[];
  /** the model has judged the device's findings (the findings shown are the judged ones) */
  verified?: boolean;
  /** steps of the job that are the judging (each step judges 8 findings) */
  verifySteps?: number;
}

/** Paragraphs of the extracted text (separated by blank lines) with their offsets. */
export function paragraphs(doc: DocText): { id: number; text: string; start: number }[] {
  const out: { id: number; text: string; start: number }[] = [];
  const re = /\n\n/g;
  let last = 0, m: RegExpExecArray | null;
  const push = (a: number, b: number) => {
    const raw = doc.text.slice(a, b);
    const lead = raw.length - raw.trimStart().length;
    const text = raw.trim();
    if (text) out.push({ id: out.length, text, start: a + lead });
  };
  while ((m = re.exec(doc.text))) { push(last, m.index); last = m.index + 2; }
  push(last, doc.text.length);
  return out;
}

/** The device's findings, each with its sentence, for the model's second opinion (sent with the advanced analysis). */
/**
 * Only the findings that can be doubted go to the model: a misspelled word with its dictionary fix, a doubled word
 * and the slips the rules know (splitted → split) are certain, and the model must not drop them ("antomy" was).
 */
function certain(f: Finding): boolean {
  if (f.code === 'harper.spelling') return !/^[A-Z]/.test(f.problem) && !/\d/.test(f.problem);
  // a space before a full stop or comma ("intervention .") is plain to see
  if (f.code === 'harper.formatting' && /^\s+[.,;:]?$/.test(f.problem)) return true;
  // made by our own rules (doubled words, known slips, verb forms after a modal…), and every rule that checks
  // the layout or the document's own consistency (section numbers, where citations go, "the highest" of two
  // groups): the model judges sentences, not layout, and was dropping all of them
  return f.params?.rule === '1' || f.code.startsWith('rule.') || f.source === 'consistency';
}
/** Which findings most need a second opinion: the model's guesses (GECToR) and LanguageTool's, before the rest. */
const doubt = (f: Finding) => (f.code.startsWith('gector') ? 0 : f.source === 'server' || f.code.startsWith('lt.') ? 1 : f.code.startsWith('harper') ? 2 : 3);

function candidates(findings: Finding[]) {
  // a long file can have hundreds: verifying all of them took an hour, so only the most doubtful 40 are sent
  return findings.filter((f) => f.level <= 2 && f.location?.sentence && !certain(f))
    .sort((a, b) => doubt(a) - doubt(b) || a.start - b.start).slice(0, 40)
    .map((f) => ({ id: f.id, sentence: f.location!.sentence.slice(0, 1200), problem: f.problem.slice(0, 200), suggestion: (f.suggestions[0] ?? '').slice(0, 200) }));
}

/**
 * Online, every file goes to our server as well: LanguageTool's rules look for more errors, and the model gives
 * a second opinion on every finding (the device's and LanguageTool's). Only what it confirms is added; what it
 * rejects is set aside. With style and structure chosen, the same job also does those. Offline: device only.
 */
export async function startServerLevels(doc: DocText, levels: Level[], lang: string, dialect: string, findings: Finding[] = [],
                                        opt?: CheckOptions): Promise<ServerState | undefined> {
  // grammar is already done on the device (and by the rules, judged by the model): the model is asked only for
  // style and structure, the slow part, so the whole check takes minutes, not an hour
  const depth = opt?.depth ?? (levels.some((l) => l > 2) ? 3 : 1);
  const want: Level[] = depth >= 3 ? [2, 3, 4] : depth === 2 ? [2] : [];
  // offline (or the server busy): marked unavailable, so the review starts by itself once the connection is back
  if (!currentUser()) return undefined;
  if (!navigator.onLine) return { status: 'unavailable', progress: 0, total: 0 };
  try {
    const h = await api.styleHealth();
    if (!h.available) return { status: 'unavailable', progress: 0, total: 0 };
    // LanguageTool on the same text the device checked (references and links blanked out)
    let ltFound: Finding[] = [];
    try {
      const r = await api.rulesCheck(masked(doc).text, dialect);
      ltFound = ruleFindings(doc, r.matches, findings, opt ?? { levels, dialect: dialect as Dialect }).filter((x) => x.level <= 2);
    } catch { /* rules server busy or down: the device findings still get their second opinion */ }
    // references, author lists, affiliations and addresses are not written prose: they are not sent for style
    const blank = want.length ? masked(doc).text : '';
    const prose = (p: { text: string; start: number }) => {
      // figure and table captions are not prose
      if (/\(colou?r figure online\)|^\s*(fig\.?|figure|table)\s*\d/i.test(p.text)) return false;
      // disclosures, funding, acknowledgements: names and formal statements, never edited
      if (/^\s*(disclosures?|conflicts? of interest|funding|acknowledg(e)?ments?|author contributions|competing interests|ethics)\b/i.test(p.text)) return false;
      const part = blank.slice(p.start, p.start + p.text.length);
      return (part.match(/[A-Za-z]/g)?.length ?? 0) > 0.6 * (p.text.match(/[A-Za-z]/g)?.length ?? 0);
    };
    const paras = want.length ? paragraphs(doc).filter(prose).map(({ id, text }) => ({ id, text })) : [];
    const verify = candidates([...findings, ...ltFound]);
    if (!paras.length && !verify.length) return undefined;
    const j = await api.createStyleJob({ paragraphs: paras, levels: want, lang, dialect, consent: true, verify });
    return { status: j.status === 'done' ? 'running' : j.status, jobId: j.id, progress: j.progress, total: j.total, candidates: ltFound, verifySteps: Math.ceil(verify.length / 8) };
  } catch {
    return { status: 'unavailable', progress: 0, total: 0 };
  }
}

/**
 * A level added after the check (same file, nothing uploaded again): only the new levels go to the server —
 * medium: unclear sentences; heavy: style and structure as well. The findings already there stay as they are.
 */
export async function startAddedLevels(doc: DocText, from: 1 | 2 | 3, to: 2 | 3, lang: string, dialect: string): Promise<ServerState | undefined> {
  const want: Level[] = ([2, 3, 4] as Level[]).filter((l) => (to >= 3 ? l >= 2 : l === 2) && !(from >= 2 && l === 2));
  if (!currentUser()) return undefined;
  if (!navigator.onLine) return { status: 'unavailable', progress: 0, total: 0 };
  try {
    const h = await api.styleHealth();
    if (!h.available) return { status: 'unavailable', progress: 0, total: 0 };
    const blank = masked(doc).text;
    const prose = (p: { text: string; start: number }) => {
      if (/\(colou?r figure online\)|^\s*(fig\.?|figure|table)\s*\d/i.test(p.text)) return false;
      if (/^\s*(disclosures?|conflicts? of interest|funding|acknowledg(e)?ments?|author contributions|competing interests|ethics)\b/i.test(p.text)) return false;
      const part = blank.slice(p.start, p.start + p.text.length);
      return (part.match(/[A-Za-z]/g)?.length ?? 0) > 0.6 * (p.text.match(/[A-Za-z]/g)?.length ?? 0);
    };
    const paras = paragraphs(doc).filter(prose).map(({ id, text }) => ({ id, text }));
    if (!paras.length) return undefined;
    const j = await api.createStyleJob({ paragraphs: paras, levels: want, lang, dialect, consent: true, verify: [] });
    return { status: j.status === 'done' ? 'running' : j.status, jobId: j.id, progress: j.progress, total: j.total, verified: true, candidates: [], verifySteps: 0 };
  } catch {
    return { status: 'unavailable', progress: 0, total: 0 };
  }
}

const GRAMMAR_MQM: Record<string, Finding['mqm']> = {
  tense: 'linguistic/word-form', agreement: 'linguistic/agreement', number: 'linguistic/agreement',
  prepositions: 'linguistic/grammar', articles: 'linguistic/grammar', pronouns: 'linguistic/grammar',
  punctuation: 'linguistic/punctuation', 'word-choice': 'linguistic/grammar',
};

/** A span whose edge falls inside a word ("dressin|g"): the server's offsets are off, so its fix would be wrong. */
const L = /[A-Za-z]/;
export const cutsWord = (text: string, s: number, e: number) =>
  e > s && ((L.test(text[s] ?? '') && L.test(text[s - 1] ?? '')) || (L.test(text[e - 1] ?? '') && L.test(text[e] ?? '')));

/** Server findings; contextual grammar that overlaps an on-device finding is left out (the device found it already). */
export function toFindings(doc: DocText, results: StyleResult[], existing: Finding[] = []): Finding[] {
  const paras = paragraphs(doc);
  const out: Finding[] = [];
  results.forEach((r, i) => {
    if (r.type === 'verdict') return;
    const p = paras[r.paragraph];
    if (!p) return;
    const start = p.start + r.start, end = p.start + r.end;
    // the medium edit: an ambiguous or awkward sentence, with an alternative (a suggestion, not an error)
    if (r.kind === 'clarity') {
      // small objective fixes inside the rewording are errors: they go with the light level
      const orig = doc.text.slice(start, end);
      if (r.suggestion && needlessRewrite(orig, r.suggestion)) return;
      const { fixes, rest } = r.suggestion ? objectiveFixes(orig, r.suggestion) : { fixes: [], rest: true };
      fixes.forEach((x, k) => {
        const s0 = start + x.start, e0 = start + x.end;
        if (cutsWord(doc.text, s0, e0) || wrongSingular(doc.text, s0, x.problem, x.suggestion)) return;
        if ([...existing, ...out].some((y) => y.level <= 2 && !y.code.startsWith('llm.clarity') && y.start < e0 && s0 < y.end)) return;
        const g: Finding = {
          id: `s2f-${i}-${k}`, start: s0, end: e0, problem: x.problem, suggestions: [x.suggestion], code: 'llm.fix',
          params: { problem: x.problem, suggestion: x.suggestion }, source: 'server', level: 2, mqm: x.mqm, severity: x.severity,
        };
        g.location = locate(doc, s0, e0);
        out.push(g);
      });
      if (!rest) return;
      const f: Finding = {
        id: `s2c-${i}`, start, end, problem: doc.text.slice(start, end) || r.problem,
        suggestions: r.suggestion ? [r.suggestion] : [], code: 'llm.clarity',
        params: { note: r.note ?? '', problem: r.problem, suggestion: r.suggestion ?? '' },
        source: 'server', level: 2, mqm: 'style/unclear', severity: 'neutral',
      };
      f.location = locate(doc, start, end);
      out.push(f);
      return;
    }
    if (r.level === 2) {
      if (cutsWord(doc.text, start, end) || wrongSingular(doc.text, start, doc.text.slice(start, end), r.suggestion ?? '')) return;
      if (existing.some((x) => x.level <= 2 && x.start < end && start < x.end)) return;
      const f: Finding = {
        id: `s2-${i}`, start, end, problem: doc.text.slice(start, end) || r.problem,
        suggestions: r.suggestion ? [r.suggestion] : [], code: `llm.grammar.${r.kind}`,
        params: { problem: doc.text.slice(start, end) || r.problem, suggestion: r.suggestion ?? '' },
        source: 'server', level: 2, mqm: GRAMMAR_MQM[r.kind] ?? 'linguistic/grammar',
        severity: r.kind === 'punctuation' ? 'minor' : 'major',
      };
      f.location = locate(doc, start, end);
      out.push(f);
      return;
    }
    const f: Finding = {
      id: `s${r.level}-${i}`, start, end, problem: doc.text.slice(start, end) || r.problem,
      suggestions: r.level === 3 && r.suggestion ? [r.suggestion] : [],
      code: `llm.${r.level === 3 ? 'style' : 'structure'}.${r.kind}`,
      params: { note: r.note, problem: r.problem },
      source: 'server', level: r.level,
      mqm: r.level === 4 ? 'structure/organization' : r.kind === 'register' ? 'style/register' : 'style/awkward',
      // style and structure are suggestions: they do not count against the quality score
      severity: 'neutral',
    };
    f.location = locate(doc, start, end);
    out.push(f);
  });
  return out;
}
