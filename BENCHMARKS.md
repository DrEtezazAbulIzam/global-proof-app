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
| BEA-2019 dev | 2026-12-24, after the medical review | 0.624 | 0.206 | 0.444 | — |
| JFLEG test | 2026-12-24, after the medical review | 0.721 | 0.375 | 0.609 | — |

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

## Published medical articles (PubMed Central, CC BY / CC0)

20 clinical articles from 20 journals, 59,393 words (`test/medical/pmc_set.py`), set as two-column PDFs.

| Run | Known errors found (of 240) | Other findings on the 20 articles |
|---|---|---|
| first run | 208 (0.878) | 324 |
| after the review | 233 (0.971) | 168 |

What the first run showed and what was changed:
- whole paragraphs were not checked when a sentence mentioned a table ("as shown in Table 2. We …" was taken for a
  table caption); a misspelling after a two-letter abbreviation ("HS paitents") or after a capitalised opening word
  ending a Latin-looking name ("Whereas prevvious") was dropped;
- new rules: its after a preposition ("to it's underdiagnosis"), their after a preposition ("after there robotic
  revision"), a number before a singular noun ("two group,", "two third"), agreement after a number or an
  abbreviation ("23 participants has", "HS patients has", "Previous studies has");
- false alarms removed (each with a unit test in `test/published.test.ts`): units (mmHg, kU/L), names with capitals
  inside (mMDSCs, iTero), drug names on WHO INN stems (atezolizumab), names with accented letters (Hørsholm),
  figure panels ("Figure 1B" → "byte"), "needs" → "needs to", "to improved outcomes", deidentified → unidentified,
  "treatment effect" → affect, "all of whom", panel letters A/B inside a sentence, the index i, p-Chk1, AMA "ie,",
  hyphenated ranges when the document writes ranges with hyphens, labels like "PD ave,q1", "In addition to",
  quoted labels, inpatients, a graded scale ("very mild, mild").

The 168 other findings include slips the journals let through ("in order obtain", "potential alleviate",
"analyisis", "lenght", "a RCT", "et al..").

## Without the GECToR model ("check now without downloading")

| Set | With the model | Without the model |
|---|---|---|
| Medical articles, known errors found (of 240) | 233 (0.971) | 202 (0.842) |
| Lab heldout set, recall | 1.000 | 0.904 |

The figures shown in the app's question (97% / 84%) are the medical set's.

## Lab answer keys (PDF, medical/academic/business, level 1–2)

| Set | Recall | Precision |
|---|---|---|
| generated | 1.000 | 0.966 |
| heldout | 1.000 | 0.976 |

Earlier figures (precision 0.988 / 0.983, recall 1.000) were partly due to the batching effect above: the fp32 model
gives the current figures.

## PDF reading order (normalized edit distance, as OmniDocBench)

Six layouts (one to three columns, title block, running header and footer, sidebar box): mean 0.000.

## End to end

35 checks, phone and desktop, Arabic / English / Turkish, dashboard: all pass.
