# Benchmarks

How to run everything: `bash scripts/test-all.sh --all` (summary in `test-results.md`).

## GEC (ERRANT v3, span-based correction, Light level on the device)

| Set | Version | Precision | Recall | F0.5 | Detection precision |
|---|---|---|---|---|---|
| BEA-2019 dev (350 essays) | before 2026-12-24 | 0.546 | 0.189 | 0.396 | 0.747 |
| BEA-2019 dev | 2026-12-24 | 0.621 | 0.200 | 0.437 | 0.778 |
| JFLEG test (748 sentences, 4 refs) | before 2026-12-24 | 0.702 | 0.368 | 0.594 | 0.906 |
| JFLEG test | 2026-12-24 | 0.722 | 0.377 | 0.610 | 0.915 |
| JFLEG test | 2026-12-24, GECToR roberta-large (not used) | 0.741 | 0.390 | 0.628 | — |

The app favours precision (F0.5) and leaves style and word choice to the Medium and Heavy levels, so recall on
learner essays is low by design. roberta-large gains 1.8 F0.5 points on JFLEG at 5.7× the time; its weights,
like the base model's, are for non-commercial use only.

Fixes found by these benchmarks (2026-12-24):
- Harper's insertions were applied as replacements ("For example" → "," instead of "For example,";
  "apples,oranges" → "apples oranges" instead of "apples, oranges").
- GECToR joined clitics with a space ("year 's") and reported tags that change nothing.
- GECToR int8 gave a sentence a different verdict depending on the sentences batched with it (the activation scale
  is set over the whole batch): "The patients was followed" was missed inside an article. Now one sentence per run;
  results match the fp32 model.

## Lab answer keys (PDF, medical/academic/business, level 1–2)

| Set | Recall | Precision |
|---|---|---|
| generated | 1.000 | 0.966 |
| heldout | 0.988 | 0.976 |

Earlier figures (precision 0.988 / 0.983, recall 1.000) were partly due to the batching effect above: the fp32 model
gives the current figures.

## PDF reading order (normalized edit distance, as OmniDocBench)

Six layouts (one to three columns, title block, running header and footer, sidebar box): mean 0.000.

## End to end

35 checks, phone and desktop, Arabic / English / Turkish, dashboard: all pass.
