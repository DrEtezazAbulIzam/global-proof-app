/**
 * A document's text and positions as plain JSON, for the check on the server: the app reads the PDF (it needs it
 * for display anyway) and sends this; the server runs the same engines on it and returns findings whose offsets
 * and locations fit the app's own copy.
 */
import type { DocText } from './types.js';

export interface WireDoc {
  text: string;
  /** [page, line, x0, y0, x1, y1] per character, or 0 for an inserted separator */
  boxes: (number[] | 0)[];
  lines: number[];
  pages: number;
  pageSizes: { width: number; height: number }[];
  words: number;
  joins?: number[];
  sups?: [number, number][];
  labels?: [number, number][];
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function toWire(doc: DocText): WireDoc {
  return {
    text: doc.text,
    boxes: doc.boxes.map((b) => (b ? [b.page, b.line, r2(b.x0), r2(b.y0), r2(b.x1), r2(b.y1)] : 0)),
    lines: Array.from(doc.lines), pages: doc.pages, pageSizes: doc.pageSizes, words: doc.words,
    joins: doc.joins, sups: doc.sups, labels: doc.labels,
  };
}

export function fromWire(w: WireDoc): DocText {
  return {
    text: w.text,
    boxes: w.boxes.map((b) => (b ? { page: b[0], line: b[1], x0: b[2], y0: b[3], x1: b[4], y1: b[5] } : null)),
    lines: Int32Array.from(w.lines), pages: w.pages, pageSizes: w.pageSizes, words: w.words,
    joins: w.joins, sups: w.sups, labels: w.labels,
  };
}
