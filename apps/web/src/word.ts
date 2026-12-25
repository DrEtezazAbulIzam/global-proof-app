/**
 * Word files (.docx, .doc): the server converts them to PDF (POST /convert/pdf, LibreOffice), and the app then works
 * on that PDF exactly as on an uploaded one. The original name (paper.docx) is kept for display, the library and the
 * report; exports are named after it (paper-corrected.pdf).
 */
import { ApiError, callBytes, currentUser, sha256Hex } from './api';

/** the fingerprint of each converted file's original Word file: the report records it (the verify page checks the Word file) */
const sources = new WeakMap<File, string>();
export const wordSha256 = (pdf: File) => sources.get(pdf);

const WORD_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
]);

export const ACCEPT = 'application/pdf,.pdf,.docx,.doc,' + [...WORD_TYPES].join(',');

export const isWord = (f: File) => WORD_TYPES.has(f.type) || /\.docx?$/i.test(f.name);
export const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

/** The name without its extension (.pdf, .docx, .doc), for the exported files and the report's title. */
export const baseName = (name: string) => name.replace(/\.(pdf|docx?)$/i, '');

export type WordErrorCode = 'offline' | 'signin' | 'too_large' | 'unavailable' | 'failed';
export class WordError extends Error {
  constructor(public code: WordErrorCode) { super(code); }
}

/** The Word file converted to PDF, as a File with the original name; throws a WordError. */
export async function wordToPdf(file: File): Promise<File> {
  if (!navigator.onLine) throw new WordError('offline');
  if (!currentUser()) throw new WordError('signin');
  try {
    const r = await callBytes('/convert/pdf', { method: 'POST', body: file, headers: { 'Content-Type': 'application/octet-stream' } });
    const bytes = await r.arrayBuffer();
    const pdf = new File([bytes], file.name, { type: 'application/pdf', lastModified: file.lastModified });
    sources.set(pdf, await sha256Hex(new Uint8Array(await file.arrayBuffer())));
    return pdf;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 0) throw new WordError('offline');
      if (e.status === 401) throw new WordError('signin');
      if (e.status === 413) throw new WordError('too_large');
      if (e.status === 503) throw new WordError('unavailable');
    }
    throw new WordError('failed');
  }
}
