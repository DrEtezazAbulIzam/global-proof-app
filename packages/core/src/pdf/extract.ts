/**
 * PDF -> DocText: body text with page / line / box for every character.
 *
 * Port of global-proof-lab/tools/pdf_extract.py on top of pdf.js:
 *  - running headers/footers are removed (text repeating in the top/bottom band,
 *    bare page numbers, or small print in the band of a one-page document)
 *  - lines are numbered per page, counting body lines only
 *  - paragraphs are detected from vertical gaps, first-line indents and font changes
 *  - a paragraph continuing onto the next page is joined, not split
 *  - words hyphenated across a line break are joined
 */
import type { CharBox, DocText } from '../types.js';

/** Minimal shape of the pdf.js objects we use (keeps us independent of pdf.js typings). */
export interface PdfDocLike {
  numPages: number;
  getPage(n: number): Promise<PdfPageLike>;
}
interface PdfPageLike {
  getViewport(o: { scale: number }): { width: number; height: number };
  getTextContent(): Promise<{ items: unknown[]; styles?: Record<string, { fontFamily?: string }> }>;
}
interface TextItem { str: string; transform: number[]; width: number; height: number; hasEOL?: boolean; fontName?: string }

/**
 * Relative advance widths of the characters of `text` in a font family
 * (e.g. a canvas measureText). Without it, characters get equal widths.
 */
export type MeasureFn = (text: string, fontFamily: string) => number[];

export interface ExtractOptions { measure?: MeasureFn }

interface Line {
  page: number;
  y0: number; y1: number; x0: number; x1: number;
  size: number;
  chars: { ch: string; box: [number, number, number, number] }[];
  text: string;
  inBand: boolean;
}

const BAND = 0.09;
const norm = (s: string) => s.replace(/\d+/g, '#').trim();

/** Group pdf.js text items of one page into visual lines (top to bottom). */
function pageLines(items: TextItem[], page: number, height: number,
                   styles: Record<string, { fontFamily?: string }> = {}, measure?: MeasureFn): Line[] {
  const its = items
    .filter((it) => typeof it.str === 'string' && it.str.length > 0)
    .map((it) => {
      const size = Math.hypot(it.transform[0], it.transform[1]) || it.height || 10;
      const x = it.transform[4];
      const base = height - it.transform[5]; // baseline, top-left origin
      return { it, size, x, base };
    })
    .sort((a, b) => a.base - b.base || a.x - b.x);

  const groups: (typeof its)[] = [];
  for (const g of its) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(last[0].base - g.base) < Math.max(2, g.size * 0.3)) last.push(g);
    else groups.push([g]);
  }

  const lines: Line[] = [];
  for (const grp of groups) {
    grp.sort((a, b) => a.x - b.x);
    const chars: Line['chars'] = [];
    let prevEnd = -Infinity;
    const size = Math.max(...grp.map((g) => g.size));
    for (const g of grp) {
      const s = g.it.str;
      if (!s.trim()) {
        // pdf.js often returns the space between words as its own item
        if (chars.length && chars[chars.length - 1].ch !== ' ') {
          chars.push({ ch: ' ', box: [g.x, g.base - g.size * 0.8, g.x + g.it.width, g.base + g.size * 0.2] });
        }
        prevEnd = Math.max(prevEnd, g.x + g.it.width);
        continue;
      }
      const gap = g.x - prevEnd;
      if (chars.length && gap > g.size * 0.15 && chars[chars.length - 1].ch !== ' ' && s[0] !== ' ') {
        const x = prevEnd;
        chars.push({ ch: ' ', box: [x, g.base - g.size * 0.8, g.x, g.base + g.size * 0.2] });
      }
      // character positions: proportional to measured glyph widths when available
      let widths: number[] | undefined;
      if (measure && s.length > 1) {
        const fam = styles[g.it.fontName ?? '']?.fontFamily ?? 'serif';
        const w = measure(s, fam);
        const sum = w.reduce((a, b) => a + b, 0);
        if (w.length === s.length && sum > 0) widths = w.map((v) => (v / sum) * g.it.width);
      }
      let x0 = g.x;
      for (let k = 0; k < s.length; k++) {
        const step = widths ? widths[k] : g.it.width / s.length;
        chars.push({ ch: s[k], box: [x0, g.base - g.size * 0.8, x0 + step, g.base + g.size * 0.2] });
        x0 += step;
      }
      prevEnd = g.x + g.it.width;
    }
    // trim + collapse whitespace
    const clean: Line['chars'] = [];
    for (const c of chars) {
      const ch = /\s/.test(c.ch) ? ' ' : c.ch;
      if (ch === ' ' && (!clean.length || clean[clean.length - 1].ch === ' ')) continue;
      clean.push({ ch, box: c.box });
    }
    while (clean.length && clean[clean.length - 1].ch === ' ') clean.pop();
    if (!clean.length) continue;
    const y0 = Math.min(...clean.map((c) => c.box[1]));
    const y1 = Math.max(...clean.map((c) => c.box[3]));
    lines.push({
      page, size, chars: clean, text: clean.map((c) => c.ch).join(''),
      y0, y1, x0: clean[0].box[0], x1: clean[clean.length - 1].box[2],
      inBand: y1 < height * BAND || y0 > height * (1 - BAND),
    });
  }
  return lines;
}

