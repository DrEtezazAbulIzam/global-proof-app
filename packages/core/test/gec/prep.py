"""Turn public GEC test sets into the plain files the benchmark uses.

BEA-2019 dev (W&I+LOCNESS, raw essays with character edits) and JFLEG test (4 references).
Usage: python3 prep.py DATA_DIR   (DATA_DIR holds wi_dev.parquet and jfleg_test.parquet)
Writes for each set: NAME.src.jsonl (input to run.ts), NAME.orig.txt, NAME.ref0.txt ... (one text per line).
"""
import ast
import json
import re
import sys

import numpy as np
import pandas as pd

d = sys.argv[1]


def one_line(s: str) -> str:
    return re.sub(r'\s+', ' ', s).strip()


def write(name, ids, origs, refs):
    with open(f'{d}/{name}.src.jsonl', 'w') as f:
        for i, o in zip(ids, origs):
            f.write(json.dumps({'id': i, 'text': o}) + '\n')
    open(f'{d}/{name}.orig.txt', 'w').write('\n'.join(origs) + '\n')
    for k, r in enumerate(refs):
        open(f'{d}/{name}.ref{k}.txt', 'w').write('\n'.join(r) + '\n')
    print(name, len(origs), 'texts,', len(refs), 'reference(s)')


# BEA-2019 dev: apply the gold character edits to the raw essay
wi = pd.read_parquet(f'{d}/wi_dev.parquet')
ids, origs, gold = [], [], []
for _, row in wi.iterrows():
    t = row['text']
    e = row['edits']
    if isinstance(e, str):
        e = eval(e, {'array': np.array, 'object': object})
    starts, ends, texts = list(e['start']), list(e['end']), list(e['text'])
    out, at = '', 0
    for s, en, c in sorted(zip(starts, ends, texts), key=lambda x: (x[0], x[1])):
        if s < at:
            continue
        out += t[at:s] + (c if c is not None else '')
        at = en
    out += t[at:]
    ids.append(row['id'])
    origs.append(one_line(t))
    gold.append(one_line(out))
write('bea19dev', ids, origs, [gold])

# JFLEG test: tokenized text, detokenized so the engine sees normal writing
from sacremoses import MosesDetokenizer
md = MosesDetokenizer(lang='en')
detok = lambda s: one_line(md.detokenize(s.split()))
jf = pd.read_parquet(f'{d}/jfleg_test.parquet')
origs = [detok(s) for s in jf['sentence']]
refs = [[], [], [], []]
for c in jf['corrections']:
    c = list(c)
    for k in range(4):
        refs[k].append(detok(c[k]) if k < len(c) and c[k].strip() else '')
write('jfleg', [str(i) for i in range(len(origs))], origs, refs)
