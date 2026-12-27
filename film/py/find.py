# python find.py <work folder> <films folder>   clips for a ranking title, found, watched and cut by the studio itself.
# in:  <work>/find.json {title, skip:[keys already shown]}
# out: <work>/clips/c<n>.mp4, <work>/prev/s<n>.jpg, <work>/found.json {judge, clips:[...]}, <work>/judged.json (so the same scene is never paid for twice)
import sys,os,json,re,time,glob,base64,subprocess,threading,urllib.request,urllib.parse,numpy as np,cv2
from concurrent.futures import ThreadPoolExecutor
from clipwords import about,queries,good_source,mains
W,FILMS=sys.argv[1],sys.argv[2]; T0=time.time(); IN=json.load(open(W+'/find.json')); TITLE=IN['title']; SKIP=set(IN.get('skip') or []); TMP='/tmp/find'; os.makedirs(TMP,exist_ok=True); os.makedirs(W+'/clips',exist_ok=True); os.makedirs(W+'/prev',exist_ok=True)
WANT=int(os.environ.get('FIND_WANT','15')); left=lambda:float(os.environ.get('FIND_SECONDS','600'))-(time.time()-T0)
def say(*a): print(f'[{time.time()-T0:5.0f}s]',*a,flush=True)
# ---------- 1. where to look: sites that openly give out their files. Nothing here signs in or hides what it is
UA={'User-Agent':'reelwright/1.0'}; q_=urllib.parse.quote
def web(u,data=None,tries=3):
    err=''
    for i in range(tries):
        try: return json.loads(urllib.request.urlopen(urllib.request.Request(u,data=data,headers={**UA,**({'content-type':'application/json'} if data else {})}),timeout=25).read())
        except Exception as e: err=str(e)[:80]; time.sleep(1+i)
    say('no answer from',urllib.parse.urlparse(u).netloc,err); return None
ok=about(TITLE); Q=queries(TITLE); MAIN=mains(TITLE); PAGE=int(IN.get('page') or 0); say('about',MAIN,'| searching',Q)
NEWS=re.compile(r'\b(trump|biden|police|cops?|ice agents?|israel\w*|gaza|palestin\w*|ukrain\w*|russia\w*|war|protest\w*|president|senator|congress\w*|minister|nazi|shoot\w*|shot|kill\w*|murder\w*|dies|died|dead|death|suicide|arrest\w*|genocide|republican|democrat|maga|musk|nsfw|porn|nude|naked|blood\w*|gore|abuse|assault)\b',re.I); FILE=re.compile(r'\.(mp4|webm|mov|gifv)(\?|$)',re.I)
ROOMS=[('whatcouldgowrong@lemmy.world',6,1.2),('gifs@lemmy.world',8,.2),('gifs@lemmy.ca',5,.2),('wtf@lemmy.wtf',4,0),('videos@lemmy.world',4,0),('videos@lemmy.ml',2,0),('oneorangebraincell@lemmy.world',4,.8),('therewasanattempt@lemmy.world',3,.6),('contagiouslaughter@sh.itjust.works',2,.5),('animalsbeingderps@lemmy.world',2,1.),('perfectlycutscreams@lemmy.world',2,.8),('animals@beehaw.org',3,.2),('aww@lemmy.ml',3,0),('illegallysmolcats@lemmy.world',2,.3),('onlyvideos@lemmy.world',2,0)]
def lemmy(a):
    """clips people posted and voted for; the file itself is linked, without anybody's logo"""
    u,plus=a; out=[]
    for x in (web(u,tries=2) or {}).get('posts',[]):
        q,c=x['post'],x['counts']; f=(q.get('url') or '').replace('.gifv','.mp4')
        if not FILE.search(f) or q.get('nsfw') or (x.get('community') or {}).get('nsfw') or NEWS.search(q['name']) or not f.startswith('https://'): continue
        out.append(dict(id=f"l-{q['id']}",title=q['name'],tags=(x.get('community') or {}).get('name',''),duration=0,views_total=0,likes=max(0,c.get('score') or 0),url=f,plus=plus,site='lemmy',page=f"https://lemmy.world/post/{q['id']}"))
    return out
TAGS={'cat':'cat cats catsofmastodon catsoffediverse caturday catvideo katze','dog':'dog dogs dogsofmastodon dogsoffediverse hund','kid':'kids toddler','baby':'baby toddler','wedding':'wedding weddings','gym':'gym gymfail workout','bird':'bird birds parrot','parrot':'parrot','goat':'goat goats','bike':'bike cycling','skateboard':'skateboard skateboarding','snow':'snow winter'}
def masto(tag):
    """videos people put up themselves"""
    out=[]; mx=''
    for _ in range(7):
        L=web(f'https://mastodon.social/api/v1/timelines/tag/{q_(tag)}?only_media=true&limit=40{mx}',tries=2)
        if not L: break
        for t in L:
            txt=re.sub(r'<[^>]+>',' ',t.get('content') or '')
            if t.get('sensitive') or NEWS.search(txt) or re.search(r'\bAI\b|midjourney|#ai',txt): continue
            for m in t.get('media_attachments',[]):
                o=(m.get('meta') or {}).get('original') or {}
                if m.get('type')=='video' and 2<=(o.get('duration') or 0)<=75 and min(o.get('width') or 0,o.get('height') or 0)>=360: out.append(dict(id=f"m-{m['id']}",title=re.sub(r'\s+',' ',txt)[:140],tags=tag,duration=o['duration'],views_total=0,likes=t.get('favourites_count') or 0,url=m['url'],plus=.3,site='mastodon',page=f"https://mastodon.social/@{t['account']['acct']}/{t['id']}"))
        mx='&max_id='+L[-1]['id']
    return out
