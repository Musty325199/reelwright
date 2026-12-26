# python assets.py <project>   finds, downloads and prepares one real picture or clip per scene of a storyboard whose style is "real".
# Sources: Pixabay (key in PIXABAY_API_KEY, photos + clips) and Wikimedia Commons (public domain / CC only). Writes a/<scene>/…, assets.json, credits.txt
import sys,json,os,re,time,subprocess,io,html,urllib.request,urllib.parse,numpy as np,cv2
P=sys.argv[1]; J=json.load(open(P+'/storyboard.json')); MD=os.environ.get('FILM_MODELS',os.path.expanduser('~/film-models')); KEY=os.environ.get('PIXABAY_API_KEY') or os.environ.get('PIXABAY_KEY'); UA={'User-Agent':'Reelwright/1.0 (https://github.com/Musty325199/reelwright)'}
WIDE=J.get('format')=='16:9'; DOCU=WIDE; FPS=30; STOP=set('a an the of in on at and or to with for from old real photo picture image'.split())
def get(u,big=False):
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code in(429,503) and k<3: time.sleep(min(65,float(e.headers.get('X-RateLimit-Reset') or e.headers.get('Retry-After') or 3+6*k))+1); continue
            raise
def key_check():
    """Asked before anything else: with a refused key every search comes back empty and the film would be made of leftovers."""
    if not KEY: return 'The studio has no Pixabay key, so it cannot find pictures.'
    try: get(f'https://pixabay.com/api/?key={KEY}&q=court&per_page=3'); return ''
    except urllib.error.HTTPError as e:
        t=e.read().decode('utf8','replace')[:160]; print('pixabay said',e.code,t.replace(KEY,'***')); return 'Pixabay refuses the picture key of the studio.' if e.code in(400,401,403) and 'key' in t.lower() else ''
    except Exception as x: print('pixabay',type(x).__name__); return ''
if '--check' in sys.argv:
    why=key_check()
    if why: print(f'Error: {why} Get your key at pixabay.com/api/docs and save it in GitHub as PIXABAY_API_KEY, then approve again.'); sys.exit(4)
    print('pictures: Pixabay answers'); sys.exit(0)
SAID={}
toks=lambda s:{w.rstrip('s') for w in re.findall(r'[a-z0-9]{3,}',s.lower()) if w not in STOP}
def score(q,text): a,b=toks(q),toks(text); return len(a&b)/max(1,len(a))
def pixabay(q,kind):
    if not KEY: return []
    if (q,kind) in SAID: return [dict(c) for c in SAID[q,kind]]
    e='videos/' if kind=='clip' else ''; o='' if kind=='clip' else f"&image_type=photo&orientation={'horizontal' if WIDE else 'all'}&min_height=900"
    try: d=json.loads(get(f"https://pixabay.com/api/{e}?key={KEY}&q={urllib.parse.quote(q[:100])}&per_page=20&safesearch=true{o}"))
    except Exception as x: print('pixabay',type(x).__name__,getattr(x,'code','')); return []
    R=[]
    for i,h in enumerate(d.get('hits',[])):
        if kind=='clip':
            v=h['videos']; f=next((v[k] for k in('medium','small','large') if v.get(k,{}).get('url')),None)
            if f and h.get('duration',0)>=2: R.append(dict(kind='clip',url=f['url'],text=h['tags'],dur=h['duration'],th=f.get('thumbnail'),credit=f"Pixabay / {h['user']}",page=h['pageURL'],s=score(q,h['tags'])+.25-i*.02))
        else: R.append(dict(kind='photo',url=h['largeImageURL'],th=h.get('webformatURL'),text=h['tags'],credit=f"Pixabay / {h['user']}",page=h['pageURL'],s=score(q,h['tags'])+.2-i*.02))
    for c in R: c['m']=score(q,c['text'])
    SAID[q,kind]=R; return [dict(c) for c in R]
