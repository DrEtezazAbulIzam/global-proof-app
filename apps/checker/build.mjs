// Builds the server's checker into out/: server.mjs (our code, with the core bundled in), package.json
// (the three engine packages, exact versions) and the dictionaries. global-proof-api/checker/ is a copy of out/.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url).pathname;
const ver = (p) => JSON.parse(readFileSync(`${root}node_modules/${p}/package.json`, 'utf8')).version;
const deps = ['harper.js', 'onnxruntime-web', '@huggingface/transformers'];
rmSync('out', { recursive: true, force: true });
mkdirSync('out', { recursive: true });
const esbuild = process.env.ESBUILD ?? `${root}node_modules/.bin/esbuild`;
execFileSync(esbuild, ['src/server.ts', '--bundle', '--platform=node', '--format=esm', '--target=node22',
  '--outfile=out/server.mjs', ...deps.map((d) => `--external:${d}`), '--external:harper.js/*', '--external:onnxruntime-web/*'], { stdio: 'inherit' });
writeFileSync('out/package.json', JSON.stringify({ name: 'global-proof-checker', private: true, type: 'module',
  dependencies: Object.fromEntries(deps.map((d) => [d, ver(d)])) }, null, 2) + '\n');
cpSync(`${root}apps/web/public/dict`, 'out/dict', { recursive: true });
console.log('out/ ready');
