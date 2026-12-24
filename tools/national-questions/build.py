"""Turns the collected questions (collect.py) into what the app reads.

  python3 tools/national-questions/build.py <folder with items.json>

Keeps multiple-choice questions whose words, choices and results can all be read, with at most one drawing.
Leaves out anything that isn't the test makers' own to share (quoted passages, photographs, atlas pages) or
that has gone out of date. Writes packages/content/national/questions.json and apps/app/public/national/.
"""
import os,subprocess,time
import json,re,html,sys,collections
from html.parser import HTMLParser
SRC=sys.argv[1]
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..')
v=json.load(open(os.path.join(SRC,'items.json')))
SUP=str.maketrans('0123456789-+n','⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿ'); SUB=str.maketrans('0123456789','₀₁₂₃₄₅₆₇₈₉')
FR={'1/2':'½','1/3':'⅓','2/3':'⅔','1/4':'¼','3/4':'¾','1/5':'⅕','1/8':'⅛','3/8':'⅜','5/8':'⅝','7/8':'⅞'}
class P(HTMLParser):
    """HTML of a question to blocks: paragraphs, tables, pictures. Choices come out on their own."""
    def __init__(s):
        super().__init__(convert_charrefs=True); s.blocks=[]; s.buf=''; s.table=None; s.row=None; s.cell=None; s.st=[]; s.odd=set(); s.math=0
    def flush(s):
        t=re.sub(r'\s+',' ',s.buf.replace('\xa0',' ')).strip(); s.buf=''
        if t: s.blocks.append({'p':t})
    def add(s,t):
        if s.cell is not None: s.cell+=t
        else: s.buf+=t
    def handle_starttag(s,t,a):
        a=dict(a)
        if t=='table':
            if s.table is not None: s.odd.add('nested-table')
            s.flush(); s.table=[]
        elif t=='tr' and s.table is not None: s.row=[]
        elif t in('td','th') and s.row is not None: s.cell=''; 
        elif t=='img': 
            if s.cell is not None: s.odd.add('img-in-table')
            s.flush(); s.blocks.append({'img':a.get('src'),'alt':(a.get('alt') or '').strip(),'w':a.get('width'),'h':a.get('height')})
        elif t in('p','div','br','li','ul','ol'): 
            if s.cell is None: s.flush()
            else: s.cell+=' '
        elif t in('sup','sub','msup','msub','mfrac','msqrt','mrow','mn','mi','mo','math','mtext','mstyle','mspace','mfenced'):
            if t in('msub','mfenced'): s.odd.add(t)
            s.st.append([t,len(s.cell) if s.cell is not None else len(s.buf),[]])
        elif t not in('span','b','i','strong','em','u','tbody','thead','font','center','h1','h2','h3','h4','a','col','colgroup','hr','big','small','caption'): s.odd.add(t)
        if a.get('class')=='calc_ques': s.odd.add('CALC')
    def cur(s): return s.cell if s.cell is not None else s.buf
    def setcur(s,x):
        if s.cell is not None: s.cell=x
        else: s.buf=x
    def handle_endtag(s,t):
        if t=='table' and s.table is not None:
            rows=[r for r in s.table if any(c for c in r)]
            if rows: s.blocks.append({'table':rows})
            s.table=None; s.row=None
        elif t=='tr' and s.row is not None: s.table.append(s.row); s.row=None
        elif t in('td','th') and s.cell is not None: s.row.append(re.sub(r'\s+',' ',s.cell.replace('\xa0',' ')).strip()); s.cell=None
        elif t in('p','div','li'):
            if s.cell is None: s.flush()
        elif s.st and any(x[0]==t for x in s.st):
            while True:
                top=s.st.pop(); 
                if top[0]==t: break
            c=s.cur(); body=c[top[1]:]; pre=c[:top[1]]
            parts=top[2]
            if t in('sup','sub'):
                m=body.strip(); tr=SUP if t=='sup' else SUB
                ok=all(ch in (('0123456789-+n') if t=='sup' else '0123456789') for ch in m)
                out=m.translate(tr) if ok else ('^'+m if t=='sup' else '_'+m)
                if not ok: s.odd.add(t+':'+m[:12])
            elif t=='mfrac' and len(parts)==2:
                a,b=[x.strip() for x in parts]; w=lambda x: x if re.fullmatch(r'[\w.]+',x) else '('+x+')'
                out=FR.get(a+'/'+b, w(a)+'/'+w(b))
                if re.search(r'\d\s*$',pre): out=(' '+out if out not in FR.values() else out)
            elif t=='msup' and len(parts)==2:
                m=parts[1].strip(); out=parts[0]+(m.translate(SUP) if all(ch in '0123456789-+n' for ch in m) else '^('+m+')')
            elif t=='msqrt': out='√'+(body if len(body.strip())<2 or body.strip().isalnum() else '('+body+')')
            elif t=='mo': 
                m=body.strip(); out=' '+m+' ' if m in '+−-=<>≤≥×÷·' and m else m+(' ' if m==',' else '')
            else: out=body
            s.setcur(pre+out)
            if s.st: s.st[-1][2].append(out)
    def handle_data(s,d):
        if s.table is not None and s.cell is None: return
        s.add(d)
