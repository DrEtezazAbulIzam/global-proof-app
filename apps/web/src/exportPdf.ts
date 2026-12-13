import { categoryOf } from '@global-proof/core';
/** Export the original PDF with the accepted / open errors marked on the page (pdf-lib). */
import { PDFDocument, rgb } from 'pdf-lib';
import type { Session } from './App';
import { typeColor } from './theme';

function hex(c: string) {
  const n = parseInt(c.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export async function exportMarkedPdf(session: Session) {
  const pdf = await PDFDocument.load(session.bytes);
  const pages = pdf.getPages();
  for (const fi of session.findings) {
    if (session.status[fi.id] === 'rejected') continue;
    const col = hex(typeColor(categoryOf(fi)));
    for (const r of fi.location?.rects ?? []) {
      const page = pages[r.page - 1];
      if (!page) continue;
      const h = page.getHeight();
      const y = h - r.y1; // pdf-lib uses a bottom-left origin
      page.drawRectangle({ x: r.x0 - 1, y: y - 1, width: r.x1 - r.x0 + 2, height: r.y1 - r.y0 + 2, color: col, opacity: 0.15 });
      page.drawLine({ start: { x: r.x0 - 1, y: y - 1.5 }, end: { x: r.x1 + 1, y: y - 1.5 }, thickness: 1.4, color: col });
    }
  }
  const out = await pdf.save();
  const blob = new Blob([out as BlobPart], { type: 'application/pdf' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = session.fileName.replace(/\.pdf$/i, '') + '-marked.pdf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
