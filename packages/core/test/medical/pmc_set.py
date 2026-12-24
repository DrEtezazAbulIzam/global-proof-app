"""Medical reference set from published articles (PubMed Central open-access subset, licence CC BY / CC0).

1. 20 clinical articles (at most one per journal) are set as two-column A4 PDFs: clean/NAME.pdf.
   Published, edited text: what the app finds here is a false alarm, or a slip the journal let through.
2. The same articles with known errors put in (12 per article, kinds as in real writing): injected/NAME.pdf with
   injected/NAME.key.json in the format test/bench.ts reads, so recall and precision come from one command.
3. sources.json: each article's PMC number, citation and licence (CC BY asks for the source to be named).

Data: one shard of the Hugging Face dataset TomTBT/pmc_open_access_section (config "commercial").
Usage: python3 pmc_set.py SHARD.arrow OUT_DIR
"""
import json
import os
import random
import re
import sys
from xml.sax.saxutils import escape

import pyarrow as pa
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import BaseDocTemplate, Frame, PageTemplate, Paragraph

shard, out = sys.argv[1], sys.argv[2]
random.seed(24)
for d in ('clean', 'injected'):
    os.makedirs(f'{out}/{d}', exist_ok=True)
try:
    t = pa.ipc.open_stream(open(shard, 'rb')).read_all()
except Exception:
    t = pa.ipc.open_file(shard).read_all()
rows = t.to_pylist()

CLINICAL = re.compile(r'\b(patients?|surg\w+|clinical|hospital|randomi[sz]ed|treatment|diagnos\w+|cohort)\b', re.I)
SECTIONS = ['introduction', 'methods', 'results', 'discussion', 'conclusion']


def clean(s: str) -> str:
    s = s.replace('\u2010', '-').replace('\u2011', '-')  # hyphen characters the PDF font lacks (they printed as "n")
    # figure, table and section numbers keep their place ("Fig.  1  and  2 )" → "Fig. 1 and 2)") …
    s = re.sub(r'\b(?:Figs?\.|Figures?|Tables?|Sect\.|Sections?|Eqn\.)\s+\d+[A-Za-z]?(?:\s*(?:,|and|–|-)\s*\d+[A-Za-z]?)*',
               lambda m: re.sub(r'\s+', ' ', m.group(0)), s)
    # … then the citation numbers left from the XML go ("matrix 39  (see")
    s = re.sub(r' (\d{1,3}(?:\s*[,–-]\s*\d{1,3})*)  ', ' ', s)
    s = re.sub(r'\[\s*\d{1,3}(?:\s*[,–-]\s*\d{1,3})*\s*\]', '', s)      # [12], [3–5]
    s = re.sub(r'\(\s*\)', '', s)
    s = re.sub(r'[ \t]+', ' ', s)
    s = re.sub(r'\s+([,.;:)\]])', r'\1', s)
    s = re.sub(r'([(\[])\s+', r'\1', s)
    return s.strip()


picked, journals = [], set()
for r in rows:
    if r['license'] not in ('CC BY', 'CC0') or r['retracted'] != 'no':
        continue
    j = (r['citation'] or '').split('.')[0]
    if j in journals:
        continue
    text = '\n'.join(r[k] for k in SECTIONS if r[k])
    words = len(text.split())
    if not (1800 <= words <= 5000) or not r['introduction'] or not r['discussion']:
        continue
    if len(CLINICAL.findall(r['introduction'] + r['methods'])) < 12:
        continue
    picked.append(r)
    journals.add(j)
    if len(picked) == 20:
        break

# ---- known errors, the kinds found in real manuscripts ----
TYPO_WORDS = ['patients', 'treatment', 'between', 'different', 'significant', 'analysis', 'previous', 'clinical', 'because',
              'however', 'results', 'surgery', 'increased', 'associated', 'compared', 'performed', 'received', 'included',
              'diagnosis', 'symptoms', 'outcomes', 'hospital', 'necessary', 'occurred', 'therefore', 'although']


def typo(w):
    i = random.randrange(1, len(w) - 2)
    k = random.choice(['swap', 'drop', 'double'])
    return w[:i] + w[i + 1] + w[i] + w[i + 2:] if k == 'swap' else w[:i] + w[i + 1:] if k == 'drop' else w[:i] + w[i] + w[i:]