def parse(h):
    p=P(); p.feed(h); p.flush(); return p.blocks,p.odd
STALE={'P062701'}  # who is President now
FOUNDING={'P040107','P040804'}  # quote the Declaration of Independence
AREAS={'Number Properties and Operations':'Numbers and operations','Data Analysis, Statistics, and Probability':'Data and chance','Earth and Space Sciences':'Earth and space','Life Science':'Living things','Physical Science':'Matter, forces and energy','Foundations of American System':'How American government began','Govt Embodiment Amer Democracy':'How the government works','Roles of Citizens':'Being a citizen','Define Civic Life, Politics, Government':'What government is for','US Relationship to Other Nations':'The US and the world','Space and Place':'Maps and places','Environment and Society':'People and the land','Spatial Dyn. & Connections':'How places connect'}
# Every picture was looked at. These science drawings are the test makers' own; the photographs and stock
# pictures in the rest belong to others, so those questions stay out. All the math drawings are fine.
DRAWN=set('''K034801 K035101 K035401 K036001 K060801 K061101 K061401 K085101 K089701 K089702 K107601 K031601 K031605 K031612 K036501 K036901 K038001 K038002 K042701 K042702 K042703 K042801 K046201 K046901 K047501 K116001 K116201 K117301 K119401 K119601 K120101 K156301 K156701'''.split())
# Newer questions come as one picture of the whole screen, choices and all.
WHOLE=set('''P063301 P069201 K078103 K078201 K078601 K085801 K106501 K108501 K109301 K109901 K111201 K111301 K155401 K166801 K209201 K210801 K212101 K212601 SCCC01116N01RK0 SCCC01128N01RK0 SCCC01140N01RK0 SCCC01140N02RK0 SCCC01240N01RK0 SCCC01559N01RK0 SCCC01673N01RK0'''.split())
def results(x,n=None):
    np={k.replace('*','').strip():v for k,v in x['np'].items()}; right=[k.replace('*','').strip() for k in x['np'] if '*' in k]
    L='ABCDE'[:n] if n else ''.join(l for l in 'ABCDE' if l in np)
    return (L,right[0],[np[l] for l in L]) if len(right)==1 and right[0] in L and len(L)>=4 and all(l in np for l in L) else None
def whole(x,h):
    """A question that is one picture: the picture, what it says for a screen reader, and lettered choices."""
    nid=x['naepId'].strip(); m=re.findall(r'<img src="([^"]+)" alt="(.*?)" title',h,flags=re.S); r=results(x)
    if not(x['sub']=='MAT' or nid in WHOLE) or len(m)!=1 or not r: return None
    alt=re.sub(r'\s+',' ',html.unescape(m[0][1])); alt=re.sub(r'\s*\(\s*correct (response|answer)\s*\)','',alt,flags=re.I)
    alt=re.sub(r'^Screen ?shot of an? (interactive question|eNAEP \w+ item)\.?\s*','',alt,flags=re.I).strip()
    if len(alt)<30 or re.search(r'correct',alt,re.I) or not re.search(r'\bA\s*[.)=:]?\s',alt): return None
    return dict(id=f"{nid}-{x['grade']}",subject={'MAT':'math','SCI':'science'}.get(x['sub'],'social'),grade=int(x['grade']),year=int(re.search(r'\d{4}',str(x['year'])).group()),area=AREAS.get(x['area'],x['area']),whole=True,ask=[{'img':m[0][0],'alt':alt}],choices=list(r[0]),answer=r[0].index(r[1]),percent=r[2])