function median(a: number[]) {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

export async function extractPdf(doc: PdfDocLike, opt: ExtractOptions = {}): Promise<DocText> {
  const all: Line[][] = [];
  const pageSizes: DocText['pageSizes'] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    pageSizes.push({ width: vp.width, height: vp.height });
    const tc = await page.getTextContent();
    all.push(pageLines(tc.items as TextItem[], p, vp.height, tc.styles, opt.measure));
  }

  // --- header / footer detection
  const bodySize = median(all.flat().map((l) => l.size));
  const bandCount = new Map<string, number>();
  for (const lines of all) for (const l of lines) if (l.inBand) bandCount.set(norm(l.text), (bandCount.get(norm(l.text)) ?? 0) + 1);
  const isRunning = (l: Line) =>
    l.inBand && (
      (bandCount.get(norm(l.text)) ?? 0) >= 2 ||
      /^#$/.test(norm(l.text)) ||
      l.size < bodySize * 0.92
    );

  // --- typical body geometry (for paragraph detection)
  const body = all.map((lines) => lines.filter((l) => !isRunning(l)));
  const flat = body.flat();
  const leftMargin = median(flat.map((l) => l.x0));
  const gaps: number[] = [];
  for (const lines of body) for (let i = 1; i < lines.length; i++) gaps.push(lines[i].y0 - lines[i - 1].y0);
  const leading = median(gaps.filter((g) => g > 0)) || bodySize * 1.3;

  // --- build text
  const text: string[] = [];
  const boxes: (CharBox | null)[] = [];
  const lineOf: number[] = [];
  const push = (ch: string, box: CharBox | null, page: number, line: number) => {
    text.push(ch); boxes.push(box); lineOf.push(page, line);
  };

  let prev: Line | null = null;
  for (let pi = 0; pi < body.length; pi++) {
    let lineNo = 0;
    for (let li = 0; li < body[pi].length; li++) {
      const l = body[pi][li];
      lineNo++;
      if (prev && text.length) {
        const samePage = prev.page === l.page;
        const gap = samePage ? l.y0 - prev.y0 : leading;
        const indented = l.x0 - leftMargin > bodySize * 0.8;
        const fontChange = Math.abs(l.size - prev.size) > 1;
        const prevEnds = /[.!?:"'”)]$/.test(prev.text);
        let sep = ' ';
        if (fontChange || gap > leading * 1.35 || (indented && prevEnds)) sep = '\n\n';
        // paragraph continuing from the previous page
        if (!samePage && li === 0 && !prevEnds && /^[a-z]/.test(l.text)) sep = ' ';
        // word hyphenated across lines
        if (sep === ' ' && text[text.length - 1] === '-' && /^[a-z]/.test(l.text) && /[a-z]-$/.test(prev.text)) {
          text.pop(); boxes.pop(); lineOf.pop(); lineOf.pop();
          sep = '';
        }
        for (const ch of sep) push(ch, null, l.page, lineNo);
      }
      for (const c of l.chars) {
        push(c.ch, { page: l.page, line: lineNo, x0: c.box[0], y0: c.box[1], x1: c.box[2], y1: c.box[3] }, l.page, lineNo);
      }
      prev = l;
    }
  }
  const joined = text.join('');
  return {
    text: joined,
    boxes,
    lines: Int32Array.from(lineOf),
    pages: doc.numPages,
    pageSizes,
    words: joined.split(/\s+/).filter(Boolean).length,
  };
}
