# Tadqeeq — App

Proofreading of English PDF documents with levelled errors and a signed
proofreading report. One TypeScript codebase for web (PWA), Android and iOS.

## Layout
```
packages/core/   checking engine: PDF text + positions, Harper, GEC model (ONNX),
                 consistency rules, MQM classification, sampling, report
packages/ui/     shared design system (Material 3, RTL Arabic + English, dark mode)
apps/web/        React app + PWA; Capacitor wraps it for android/ and ios/
apps/landing/    landing page, sitemap, SEO, privacy and terms pages
apps/admin/      admin dashboard (users, support tickets, statistics)
```

## Checking levels (Editors Canada PES 2024)
| level | scope | runs |
|---|---|---|
| 1 Proofreading | spelling, punctuation, typos, layout | on device, offline |
| 2 Copy editing | grammar, consistency, terminology, locale, style guide | on device, offline |
| 3 Stylistic editing | clarity, flow, rewriting (optional) | server |
| 4 Structural editing | notes on organisation (optional) | server |

Severity: Critical / Major / Minor / Neutral (MQM, ISO 5060:2024).

## Settings
- Package name: `com.medtechle.tadqeeq`
- URL: `https://tadqeeq.elcdt.com` (`/app`, `/verify`, `/admin`, `/api`)
- Support WhatsApp: +963 934 618 750

Engine benchmarks live in `tadqeeq-lab`.

## Development
```bash
npm install
npm run build                      # packages + web app
cd packages/core && npx vitest run # engine tests (uses the tadqeeq-lab test set)
TADQEEQ_MODELS_DIR=/path/to/models/v1 npm run dev -w @tadqeeq/web   # http://localhost:5173/app/
```

## Status
- Engine (`packages/core`): PDF extraction, Harper + GECToR, MQM classification, consistency rules,
  sampling, quality score. Held-out test set: 95% recall / 96% precision.
- Web app (`apps/web`): upload, on-device check, review (accept / reject / edit / ignore all /
  dictionary), report (sample per level, score, reviewer, signature, date, QR, print to PDF),
  marked PDF export, Arabic / English / Turkish, light / dark, PWA.
- Next: accounts, history and report verification (`tadqeeq-server`), levels 3-4, Android/iOS packaging.
