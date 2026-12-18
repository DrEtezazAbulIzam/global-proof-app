import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

// During development the model files are served from a local folder
// (production: the Nginx container serves /models/).
const MODELS_DIR = process.env.GLOBAL_PROOF_MODELS_DIR;
// VITE_NATIVE=1: build for the Android / iOS app (Capacitor): relative paths, no service worker
const NATIVE = process.env.VITE_NATIVE === '1';

const isolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  base: NATIVE ? './' : '/app/',
  plugins: [
    react(),
    {
      name: 'dev-models',
      configureServer(server) {
        if (!MODELS_DIR) return;
        server.middlewares.use('/models/v1', (req, res, next) => {
          const file = join(MODELS_DIR, decodeURIComponent((req.url ?? '').split('?')[0]));
          if (!existsSync(file) || !statSync(file).isFile()) return next();
          res.setHeader('Content-Length', statSync(file).size);
          createReadStream(file).pipe(res);
        });
      },
    },
    VitePWA({
      disable: NATIVE,
      registerType: 'autoUpdate',
      // a new name: the old sw.js is still kept by Cloudflare, this one is never cached (nginx)
      filename: 'sw-2.js',
      injectRegister: 'inline', // in the page itself: a separate registerSW.js could be kept by Cloudflare
      includeAssets: ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'icon-32.png'],
      manifest: {
        name: 'Global-Proof',
        short_name: 'Global-Proof',
        description: 'English proofreading with a signed report',
        start_url: '/app/',
        scope: '/app/',
        display: 'standalone',
        background_color: '#FFFFFF',
        theme_color: '#311B42',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // app shell is cached for offline use; the model is cached separately by the app
        globPatterns: ['**/*.{js,css,html,svg,png,wasm,mjs,woff2,pfb,ttf}'],
        // ONNX Runtime copies pulled in by the tokenizer library are not used (we load /app/ort/)
        globIgnores: ['**/assets/ort-wasm-*', '**/ort/*jsep*'],
        maximumFileSizeToCacheInBytes: 40 * 1024 * 1024,
        navigateFallback: '/app/index.html',
        // the offline model can be downloaded by the browser itself, in the background (bg-fetch.js)
        importScripts: ['bg-fetch.js'],
      },
    }),
  ],
  server: { headers: isolation },
  preview: { headers: isolation },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['onnxruntime-web', 'harper.js'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 5000, outDir: NATIVE ? 'dist-native' : 'dist' },
});
