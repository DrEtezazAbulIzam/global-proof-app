# Global-Proof — App

Proofreading of English PDF documents with levelled errors and a signed
proofreading report. One TypeScript codebase for web (PWA), Android and iOS.

## Layout
```
packages/core/   checking engine: PDF text + positions, Harper, GEC model (ONNX),
                 consistency rules, MQM classification, sampling, report
packages/i18n/   Arabic, English and Turkish texts (formal, neutral Arabic)
apps/web/        React app (web version + Android/iPhone via Capacitor in android/ and ios/)
```

## The four repositories
| Repository | What | Server |
|---|---|---|
| **global-proof-app** (this one) | app code and engine; Android and iPhone builds (GitHub Actions) | — |
| global-proof-web | public site + web version of the app (built from this repository, as a submodule) + model files | Docker |
| global-proof-api | accounts, reports, verification, AI levels 3-4 | Docker |
| global-proof-dashboard | administration (users, reports, messages, score settings) | Docker |

Engine benchmarks live in `global-proof-lab`.

## Checking levels (Editors Canada PES 2024)
| level | scope | runs |
|---|---|---|
| 1 Proofreading | spelling, punctuation, typos, layout | instant, on the device |
| 2 Copy editing | grammar, consistency, terminology, locale, style guide | instant, on the device |
| 3 Stylistic editing | clarity, flow, rewording | AI on Global-Proof's own server (text only, deleted after) |
| 4 Structural editing | notes on organisation | AI on Global-Proof's own server (text only, deleted after) |

Severity: Critical / Major / Minor / Neutral (MQM, ISO 5060:2024).

## Quality score
Score = 100 − (sum of weights × 100 ÷ words). Default weights 10 / 5 / 1 / 0, pass from 99 (at most 1 penalty point per 100 words, e.g. 10 minor or 2 major errors per 1,000 words).
The platform default is set in the admin dashboard; each reviewer may change it for their own account
(unless the administration locks it), with a history of changes. The score is a suggested indicator for the reviewer
only: it is not printed on the report or shown on the verification page.

## Error types
The 12 types of the specification, in its order (spelling, subject–verb agreement, verb tense, articles, prepositions,
singular / plural, punctuation, capitalization, pronouns, repeated or missing words, spacing, consistency), plus
word choice, style (level 3) and structure (level 4): `packages/core/src/category.ts`.

## Settings
- Package name: `com.medtechle.globalproof`
- URL: `https://global-proof.elcdt.com` (site `/`, `/en/`, `/tr/`; app `/app/`; `/verify/`, `/api/`)
- Support WhatsApp: +963 934 618 750


## Development
```bash
npm install
npm run build                      # packages + web app
cd packages/core && npx vitest run # engine tests (uses the global-proof-lab test set)
GLOBAL_PROOF_MODELS_DIR=/path/to/models/v1 npm run dev -w @global-proof/web   # http://localhost:5173/app/
```

## Native apps
`npm run build:native -w @global-proof/web` then `npx cap sync` in `apps/web`. See `MOBILE.md`
(APK from GitHub Actions, signing, iPhone with Xcode).

## Status — complete
- Engine: PDF extraction (images ignored, text-less pages reported), Harper + GECToR, MQM classification,
  consistency rules, sampling, quality score. Held-out test set: 97.6% recall / 98.8% precision.
- Flow: sign in → choose the PDF (check starts) → results with a counter per level, the total, error types
  that can be left out, details in place → report preview → save (registered, QR verification).
- Levels 3-4 on the server with progress; standards page; live checking while typing; my statistics;
  history; account (devices, e-signature, score settings); support; dark mode; 3 languages.
- Administration is a separate site (global-proof-dashboard).
- Android and iPhone projects with automatic builds. The public site is in global-proof-web.