AREAS['']='American history'
seen=set(); out=[]; why=collections.Counter()
for tid,x in v.items():
    h=x['html'] or ''; no=lambda w: why.update([w])
    h=re.sub(r'<div class="calc_ques">.*?</div>','',h,flags=re.S)
    m=re.split(r'<div class="distractors">',h)
    if len(m)!=2:
        o=whole(x,h)
        if o and (o['id'],) not in seen:
            seen.add((o['id'],))
            if 'Calculator: Yes' in (x['title2'] or ''): o['calculator']=True
            out.append(o)
        else: no('whole image')
        continue
    q,odd=parse(m[0])
    opts=re.split(r'<div[^>]*>\s*([A-E])\.\s',m[1]); 
    ch=[]
    for i in range(1,len(opts),2):
        b,o=parse(opts[i+1]); odd|=o; ch.append(b)
    if len(ch)<4: no('choices'); continue
    if any(len(b)!=1 or 'p' not in b[0] for b in ch): no('picture choices'); continue
    ch=[b[0]['p'] for b in ch]
    np={k.replace('*','').strip():n for k,n in x['np'].items()}; right=[k.replace('*','').strip() for k in x['np'] if '*' in k]
    L='ABCDE'[:len(ch)]
    if len(right)!=1 or right[0] not in L or any(l not in np for l in L): no('no percents'); continue
    imgs=[b for b in q if 'img' in b]
    if imgs and x['sub']!='MAT' and x['naepId'].strip() not in DRAWN: no('picture, not math'); continue
    if len(imgs)>1: no('many pictures'); continue
    if imgs and len(imgs[0]['alt'])<12: no('picture without words'); continue
    if odd-{'CALC'}: no('odd '+','.join(sorted(odd))[:40]); continue
    if not any('p' in b for b in q): no('no words'); continue
    nid=x['naepId'].strip()
    words=' '.join(p.get('p','') for p in q)
    if nid in STALE: no('out of date'); continue
    if 'Atlas' in words or 'atlas' in words or 'PDF' in words: no('atlas'); continue
    if x['sub']!='MAT' and nid not in FOUNDING and (len(words)>420 or re.search(r'[\u2014-]\s*[A-Z][a-z]+ [A-Z]',words) or 'passage' in words or 'quotation' in words or 'article' in words or 'excerpt' in words): no('quoted passage'); continue
    # "Question refers to ..." headed a group of questions; on its own it says nothing
    q=[p for p in q if not re.match(r'Questions? (refers?|is|are|\d).{0,120}$',p.get('p',''))]
    if not q or 'p' not in q[-1] and not any('p' in p for p in q): no('no words'); continue
    q=[{'p':p['p'].replace('(x + 6)>','(x + 6)').replace(' ,',',').replace(' ?','?').replace(' .','.')} if 'p' in p else p for p in q]
    key=(nid,x['grade'])
    if key in seen: no('twice'); continue
    seen.add(key)
    o=dict(id=f"{nid}-{x['grade']}",subject={'MAT':'math','SCI':'science'}.get(x['sub'],'social'),grade=int(x['grade']),year=int(re.search(r'\d{4}',str(x['year'])).group()),area=AREAS.get(x['area'],x['area']),ask=q,choices=ch,answer=L.index(right[0]),percent=[np[l] for l in L])
    if 'Calculator: Yes' in (x['title2'] or ''): o['calculator']=True
    out.append(o)
D=os.path.join(ROOT,'apps/app/public/national'); os.makedirs(D,exist_ok=True); used=set(); good=[]
for o in out:
    ok=True
    for p in o['ask']:
        if 'img' not in p: continue
        name=o['id']+'.png'; f=os.path.join(D,name); url=p['img']
        if not os.path.exists(f) and url.startswith('https://www.nationsreportcard.gov/'):
            r=subprocess.run(['curl','-sS','--max-time','60','-o',f+'.new',url]); time.sleep(0.4)
            if r.returncode==0 and os.path.exists(f+'.new'): os.replace(f+'.new',f)
        head=open(f,'rb').read(12) if os.path.exists(f) else b''
        if not head.startswith((b'\x89PNG',b'GIF8',b'\xff\xd8')): ok=False; why.update(['picture missing']); continue
        size=subprocess.run(['sips','-g','pixelWidth','-g','pixelHeight',f],capture_output=True,text=True).stdout
        w,h2=[int(n) for n in re.findall(r'pixel(?:Width|Height): (\d+)',size)]
        p.update(img=name,w=w,h=h2); used.add(name)
    if ok: good.append(o)
for f in os.listdir(D):
    if f not in used: os.remove(os.path.join(D,f))
good.sort(key=lambda o:(o['subject'],o['grade'],o['id']))
json.dump(good,open(os.path.join(ROOT,'packages/content/national/questions.json'),'w'),ensure_ascii=False,indent='\t')
print(len(good),why.most_common()); print(collections.Counter((o['subject'],o['grade']) for o in good)); print(collections.Counter((o['subject'],o['area']) for o in good))