NOTPHOTO=re.compile(r'\b(emoji|emoticon|smiley|icon|vector|clipart|cartoon|illustration|3d|render|graphic|symbol|wallpaper|ai generated|ux|ui|wireframe|infographic|template)\b',re.I)
def commons(q):
    u='https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=12&gsrsearch='+urllib.parse.quote(q+' filetype:bitmap')+'&prop=imageinfo&iiprop=url|size|extmetadata|mime&iiurlwidth=1600'
    try: d=json.loads(get(u)).get('query',{}).get('pages',{})
    except Exception as x: print('commons',type(x).__name__,getattr(x,'code','')); return []
    R=[]
    for h in sorted(d.values(),key=lambda h:h.get('index',99)):
        i=h['imageinfo'][0]; m=i.get('extmetadata',{}); g=lambda k:html.unescape(re.sub(r'<[^>]+>','',str(m.get(k,{}).get('value','')))).strip(); lic=g('LicenseShortName')
        if not re.match(r'(public domain|pd|cc0|cc by( |-sa)|cc-by)',lic.lower()) or 'nc' in lic.lower().split('-') or min(i['width'],i['height'])<700 or i['mime'] not in('image/jpeg','image/png') or i['width']/i['height']>2.6 or (DOCU and i['width']/i['height']<1.2): continue
        t=h['title'][5:]; 
        if re.search(r'\b(map|diagram|logo|chart|flag|coat of arms|signature|page|scan|book|pdf|portrait|newspaper|poster|screenshot|software|interface|template|certificate|invoice|manuscript|drawing|painting|engraving|lithograph|postcard|stamp|icon|qr|barcode|exe|ui)\b',re.sub(r'[_.-]',' ',t.lower())): continue
        R.append(dict(kind='photo',url=i.get('thumburl') or i['url'],th=re.sub(r'/\d+px-','/330px-',i.get('thumburl') or '') or None,text=t+' '+g('ImageDescription')[:200],credit=f"{g('Artist')[:60] or 'Unknown'}, {lic}, Wikimedia Commons",page=i['descriptionurl'],m=score(q,t+' '+g('ImageDescription')[:200]),s=score(q,t+' '+g('ImageDescription')[:200])-h.get('index',9)*.02))
    return R
SES={}
def mask(rgb):
    import onnxruntime as ort
    if 'm' not in SES: SES['m']=ort.InferenceSession(MD+'/isnet-general-use.onnx',providers=['CPUExecutionProvider'])
    s=SES['m']; n=1024; x=cv2.resize(rgb,(n,n),interpolation=cv2.INTER_AREA).astype(np.float32)/255-.5; o=s.run(None,{s.get_inputs()[0].name:x.transpose(2,0,1)[None]})[0][0,0]; o=(o-o.min())/(o.max()-o.min()+1e-6); return cv2.resize(o,(rgb.shape[1],rgb.shape[0]),interpolation=cv2.INTER_CUBIC).clip(0,1)
FACE=None
def faces(a):
    # every face as x, y, w, h in 0..1. MTCNN (small ONNX models inside the pip package)
    global FACE
    if FACE is None:
        import types; sys.modules.setdefault('imghdr',types.ModuleType('imghdr')); cv2.cv2=cv2
        from mtcnn_ort import MTCNN
        FACE=MTCNN()
    s=800/max(a.shape[:2]); b=cv2.resize(a,None,fx=s,fy=s,interpolation=cv2.INTER_AREA) if s<1 else a; h,w=b.shape[:2]
    try: r=FACE.detect_faces(b[...,::-1].copy())
    except Exception as x: print('face finder:',type(x).__name__); return []
    return [[f['box'][0]/w,f['box'][1]/h,f['box'][2]/w,f['box'][3]/h] for f in r if f['confidence']>.95 and f['box'][3]/h>.045]