RULES = [  # kind, pattern, replacement builder, level
    ('spelling', None, None, 1),
    ('doubled word', r'\b(the|of|to|and|in|was|with)\b(?= [a-z])', lambda m: f'{m.group(1)} {m.group(1)}', 1),
    ('a / an', r'\ban ([aeiou][a-z]{3,})', lambda m: f'a {m.group(1)}', 1),
    ('a / an', r'\ba ([bcdfgjklmnpqrstvwz][a-z]{3,})', lambda m: f'an {m.group(1)}', 1),
    ('agreement', r'\b(patients|participants|studies|results|authors|children|women|men) (were)\b', lambda m: f'{m.group(1)} was', 2),
    ('agreement', r'\b(patients|participants|studies|results|authors|children|women|men) (are)\b', lambda m: f'{m.group(1)} is', 2),
    ('agreement', r'\b(patients|participants|studies|results|authors) (have)\b', lambda m: f'{m.group(1)} has', 2),
    ('its / it\'s', r'\bits\b', lambda m: "it's", 1),
    ('their / there', r'\btheir\b', lambda m: 'there', 1),
    ('than / then', r'\b(more|less|higher|lower|greater|longer|shorter) than\b', lambda m: f'{m.group(1)} then', 1),
    ('number', r'\b(two|three|four|five|several|many) ([a-z]{4,}[^s\W])s\b', lambda m: f'{m.group(1)} {m.group(2)}', 2),
    ('sentence capital', r'(?<=\. )([A-Z])([a-z]{2,})\b', lambda m: m.group(1).lower() + m.group(2), 1),
]


def inject(text, n=12):
    key, used = [], []
    kinds = list(range(len(RULES)))
    tries = 0
    while len(key) < n and tries < 400:
        tries += 1
        kind, pat, fix, level = RULES[random.choice(kinds)]
        if kind == 'spelling':
            cands = [m for w in TYPO_WORDS for m in re.finditer(rf'\b{w}\b', text)]
            if not cands:
                continue
            m = random.choice(cands)
            bad = typo(m.group(0))
            if bad == m.group(0):
                continue
            s, e = m.span()
        else:
            cands = list(re.finditer(pat, text))
            if not cands:
                continue
            m = random.choice(cands)
            s, e = m.span()
            bad = fix(m)
        if any(s < b + 60 and a < e + 60 for a, b in used):   # one error per stretch of text
            continue
        orig = text[s:e]
        text = text[:s] + bad + text[e:]
        d = len(bad) - len(orig)
        used = [(a + (d if a > s else 0), b + (d if b > s else 0)) for a, b in used] + [(s, s + len(bad))]
        for k in key:
            if k['_s'] > s:
                k['_s'] += d
        key.append({'_s': s, 'erroneous': bad, 'original': orig, 'type': kind, 'level': level})
    for k in key:
        s = k.pop('_s')
        k['left'] = text[max(0, s - 40):s]
        k['right'] = text[s + len(k['erroneous']):s + len(k['erroneous']) + 40]
    return text, key


ss = getSampleStyleSheet()
body = ss['BodyText']
body.fontName, body.fontSize, body.leading = 'Times-Roman', 10, 12.5
head = ss['Heading4']


def pdf(path, title, paras):
    W, H = A4
    m, gap = 45, 16
    cw = (W - 2 * m - gap) / 2
    doc = BaseDocTemplate(path, pagesize=A4, leftMargin=m, rightMargin=m, topMargin=m, bottomMargin=m)
    doc.addPageTemplates(PageTemplate(frames=[Frame(m, m, cw, H - 2 * m), Frame(m + cw + gap, m, cw, H - 2 * m)]))
    story = [Paragraph(escape(title), ss['Heading3'])]
    for p in paras:
        story.append(Paragraph(escape(p), head if len(p) < 60 and not p.endswith('.') else body))
    doc.build(story)


sources, total_err, total_words = [], 0, 0
for r in picked:
    name = r['accession_id']
    paras = [clean(p) for k in SECTIONS if r[k] for p in r[k].split('\n') if p.strip()]
    paras = [p for p in paras if p]
    text = '\n'.join(paras)
    title = (r['citation'] or name)
    pdf(f'{out}/clean/{name}.pdf', title, paras)
    bad_text, key = inject(text)
    pdf(f'{out}/injected/{name}.pdf', title, bad_text.split('\n'))
    json.dump({'document': f'{name}.pdf', 'dialect': 'auto', 'errors': key},
              open(f'{out}/injected/{name}.key.json', 'w'), indent=1)
    sources.append({'pmc': name, 'pmid': r['pmid'], 'citation': r['citation'], 'license': r['license'], 'words': len(text.split())})
    total_err += len(key)
    total_words += len(text.split())
json.dump(sources, open(f'{out}/sources.json', 'w'), indent=1)
print(f'{len(picked)} articles, {total_words} words, {total_err} known errors')
