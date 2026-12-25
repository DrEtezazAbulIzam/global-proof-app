import { saveFile } from './saveFile';
import { categoryOf } from '@global-proof/core';
/** Export the original PDF with the accepted / open errors marked on the page (pdf-lib). */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Level } from '@global-proof/core';
import { chosen, pool } from './selection';
import type { Session } from './App';
import { typeColor } from './theme';
import { baseName } from './word';

function hex(c: string) {
  const n = parseInt(c.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Text the standard PDF font can write (the corrections are English). */
const latin = (t: string) => t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E\u00A0-\u00FF–—…]/g, '');

/**
 * The original PDF with the errors corrected on the page, as an editor would mark a proof: the wrong words struck
 * through in red, the correction written above them in green. Only the errors chosen for the report are marked.
 * `suggestions`: the medium and heavy suggestions too — a short one written above its words, a long one (a sentence
 * rewritten) numbered on the page and written out in full on a page added at the end.
 */
export async function exportMarkedPdf(session: Session, opts: { suggestions?: boolean } = {}) {
  const pdf = await PDFDocument.load(session.bytes);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const plain = await pdf.embedFont(StandardFonts.Helvetica);
  const pages = pdf.getPages();
  const red = rgb(0.86, 0.12, 0.15), green = rgb(0.05, 0.5, 0.25);
  const errors = chosen(session, 1);
  const sugg = opts.suggestions ? ([2, 3] as Level[]).flatMap((l) => pool(session, l).filter((f) => !f.params?.optIn)) : [];
  const listed: { n: number; problem: string; fix: string }[] = [];
  for (const fi of [...errors, ...sugg]) {
    const rects = (fi.location?.rects ?? []).filter((r) => pages[r.page - 1]);
    if (!rects.length) continue;
    const isError = fi.level === 1;
    const fix = latin(session.edits?.[fi.id] ?? fi.suggestions[0] ?? '');
    const long = !isError && fix.length > 32;
    const n = long ? listed.push({ n: listed.length + 1, problem: latin(session.doc.text.slice(fi.start, fi.end).replace(/\s+/g, ' ')), fix }) : 0;
    rects.forEach((r, k) => {
      const page = pages[r.page - 1];
      const h = page.getHeight();
      const y = h - r.y1; // pdf-lib uses a bottom-left origin
      const lh = r.y1 - r.y0;
      const size = Math.max(5, Math.min(7, lh * 0.6));
      if (!isError) {
        // a suggestion: a light highlight, with the short wording above it or the number of the note at the end
        page.drawRectangle({ x: r.x0 - 1, y: y - 1, width: r.x1 - r.x0 + 2, height: lh + 2, color: hex(typeColor(categoryOf(fi))), opacity: 0.14 });
        if (k === 0 && fix.trim()) page.drawText(long ? `(${n})` : fix, { x: r.x0, y: y + lh + 0.6, size, font, color: green });
        return;
      }
      // the wrong words struck through
      page.drawLine({ start: { x: r.x0 - 0.5, y: y + lh * 0.45 }, end: { x: r.x1 + 0.5, y: y + lh * 0.45 }, thickness: 1.1, color: red });
      page.drawLine({ start: { x: r.x0 - 0.5, y: y - 1 }, end: { x: r.x1 + 0.5, y: y - 1 }, thickness: 0.8, color: red });
      // the correction above them (once, over the first piece)
      // (no white box behind it: the line above stays readable; a removal, such as a stray full stop, has no text)
      if (k === 0 && fix.trim()) page.drawText(fix, { x: r.x0, y: y + lh + 0.6, size, font, color: green });
    });
  }
  // the long suggestions written out in full, numbered as on the pages
  if (listed.length) {
    const [W, H] = [pages[0].getWidth(), pages[0].getHeight()];
    const M = 56, width = W - 2 * M;
    const wrap = (t: string, f: typeof font, size: number) => {
      const out: string[] = []; let line = '';
      for (const w of t.split(' ')) {
        const next = line ? `${line} ${w}` : w;
        if (f.widthOfTextAtSize(next, size) > width && line) { out.push(line); line = w; } else line = next;
      }
      if (line) out.push(line);
      return out;
    };
    let page = pdf.addPage([W, H]);
    let y = H - M;
    page.drawText('Suggestions', { x: M, y, size: 16, font, color: rgb(0.19, 0.11, 0.26) });
    y -= 30;
    for (const it of listed) {
      const lines = [...wrap(`(${it.n})  ${it.problem}`, plain, 10).map((t) => ({ t, f: plain, c: red })),
        ...wrap(`=>  ${it.fix}`, font, 10).map((t) => ({ t, f: font, c: green }))];
      if (y - lines.length * 15 < M) { page = pdf.addPage([W, H]); y = H - M; }
      for (const l of lines) { page.drawText(l.t, { x: M, y, size: 10, font: l.f, color: l.c }); y -= 15; }
      y -= 10;
    }
  }
  const out = await pdf.save();
  const blob = new Blob([out as BlobPart], { type: 'application/pdf' });
  await saveFile(blob, baseName(session.fileName) + (opts.suggestions ? '-corrected-suggestions.pdf' : '-corrected.pdf'));
}
