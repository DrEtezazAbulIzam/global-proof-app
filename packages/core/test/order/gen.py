"""Make PDFs whose correct reading order is known: the same article set in different layouts.

Layouts: one column; two columns; three columns; two columns under a full-width title and abstract;
two columns with a running header, page numbers and footnote; two columns with a boxed sidebar.
Each NAME.pdf gets NAME.truth.txt (the text in reading order; the running header, page number and the line printed in
the bottom margin are page furniture, which the extraction leaves out).
Usage: python3 gen.py OUT_DIR
"""
import os
import sys

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import BaseDocTemplate, Frame, FrameBreak, PageTemplate, Paragraph, Table, TableStyle
from reportlab.lib import colors

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
ss = getSampleStyleSheet()
body, head = ss['BodyText'], ss['Heading3']

TITLE = 'Early mobilisation after inguinal hernia repair: a prospective cohort study'
ABSTRACT = ('Objective: to describe recovery after day-case inguinal hernia repair. Design: prospective cohort in two '
            'teaching hospitals. Results: most patients walked within six hours and returned to normal activity within '
            'one week.')
SECTIONS = [
    ('Introduction', [
        'Inguinal hernia repair is among the most frequent operations in general surgery worldwide.',
        'Day-case surgery has become the standard of care in many health systems because it shortens hospital stay '
        'without raising the rate of complications.',
        'Little is known, however, about how quickly patients regain their usual activities after discharge.']),
    ('Methods', [
        'We enrolled adults who underwent elective open or laparoscopic mesh repair between January and December.',
        'Patients recorded pain, walking distance and return to work in a daily diary for four weeks.',
        'The primary outcome was the time to return to normal activity, defined by the patient.']),
    ('Results', [
        'Four hundred and twelve patients completed the diary and were included in the analysis.',
        'The median time to return to normal activity was seven days, and nearly all patients walked on the day of '
        'surgery.',
        'Wound infection occurred in nine patients and was treated with oral antibiotics in all cases.']),
    ('Discussion', [
        'Recovery after day-case hernia repair was fast and complications were uncommon.',
        'Clear advice at discharge may help patients resume activity sooner and with more confidence.',
        'Larger studies should compare open and laparoscopic techniques using the same patient-reported measures.']),
]
SIDEBAR = 'Key points: walking on the day of surgery is safe; most patients return to normal activity within a week.'
FOOTNOTE = 'Funding: none declared.'


def flow(sidebar=False):
    s, t = [], []
    for h, paras in SECTIONS:
        s.append(Paragraph(h, head)); t.append(h)
        for p in paras:
            s.append(Paragraph(p, body)); t.append(p)
        if sidebar and h == 'Methods':
            box = Table([[Paragraph(SIDEBAR, body)]], colWidths=[200])
            box.setStyle(TableStyle([('BOX', (0, 0), (-1, -1), 1, colors.black), ('BACKGROUND', (0, 0), (-1, -1), colors.lightgrey)]))
            s.append(box); t.append(SIDEBAR)
    return s, t


def build(name, ncol, title_block=False, furniture=False, sidebar=False):
    W, H = A4
    m, gap = 50, 18
    top = H - m - (110 if title_block else 0)
    cw = (W - 2 * m - gap * (ncol - 1)) / ncol
    frames = []
    if title_block:
        frames.append(Frame(m, top, W - 2 * m, 110, id='title'))
    for k in range(ncol):
        frames.append(Frame(m + k * (cw + gap), m + 30, cw, top - m - 30, id=f'c{k}'))

    def deco(c, d):
        if furniture:
            c.setFont('Helvetica', 8)
            c.drawString(m, H - 30, 'Journal of Day Surgery 2026')
            c.drawRightString(W - m, 25, str(d.page))
            c.drawString(m, m + 5, FOOTNOTE)

    doc = BaseDocTemplate(f'{out}/{name}.pdf', pagesize=A4, leftMargin=m, rightMargin=m, topMargin=m, bottomMargin=m)
    doc.addPageTemplates(PageTemplate(frames=frames, onPage=deco))
    story, truth = [], []
    if title_block:
        story += [Paragraph(TITLE, ss['Title']), Paragraph(ABSTRACT, body), FrameBreak()]
        truth += [TITLE, ABSTRACT]
    s, t = flow(sidebar)
    story += s; truth += t
    doc.build(story)
    open(f'{out}/{name}.truth.txt', 'w').write('\n'.join(truth) + '\n')


build('one-column', 1)
build('two-columns', 2)
build('three-columns', 3)
build('title-then-two-columns', 2, title_block=True)
build('two-columns-header-footer', 2, title_block=True, furniture=True)
build('two-columns-sidebar', 2, sidebar=True)
print('ok')
