/**
 * Core data types for Global-Proof.
 *
 * Findings carry a language-neutral `code` plus `params`; the UI turns them
 * into Arabic, English or Turkish with @global-proof/i18n.
 */

/** Editing level, Editors Canada Professional Editorial Standards 2024. */
export type Level = 1 | 2 | 3 | 4; // 1 proofreading, 2 copy editing, 3 stylistic, 4 structural

/** Error severity, MQM / ISO 5060. */
export type Severity = 'critical' | 'major' | 'minor' | 'neutral';

/** MQM error types used by Global-Proof (dimension/type). */
export type MqmType =
  | 'linguistic/spelling'
  | 'linguistic/grammar'
  | 'linguistic/agreement'
  | 'linguistic/punctuation'
  | 'linguistic/capitalization'
  | 'linguistic/word-form'
  | 'style/inconsistent'
  | 'style/awkward'
  | 'style/unclear'
  | 'style/register'
  | 'terminology/inconsistent'
  | 'locale/convention'
  | 'design/layout'
  | 'structure/organization';

export type Dialect = 'us' | 'uk' | 'ca' | 'au';

/** Position of one character on the page (PDF user-space units, origin top-left). */
export interface CharBox {
  page: number; // 1-based
  line: number; // 1-based, body lines only, counted per page
  x0: number; y0: number; x1: number; y1: number;
}

/** Text of a document plus the position of every character. */
export interface DocText {
  text: string;
  /** boxes[i] is the box of text[i]; null for inserted separators (spaces, paragraph breaks). */
  boxes: (CharBox | null)[];
  /** page/line for every char including separators (separators take the previous char's line). */
  lines: Int32Array; // packed: lines[2*i] = page, lines[2*i+1] = line
  pages: number;
  pageSizes: { width: number; height: number }[];
  words: number;
  /** positions where a hyphen at the end of a line was removed to join a word ("anatomically-|accurate") */
  joins?: number[];
  /** superscript runs (citation numbers, footnote marks) [start, end): kept in the text, hidden from the checks */
  sups?: [number, number][];
  /** short pieces set apart on the page (figure labels, table cells, captions of a few words) [start, end) */
  labels?: [number, number][];
}

/** Where a finding sits, resolved for display and for the report. */
export interface Location {
  page: number;
  /** printed line, counted from the top of its column (as a reader counts it on the page) */
  line: number;
  /** on a page set in two columns: 1 = left, 2 = right */
  column?: number;
  /** Line(s) the finding spans; one rectangle per line, page coordinates. */
  rects: { page: number; x0: number; y0: number; x1: number; y1: number }[];
  /** The full sentence containing the finding. */
  sentence: string;
  /** Offset of the finding inside `sentence`. */
  sentenceStart: number;
}

export type Source = 'harper' | 'gector' | 'consistency' | 'rule' | 'server' | 'languagetool';

export interface Finding {
  id: string;
  start: number; // offset in DocText.text
  end: number;
  /** The text with the error. */
  problem: string;
  /** Suggested corrections, best first ('' means delete). */
  suggestions: string[];
  /** Language-neutral message code, translated by @global-proof/i18n. */
  code: string;
  params: Record<string, string>;
  /** Original engine message (English), for details. */
  engineMessage?: string;
  source: Source;
  mqm: MqmType;
  level: Level;
  severity: Severity;
  location?: Location;
}

export interface CheckOptions {
  dialect: Dialect;
  /** the variety was read from the document itself: with too little evidence, no variety findings */
  dialectAuto?: boolean;
  /** Which levels to run on the device (1 and 2). 3 and 4 are server-side. */
  levels: Level[];
  /**
   * The editing depth chosen (Einsohn; Editors Canada): 1 light (the objective errors, on the device),
   * 2 medium (also ambiguous or awkward sentences, as suggestions), 3 heavy (also style and structure).
   */
  depth?: 1 | 2 | 3;
  /** Words to accept (personal dictionary). */
  dictionary?: string[];
  /** Text typed in the app (the writing screen), not a paper: a capital at the start of a sentence is no sign of a name. */
  live?: boolean;
  /** Built-in domain word lists to load, e.g. ['medical']. */
  domains?: string[];
  /** GECToR bias towards "no change". 0.7 for the WASM int8 engine (global-proof-lab: 0.6 in Python; WASM differs on ~1% of tags). */
  gectorKeepConfidence?: number;
}

export interface Progress {
  stage: 'extract' | 'harper' | 'gector' | 'rules' | 'done';
  done: number;
  total: number;
}

export type ProgressFn = (p: Progress) => void;