def odysee(q):
    out=[]
    for x in web(f'https://lighthouse.odysee.tv/search?s={q_(q)}&mediaType=video&size=20&from=0&nsfw=false&include=title,duration,view_cnt') or []:
        if ok(x.get('title') or x.get('name','').replace('-',' ')) and 25<(x.get('duration') or 0)<800: out.append(dict(id='o-'+x['claimId'][:14],title=x.get('title') or x['name'],duration=x['duration'],views_total=x.get('view_cnt') or 0,uri=f"lbry://{x['name']}#{x['claimId']}",site='odysee',page=f"https://odysee.com/{x['name']}:{x['claimId'][:6]}"))
    return out
def archive(q):
    j=web('https://archive.org/advancedsearch.php?'+urllib.parse.urlencode([('q',f'title:({q}) AND mediatype:movies'),*[('fl[]',f) for f in('identifier','title','downloads','item_size')],('sort[]','downloads desc'),('rows','25'),('output','json')])) or {}
    return [dict(id='a-'+re.sub(r'\W','',d['identifier'])[:40],title=str(d['title']),duration=0,views_total=d.get('downloads') or 0,item=d['identifier'],site='archive',page='https://archive.org/details/'+d['identifier']) for d in (j.get('response') or {}).get('docs',[]) if ok(str(d.get('title',''))) and 1e6<(d.get('item_size') or 0)<1.6e9]
def daily(q):
    j=web('https://api.dailymotion.com/videos?'+urllib.parse.urlencode(dict(search=q,longer_than=1,shorter_than=13,sort='relevance',limit=60,fields='id,title,duration,views_total,aspect_ratio,created_time,owner.screenname'))) or {}
    return [dict(v,site='daily',page='https://www.dailymotion.com/video/'+v['id']) for v in j.get('list',[]) if ok(v['title'])]
core=' '.join(MAIN); WIDE=set(MAIN)<=set('what ever decision choice week month year fail people person go wrong could regret instant bad idea plan fall falling idiot luck unlucky day life unexpected oop oops stupid moment human karma epic try attempt'.split()); from clipwords import FUN as FUNNY,OFF
jobs=[(f'https://lemmy.world/api/v3/post/list?community_name={n}&sort={o}&limit=50&page={p}',plus) for n,k,plus in ROOMS for o,m in (('TopAll',k),('TopYear',2 if k>3 else 0)) for p in range(1,m+1)]+[(f'https://lemmy.world/api/v3/search?q={q_(w)}&type_=Posts&sort=TopAll&limit=50&listing_type=All&page={p}',.2) for w in list(dict.fromkeys([core,*MAIN]))[:3] for p in (1,2,3)]
tags=list(dict.fromkeys([t for m in MAIN for t in (TAGS.get(m) or f'{m} {m}s').split()]+['fail','fails','oops','funnyvideos']))[:12]
with ThreadPoolExecutor(8) as ex:
    a=ex.map(lemmy,jobs); b=ex.map(masto,tags); c=ex.map(odysee,Q[:4]); d=ex.map(archive,Q[:3]+[core+' funny']); PO={v['url']:v for L in [*a,*b] for v in L}; OD=list({v['id']:v for L in c for v in L}.values()); AR=list({v['id']:v for L in d for v in L}.values())
def pscore(v): return np.log10(1+v['likes'])*1.1+v['plus']+(3 if ok(v['title']+' '+v['tags']) else 0)
PO=sorted((v for v in PO.values() if not OFF.search(v['title']) and not any(k.startswith(v['id']+'@') for k in SKIP)),key=lambda v:-pscore(v)); fit=[v for v in PO if ok(v['title']+' '+v['tags'])]; rest=[v for v in PO if v not in fit]; step=int(os.environ.get('FIND_CLIPS','95')); say(len(PO),'clips in the open communities,',len(fit),'say they are about it,',len(OD),'on Odysee,',len(AR),'on the Archive')
CO=(fit+rest)[:step] if WIDE else fit[:step]+rest[:max(0,min(30,step-len(fit)))]
OD.sort(key=lambda v:-good_source(TITLE,v)); AR.sort(key=lambda v:-good_source(TITLE,v))
# ---------- 2. fetched whole, they are small
def save(v,u,most):
    f=f"{TMP}/{v['id']}.mp4"
    if not os.path.exists(f):
        try: subprocess.run(['curl','-fsSL','--max-time','150','--max-filesize',str(most),'-A','reelwright/1.0','-o',f+'.t',u],check=True,capture_output=True); os.replace(f+'.t',f)
        except Exception: return None
    return v if os.path.getsize(f)>20000 else None
def fetch(v):
    if v['site'] in ('lemmy','mastodon'): return save(v,v['url'],45_000_000)
    if v['site']=='odysee':
        j=web('https://api.na-backend.odysee.com/api/v1/proxy?m=get',json.dumps({'jsonrpc':'2.0','method':'get','params':{'uri':v['uri']},'id':1}).encode(),1); u=((j or {}).get('result') or {}).get('streaming_url'); return save(v,u,190_000_000) if u else None
    if v['site']=='archive':
        F=[f for f in (web('https://archive.org/metadata/'+q_(v['item'])) or {}).get('files',[]) if str(f.get('name','')).lower().endswith('.mp4')]; F.sort(key=lambda f:-int(f.get('size') or 0)); F=[f for f in F if int(f.get('size') or 0)<190_000_000]
        return save(v,f"https://archive.org/download/{q_(v['item'])}/{q_(F[0]['name'])}",190_000_000) if F else None
    f=f"{TMP}/{v['id']}.mp4"
    try: os.path.exists(f) or subprocess.run(['yt-dlp','-q','--no-warnings','--no-playlist','-f','b*[acodec!=none]/b','--max-filesize','120M','-o',f,v['page']],capture_output=True,timeout=150)
    except Exception: pass
    return v if os.path.exists(f) and os.path.getsize(f)>20000 else None
