# Medical reference set

Real medical articles with every error marked by a reviewer, so precision and recall are measured on the writing the
app is for.

1. Put the PDFs in one folder, e.g. `/data/medset/`.
2. For each article: `npx tsx test/medical/sheet.ts /data/medset/a.pdf /data/medset/a.review.csv`
3. The reviewer opens the sheet in Excel and fills the `verdict` column for every finding: `1` a real error,
   `0` not an error. Each error the app missed goes on a new row (about 40 characters before it, the error, about
   40 characters after it, the correction, the type, the level, verdict `1`).
4. `npx tsx test/medical/keys.ts /data/medset/a.review.csv` writes `a.key.json`.
5. `npx tsx test/bench.ts /data/medset` gives precision and recall on the whole set, with every miss and false alarm.

Names, e-mail addresses and references are never errors, so they are never marked `1`.
