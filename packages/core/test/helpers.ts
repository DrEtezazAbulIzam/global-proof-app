import { readFileSync } from 'node:fs';
import { extractPdf } from '../src/pdf/extract.js';

export const LAB = process.env.PROOFLE_LAB ?? '/home/claude/proofle-lab';

export async function loadPdf(path: string) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(readFileSync(path));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: false, verbosity: 0 }).promise;
  return extractPdf(doc as never);
}