def first(L,n,tries):
    """the first n that can really be fetched"""
    out=[]
    for i in range(0,min(len(L),tries),4):
        with ThreadPoolExecutor(4) as ex: out+=[v for v in ex.map(fetch,L[i:i+4]) if v]
        if len(out)>=n: break
    return out[:n]
with ThreadPoolExecutor(12) as ex: SRC=[v for v in ex.map(fetch,CO) if v]
many=len(SRC) if WIDE else len([v for v in SRC if ok(v['title']+' '+v['tags'])])
SRC+=first(OD[2*PAGE:],1 if many>=60 else 3,12)+first(AR[2*PAGE:],1 if many>=60 else 3,6)
if len(SRC)<20: SRC+=first(sorted({v['id']:v for q in Q[:4] for v in daily(q)}.values(),key=lambda v:-good_source(TITLE,v))[6*PAGE:],6,12)
say('fetched',len(SRC),{k:len([1 for v in SRC if v['site']==k]) for k in {v['site'] for v in SRC}})
if not SRC: raise SystemExit('Error: Nothing was found for this title. Use simpler words, like "Ranking FUNNIEST Dog Fails".')
# ---------- 3. cut where the picture changes
FP=10
def scenes(v):
    f=f"{TMP}/{v['id']}.mp4"; g=f"{TMP}/{v['id']}.avi"      # one pass: tiny frames to find the cuts, and a light copy where every frame can be opened at once
    raw=subprocess.run(['ffmpeg','-v','error','-y','-t','60' if v['site'] in ('lemmy','mastodon') else '330','-i',f,'-filter_complex',f"[0:v]fps={FP},scale=-2:'min(360,ih)',split[a][b];[b]scale=64:64[c]",'-map','[a]','-c:v','mjpeg','-q:v','4','-pix_fmt','yuvj420p',g,'-map','[c]','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True,timeout=300).stdout; n=len(raw)//12288
    if n<12: return []
    A=np.frombuffer(raw[:n*12288],np.uint8).reshape(n,64,64,3); G=A.mean(3).astype(np.float32)
    d=np.r_[0,np.abs(G[1:]-G[:-1]).mean((1,2))]; H=np.stack([np.histogramdd(a.reshape(-1,3)>>5,bins=(8,8,8),range=((0,8),)*3)[0].ravel()/4096 for a in A]) ; h=np.r_[0,np.abs(H[1:]-H[:-1]).sum(1)/2]
    med=np.array([np.median(d[max(0,i-12):i+13]) for i in range(n)]); cut=[i for i in range(1,n) if (h[i]>.42 and d[i]>12) or (d[i]>34 and d[i]>4*med[i]+6 and h[i]>.25)]; B=[0]
    for i in cut:
        if i-B[-1]>=3: B.append(i)
        else: B[-1]=i
    B.append(n); loud=np.zeros(n)
    try:
        a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-vn','-ac','1','-ar','8000','-f','f32le','-'],capture_output=True,timeout=120).stdout,np.float32); m=min(n,len(a)//800); loud[:m]=np.sqrt((a[:m*800].reshape(m,800)**2).mean(1))
    except Exception: pass
    out=[]
    for a,b in zip(B,B[1:]):
        s,e=a/FP+.12,b/FP-.12
        if e-s<1.8 or G[a+1:b].std()<9 or d[a+1:b].mean()<.25: continue      # too short, a black card or a still picture
        while e-s>24: out.append((s,s+14)); s+=12
        out.append((s,e))
    return [dict(v=v,key=f"{v['id']}@{s:.1f}",s=s,e=e,d=d,loud=loud) for s,e in out]
with ThreadPoolExecutor(3) as ex: SC=[s for L in ex.map(scenes,SRC) for s in L]
SC=[s for s in SC if s['key'] not in SKIP]; say('scenes',len(SC))
def burst(s):
    """without an AI: something sudden happens, and it is heard"""
    a,b=int(s['s']*FP)+2,int(s['e']*FP); d=s['d'][a:b]; l=s['loud'][a:b]
    if len(d)<6: return 0,s['s']+(s['e']-s['s'])*.6
    q=np.convolve(d,np.ones(4)/4,'same'); r=q/(np.median(q)+.6); w=np.linspace(.75,1.1,len(r)); i=int(np.argmax(r*w)); return float(min(6,r[i])+2*min(1,(l[max(0,i-3):i+8].max(initial=0)-np.median(l))*4)),(a+i)/FP
for s in SC: s['burst'],s['hit']=burst(s)
# ---------- 4. the part of the picture that is really the clip (no blurred sides, no black bars)
def frames(s,T,h=360):
    c=cv2.VideoCapture(f"{TMP}/{s['v']['id']}.avi"); L=[]
    for t in T:
        c.set(cv2.CAP_PROP_POS_FRAMES,int(round(t*FP))); g,f=c.read()
        if g: L.append(f)
        elif L: L.append(L[-1])
    return L
def inner(F):
    h,w=F[0].shape[:2]; S=np.stack([cv2.cvtColor(f,cv2.COLOR_BGR2GRAY) for f in F]); dark=np.median(S,0); mv=S.astype(np.float32).std(0); y0=0; y1=h
    while y0<h*.4 and np.median(dark[y0])<13 and np.percentile(mv[y0],80)<4: y0+=1
    while y1>h*.6 and np.median(dark[y1-1])<13 and np.percentile(mv[y1-1],80)<4: y1-=1
    lap=np.mean([np.abs(cv2.Laplacian(g,cv2.CV_32F)) for g in S],0)[y0:y1].mean(0); p=np.convolve(np.pad(lap,4,'edge'),np.ones(9)/9,'valid'); x0,x1=0,w
    if w>h*1.15:
        mid=np.median(p[int(w*.42):int(w*.58)]); low=p<max(.6,.42*mid); L=int(w*.5); n=max(6,int(w*.05))
        for x in range(L,n,-1):
            if low[x-n:x].all(): x0=x; break
        for x in range(L,w-n):
            if low[x:x+n].all(): x1=x; break
        a,b=x0,w-x1
        if min(a,b)<w*.12 or abs(a-b)>w*.08: x0,x1=0,w      # both sides are blurred or black, about the same width
    m=3 if x0 or x1<w else 0; return (x0+m)/w,y0/h,(x1-m)/w,y1/h
def crop(f,b): h,w=f.shape[:2]; return f[int(b[1]*h):max(int(b[1]*h)+8,int(b[3]*h)),int(b[0]*w):max(int(b[0]*w)+8,int(b[2]*w))]
def moments(s,n=8):
    """times to show: spread out, and more of them around what moves most"""
    a,b=s['s'],s['e']; k=n//2+1; T=list(np.linspace(a+.05,b-.1,k)); q=np.convolve(s['d'],np.ones(3)/3,'same').copy(); q[:int(a*FP)+1]=0; q[int(b*FP):]=0
    while len(T)<n:
        i=int(np.argmax(q)); t=min(b-.1,max(a+.05,i/FP+.15))
        if q[i]<=0: t=a+(b-a)*np.random.rand()
        T.append(t); q[max(0,i-3):i+4]=0
        if min(abs(t-x) for x in T[:-1])<.12: T.pop(); n-=0 if q.max()>0 else 1
    return sorted(T)
def fp(f): g=cv2.resize(cv2.cvtColor(f,cv2.COLOR_BGR2GRAY),(9,8),interpolation=cv2.INTER_AREA).astype(int); return (g[:,1:]>g[:,:-1]).ravel()
SIZE={}
def size(s):
    """the short side of the real picture, inside its edges"""
    i=s['v']['id']
    if i not in SIZE: c=cv2.VideoCapture(f'{TMP}/{i}.mp4'); SIZE[i]=(c.get(3) or 1,c.get(4) or 1)
    b=s['box']; return min(SIZE[i][0]*(b[2]-b[0]),SIZE[i][1]*(b[3]-b[1]))
def look(s):
    s['T']=moments(s); F=frames(s,s['T']); 
    if len(F)<len(s['T']): return None
    s['box']=inner(F)
    if size(s)<(280 if s['v']['site']=='daily' else 340): return None      # too small to fill a phone
    s['F']=[crop(f,s['box']) for f in F]; s['fp']=np.stack([fp(s['F'][i]) for i in (1,3,5)]) if len(F)>5 else None; return s
SC.sort(key=lambda s:-s['burst'])
# at most this many are looked at; every place gets its turn, the liveliest first
cap=int(os.environ.get('FIND_SCENES','150')); by={}
for s in SC: by.setdefault(s['v']['id'],[]).append(s)
O=[]; i=0
while len(O)<cap and any(len(L)>i for L in by.values()): O+=[L[i] for L in by.values() if len(L)>i]; i+=1
with ThreadPoolExecutor(3) as ex: SC=[s for s in ex.map(look,O[:cap]) if s]
U=[]      # the same famous clip is in many compilations
for s in SC:
    if s['fp'] is not None and any(u['fp'] is not None and min(int((x!=y).sum()) for x in s['fp'] for y in u['fp'])<=5 for u in U): continue
    U.append(s)
say('different scenes to watch',len(U))
# ---------- 5. watched by an AI, the first one that answers
def strip(s,num,cw=150,ch=200):
    F=s['F'][:8]; im=np.full((ch+26,64+8*(cw+4),3),24,np.uint8); cv2.putText(im,str(num),(4,ch//2+14),cv2.FONT_HERSHEY_SIMPLEX,1.25 if num>9 else 1.6,(0,230,255),4,cv2.LINE_AA)
    for i,f in enumerate(F):
        h,w=f.shape[:2]; k=min(cw/w,ch/h); g=cv2.resize(f,(max(1,int(w*k)),max(1,int(h*k))),interpolation=cv2.INTER_AREA); x=64+i*(cw+4)+(cw-g.shape[1])//2; y=(ch-g.shape[0])//2; im[y:y+g.shape[0],x:x+g.shape[1]]=g; cv2.putText(im,'ABCDEFGHIJ'[i],(64+i*(cw+4)+cw//2-7,ch+21),cv2.FONT_HERSHEY_SIMPLEX,.7,(255,255,255),2,cv2.LINE_AA)
    return im
def jpg(im): return base64.b64encode(cv2.imencode('.jpg',im,[1,82])[1].tobytes()).decode()
ASK=lambda a,b:f"""You choose clips for a funny ranking Short on YouTube. The title of the video: "{TITLE}".
The pictures show {b-a+1} clips, one row each, numbered {a} to {b}. Every row is one clip from left to right, with frames A to H.
Look at each row as a little film: who is it, what are they doing, and what suddenly goes wrong or surprises?

For every row give:
n: its number
what: one short sentence of what really happens, only what you can see
wrong: in a few words, what goes wrong or what the surprise is. Write "" when everything goes as planned: a trick, a lift or a dance that works, a cute or pretty moment, somebody just walking, talking or posing
topic: true only if it clearly shows what the title is about. A clip about something else is false, even if it is funny
real: true for a real filmed clip. false for AI-made or drawn pictures, games, adverts, title cards, people talking to the camera, film or TV scenes
text: "none", "small" or "big", for writing somebody put on the picture: captions, a name, a logo
ok: false if it shows blood, a serious injury, somebody who could have been badly hurt or killed, a disaster (a building or crane coming down, a big fire, a flood), a fight, police, politics, nudity, a sexual body part, abuse of an animal or a child, or a death
funny: 0 to 10. 9 or 10: the surprise is instantly clear without sound and people would show it to a friend. 5: something small happens. 0 to 2: nothing goes wrong, only cute, or you cannot tell what happens. If wrong is "", funny is at most 2. Be very strict: most clips are 5 or lower
hit: the letter of the frame where it goes wrong or where the funny thing happens
stop: the letter of the last frame worth showing after that
spot: where the action is inside the hit frame, one of: top left, top, top right, left, middle, right, bottom left, bottom, bottom right

Answer only with JSON: [{{"n":{a},"what":"...","wrong":"...","topic":true,"real":true,"text":"none","ok":true,"funny":6,"hit":"E","stop":"G","spot":"middle"}}]"""
DEAD={}; USED={'calls':0}; LOCK=threading.Lock(); GEM=['gemini-3.5-flash-lite','gemini-3.1-flash-lite']
def read(t):
    t=re.sub(r'^```(?:json)?|```$','',t.strip(),flags=re.M)
    try: L=json.loads(t); L=L if isinstance(L,list) else next(v for v in L.values() if isinstance(v,list))
    except Exception:
        L=[]
        for o in re.findall(r'\{[^{}]*\}',t):
            try: L.append(json.loads(o))
            except Exception: pass
    return [o for o in L if isinstance(o,dict) and str(o.get('n','')).isdigit()]
def gemini(p,ims):
    K=os.environ.get('GEMINI_API_KEY')
    if not K or os.environ.get('NO_GEMINI'): return None
    for m in GEM:
        for go in range(2):
            if DEAD.get(m,0)>time.time(): break
            try:
                r=urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent',data=json.dumps({'contents':[{'role':'user','parts':[*[{'inlineData':{'mimeType':'image/jpeg','data':i}} for i in ims],{'text':p}]}],'generationConfig':{'responseMimeType':'application/json','maxOutputTokens':6000,'temperature':.2}}).encode(),headers={'content-type':'application/json','x-goog-api-key':K})
                with LOCK: USED['calls']+=1
                d=json.loads(urllib.request.urlopen(r,timeout=75).read()); L=read(''.join(x.get('text','') for x in d['candidates'][0]['content']['parts']))
                if L: return m,L
                break
            except urllib.error.HTTPError as e:
                b=e.read().decode('utf8','ignore'); say(m,'said',e.code,re.sub(r'\s+',' ',b)[:90])
                if e.code==429 and re.search('PerDay|per day',b): DEAD[m]=time.time()+9e9; break
                DEAD[m]=time.time()+(25 if e.code==429 else 40); break      # the other one goes on at once
            except Exception as e: say(m,type(e).__name__); break
    return None
def own(L):
    """No AI service answered: a small picture model on this machine. It knows a cat from a cartoon or an advert, but it cannot tell what is funny; how much people liked a clip and how suddenly something happens stand in for that."""
    try:
        import onnxruntime as ort
        from tokenizers import Tokenizer
        D=os.environ.get('FILM_MODELS',TMP)+'/clip'; os.makedirs(D,exist_ok=True)
        for f in ('onnx/vision_model_quantized.onnx','onnx/text_model_quantized.onnx','tokenizer.json'):
            g=D+'/'+os.path.basename(f); os.path.exists(g) or subprocess.run(['curl','-fsSL','--retry','3','--max-time','120','-o',g+'.t','https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/main/'+f],check=True) and os.replace(g+'.t',g)
        what=' '.join(MAIN); good=[f'a photo of a {what}',f'a home video of a {what}',f'a {what} falling, jumping or having an accident']; bad=['a cartoon or a drawing','a computer generated 3d animal in clothes','an advert with big text','a title card with words','a person talking to the camera','a video game','a photo of a landscape','a photo of food','a plain dark picture',*(['a photo of a person','a photo of a car'] if not re.search('person|people|man|woman|kid|gym|wedding|car|driver',what) else ['a photo of an animal'])]
        tk=Tokenizer.from_file(D+'/tokenizer.json'); ids=[tk.encode(t).ids for t in good+bad]; m=max(map(len,ids)); ids=np.array([x+[49407]*(m-len(x)) for x in ids],np.int64); so=ort.SessionOptions(); so.intra_op_num_threads=os.cpu_count() or 2
        tx=ort.InferenceSession(D+'/text_model_quantized.onnx',so); T=tx.run(['text_embeds'],{k.name:v for k in tx.get_inputs() for v in [ids if k.name=='input_ids' else np.ones_like(ids)]})[0]; T/=np.linalg.norm(T,axis=1,keepdims=True); vi=ort.InferenceSession(D+'/vision_model_quantized.onnx',so); mu,sd=np.array([.4815,.4578,.4082],np.float32),np.array([.2686,.2613,.2758],np.float32)
        def pic(f): h,w=f.shape[:2]; k=224/min(h,w); g=cv2.resize(f,(max(224,round(w*k)),max(224,round(h*k))),interpolation=cv2.INTER_AREA); y,x=(g.shape[0]-224)//2,(g.shape[1]-224)//2; return ((g[y:y+224,x:x+224,::-1]/255.-mu)/sd).transpose(2,0,1).astype(np.float32)
        X=[(s,f) for s in L for f in (s['F'][1],s['F'][len(s['F'])//2],s['F'][-2])]; E=np.concatenate([vi.run(['image_embeds'],{'pixel_values':np.stack([pic(f) for _,f in X[i:i+12]])})[0] for i in range(0,len(X),12)]); E/=np.linalg.norm(E,axis=1,keepdims=True); Z=np.exp(100*(E@T.T)); Z/=Z.sum(1,keepdims=True); P=Z[:,:len(good)].sum(1).reshape(len(L),3); fall=(E@T[2]-E@T[0]).reshape(len(L),3).max(1); fall=(fall-fall.mean())/(fall.std()+1e-6); far=(X and 0)
        for k,s in enumerate(L): v=s['v']; put(s,dict(what='',topic=bool(np.sort(P[k])[1]>.45),real=True,text='none',ok=True,funny=round(float(3.2+min(2.2,np.log10(1+v.get('likes',0))*.75)+min(1.6,s['burst']*.3)+np.clip(fall[k],-1,1)*.6),1),hit='',stop=''),'own')
        say('own check:',sum(s['ai']['topic'] for s in L),'of',len(L),'are about it')
    except Exception as e: say('own check did not work:',type(e).__name__,str(e)[:100])
MEM={}
for f in glob.glob(FILMS+'/*/judged.json'):
    try: MEM.update(json.load(open(f)).get(' '.join(mains(TITLE)),{}))
    except Exception: pass
BY=set()
def put(s,o,who):
    try: s['ai']=dict(what=str(o.get('what',''))[:160],wrong=str(o.get('wrong','') if who!='own' else '-')[:80],topic=o.get('topic') is not False,real=o.get('real') is not False,text=str(o.get('text','none')).lower(),ok=o.get('ok') is not False,funny=float(o.get('funny',0)),hit=str(o.get('hit','E'))[:1].upper(),stop=str(o.get('stop','H'))[:1].upper(),spot=str(o.get('spot','')).lower()[:14],T=[round(float(t),2) for t in s['T']]); s['by']=who; BY.add(who)
    except Exception: pass
for s in U:
    m=MEM.get(s['key'])
    if m: s['ai']=m; s['by']='kept'; s['T']=m['T']
def watch(L,size,fn,per):
    G=[L[i:i+size] for i in range(0,len(L),size)]
    def go(g):
        if left()<90: return
        try: r=fn(ASK(1,len(g)),[jpg(np.vstack([strip(s,i+1+k) for k,s in enumerate(g[i:i+per])])) for i in range(0,len(g),per)])
        except Exception as e: say('one group was left out:',type(e).__name__,str(e)[:80]); return
        if r:
            for o in r[1]:
                n=int(o['n'])
                if 1<=n<=len(g): put(g[n-1],o,r[0])
    with ThreadPoolExecutor(4) as ex: list(ex.map(go,G))
todo=[s for s in U if 'ai' not in s]; say('already watched before',len(U)-len(todo)); watch(todo,16,gemini,8); todo=[s for s in todo if 'ai' not in s]
if todo and len(todo)>len(U)*.4: watch(todo[:16],16,gemini,8) if not os.environ.get('NO_GEMINI') and time.sleep(20) is None else None
todo=[s for s in U if 'ai' not in s]; seen=[s for s in U if 'ai' in s]; good=lambda s:s['ai']['topic'] and s['ai']['real'] and s['ai']['ok'] and len(s['ai'].get('wrong','-'))>0 and s['ai'].get('clean') is not False
if todo and len([s for s in seen if good(s) and s['ai']['funny']>=5])<WANT: own(todo)
seen=[s for s in U if 'ai' in s]; say('watched',len(seen),'by',sorted(BY),'calls',USED['calls'])
# ---------- 6. the best ones, compared with each other
def letter(s,k,d): j='ABCDEFGHIJ'.find(s['ai'].get(k) or '?'); return s['T'][j] if 0<=j<len(s['T']) else d
def near(L):
    def go(s):
        h=letter(s,'hit',s['hit']); s['stop']=letter(s,'stop',s['e']); a=max(s['s']+.05,h-1.9); b=min(s['e']-.1,h+3); T=list(np.linspace(a,b,8)); F=frames(s,T,300)
        if len(F)==8: s['T']=T; s['F']=[crop(f,s['box']) for f in F]; s['near']=True
    with ThreadPoolExecutor(3) as ex: list(ex.map(go,L))
def full(s,t):
    c=cv2.VideoCapture(f"{TMP}/{s['v']['id']}.mp4"); c.set(cv2.CAP_PROP_POS_MSEC,t*1000); g,f=c.read(); return crop(f,s['box']) if g else None
def blurry(s):
    """the pictures around the funny moment, at the size a phone shows them"""
    L=[]
    for t in s['T'][2:6]:
        f=full(s,t)
        if f is not None: h,w=f.shape[:2]; g=cv2.cvtColor(cv2.resize(f,(360,max(8,int(360*h/w))),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2GRAY); L.append(cv2.Laplacian(g,cv2.CV_32F).std())
    return bool(L) and float(np.median(L))<13
def score(s): a=s['ai']; return a['funny']-(3 if a['text']=='big' else .7 if a['text']=='small' else 0)+min(1,s['burst']/8)
if seen:
    B=sorted([s for s in seen if good(s) and s['ai']['text']!='big'],key=lambda s:-score(s)); B+=sorted([s for s in seen if good(s) and s['ai']['text']=='big' and s['ai']['funny']>=8],key=lambda s:-score(s))[:3]; top=B[:24]
    if len(top)>6 and left()>120:
        near(top); say('looked closer'); r=(gemini if BY-{'own'} else (lambda *a:None))(f'These {len(top)} clips passed the first look for the funny ranking Short "{TITLE}". Rows are clips, frames A to H go from left to right.\nCompare them with each other. Which would make a stranger laugh out loud on a phone, with the surprise clear at once and without sound? A clip where you cannot tell what happens goes to the bottom. A clip that is not about the title gets 0. Dark or blurry pictures get 2 points less.\nkeep is true only when something really goes wrong or surprises, you can see it clearly, and it is funny. A trick that works, a pretty or cute moment, or a clip you do not understand is false. It is fine when only a few are true.\nThe frames are half a second to a second apart. hit is the FIRST frame where the surprise is happening: the body already falling, the thing already breaking, the splash. Not the calm before it, and not the result lying on the floor.\nAnswer only with JSON, every row once: [{{"n":1,"keep":true,"funny":0 to 10 with one decimal,"hit":"D","spot":"top, bottom, left, right, middle or a corner like top left: where the action is in that frame"}}]',[jpg(np.vstack([strip(s,i+1+k) for k,s in enumerate(top[i:i+8])])) for i in range(0,len(top),8)])
        if r:
            for o in r[1]:
                n=int(o['n'])
                if 1<=n<=len(top):
                    try: top[n-1]['final']=float(o['funny']); top[n-1]['no']=o.get('keep') is False; top[n-1]['ai']['spot']=str(o.get('spot') or top[n-1]['ai'].get('spot','')).lower()[:14]; top[n-1]['ai']['hit']=str(o.get('hit') or top[n-1]['ai']['hit'])[:1].upper()
                    except Exception: pass
    # a closer look for logos: two whole pictures of every clip, big enough to read a corner
    L=[s for s in B[:24] if not s.get('no') and s['ai']['funny']>=5]
    if BY-{'own'} and L and left()>80:
        def pair(s,num):
            im=np.full((330,640,3),24,np.uint8)
            for i,t in enumerate((s['T'][1],s['T'][-2])):
                f=full(s,t)
                if f is None: continue
                h,w=f.shape[:2]; k=min(290/w,326/h); g=cv2.resize(f,(int(w*k),int(h*k)),interpolation=cv2.INTER_AREA); x=56+i*294+(290-g.shape[1])//2; im[2:2+g.shape[0],x:x+g.shape[1]]=g
            cv2.putText(im,str(num),(2,170),cv2.FONT_HERSHEY_SIMPLEX,1.1,(0,230,255),3,cv2.LINE_AA); return im
        P=[pair(s,i+1) for i,s in enumerate(L)]; P+=[np.zeros_like(P[0])]*(-len(P)%8); ims=[jpg(np.vstack([np.hstack(P[i+r*2:i+r*2+2]) for r in range(4)])) for i in range(0,len(P),8)]
        r=gemini(f'These are {len(L)} video clips, numbered, two pictures of each. Look at every corner and edge. Which ones have something put ON the picture afterwards: a logo, a watermark, a website or app name, a user name, a caption, stickers? Writing that is really there in the scene (a sign, a shirt, a shop) does not count.\nAnswer only with JSON, every number once: [{{"n":1,"on":"" or what is on it,"clean":true or false}}]',ims)
        if r:
            for o in r[1]:
                n=int(o['n'])
                if 1<=n<=len(L): L[n-1]['ai']['clean']=o.get('clean') is True and not str(o.get('on') or '').strip()
            say('with a logo or writing:',sum(s['ai'].get('clean') is False for s in L),'of',len(L))
    for s in B:
        h=letter(s,'hit',s['hit']); s['soft']=blurry(s); s['rank']=s.get('final',s['ai']['funny']-1)*.6+score(s)*.4-(1.5 if s['e']-h<.9 else 0)-(1.6 if s['soft'] else 0)-(.8 if size(s)<470 else 0)+min(.6,np.log10(1+s['v'].get('likes',0))*.15)
    if BY-{'own'}: B=[s for s in B if s.get('by')!='own' and good(s) and not s.get('no') and s['ai']['funny']>=5 and s.get('final',0)>=5.5 and s['ai']['text']=='none' and s['ai'].get('clean') is True]      # only what passed every look: rather few than random ones
    else:      # no AI could watch them: only what people posted as a fail, never random ones
        B=[s for s in B if s['v'].get('plus',0)>=.6 or (FUNNY.search(s['v']['title']) and s['v'].get('likes',0)>=15)]
        if len(B)<4: raise SystemExit('Error: The AI that watches the clips is busy right now, and the studio does not guess what is funny. Press Search again in 10 minutes.')
else:
    B=[s for s in U if s['e']-s['hit']>.5]; [s.__setitem__('rank',round(float(min(3,np.log10(1+s['v'].get('likes',0)))+min(2,s['burst']*.3)),2)) for s in B]
B.sort(key=lambda s:-s['rank']); out,cnt=[],{}
def twin(a,b):
    """the same clip put up by two people: other edges, other length, but the same pictures"""
    H=lambda s:[fp(cv2.resize(f,(90,160))[24:136,14:76]) for f in s['F']]; a['hh']=a.get('hh') or H(a); b['hh']=b.get('hh') or H(b); d=sorted(min(int((x!=y).sum()) for y in b['hh']) for x in a['hh']); m=float(np.mean(d[:4])); w=lambda s:set(re.findall(r'[a-z]{4,}',(s.get('ai') or {}).get('what','').lower())); same=len(w(a)&w(b))/max(1,min(len(w(a)),len(w(b)))); return m<=7 or (m<=13 and same>=.6)
for s in B:
    i=s['v']['id']
    if any(twin(s,o) for o in out): continue
    if cnt.get(i,0)>=(4 if s['v']['site'] in ('odysee','archive','daily') else 1): continue
    cnt[i]=cnt.get(i,0)+1; out.append(s)
    if len(out)==WANT+3: break
if not out: raise SystemExit('Error: Clips were found, but none was funny enough, clean and about this title. Try a wider title, like "Ranking FUNNIEST What Could Go Wrong".')
# ---------- 7. cut from the best quality, with the funny moment marked
def place(s):
    t=(s.get('ai') or {}).get('spot') or ''; y=.2 if re.search('top|upper',t) else .8 if re.search('bottom|lower',t) else .5; x=.22 if 'left' in t else .78 if 'right' in t else .5; return dict(wx=x,wy=y) if re.search('top|upper|bottom|lower|left|right|middle|cent',t) else {}
def finish(a):
    n,s=a; T=s['T']; L='ABCDEFGHIJ'; j=L.find(s['ai']['hit'] or '?') if 'ai' in s else -1
    if 0<=j<len(T) and s.get('near'): lo=T[j]-.45; hi=T[j]+.3; a0=max(int(s['s']*FP)+1,int(lo*FP)); b0=min(int(s['e']*FP),int(hi*FP)+1); q=s['d'][a0:b0]; hit=min(T[j],(a0+int(np.argmax(q)))/FP) if len(q) else T[j]
    elif 0<=j<len(T):      # the letter says about when; the strongest change close to it says exactly when
        lo=max(s['s'],T[max(0,j-1)],T[j]-1.2); hi=min(s['e']-.2,T[j]+.25); a0,b0=int(lo*FP)+1,max(int(lo*FP)+3,int(hi*FP)+1); q=np.convolve(s['d'],np.ones(3)/3,'same')[a0:b0]; w=np.linspace(.7,1.1,len(q)); hit=(a0+int(np.argmax(q*w)))/FP if len(q) else T[j]
    else: hit=min(s['hit'],s['e']-.4)
    end=min(s['e'],max(hit+2,s.get('stop',letter(s,'stop',hit+4) if 'ai' in s else hit+4)+.4)); a1=max(s['s'],hit-6); b1=min(s['e'],max(end+1.5,hit+3)); f=f'{W}/clips/c{n}.mp4'; b=s['box']
    vf=(f"crop=trunc(iw*{b[2]-b[0]:.4f}/2)*2:trunc(ih*{b[3]-b[1]:.4f}/2)*2:iw*{b[0]:.4f}:ih*{b[1]:.4f}," if b!=(0,0,1,1) else '')+"scale='trunc(min(1080,iw)/2)*2':-2,fps=30"
    src=f"{TMP}/{s['v']['id']}.mp4"
    try: subprocess.run(['ffmpeg','-v','error','-y','-ss',f'{a1:.2f}','-t',f'{b1-a1:.2f}','-i',src,'-map','0:v:0','-map','0:a:0?','-vf',vf,'-c:v','libx264','-preset','veryfast','-crf','18','-maxrate','9M','-bufsize','18M','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-ar','48000','-movflags','+faststart',f],timeout=120,capture_output=True)
    except Exception: return None
    if not os.path.exists(f) or os.path.getsize(f)<30000: return None
    c=cv2.VideoCapture(f); D=c.get(7)/max(1,c.get(5)); m=min(D-.2,hit-a1); c.set(0,(m+.15)*1000); g,im=c.read()
    if not g or D<1.3: return None
    h,w=im.shape[:2]; k=max(270/w,360/h); p=cv2.resize(im,(round(w*k)+1,round(h*k)+1),interpolation=cv2.INTER_AREA); y,x=(p.shape[0]-360)//2,(p.shape[1]-270)//2; cv2.imwrite(f'{W}/prev/s{n}.jpg',p[y:y+360,x:x+270],[1,84])
    return dict(n=n,key=s['key'],what=s['ai']['what'] if 'ai' in s else '',funny=round(float(s['rank']),1),text=s['ai']['text'] if 'ai' in s else '',soft=bool(s.get('soft')),wrong=(s.get('ai') or {}).get('wrong','')[:80],seconds=round(D,2),moment=round(m,2),**{'from':round(max(0,m-2.6),2),'to':round(min(D,end-a1),2)},w=w,h=h,**place(s),source=s['v']['title'][:90],page=s['v']['page'],site=s['v']['site'],**({'views':s['v']['views_total']} if s['v']['views_total'] else {}))
say('cutting',len(out)); 
with ThreadPoolExecutor(3) as ex: R=[r for r in ex.map(finish,list(enumerate(out,1))) if r]
R=R[:WANT]; judge='ai' if any('gemini' in str(b) for b in BY) or 'kept' in {s.get('by') for s in seen} else 'own' if BY else 'none'
json.dump(dict(judge=judge,clips=R,looked=len(U),calls=USED['calls'],seconds=round(time.time()-T0)),open(W+'/found.json','w')); json.dump({' '.join(mains(TITLE)):{**{s['key']:s['ai'] for s in seen}}},open(W+'/judged.json','w')); json.dump({'duration':0,'lines':[]},open(W+'/lines.json','w'))
for r in R: say(r['n'],r['funny'],r['key'],f"{r['w']}x{r['h']}",r['moment'],'/',r['seconds'],'|',r['what'][:90])
say('done',len(R),'clips, judge',judge); 
if not R: raise SystemExit('Error: The clips could not be cut. Try again.')
