# ProofLE — App

Proofreading of English PDF documents with levelled errors and a signed
proofreading report. One TypeScript codebase for web (PWA), Android and iOS.

## Planned layout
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
- Package name: `com.medtechle.proofle`
- URL: `https://proofle.elcdt.com` (`/app`, `/verify`, `/admin`, `/api`)
- Support WhatsApp: +963 934 618 750

Engine benchmarks live in `proofle-lab`.
