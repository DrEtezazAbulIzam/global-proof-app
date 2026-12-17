# Checking on real, edited text

Two tests that do not depend on our own examples:

1. **Clean text** (`clean_pdfs.py`): 10 PDFs (one and two columns, ~10,000 words) of professionally edited
   science news (ABC Science, NLTK `abc` corpus, from github.com/nltk/nltk_data). Every finding on this text is
   reviewed by hand: a real slip in the source, or a false alarm. Each false alarm found this way becomes a rule
   in `falseAlarm()` (src/check.ts) and a unit test in `test/reviewed.test.ts`.
2. **Known errors** (`injected_pdfs.py`): 240 sentences from the same corpus, each with one known error
   (misspelling, doubled word, a/an, its/it's, their/there, small letter at a sentence start) and two people's
   names (Arabic and English). `npx tsx test/inject.ts /tmp/rt/inj0 … inj3` reports how many errors are found,
   by kind, and any name that a finding would change (must be 0).

Setup: download `abc.zip` and `names.zip` from nltk_data `packages/corpora/` into /tmp/corp, unzip, then
`python3 clean_pdfs.py` and `python3 injected_pdfs.py` in /tmp/rt (reportlab needed).

Last run (2026-12-17): clean text 58 → 28 findings, most of the remaining are real slips in the source;
known errors 224 of 225 real ones found; names changed 0; heldout recall 1.0 / precision 0.988.
