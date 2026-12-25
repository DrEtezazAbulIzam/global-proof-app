"""Write the test article: a two-column A4 PDF with known errors (one per category) and a name and reference
that must never be corrected; the same article as a Word file when the name ends in .docx (python-docx).
Usage: python3 fixture.py out.pdf | out.docx"""
import sys

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import BaseDocTemplate, Frame, PageTemplate, Paragraph

# (wrong, right) pairs the check must find
ERRORS = [
    ('recieved', 'received'),          # spelling
    ('The patients was', 'The patients were'),  # agreement
    ('a infection', 'an infection'),   # article
    ('the the', 'the'),                # repetition
]
NEVER = ['Abul-Izam', 'Smyth J, Kowalsky P.']  # a name and a reference: must not be flagged

TEXT = [
    'Background',
    'Inguinal hernia repair is one of the most common operations in general surgery. '
    'All patients recieved a standard dose of antibiotics before the operation.',
    'Methods',
    'The patients was followed for twelve months after surgery. A infection of the wound was recorded '
    'when the surgeon saw redness and discharge. Data were collected by the the research nurse and checked '
    'by Dr Abul-Izam before analysis.',
    'Results',
    'Recurrence was rare and most complications were minor. Pain scores fell steadily during the first month.',
    'References',
    '1. Smyth J, Kowalsky P. Outcomes of mesh repair. Hernia. 2020;24:101-9.',
]


def main(out):
    s = getSampleStyleSheet()
    doc = BaseDocTemplate(out, pagesize=A4, leftMargin=50, rightMargin=50, topMargin=60, bottomMargin=60)
    w = (A4[0] - 100 - 20) / 2
    h = A4[1] - 120
    doc.addPageTemplates(PageTemplate(frames=[Frame(50, 60, w, h, id='l'), Frame(70 + w, 60, w, h, id='r')]))
    story = [Paragraph(t, s['Heading3'] if len(t) < 20 else s['BodyText']) for t in TEXT]
    doc.build(story)


def word(out):
    from docx import Document
    d = Document()
    for t in TEXT:
        if len(t) < 20:
            d.add_heading(t, level=2)
        else:
            d.add_paragraph(t)
    d.save(out)


if __name__ == '__main__':
    (word if sys.argv[1].lower().endswith('.docx') else main)(sys.argv[1])