def framing(F,w,h,text,q,top_touch):
    """The box that must stay in the picture, or an error when the photo itself cuts the head."""
    if F:
        big=max(F,key=lambda f:f[2]*f[3]); near=[f for f in F if f[2]*f[3]>big[2]*big[3]*.45]; x0=min(f[0] for f in near); y0=min(f[1] for f in near); x1=max(f[0]+f[2] for f in near); y1=max(f[1]+f[3] for f in near)
        if y0-big[3]*.42<0: raise ValueError('the head is cut in the photo itself')
        ar=16/9 if WIDE else 9/16; cw=min(1,ar*h/w)
        if (x1-x0)*1.35>cw: x0,y0,x1,y1=big[0],big[1],big[0]+big[2],big[1]+big[3]      # a group too wide for the frame: keep the biggest face
        if (x1-x0)*1.35>cw or (y1-y0)*1.4>min(1,w/ar/h): raise ValueError('the face is too big for the frame')
        return [round(v,4) for v in (x0,y0,x1-x0,y1-y0)]
    if PEOPLE.search(text) and top_touch and not re.search(r'\b(hands?|feet|shoes|crowd|silhouette)\b',q,re.I): raise ValueError('a person without a head in the photo')
    return None
def photo(i,data,want,commons_=False,text='',q=''):
    a=cv2.imdecode(np.frombuffer(data,np.uint8),cv2.IMREAD_UNCHANGED)
    if a is None: raise ValueError('not a picture')
    if a.dtype!=np.uint8: a=(a/257).astype(np.uint8)
    if a.ndim==2: a=cv2.cvtColor(a,cv2.COLOR_GRAY2BGR)
    if a.shape[2]==4:      # see-through pictures hide torn colours under the clear part, so they get a plain dark backdrop
        al=a[...,3:].astype(np.float32)/255; a=(a[...,:3]*al+np.float32([44,36,32])*(1-al)).astype(np.uint8)
    F0=faces(a)
    if commons_ and F0: raise ValueError('shows a real person')
    h,w=a.shape[:2]; T=1500 if WIDE else 2100; k=T/h if not WIDE else 2100/w; k=min(k,2.4)
    if abs(k-1)>.05: a=cv2.resize(a,None,fx=k,fy=k,interpolation=cv2.INTER_AREA if k<1 else cv2.INTER_CUBIC)
    g=float(cv2.cvtColor(a,cv2.COLOR_BGR2GRAY).mean())      # lift pictures that would be too dark to read on a phone
    if g<82: e=max(.5,np.log(92/255)/np.log(max(g,12)/255)); a=cv2.LUT(a,(255*(np.arange(256)/255.)**e).clip(0,255).astype(np.uint8))
    a=cv2.addWeighted(a,1.35,cv2.GaussianBlur(a,(0,0),1.4),-.35,0); h,w=a.shape[:2]; d=f'{P}/a/{i}'; O=dict(type='photo',file=f'a/{i}/p.jpg',cx=.5,cy=.5); cv2.imwrite(d+'/p.jpg',a,[1,90]); fb=framing(F0,w,h,text,q,False)
    if fb: O.update(face=fb,cx=round(float(np.clip(fb[0]+fb[2]/2,.02,.98)),3),cy=round(float(np.clip(fb[1]+fb[3]*1.1,.05,.95)),3))
    try: m=mask(a[...,::-1].copy())
    except Exception as x: print('no cut-out:',type(x).__name__); return O
    m=np.clip((m-.35)/.4,0,1); area=float(m.mean()); m8=cv2.GaussianBlur(cv2.erode((m*255).astype(np.uint8),np.ones((3,3))),(0,0),1.2); ys,xs=np.where(m8>128)
    if not fb: framing([],w,h,text,q,float((m8[:max(3,h//200)]>128).mean())>.10)
    if area<.03 or not len(xs): return O
    x0,x1,y0,y1=xs.min(),xs.max(),ys.min(),ys.max(); O.update({} if fb else dict(cx=round(float(np.clip((x0+x1)/2/w,.2,.8)),3),cy=round(float(np.clip((y0+y1)/2/h,.35,.65)),3)))
    if area>.62: return O
    cv2.imwrite(d+'/fg.webp',np.dstack([a,m8]),[cv2.IMWRITE_WEBP_QUALITY,88]); O['fg']=f'a/{i}/fg.webp'
    edge=(m8[:,:4].mean()+m8[:,-4:].mean()+m8[:4].mean())/3
    n,lab,st,_=cv2.connectedComponentsWithStats((m8>128).astype(np.uint8)); solid=n>1 and st[1:,4].max()/max(1,(m8>128).sum())>.82 and area>.07
    if want=='cutout' and edge<12 and solid: O.update(type='cutout',box=[int(x0),int(y0),int(x1-x0),int(y1-y0)]); del O['file']; return O
    s=480/max(h,w); sm=cv2.resize(a,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); mm=cv2.dilate((cv2.resize(m8,(sm.shape[1],sm.shape[0]))>20).astype(np.uint8)*255,np.ones((9,9))); f=cv2.GaussianBlur(cv2.inpaint(sm,mm,7,cv2.INPAINT_TELEA),(0,0),2.5); f=cv2.resize(f,(w,h),interpolation=cv2.INTER_CUBIC); q=max(3,w//600); M=cv2.GaussianBlur(cv2.dilate(m8,np.ones((q*5,q*5))),(0,0),q*2); M3=cv2.merge([M]*3); bg=cv2.add(cv2.multiply(a,255-M3,scale=1/255.),cv2.multiply(f,M3,scale=1/255.)); cv2.imwrite(d+'/bg.jpg',bg,[1,88]); O['bg']=f'a/{i}/bg.jpg'; return O
def clip(i,c,need,q=''):
    d=f'{P}/a/{i}'; src=d+'/src.mp4'; open(src,'wb').write(get(c['url'])); need=min(need+.3,c['dur']); st=max(0,min((c['dur']-need)/2,3)); V=cv2.VideoCapture(src); F=[]; w=h=0
    for u in(.1,.5,.9):
        V.set(cv2.CAP_PROP_POS_MSEC,(st+need*u)*1000); ok,a=V.read()
        if ok: h,w=a.shape[:2]; F+=faces(a)
    fb=framing(F,w,h,c['text'],q,False) if w else None; crop=1.; x=0.
    if not WIDE and w>h*.72: crop=h*.72/w; mid=fb[0]+fb[2]/2 if fb else .5; x=float(np.clip(mid-crop/2,0,1-crop))
    vf='fps=30,scale=-2:1080' if WIDE else f'fps=30,crop=iw*{crop:.4f}:ih:iw*{x:.4f}:0,scale=-2:1920'
    subprocess.run(['ffmpeg','-v','error','-y','-ss',str(st),'-t',str(need),'-i',src,'-vf',vf,'-q:v','4',d+'/%d.jpg'],check=True); os.remove(src); n=len([f for f in os.listdir(d) if re.match(r'\d+\.jpg',f)]); assert n>5; O=dict(type='clip',n=n,fps=30)
    if fb: fb=[(fb[0]-x)/crop,fb[1],fb[2]/crop,fb[3]]; O.update(face=[round(v,4) for v in fb],cx=round(fb[0]+fb[2]/2,3),cy=round(min(.95,fb[1]+fb[3]*1.1),3))
    return O
ONLY=set(int(x) for x in sys.argv[sys.argv.index('--only')+1].split(',') if x.isdigit()) if '--only' in sys.argv else None; OLD=json.load(open(P+'/assets.json')) if ONLY is not None and os.path.exists(P+'/assets.json') else None; OC=open(P+'/credits.txt').read().split('\n') if OLD else []
S=J['scenes']; NS=len(S); S=S+[dict(line=0,image=t.get('image'),thumb=1,words=' '.join(str(t.get(k) or '') for k in('text',))) for t in J.get('thumbs') or []]; name=lambda i:f'Scene {i+1}' if i<NS else f'Thumbnail {i-NS+1}'; LN=json.load(open(P+'/lines.json')) if os.path.exists(P+'/lines.json') else None; A=[]; CR=[]; used=set()
WD=json.load(open(P+'/words.json')) if os.path.exists(P+'/words.json') else []; nw=lambda w:re.sub(r"[^a-z0-9']",'',str(w).lower())
def starts(i):
    s=S[i]; l=LN['lines'][s['line']]; w=nw((s.get('word') or '').split(' ')[0]); h=next((x['s'] for x in WD if x['line']==s['line'] and nw(x['w']).startswith(w)),None) if w else None; return l['start'] if h is None else h
def need(i):
    if DOCU and LN: return min(16,max(2.5,(starts(i+1) if i+1<NS else LN['duration'])-starts(i)+.5))      # a clip runs as long as its scene, however many lines that is
    if not LN: return 5
    L=LN['lines']; k=[q for q in range(NS) if S[q]['line']==S[i]['line']]; l=L[S[i]['line']]; return max(2.5,(l['end']-l['start'])/len(k)+1.6) if k else 4
GLAM=re.compile(r'\b(sexy|model|beauty|beautiful|fashion|glamour|lingerie|bikini|makeup|earring|attractive|erotic|nude)\b',re.I); WOMAN=re.compile(r'\b(woman|women|girl|girls|lady)\b',re.I); PEOPLE=re.compile(r'\b(man|woman|men|women|people|person|girl|boy|crowd|worker|executive|boss|doctor|soldier|portrait|hands?|scientist|engineer|family|couple)s?\b',re.I)
def ask_ai(parts):
    G=os.environ.get('GEMINI_API_KEY')
    if not G: return []
    for m in('gemini-3.5-flash-lite','gemini-3.1-flash-lite'):
        try:
            r=urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent',data=json.dumps({'contents':[{'role':'user','parts':parts}],'generationConfig':{'responseMimeType':'application/json','maxOutputTokens':6000}}).encode(),headers={'content-type':'application/json','x-goog-api-key':G})
            d=json.loads(urllib.request.urlopen(r,timeout=90).read()); t=''.join(p.get('text','') for p in d['candidates'][0]['content']['parts']); return read_picks(t)
        except Exception as x: print('picture choice:',type(x).__name__,getattr(x,'code',''))
    return []
def read_picks(t):
    """scene, pick and an optional better search, whatever order or wrapping the model used"""
    R=[]
    for o in re.findall(r'\{[^{}]*\}',t):
        a=re.search(r'"scene"\s*:\s*"?(\d+)',o); b=re.search(r'"pick"\s*:\s*"?(-?\d+)',o); c=re.search(r'"search"\s*:\s*"([^"]{3,60})"',o)
        if a and b: R.append((int(a[1]),int(b[1]),c[1] if c else ''))
    assert R,'no picks'; return R
CELL=300
def sheet(part):
    """One picture holding every candidate: a row per scene, a column per candidate, each with its number."""
    from concurrent.futures import ThreadPoolExecutor
    def th(c):
        try: return cv2.imdecode(np.frombuffer(get(c['th']),np.uint8),cv2.IMREAD_COLOR)
        except Exception: return None
    cells=[(r,k,c) for r,(i,t,C) in enumerate(part) for k,c in enumerate(C[:5]) if c.get('th')]
    with ThreadPoolExecutor(8) as ex: ims=list(ex.map(lambda x:th(x[2]),cells))
    out=np.full((len(part)*(CELL+34),5*CELL,3),18,np.uint8)
    for (r,k,c),im in zip(cells,ims):
        if im is None: continue
        q=(CELL-8)/max(im.shape[:2]); im=cv2.resize(im,None,fx=q,fy=q,interpolation=cv2.INTER_AREA)[:CELL-8,:CELL-8]; y=r*(CELL+34)+34; x=k*CELL+4; out[y:y+im.shape[0],x:x+im.shape[1]]=im
        cv2.putText(out,f'SCENE {part[r][0]}  PICK {k}',(x+4,y-9),cv2.FONT_HERSHEY_SIMPLEX,.62,(255,255,255),2,cv2.LINE_AA)
    return cv2.imencode('.jpg',out,[1,82])[1].tobytes(),sum(i is not None for i in ims)
def choose(jobs):
    """The free AI LOOKS at the candidates, a few scenes at a time, and picks the one that shows what the line says. Returns {scene:(pick, better search)}. Without it, word matching decides."""
    out={}; jobs=[j for j in jobs if j[2]]
    for a in range(0,len(jobs),7):
        part=jobs[a:a+7]
        rules=('You choose the pictures for a narrated video. Judge what you SEE, not the file names. Pick the candidate a viewer would at once accept as showing what the line says, in a video about this subject. Reject the wrong object (a dining table is not a chess table), wrong century, wrong country, adverts, jokes, drawings, logos, broken or striped pictures, and pictures that only share a word. '
               'If none fits answer pick -1 and give "search": 2 or 3 plain words for one physical thing that would show this line and belongs to the subject. Reply with JSON only: {"picks":[{"scene":0,"pick":2},{"scene":1,"pick":-1,"search":"chess clock"}]}\nWHOLE SCRIPT: '+' '.join(TX)[:1800]+'\n\n')
        words_=lambda n:'\n\n'.join(f'SCENE {i}\nLINE: {t}\nWANTED: {S[i]["image"]["search"]}\n'+'\n'.join(f'{k}. ({c["kind"]}) {c["text"][:90]}' for k,c in enumerate(C[:n])) for i,t,C in part)
        try: jpg,n=sheet(part)
        except Exception as x: print('no contact sheet:',type(x).__name__); n=0
        import base64
        R=ask_ai([{'text':rules+'The picture shows the candidates. Each has its SCENE and PICK number above it.\n\n'+words_(5)},{'inline_data':{'mime_type':'image/jpeg','data':base64.b64encode(jpg).decode()}}]) if n else ask_ai([{'text':rules+words_(9)}])
        out.update({i:(k,q) for i,k,q in R})
    return out
THUMB_ASK='(THUMBNAIL, seen as small as a stamp: pick the photo with ONE big clear subject, strong light and a simple background, and free space beside it for words) '
TX=[l['text'] for l in json.load(open(P+'/script.json'))['lines']] if os.path.exists(P+'/script.json') else []; JOBS=[]
def find(im,qs):
    C=[]; seen=set()
    for k,q in enumerate(qs[:3]):
        for c in (pixabay(q,'clip') if im.get('kind')=='clip' else [])+pixabay(q,'photo')+([] if PEOPLE.search(q) else commons(q)):
            if c['page'] in seen or NOTPHOTO.search(c['text']): continue
            seen.add(c['page']); c['s']-=k*.15+(.6 if (GLAM.search(c['text']) or WOMAN.search(c['text'])) and not PEOPLE.search(q) else .25 if PEOPLE.search(c['text']) and not PEOPLE.search(q) else 0); c['s']+=.2 if c['kind']==im.get('kind') else 0; C.append(c)
        if k and sum(c['s']>.6 for c in C)>=6: break
    return sorted(C,key=lambda c:-c['s'])
for i,s in enumerate(S):
    im=s.get('image') or {}
    if (OLD and i<len(OLD) and i not in ONLY) or s.get('card') or not im.get('search'): JOBS.append((i,'',[])); continue
    JOBS.append((i,THUMB_ASK+s['words'] if s.get('thumb') else TX[s['line']] if s['line']<len(TX) else '',find(im,[im['search'],*(im.get('alt') or [])])))
PICK=choose(JOBS[:NS]); PICK.update(choose(JOBS[NS:]))
# nothing fitted: look once more with the words the AI asked for
again=[(i,q) for i,(k,q) in PICK.items() if k<0 and q and i<len(S) and S[i].get('image')]
if again:
    for i,q in again: S[i]['image']['search']=q; JOBS[i]=(i,JOBS[i][1],find(S[i]['image'],[q]))
    for i,v in choose([JOBS[i] for i,_ in again]).items(): PICK[i]=v
    for i,q in again: print(f'scene {i+1}: looked again for "{q}" ->',PICK.get(i,('?',))[0])
covers=set()
def cover(i,C,q):
    """A thumbnail lives at the size of a stamp, so of the first few candidates that show the right thing, the one with a single big clear subject wins."""
    best=None; d=f'{P}/a/{i}'
    for k,c in enumerate(C[:4]):
        try: o=photo(i,get(c['url']),None,'Commons' in c['credit'],c['text'],q)
        except Exception as x: print('skip',name(i),type(x).__name__,str(x)[:80]); continue
        g=cv2.imread(f'{P}/{o["file"]}',0); v=float(g.std())/64; b=0
        if g.mean()<42 or np.percentile(g,97)<95 or v<.28: print('skip',name(i),'too dark or empty'); continue
        o["luma"]=round(float(g.mean()),1)
        if o.get('fg'):
            m=cv2.imread(f'{P}/{o["fg"]}',cv2.IMREAD_UNCHANGED)[...,3]; n,lab,st,_=cv2.connectedComponentsWithStats((m>128).astype(np.uint8)); a=float((m>128).mean()); one=st[1:,4].max()/max(1,(m>128).sum()) if n>1 else 0; b=.6*one+.6*min(1,a/.16)-(.4 if a>.55 else 0)
        s=(1.6 if k==0 and i in PICK else 1-.2*k)-(0 if score(q,c['text'])>=.5 else .6)+.5*b+min(.2,v*.2)      # the one the AI chose by looking starts ahead
        if best is None or s>best[0]: best=(s,o,c); subprocess.run(['rm','-rf',d+'_best']); subprocess.run(['cp','-r',d,d+'_best'])
    if not best: print(name(i),q,'-> nothing fits'); return None
    subprocess.run(['rm','-rf',d]); os.rename(d+'_best',d); _,o,c=best; covers.add(c['page']); CR.append(f"{name(i)}: {c['credit']} - {c['page']}"); print(name(i),q,'->',c['text'][:70]); return o
for (i,_,C),s in zip(JOBS,S):
    im=s.get('image') or {}
    if OLD and i<len(OLD) and i not in ONLY: A.append(OLD[i]); CR+=[c for c in OC if c.startswith(name(i)+':')]; continue
    subprocess.run(['rm','-rf',f'{P}/a/{i}'])
    if s.get('card') or not im.get('search'): A.append(None); continue
    os.makedirs(f'{P}/a/{i}',exist_ok=True); out=None; k=PICK.get(i,(0,''))[0]
    if 0<=k<len(C): C=[C[k]]+C[:k]+C[k+1:]
    elif k<0: C=[]                      # looked at twice and nothing fits
    if DOCU and i not in PICK: C=[c for c in C if c.get('m',1)>=.5]      # nobody looked at them, so the picture's own words must agree with the search
    if s.get('thumb'): C=[c for c in C if c['kind']=='photo' and c['page'] not in covers]
    else: C=[c for c in C if c['page'] not in used]
    C=C[im.get('pick',0)%max(1,len(C)):] if C else C
    if s.get('thumb'): out=cover(i,C,im['search']); A.append(out); continue
    for c in C[:7]:
        try: out=clip(i,c,need(i),im['search']) if c['kind']=='clip' else photo(i,get(c['url']),im.get('effect'),'Commons' in c['credit'],c['text'],im['search']); used.add(c['page']); CR.append(f"{name(i)}: {c['credit']} - {c['page']}"); print(i+1,im['search'],'->',out['type'],c['text'][:70]); break
        except Exception as x: print('skip',i+1,type(x).__name__,str(x)[:80])
    if not out:
        print(i+1,im['search'],'-> nothing fits'); last=next((x for x in reversed(A[-2:]) if x and x['type']=='photo' and not x.get('again')),None) if not DOCU else None; out=dict(last,again=1) if last else None      # never a leftover: the player shows the line's own words instead
    A.append(out)
want=[i for i,s in enumerate(S[:NS]) if not s.get('card') and (s.get('image') or {}).get('search')]; got=sum(A[i] is not None for i in want)
if DOCU and not ONLY and len(want)>8 and got<len(want)*.5: print(f'Error: only {got} of {len(want)} pictures were found, so the video would be mostly words. Try again in a few minutes.'); sys.exit(4)
json.dump(A,open(P+'/assets.json','w')); open(P+'/credits.txt','w').write('\n'.join(CR)); print(sum(a is not None for a in A[:NS]),'of',sum(1 for s in S[:NS] if not s.get('card')),'scenes have a real picture;',sum(a is not None for a in A[NS:]),'thumbnail pictures')
