# Tadqeeq — App

Proofreading of English PDF documents with levelled errors and a signed
proofreading report. One TypeScript codebase for web (PWA), Android and iOS.

## Layout
```
packages/core/   checking engine: PDF text + positions, Harper, GEC model (ONNX),
                 consistency rules, MQM classification, sampling, report
packages/i18n/   Arabic, English and Turkish texts (formal, neutral Arabic)
apps/web/        React app + PWA (also the admin pages); Capacitor wraps it in android/ and ios/
apps/landing/    public site in three languages, privacy and terms, sitemap, robots, SEO
```

## Checking levels (Editors Canada PES 2024)
| level | scope | runs |
|---|---|---|
| 1 Proofreading | spelling, punctuation, typos, layout | instant, on the device |
| 2 Copy editing | grammar, consistency, terminology, locale, style guide | instant, on the device |
| 3 Stylistic editing | clarity, flow, rewording | AI on Tadqeeq's own server (text only, deleted after) |
| 4 Structural editing | notes on organisation | AI on Tadqeeq's own server (text only, deleted after) |

Severity: Critical / Major / Minor / Neutral (MQM, ISO 5060:2024).

## Settings
- Package name: `com.medtechle.tadqeeq`
- URL: `https://tadqeeq.elcdt.com` (site `/`, `/en/`, `/tr/`; app `/app/`; `/verify/`, `/api/`)
- Support WhatsApp: +963 934 618 750

Engine benchmarks live in `tadqeeq-lab`.

## Development
```bash
npm install
npm run build                      # packages + web app
cd packages/core && npx vitest run # engine tests (uses the tadqeeq-lab test set)
TADQEEQ_MODELS_DIR=/path/to/models/v1 npm run dev -w @tadqeeq/web   # http://localhost:5173/app/
```

## Native apps
`npm run build:native -w @tadqeeq/web` then `npx cap sync` in `apps/web`. See `MOBILE.md`
(APK from GitHub Actions, signing, iPhone with Xcode).

## Status — complete
- Engine: PDF extraction (images ignored, text-less pages reported), Harper + GECToR, MQM classification,
  consistency rules, sampling, quality score. Held-out test set: 95% recall / 96% precision.
- Flow: sign in → choose the PDF (check starts) → results with a counter per level, the total, error types
  that can be left out, details in place → report preview → save (registered, QR verification).
- Levels 3-4 on the server with progress; standards page; live checking while typing; my statistics;
  history; account (devices, e-signature); support; administration (users, messages); dark mode; 3 languages.
- Public site with SEO; Android and iPhone projects with automatic Android builds.
