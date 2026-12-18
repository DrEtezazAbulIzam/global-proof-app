import { saveFile } from './saveFile';
import { categoryOf } from '@global-proof/core';
/** Export the original PDF with the accepted / open errors marked on the page (pdf-lib). */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Finding } from '@global-proof/core';
import type { Session } from './App';
import { typeColor } from './theme';

function hex(c: string) {
  const n = parseInt(c.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Text the standard PDF font can write (the corrections are English). */
const latin = (t: string) => t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E\u00A0-\u00FF–—…]/g, '');

/**
 * The original PDF with the errors corrected on the page, as an editor would mark a proof: the wrong words struck
 * through in red, the correction written above them in green. `levels`: which levels to show (3 is optional).
 */
export async function exportMarkedPdf(session: Session, levels: number[] = [1, 2]) {
  const pdf = await PDFDocument.load(session.bytes);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pages = pdf.getPages();
  const red = rgb(0.86, 0.12, 0.15), green = rgb(0.05, 0.5, 0.25);
  const shown = (fi: Finding) => session.status[fi.id] !== 'rejected' && levels.includes(fi.level >= 3 ? 3 : fi.level);
  for (const fi of session.findings.filter(shown)) {
    const rects = (fi.location?.rects ?? []).filter((r) => pages[r.page - 1]);
    const fix = fi.level >= 3 ? '' : latin(session.edits?.[fi.id] ?? fi.suggestions[0] ?? '');
    rects.forEach((r, k) => {
      const page = pages[r.page - 1];
      const h = page.getHeight();
      const y = h - r.y1; // pdf-lib uses a bottom-left origin
      const lh = r.y1 - r.y0;
      if (fi.level >= 3) {
        // style and structure: a light highlight only
        page.drawRectangle({ x: r.x0 - 1, y: y - 1, width: r.x1 - r.x0 + 2, height: lh + 2, color: hex(typeColor(categoryOf(fi))), opacity: 0.12 });
        return;
      }
      // the wrong words struck through
      page.drawLine({ start: { x: r.x0 - 0.5, y: y + lh * 0.45 }, end: { x: r.x1 + 0.5, y: y + lh * 0.45 }, thickness: 1.1, color: red });
      page.drawLine({ start: { x: r.x0 - 0.5, y: y - 1 }, end: { x: r.x1 + 0.5, y: y - 1 }, thickness: 0.8, color: red });
      // the correction above them (once, over the first piece)
      if (k === 0 && fix) {
        const size = Math.max(5.5, Math.min(8, lh * 0.75));
        const w = font.widthOfTextAtSize(fix, size);
        page.drawRectangle({ x: r.x0 - 1, y: y + lh + 0.3, width: w + 2, height: size + 1.5, color: rgb(1, 1, 1), opacity: 0.92 });
        page.drawText(fix, { x: r.x0, y: y + lh + 1.2, size, font, color: green });
      }
    });
  }
  const out = await pdf.save();
  const blob = new Blob([out as BlobPart], { type: 'application/pdf' });
  await saveFile(blob, session.fileName.replace(/\.pdf$/i, '') + '-corrected.pdf');
}
