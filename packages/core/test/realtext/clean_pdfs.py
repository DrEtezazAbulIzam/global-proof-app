# Clean, professionally edited text (ABC Science news, NLTK corpus) laid out as PDFs: one column and two columns.
import re, random, json
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Frame, PageTemplate, BaseDocTemplate
from reportlab.lib.styles import getSampleStyleSheet
from xml.sax.saxutils import escape
random.seed(7)
paras=[p.strip() for p in open('/tmp/corp/abc/science.txt', encoding='latin-1').read().split('\n') if len(p.split())>12]
st=getSampleStyleSheet()['BodyText']; st.fontName='Times-Roman'; st.fontSize=10.5; st.leading=13
def build(path, ps, cols):
    doc=BaseDocTemplate(path, pagesize=A4, leftMargin=50, rightMargin=50, topMargin=50, bottomMargin=50)
    w=(A4[0]-100); h=A4[1]-100
    if cols==1: frames=[Frame(50,50,w,h)]
    else: frames=[Frame(50,50,w/2-8,h), Frame(50+w/2+8,50,w/2-8,h)]
    doc.addPageTemplates([PageTemplate(frames=frames)])
    doc.build([Paragraph(escape(p), st) for p in ps])
docs=[]
start=random.randrange(0, len(paras)-400)
for i in range(10):
    ps=paras[start+i*40:start+i*40+40]
    build(f'clean{i}.pdf', ps, 1 if i%2==0 else 2)
    docs.append(len(' '.join(ps).split()))
print(docs, sum(docs))
