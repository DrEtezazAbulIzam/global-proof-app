// Copy the ONNX Runtime WebAssembly files into public/ort so the app never loads them from a CDN.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const dirs = ['node_modules', '../../node_modules'].map((d) => resolve(d, 'onnxruntime-web/dist'));
const dist = dirs.find((d) => existsSync(join(d, 'ort-wasm-simd-threaded.wasm')));
if (!dist) throw new Error('onnxruntime-web not installed');
mkdirSync('public/ort', { recursive: true });
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'])
  cpSync(join(dist, f), join('public/ort', f));
console.log('copied ONNX Runtime files from', dist);

// pdf.js: the 14 standard PDF fonts and character maps, so documents that do not embed their fonts
// (Times, Helvetica, Courier…) are drawn with the right letter widths and the error boxes line up
const pdfDirs = ['node_modules', '../../node_modules'].map((d) => resolve(d, 'pdfjs-dist'));
const pdf = pdfDirs.find((d) => existsSync(join(d, 'standard_fonts')));
if (!pdf) throw new Error('pdfjs-dist not installed');
for (const sub of ['standard_fonts', 'cmaps']) cpSync(join(pdf, sub), join('public/pdfjs', sub), { recursive: true });
console.log('copied pdf.js fonts and character maps from', pdf);
