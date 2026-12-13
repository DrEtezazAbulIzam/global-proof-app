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
