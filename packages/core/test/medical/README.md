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

## Without articles of our own: published articles (PubMed Central)

`pmc_set.py` builds a set from 20 published clinical articles of the PubMed Central open-access subset (licence CC BY
or CC0, at most one article per journal), from one shard of the Hugging Face dataset
`TomTBT/pmc_open_access_section` (config `commercial`):

```sh
python3 test/medical/pmc_set.py shard.arrow /data/medpmc
npx tsx test/bench.ts /data/medpmc/injected        # 240 known errors: recall, precision, every miss
for f in /data/medpmc/clean/*.pdf; do npx tsx test/dump.ts $f ${f%.pdf}.findings.json; done   # edited text
```

- `injected/`: the articles with 12 known errors each (spelling, doubled word, a/an, agreement, its/it's,
  their/there, than/then, singular after a number, small letter at a sentence start) and their answer keys.
- `clean/`: the articles as published; every finding there is reviewed: a slip the journal let through, or a false
  alarm to remove.
- `sources.json`: PMC number, citation and licence of each article (CC BY requires naming the source). The articles
  are not kept in the repository.
