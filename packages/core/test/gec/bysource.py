"""Precision of each finding code against the gold edits, using ERRANT alignment.

Each finding is applied alone; its ERRANT edits count as correct when every one is in the gold edit set.
Usage: python3 bysource.py DATA_DIR NAME   (reads NAME.src.jsonl, NAME.out.jsonl, NAME.ref*.txt)
"""
import collections
import glob
import json
import sys

import errant

d, name = sys.argv[1], sys.argv[2]
ann = errant.load('en')
src = [json.loads(l) for l in open(f'{d}/{name}.src.jsonl')]
out = [json.loads(l) for l in open(f'{d}/{name}.out.jsonl')]
refs = [open(p).read().split('\n') for p in sorted(glob.glob(f'{d}/{name}.ref*.txt'))]

key = lambda e: (e.o_start, e.o_end, e.c_str)
stat = collections.defaultdict(lambda: [0, 0])
bad = collections.defaultdict(list)
for i, (s, o) in enumerate(zip(src, out)):
    text = ' '.join(s['text'].split())
    orig = ann.parse(text)
    gold = set()
    for r in refs:
        if r[i].strip():
            gold |= {key(e) for e in ann.annotate(orig, ann.parse(r[i]))}
    for f in o['f']:
        if f.get('fix') is None:
            continue
        one = ' '.join((s['text'][:f['s']] + f['fix'] + s['text'][f['e']:]).split())
        edits = [key(e) for e in ann.annotate(orig, ann.parse(one))]
        ok = bool(edits) and all(e in gold for e in edits)
        code = f['code'].split('.')[0] + '.' + f['code'].split('.')[1] if '.' in f['code'] else f['code']
        stat[code][0 if ok else 1] += 1
        if not ok and len(bad[code]) < 6:
            bad[code].append(f"{f['p']!r} -> {f['fix']!r}")
print(f"{'code':32} {'right':>6} {'wrong':>6} {'prec':>6}")
for c, (t, w) in sorted(stat.items(), key=lambda x: -sum(x[1])):
    print(f'{c:32} {t:6} {w:6} {t / (t + w):6.2f}   e.g. {"; ".join(bad[c][:3])}')
