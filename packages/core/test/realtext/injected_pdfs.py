# Known errors put into clean text, each sentence also naming a person (the name must never be changed).
import random, json, re
from reportlab.lib.pagesizes import A4
from reportlab.platypus import Paragraph, Frame, PageTemplate, BaseDocTemplate
from reportlab.lib.styles import getSampleStyleSheet
from xml.sax.saxutils import escape
random.seed(11)
paras=[p.strip() for p in open('/tmp/corp/abc/science.txt', encoding='latin-1').read().split('\n') if 15 < len(p.split()) < 45]
sents=paras[5000:5600]
arab=['Abdulkader','Alsaleh','Etezaz','Mohammad','Hamzeh','Ghazal','Rawan','Yazan','Bashar','Kinan','Tasnim','Maysaa','Obaida','Haytham','Lujain','Moatasem','Zeinab','Qutaiba','Shahd','Wael']
male=[l.strip() for l in open('/tmp/corp/names/male.txt') if l.strip() and not l.startswith('#')]
female=[l.strip() for l in open('/tmp/corp/names/female.txt') if l.strip() and not l.startswith('#')]
def name(): return random.choice(arab+random.sample(male,5)+random.sample(female,5))
TYPO_WORDS=['because','research','different','between','government','environment','important','scientists','experiment','increase','species','results','several','analysis','evidence','development','temperature','significant','available','previous']
def typo(w):
    i=random.randrange(1,len(w)-2); k=random.choice(['swap','drop','double'])
    if k=='swap': return w[:i]+w[i+1]+w[i]+w[i+2:]
    if k=='drop': return w[:i]+w[i+1:]
    return w[:i]+w[i]+w[i:]
def apply(kind, s2):
    bad=None
    if kind=='typo':
        ws=[w for w in TYPO_WORDS if re.search(rf'\b{w}\b', s2)]
        if not ws: return None, s2
        else:
            w=random.choice(ws); t=typo(w)
            if t==w: return None, s2
            s2=re.sub(rf'\b{w}\b', t, s2, count=1); bad=t
    if kind=='double':
        m=re.search(r'\b(the|of|to|and|in|is|that)\b', s2)
        if not m: return None, s2
        s2=s2[:m.end()]+' '+m.group(1)+s2[m.end():]; bad=f'{m.group(1)} {m.group(1)}'
    if kind=='an':
        m=re.search(r'\ba ([bcdfgjklmnpqrstvwxyz]\w+)', s2)
        if not m: return None, s2
        s2=s2[:m.start()]+'an '+m.group(1)+s2[m.end():]; bad=f'an {m.group(1)}'
    if kind=='its':
        m=re.search(r"\bits\b", s2)
        if not m: m2=re.search(r"\bit's\b", s2)
        if m: s2=s2[:m.start()]+"it's"+s2[m.end():]; bad="it's"
        else: return None, s2
    if kind=='their':
        m=re.search(r"\btheir\b", s2)
        if not m: return None, s2
        s2=s2[:m.start()]+"there"+s2[m.end():]; bad='there'
    if kind=='agree':
        m=re.search(r"\b(scientists|researchers|results|studies|people) (are|have|were)\b", s2)
        if not m: return None, s2
        rep={'are':'is','have':'has','were':'was'}[m.group(2)]
        s2=s2[:m.start(2)]+rep+s2[m.end(2):]; bad=f'{m.group(1)} {rep}'
    if kind=='lower':
        s2=s2[0].lower()+s2[1:]; bad=s2.split()[0]
    if kind=='than':
        m=re.search(r"\b(more|less|better|greater|higher|lower) than\b", s2)
        if not m: return None, s2
        s2=s2[:m.end()-4]+'then'+s2[m.end():]; bad=f'{m.group(1)} then'

    return bad, s2
key=[]; out=[]
kinds=['typo','double','an','its','their','agree','lower','than']
for s in sents:
    n1=name(); n2=name()
    s2=f'{s} This was confirmed by {n1} {n2}.'
    bad=None
    for kind in random.sample(kinds, len(kinds)):
        b2, t2 = apply(kind, s2)
        if b2: bad, s2 = b2, t2; break
    if bad is None: continue
    out.append(s2); key.append({'kind':kind,'bad':bad,'names':[n1,n2],'sentence':s2})
    if len(out)>=240: break
st=getSampleStyleSheet()['BodyText']; st.fontName='Times-Roman'; st.fontSize=10.5; st.leading=13
for part in range(4):
    chunk=out[part*60:(part+1)*60]
    doc=BaseDocTemplate(f'inj{part}.pdf', pagesize=A4, leftMargin=50, rightMargin=50, topMargin=50, bottomMargin=50)
    w=A4[0]-100; h=A4[1]-100
    frames=[Frame(50,50,w,h)] if part%2==0 else [Frame(50,50,w/2-8,h), Frame(50+w/2+8,50,w/2-8,h)]
    doc.addPageTemplates([PageTemplate(frames=frames)])
    doc.build([Paragraph(escape(p), st) for p in chunk])
    json.dump(key[part*60:(part+1)*60], open(f'inj{part}.json','w'), ensure_ascii=False)
from collections import Counter
print(len(out), Counter(k['kind'] for k in key))
