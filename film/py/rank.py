# python rank.py <project> [plan|frames 1.0,2.5 out.jpg]   a ranking Short from his own clips.
# in:  rank.json (see core/src/rank.ts), clips/<rank>.bin, vo.wav + words.json + lines.json (one line per spoken part: hook, each rank, end)
# out: /tmp/video.mp4, /tmp/thumbs/thumb1.jpg, prev/s<n>.jpg, sound.m4a, lines.json duration, rank-times.json
import sys,json,os,math,subprocess,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
import sfx as S
P=sys.argv[1]; HERE=os.path.dirname(os.path.abspath(__file__)); W,H,FPS,SR=1080,1920,30,48000; CX=486      # the middle of what YouTube's buttons leave free
R=json.load(open(P+'/rank.json')); TPL=R.get('template','talk'); CL={c['rank']:c for c in R['clips']}; TOP=max(CL); ORDER=sorted(CL,reverse=True)
def fontfile(n):
    for d in (HERE+'/../web/fonts',HERE+'/../fonts','/usr/share/fonts/truetype/google-fonts'):
        if os.path.exists(f'{d}/{n}'): return f'{d}/{n}'
    raise SystemExit('Error: a font of the ranking style is missing.')
BOLD=fontfile('Poppins-Bold.ttf'); font=lambda z,f=BOLD:ImageFont.truetype(f,int(z))
WHITE,YEL,BLUE,RED,INK=(255,255,255),(255,230,0),(110,205,255),(255,70,70),(0,0,0); COL={1:(255,60,60),2:(80,150,255),3:(255,225,0),4:(235,235,235),5:(255,140,40)}
# ---------- his clips
def probe(f):
    o=json.loads(subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',f],capture_output=True,text=True).stdout or '{}'); v=next((s for s in o.get('streams',[]) if s['codec_type']=='video'),None)
    if not v: raise ValueError
    return v,any(s['codec_type']=='audio' for s in o['streams']),float(o['format']['duration'])
def unwritten(F):
    """White letters that never move are taken out: they are found once, then filled from around them in every frame."""
    h,w=F[0].shape[:2]; G=np.stack([f.min(2) for f in F[::max(1,len(F)//18)]]); m=(np.percentile(G,10,axis=0)>196).astype(np.uint8); n,lab,st,_=cv2.connectedComponentsWithStats(m); ok=np.zeros(n,bool); u=h/1280
    for i in range(1,n): x,y,a,b,c=st[i]; ok[i]=6*u<=b<=64*u and 2*u<=a<=90*u and c>10*u*u
    if ok.sum()<8: print('no writing found'); return F
    q=(ok[lab]*255).astype(np.uint8); rows=cv2.dilate(q,np.ones((3,int(70*u)|1),np.uint8)); n,lab,st,_=cv2.connectedComponentsWithStats(rows); q2=np.zeros_like(q)
    for i in range(1,n):      # letters stand in lines; a lonely white dot is part of the picture
        x,y,a,b,c=st[i]
        if a>90*u and b<90*u: q2[lab==i]=q[lab==i]
    if not q2.any(): return F
    ys,xs=np.where(q2>0); e=int(14*u); B=(slice(max(0,ys.min()-e),ys.max()+e),slice(max(0,xs.min()-e),xs.max()+e)); q2[B]=np.maximum(q2[B],(cv2.morphologyEx((np.percentile(G[:,B[0],B[1]],10,axis=0)>150).astype(np.uint8),cv2.MORPH_OPEN,np.ones((2,2),np.uint8))*(cv2.dilate(q2[B],np.ones((int(46*u)|1,int(46*u)|1),np.uint8))>0)*255).astype(np.uint8))      # full stops, question marks, thin strokes
    k=int(13*u)|1; q=cv2.dilate(q2,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k,k))); ys,xs=np.where(q>0); y0,y1,x0,x1=max(0,ys.min()-30),min(h,ys.max()+30),max(0,xs.min()-30),min(w,xs.max()+30); mm=q[y0:y1,x0:x1]; sf=cv2.GaussianBlur(mm,(0,0),2)[...,None]/255.; print('writing removed',round(float((q>0).mean()),3))
    for i,f in enumerate(F): a=f[y0:y1,x0:x1]; z=cv2.inpaint(a,mm,5,cv2.INPAINT_TELEA); b=cv2.GaussianBlur(z,(0,0),2.2); f=f.copy(); f[y0:y1,x0:x1]=(b*sf+z*(1-sf)).astype(np.uint8); F[i]=f
    return F
def writing(F):
    """Where lines of white letters stand still in a clip, from 0 (top) to 1: the captions keep away from them."""
    h=F[0].shape[0]; G=np.stack([cv2.resize(f,(360,max(8,int(360*h/f.shape[1])))).min(2) for f in F[::max(1,len(F)//10)]]); m=(np.percentile(G,15,axis=0)>190).astype(np.uint8); n,_,st,_=cv2.connectedComponentsWithStats(m); q=np.zeros_like(m); k=0
    for x,y,a,b,c in st[1:]:
        if 4<=b<=26 and 1<=a<=30 and c>5: q[y:y+b,x:x+a]=1
    n,_,st,_=cv2.connectedComponentsWithStats(cv2.dilate(q,np.ones((3,15),np.uint8))); return [(y/q.shape[0],(y+b)/q.shape[0]) for x,y,a,b,c in st[1:] if a>60 and b<44]
def clearness(f): g=cv2.cvtColor(cv2.resize(f,(270,max(8,int(270*f.shape[0]/f.shape[1]))),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2GRAY); return float(cv2.Laplacian(g,cv2.CV_32F).std())*min(1,g.mean()/60)
def trimmed(c):
    """Only the part he chose, upright, 30 fps, and without the black bars or the writing that other apps put on them."""
    f=f"{P}/clips/{c['rank']}.bin"
    try: v,sound,dur=probe(f)
    except Exception: raise SystemExit(f"Error: Clip {c['rank']} could not be read. Upload it again.")
    a=max(0,min(float(c.get('from',0)),dur-.3)); b=min(dur,max(a+.6,float(c.get('to') or dur))); m=min(max(float(c.get('moment',(a+b)/2)),a+.1),b-.1); pre=max(a,m-5.6); post=min(b,m+7)
    raw=subprocess.Popen(['ffmpeg','-v','error','-ss',str(pre),'-i',f,'-t',str(post-pre),'-vf',f'fps={FPS},scale=w=trunc(min(1280\\,iw)/2)*2:h=-2','-f','image2pipe','-c:v','mjpeg','-q:v','2','-'],stdout=subprocess.PIPE); F=[]; buf=raw.stdout.read(); raw.wait(); i=0
    while True:
        s=buf.find(b'\xff\xd8\xff',i); e=buf.find(b'\xff\xd9',s+2)
        if s<0 or e<0: break
        n=buf.find(b'\xff\xd8\xff',e); q=cv2.imdecode(np.frombuffer(buf[s:n if n>0 else len(buf)],np.uint8),1); i=n if n>0 else len(buf)
        if q is not None: F.append(q)
        if n<0: break
    if len(F)<8: raise SystemExit(f"Error: Clip {c['rank']} could not be read. Upload it again.")
    st=np.stack([cv2.cvtColor(cv2.resize(x,(90,160)),cv2.COLOR_BGR2GRAY) for x in F[::max(1,len(F)//12)]]).astype(np.float32); mv=st.std(0); dk=np.median(st,axis=0)      # bars: dark and never moving
    def edge(d,s,n):
        k=0
        while k<n*.42 and np.median(d[k])<14 and np.percentile(s[k],70)<3: k+=1
        return k/n
    y0=edge(dk,mv,160); y1=1-edge(dk[::-1],mv[::-1],160); I=slice(int(y0*160),max(int(y0*160)+8,int(y1*160))); x0=edge(dk[I].T,mv[I].T,90); x1=1-edge(dk[I].T[::-1],mv[I].T[::-1],90); h,w=F[0].shape[:2]
    if y1-y0<.97 or x1-x0<.97: g=.006; F=[x[int((y0+(g if y0 else 0))*h):int((y1-(g if y1<1 else 0))*h),int((x0+(g if x0 else 0))*w):int((x1-(g if x1<1 else 0))*w)] for x in F]
    if c.get('wipe'): F=unwritten(F)
    A=np.zeros((int((post-pre)*SR)+SR,2),np.float32)
    if sound: z=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-ss',str(pre),'-i',f,'-t',str(post-pre),'-vn','-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32).reshape(-1,2); A[:len(z)]=z[:len(A)]
    loud=float(np.sqrt((A**2).mean())); A*=min(4,.085/loud) if loud>.002 else 0
    fx,fy=c.get('x'),c.get('y')
    if fx is not None and fy is not None: fx=(fx-x0)/(x1-x0); fy=(fy-y0)/(y1-y0); told=True; zone=True
    else:      # where it moves most around the funny moment
        told=False; k=int((m-pre)*FPS); Z=[cv2.GaussianBlur(cv2.cvtColor(cv2.resize(x,(90,int(90*x.shape[0]/x.shape[1]))),cv2.COLOR_BGR2GRAY),(0,0),2).astype(np.float32) for x in F[max(0,k-8):k+12]]; d=sum(np.abs(b-a) for a,b in zip(Z,Z[1:])) if len(Z)>1 else np.ones((9,9)); d=np.maximum(0,d-np.percentile(d,86)); zone=c.get('wx') is not None and c.get('wy') is not None
        if zone: zx=(c['wx']-x0)/(x1-x0); zy=(c['wy']-y0)/(y1-y0); yy,xx=np.mgrid[0:d.shape[0],0:d.shape[1]]; d=(d+d.max()*.02+.01)*np.exp(-(((xx/d.shape[1]-zx)/.24)**2+((yy/d.shape[0]-zy)/.24)**2))      # it was said where to look
        t=d.sum() or 1; fx=float((d.sum(0)*np.arange(d.shape[1])).sum()/t/d.shape[1]) if t>1 else .5; fy=float((d.sum(1)*np.arange(d.shape[0])).sum()/t/d.shape[0]) if t>1 else .5; 
        if not zone: fx=.5+(fx-.5)*.7; fy=.5+(fy-.5)*.7
    luma=float(np.mean([cv2.resize(x,(32,32)).mean() for x in F[::max(1,len(F)//6)]])); h,w=F[0].shape[:2]; print(f"clip {c['rank']}: {w}x{h}, {len(F)} frames, moment {m-pre:.2f}, look {fx:.2f} {fy:.2f}{' (he tapped)' if told else ' (named)' if zone else ''}, light {luma:.0f}")
    return dict(F=F,A=A,m=m-pre,end=len(F)/FPS,x=min(1,max(0,fx)),y=min(1,max(0,fy)),told=told,sure=told or zone,box=w/h>.8,wr=writing(F),luma=luma,lut=np.clip(255*(np.arange(256)/255)**(np.clip(np.log(108/255)/np.log(max(luma,18)/255),.62,1.02))*1.03,0,255).astype(np.uint8))
C={r:trimmed(CL[r]) for r in ORDER}
# ---------- the voice, cut into its parts
from scipy.io import wavfile
LN=json.load(open(P+'/lines.json'))['lines']; WD=json.load(open(P+'/words.json')); KEYS=json.load(open(P+'/parts.json')); sr,vo=wavfile.read(P+'/vo.wav'); vo=(vo if vo.ndim==1 else vo.mean(1)).astype(np.float32)/32768
if sr!=SR: from scipy.signal import resample_poly; vo=resample_poly(vo,SR,sr).astype(np.float32)
VO={}
for k,l in zip(KEYS,LN): VO[k]=dict(a=vo[max(0,int((l['start']-.02)*SR)):int((l['end']+.04)*SR)],d=l['end']-l['start'],w=[(w['w'],w['s']-l['start'],w['e']-l['start']) for w in WD if w['line']==l['i']])
def snd(q):
    if not q: return None
    f=f"{HERE}/../sounds/{q['id']}.mp3" if q.get('id') else f"{P}/clips/{q['file']}"
    if not os.path.exists(f): print('sound is missing',q); return None
    a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','2','-ar',str(SR),'-t','6','-f','f32le','-'],capture_output=True).stdout,np.float32).reshape(-1,2).copy()
    if len(a)<200: return None
    e=np.sqrt(np.convolve((a**2).mean(1),np.ones(960)/960,'same')); a=a[max(0,int(np.argmax(e>e.max()*.12))-480):]; e=np.sqrt(np.convolve((a**2).mean(1),np.ones(960)/960,'same')); a=a[:len(e)-int(np.argmax(e[::-1]>e.max()*.06))]; w=int(.35*SR); r=max(np.sqrt((a[i:i+w]**2).mean()) for i in range(0,max(1,len(a)-w+1),w//4)); return a*min(.2/max(r,1e-4),1/np.abs(a).max()*1.25)
SN={r:snd(CL[r].get('sound')) for r in ORDER}; LEAD=snd(R.get('lead'))
# ---------- the plan: what is on screen, when
SG=[]; CP=[]; VT=[]; FX=[]; NOMUSIC=[]; ALONE=[]; T=0.; TIMES={}
def seg(rank,s0,s1,D,z0=1.,z1=1.,**o): global T; D=round(max(D,1/FPS)*FPS)/FPS; SG.append(dict(rank=rank,t=T,D=D,s0=s0,s1=s1,z0=z0,z1=z1,**o)); T+=D; return SG[-1]
def words(k,t0,until,y=None):
    """The caption: two or three words at a time, on their own time, the last ones in yellow."""
    L=VO[k]['w']; G=[]; cur=[]
    for w in L:
        q=w[0].strip('"“”.,;:'); 
        if cur and (len(' '.join(x[0] for x in cur))+len(q)>15 or cur[-1][0][-1:] in '.,!?;:' or len(cur)>=3): G.append(cur); cur=[]
        cur.append(w)
    if cur: G.append(cur)
    if len(G)>1 and len(G[-1])==1 and len(G[-1][0][0])<4: G[-2]+=G.pop()
    for i,g in enumerate(G):
        t=' '.join(x[0] for x in g).upper().strip('"“”.,;: '); last=i==len(G)-1; CP.append(dict(a=t0+(g[0][1] if i else 0),b=until if last else t0+G[i+1][0][1],t=t,c=YEL if last else WHITE,z=112 if last else 98,y=y))
def setup(c,s0):
    """When the picture is quiet right before the funny moment, the thing that led to it is shown first (she throws; then: where did it go?)."""
    if s0<1.: return None
    Z=[cv2.GaussianBlur(cv2.cvtColor(cv2.resize(x,(72,72)),cv2.COLOR_BGR2GRAY),(0,0),1.5).astype(np.float32) for x in c['F'][:int(c['m']*FPS):3]]; d=np.array([np.abs(b-a).mean() for a,b in zip(Z,Z[1:])]); n=10; k=int(s0*FPS/3)
    if len(d)<=k+3 or k<n: return None
    v=[d[i:i+n].mean() for i in range(0,k-n+1)]; i=next(j for j,x in enumerate(v) if x>=.6*max(v)); return i*3/FPS if max(v)>2.2*np.median(d[k:-2])+.6 else None
def fx(n,t,g): FX.append((n,t,g))
hk=R['hook'].get('rank') or TOP; hk=hk if hk in C else TOP
c=C[hk]; D=max(1.25,VO['hook']['d']+.12); lead=min(c['m'],D*.95); o=[(clearness(c['F'][i])*(1-.25*abs(i/FPS-(c['m']-lead))),i/FPS) for i in range(max(0,int((c['m']-lead-.9)*FPS)),max(1,int((c['m']-min(lead,.7))*FPS)),2) if i<len(c['F'])]; lead=c['m']-max(o)[1] if o else lead      # it opens on a clear picture
h=seg(hk,c['m']-lead,c['m']-.02,D,1.12,1.42,hook=1,ring=c['told'],ease='in'); VT.append(('hook',.04)); fx('rise',0,.28); fx('impact',T-.12,1.); fx('boom',T-.12,.8); NOMUSIC.append((0,T)); TIMES['hook']=0
for n,r in enumerate(ORDER):
    c=C[r]; m=c['m']; v=VO[str(r)]; TIMES[str(r)]=T; one=r==1; follows=n==0 and hk==r
    if one:
        if os.path.exists(P+'/clips/reaction.bin'): c0=trimmed(dict(rank='reaction',**{'from':0,'to':1.1,'moment':.5})); C['reaction']=c0; seg('reaction',0,min(1.,c0['end']-.05),min(1.,c0['end']-.05),label=0,plain=1); fx('whoosh',T-1.1,.6)
    if TPL=='number': seg(r,max(0,m-.6),max(0,m-.6)+.01,.55,card=r); fx('whoosh',T-.6,.7); fx('boom',T-.5,.7)
    elif n or hk!=r: fx('whoosh',T-.1,.7); fx('ding',T,.35)
    if not follows:
        q=min(m,2.3 if one else 1.9); w0=setup(c,m-q)
        if w0 is not None: seg(r,w0,w0+.95,.95,1.04,1.1,secret=one); fx('whoosh',T-.1,.5); one and NOMUSIC.append((T-1,T))
        t0=T; seg(r,m-q,m,q,1.02,1.16 if not c['told'] else 1.22,punch=1,secret=one)
        if one: NOMUSIC.append((t0-.05,T)); LEAD is not None and FX.append((LEAD,t0+.02,min(1.,q)*.8,q+.15))
    s=SN[r]; sl=0 if s is None else len(s)/SR; E=.75 if s is None else min(max(.85,sl+.22),2.15); av=c['end']-m-.04; t0=T
    seg(r,m,m+min(E,av),E,1.16,1.3,hit=1,secret=one); NOMUSIC.append((t0-.18,t0+E))
    if s is None: fx('impact',t0,.75); fx('boom',t0,.45)
    else: FX.append((s,t0+.14,1.5,E+.1)); ALONE.append((t0+.1,t0+E))
    D=v['d']+.28; t0=T; more=c['end']-(m+E); how=CL[r].get('show') or ('replay' if n%2==0 or more<D*.75 else 'on')
    if how=='replay' or more<.5: b=min(c['end']-.05,m+.7); a=max(0,m-.5,b-D*.72); seg(r,a,b,D,1.3,1.5,slow=1,replay=1); fx('rewind',t0-.1,.4)
    else: seg(r,m+E,min(c['end']-.05,m+E+D),D,1.08,1.2,punch=1)
    VT.append((str(r),t0+.08)); words(str(r),t0+.08,T)
c=C[1]; D=max(1.9,VO['end']['d']+.35); t0=T; TIMES['end']=T; a=c['m']+1.; b=min(c['end']-.05,a+D)
seg(1,a,b,D,1.05,1.25,cta=1) if b-a>.8 else seg(1,max(0,c['m']-.4),min(c['end']-.05,c['m']+.9),D,1.35,1.12,cta=1,slow=1)
VT.append(('end',t0+.06)); words('end',t0+.06,T); fx('whoosh',t0-.1,.6); fx('click',t0+1.1,1.); fx('sparkle',t0+1.15,.5); N=round(T*FPS); T=N/FPS
json.dump(dict(duration=T,times=TIMES),open(P+'/rank-times.json','w')); print('length',round(T,2),{k:round(v,1) for k,v in TIMES.items()})
if T>58: raise SystemExit(f'Error: It would be {round(T)} seconds long. Make the jokes shorter, so it stays under a minute.')
if len(sys.argv)>2 and sys.argv[2]=='plan': [print(round(s['t'],2),s['D'],s['rank'],{k:v for k,v in s.items() if k not in('t','D','rank')}) for s in SG]; sys.exit()
# ---------- drawing
def rgba(im): a=np.array(im); return cv2.cvtColor(a[...,:3],cv2.COLOR_RGB2BGR),a[...,3:].astype(np.uint16)
def blend(f,l,x=0,y=0):
    b,a=l;h,w=b.shape[:2];x0,y0=max(0,x),max(0,y);x1,y1=min(W,x+w),min(H,y+h)
    if x1<=x0 or y1<=y0:return
    bb=b[y0-y:y1-y,x0-x:x1-x];aa=a[y0-y:y1-y,x0-x:x1-x];r=f[y0:y1,x0:x1]; r[:]=((bb*aa+r*(255-aa))//255).astype(np.uint8)
def title_lines(t):
    """The capital word is the loud one: it goes in yellow and ends the first line. The rest is the second line."""
    w=t.split(); i=next((k for k,x in enumerate(w) if len(x)>2 and x.isupper()),min(1,len(w)-1)); a,b=w[:i],w[i+1:]
    if not b and len(a)>1: return ' '.join(a[:1]),w[i],' '.join(a[1:])
    return ' '.join(a),w[i],' '.join(b)
T1,T2,T3=title_lines(R['title'])
def head(d,y=None):
    y={'list':232,'number':232,'talk':190}[TPL] if y is None else y; k=dict(stroke_width=7,stroke_fill=INK); z=76
    while font(z).getlength((T1+' ' if T1 else '')+T2)>860: z-=2
    f=font(z); w=f.getlength((T1+' ' if T1 else '')+T2); x=CX-w/2
    if T1: d.text((x,y),T1+' ',font=f,fill=WHITE,**k)
    d.text((x+f.getlength(T1+' ' if T1 else ''),y),T2,font=f,fill=YEL,**k); z=58
    while font(z).getlength(T3)>820: z-=2
    if T3: d.text((CX,y+140),T3,font=font(z),fill=BLUE,anchor='mm',**k)
def shade(top): g=np.zeros((H,W,4),np.uint8); r=np.arange(H); g[...,3]=(np.clip(1-(r-top)/170,0,1)*135)[:,None].astype(np.uint8); return Image.fromarray(g)
def base(r,secret,cta=False):
    im=shade(330 if TPL!='talk' else 400); d=ImageDraw.Draw(im); head(d); k=dict(stroke_width=7,stroke_fill=INK)
    if r in(None,'reaction') or cta: 
        if TPL!='talk' or cta: return rgba(im)
    if TPL=='list':
        for i in range(1,TOP+1):
            y=1085+(i-1)*74; on=i==r; d.text((92,y),f'{i}.',font=font(56),fill=COL[i],anchor='lm',**k); tx='???' if i==1 and (secret or r!=1) else CL[i].get('label','') if isinstance(r,int) and i>=r else ''
            if tx: d.text((166,y),tx,font=font(46 if on else 40),fill=YEL if on else WHITE,anchor='lm',stroke_width=6,stroke_fill=INK)
    elif TPL=='number': d.rounded_rectangle([64,430,290,656],radius=46,fill=COL[r]); d.text((177,543),str(r),font=font(170),fill=WHITE,anchor='mm',stroke_width=9,stroke_fill=INK)
    else:
        for k2,i in enumerate(range(TOP,0,-1)):
            x=CX+(k2-(TOP-1)/2)*132; on=i==r; dn=isinstance(r,int) and i>r or r=='reaction' and i>1; q=58 if on else 46; y=412; d.ellipse([x-q,y-q,x+q,y+q],fill=COL[i] if on or dn else (34,36,44),outline=WHITE if on else INK,width=7 if on else 4); d.text((x,y),'?' if i==1 and not on else str(i),font=font(64 if on else 48),fill=INK if (on or dn) and i in(3,4,5) else WHITE,anchor='mm')
    return rgba(im)
BASE={}
def getbase(*k):
    if k not in BASE: BASE[k]=base(*k)
    return BASE[k]
def capt(t,z=98,col=WHITE,box=None):
    while font(z).getlength(t)>770: z-=4
    f=font(z); w=int(f.getlength(t))+60; im=Image.new('RGBA',(w,int(z*1.7))); d=ImageDraw.Draw(im)
    if box: d.rounded_rectangle([0,4,w-1,z*1.6],radius=22,fill=box); d.text((w/2,z*.82),t,font=f,fill=col,anchor='mm')
    else: d.text((w/2,z*.82),t,font=f,fill=col,anchor='mm',stroke_width=11,stroke_fill=INK)
    return im
def hookimg():
    w=(R['hook'].get('text') or R['hook']['say']).upper().strip('. ').split(); G=[]
    while w:
        g=[w.pop(0)]
        while w and len(' '.join(g+[w[0]]))<=11 and g[-1][-1] not in ',.!?': g.append(w.pop(0))
        G.append(' '.join(g))
    G=G[:3]; I=[capt(t,146 if i==0 else 134,YEL if i==(0 if len(G)>1 else 9) else WHITE) for i,t in enumerate(G)]; im=Image.new('RGBA',(900,sum(int(i.height*.86) for i in I)+40)); y=0
    for i in I: im.alpha_composite(i,((900-i.width)//2,y)); y+=int(i.height*.86)
    return im
CY={'list':935,'number':1300,'talk':1300}[TPL]; TOPS={'talk':498,'number':424,'list':424}
def wide(c,w,h): return min(w/h,.9 if c['sure'] else 1.02)      # how tall a wide clip is cut: most of the screen, round the action
def capy(c,z=1.1):
    """the height for the words: the usual one, or the next one that is free of writing in the clip"""
    h,w=c['F'][0].shape[:2]
    if c['box']: z=1+(z-1)*.7; bh=W/wide(c,w,h); k=bh/min(h,w/wide(c,w,h))*z; ch=bh/k; mid=TOPS[TPL]+bh/2
    else: k=max(W/w,H/h)*z; ch=H/k; mid=H/2
    Y=min(max(c['y']*h,ch/2),h-ch/2); L=[(mid+(a*h-Y)*k-40,mid+(b*h-Y)*k+40) for a,b in c['wr']]; O={'list':[935,760,600],'number':[1300,1090,880,1460],'talk':[1300,1090,880,1460]}[TPL]
    return next((y for y in O if all(y+130<a or y>b for a,b in L)),O[0])
for q in CP:
    s=next((s for s in SG[::-1] if s['t']<=q['a']+1e-6),SG[0]); q['im']=capt(q['t'],q['z'],q['c']); q['y']=capy(C[s['rank']]) if not s.get('cta') else 1000
hi=hookimg(); CP.insert(0,dict(a=0,b=SG[0]['D'],im=hi,y=1330 if TPL!='talk' else 1350,still=1))
for s in SG:
    if s.get('replay'): CP.append(dict(a=s['t'],b=s['t']+s['D'],im=capt('INSTANT REPLAY',46,WHITE,(220,20,50)),y={'talk':552,'list':500,'number':720}[TPL],still=1))
btnimg=None
def button(lt):
    p=lt>1.15; s=.9 if 1.08<lt<1.2 else 1; im=Image.new('RGBA',(640,170)); d=ImageDraw.Draw(im); d.rounded_rectangle([8,8,631,161],radius=76,fill=(120,120,120) if p else (255,0,0),outline=WHITE,width=7); d.text((320,84),'SUBSCRIBED' if p else 'SUBSCRIBE',font=font(70),fill='white',anchor='mm'); return im.resize((int(640*s),int(170*s)),Image.LANCZOS)
hand=Image.new('RGBA',(120,150)); ImageDraw.Draw(hand).polygon([(10,5),(10,115),(38,90),(58,138),(80,128),(60,82),(98,80)],fill='white',outline='black',width=6)
glow=np.clip((np.hypot((np.arange(W)[None]-W/2)/W,(np.arange(H)[:,None]-H/2)/H)-.35)*.8,0,.3); VIG=(256*(1-glow)).astype(np.uint16)[...,None]; cards={}
def picture(s,lt,n):
    c=C[s['rank']]; u=min(1,lt/s['D']); x=(s['s0']+(s['s1']-s['s0'])*u)*FPS; i=min(int(x),len(c['F'])-1); f=c['F'][i]
    if s.get('slow') and i+1<len(c['F']): m=x-i; f=cv2.addWeighted(f,1-m,c['F'][i+1],m,0) if .3<m<.7 else c['F'][i+int(m>.5)]
    uu=u*u if s.get('ease')=='in' else 1-(1-u)**2; z=s['z0']+(s['z1']-s['z0'])*uu
    if s.get('punch') and lt<.2: z*=1+.2*(1-lt/.2)
    dx=dy=0
    if s.get('hit') and lt<.42: q=1-lt/.42; z*=1+.13*q; dx=22*q*math.sin(n*2.6); dy=19*q*math.cos(n*3.1)
    if s.get('hook') and s['D']-lt<.12: z*=1.1
    h,w=f.shape[:2]
    if c['box']:      # a wide clip: big in the middle, itself blurred behind
        z=1+(z-1)*.7; ar=wide(c,w,h); bh=W/ar; cw=min(w,h*ar)/z; ch=cw/ar; X=min(max(c['x']*w,cw/2),w-cw/2); Y=min(max(c['y']*h,ch/2),h-ch/2); k=W/cw; b=cv2.warpAffine(f,np.float32([[k,0,W/2-X*k+dx],[0,k,bh/2-Y*k+dy]]),(W,int(bh)),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); q=h*9/16; sm=cv2.GaussianBlur(cv2.resize(f[:,int(max(0,w/2-q/2)):int(w/2+q/2)],(54,96),interpolation=cv2.INTER_AREA),(0,0),5); g=cv2.convertScaleAbs(cv2.resize(sm,(W,H),interpolation=cv2.INTER_CUBIC),alpha=.7); y=TOPS[TPL]; e=min(H,y+int(bh)); g[y:e]=b[:e-y]; cv2.rectangle(g,(0,y-6),(W,y),(255,255,255),-1); cv2.rectangle(g,(0,e),(W,e+6),(255,255,255),-1); at=(W/2-X*k+dx+c['x']*w*k,y+bh/2-Y*k+dy+c['y']*h*k,k)
    else:
        high=c['sure'] and c['y']*h*max(W/w,H/h)<600      # what he tapped is near the top, where the title is: zoom less and bring the picture down
        if high: z=1+(z-1)*.4
        k=max(W/w,H/h)*z; ww,hh=W/k,H/k; ty=c['y']*h+(.04*h if z>1.05 else 0); X=min(max(c['x']*w,ww/2),w-ww/2); Y=min(max(ty,hh/2),h-hh/2); sh=min(420,max(0,790-(H/2-Y*k+c['y']*h*k))) if high else 0; oy=H/2-Y*k+sh; g=cv2.warpAffine(f,np.float32([[k,0,W/2-X*k+dx],[0,k,oy+dy]]),(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT_101 if sh else cv2.BORDER_REPLICATE); at=(W/2-X*k+dx+c['x']*w*k,oy+dy+c['y']*h*k,k)
        if sh and oy>1: e=min(H,int(oy)+60); q=g[:e]; bl=cv2.resize(cv2.GaussianBlur(cv2.resize(q,(108,max(4,e//10)),interpolation=cv2.INTER_AREA),(0,0),3),(W,e),interpolation=cv2.INTER_CUBIC); a=np.clip((oy+30-np.arange(e))/60,0,1).astype(np.float32)[:,None,None]; g[:e]=(bl*a+q*(1-a)).astype(np.uint8)
    g=cv2.LUT(g,c['lut']); hv=cv2.cvtColor(g,cv2.COLOR_BGR2HSV); hv[...,1]=cv2.convertScaleAbs(hv[...,1],alpha=1.16); g=cv2.cvtColor(hv,cv2.COLOR_HSV2BGR); b=cv2.GaussianBlur(g,(0,0),3); return cv2.addWeighted(g,1.4,b,-.4,0),at
def frame(n):
    t=n/FPS; s=next(s for s in SG[::-1] if s['t']<=t+1e-6); lt=t-s['t']
    if s.get('card'):
        r=s['card']
        if r not in cards:
            g,_=picture(s,0,0); g=cv2.convertScaleAbs(cv2.resize(cv2.GaussianBlur(cv2.resize(g,(108,192)),(0,0),5),(W,H),interpolation=cv2.INTER_CUBIC),alpha=.45); blend(g,rgba(Image.alpha_composite(Image.new('RGBA',(W,H)),shade(1)))); im=Image.new('RGBA',(W,H)); head(ImageDraw.Draw(im)); blend(g,rgba(im)); q=Image.new('RGBA',(900,1100)); ImageDraw.Draw(q).text((450,540),str(r),font=font(900),fill=COL[r],anchor='mm',stroke_width=26,stroke_fill=WHITE); cards[r]=(g,q)
        g,q=cards[r]; g=g.copy(); z=1.5-.5*min(1,lt/.1) if lt<.1 else 1+.04*(lt-.1)/.45; q=q.resize((int(900*z),int(1100*z)),Image.BILINEAR); blend(g,rgba(q),int(CX-q.width/2),int(980-q.height/2))
    else:
        g,at=picture(s,lt,n); g=((g.astype(np.uint16)*VIG)>>8).astype(np.uint8)
        if s.get('hit') and lt<.1: g=255-g if lt<.05 and not s['secret'] else cv2.addWeighted(g,.5,np.full_like(g,255),.5,0)
        if s.get('ring'): q=1+.03*math.sin(lt*9); cv2.circle(g,(int(at[0]),int(at[1])),int(205*q),(20,20,255),17,cv2.LINE_AA)
        blend(g,getbase(None if s.get('hook') and TPL!='talk' else s['rank'],bool(s.get('secret')) or s['rank']!=1,bool(s.get('cta'))))
    for q in CP:
        if q['a']<=t<q['b']:
            v=t-q['a']; z=1 if q.get('still') and q['a']==0 else min(1.12,.6+v*6.5) if v<.08 else max(1,1.12-(v-.08)*1.6); j=q['im']; j=j if z==1 else j.resize((int(j.width*z),int(j.height*z)),Image.BILINEAR); blend(g,rgba(j),int(CX-j.width/2),int(q['y']-j.height/2))
    if s.get('cta'):
        j=button(lt); blend(g,rgba(j),CX-j.width//2,1230-j.height//2)
        if lt>.55: q=min(1,(lt-.55)/.5); blend(g,rgba(hand),int(900-320*q),int(1550-320*q))
    cv2.rectangle(g,(0,H-10),(int(W*(n+1)/N),H),(0,230,255),-1); return g
# ---------- sound
def audio():
    M=N*SR//FPS; bed=np.zeros((M,2),np.float32); ef=bed.copy(); jk=bed.copy(); v=bed.copy()
    def put(b,a,t,g=1.):
        a=np.asarray(a,np.float32); a=a if a.ndim==2 else np.stack([a,a],1); i=int(t*SR)
        if i<0: a=a[-i:]; i=0
        j=min(M,i+len(a)); b[i:j]+=a[:max(0,j-i)]*g
    k48=lambda a:np.interp(np.arange(int(len(a)*SR/44100))*44100/SR,np.arange(len(a)),a).astype(np.float32)
    for s in SG:
        if s.get('card'): continue
        A=C[s['rank']]['A']; n=int(s['D']*SR); pos=(s['s0']+(s['s1']-s['s0'])*np.arange(n)/n)*SR
        if s.get('slow'): continue      # slowed voices only sound broken
        a=np.stack([np.interp(pos,np.arange(len(A)),A[:,q]) for q in(0,1)],1); e=np.minimum(1,np.minimum(np.arange(n),n-np.arange(n))/700)[:,None]; put(bed,np.tanh(a*e*1.5),s['t'],.85)
    for k,t in VT: put(v,VO[k]['a'],t)
    for q in FX:
        if isinstance(q[0],str):
            if q[0]=='rise': n=int(1.1*SR); u=np.arange(n)/SR; put(ef,np.sin(2*np.pi*(180*u+260*u**2))*u**2*.35,q[1],q[2])
            else: put(ef,k48(S.get(q[0])),q[1],q[2])
        else:
            a=q[0][:int(q[3]*SR)].copy(); m=min(len(a),int(.18*SR)); a[-m:]*=np.linspace(1,0,m)[:,None]; put(jk,a,q[1],q[2])
    mu=np.zeros((M,2),np.float32); f=P+'/music.mp3'
    if os.path.exists(f):
        a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32).reshape(-1,2)
        if len(a)>SR: a=a/np.sqrt((a[:60*SR]**2).mean()+1e-9)*.05*{'soft':.6,'loud':1.6}.get((R.get('music') or {}).get('level'),1.); mu=np.tile(a,(M//len(a)+1,1))[:M]
    t=np.arange(M)/SR; g=np.ones(M,np.float32)
    for a,b in NOMUSIC: g[(t>=a)&(t<b)]=0
    solo=np.ones(M,np.float32)
    for a,b in ALONE: solo[(t>=a)&(t<b)]=.16      # the clip itself goes down while the funny sound plays
    talk=np.convolve((np.abs(v[:,0])>.02).astype(np.float32),np.ones(7000)/7000,'same')>.05; g[talk]*=.5; bg=np.where(talk,.32,1).astype(np.float32)*solo; jg=np.where(talk,.38,1).astype(np.float32); k=np.ones(1400)/1400; g=np.convolve(g,k,'same'); bg=np.convolve(bg,k,'same'); jg=np.convolve(jg,k,'same')
    vr=np.sqrt((v[np.abs(v[:,0])>.02]**2).mean()) if talk.any() else 1; x=np.tanh((bed*bg[:,None]*.8+ef*.5+jk*jg[:,None]*.95+v*(.17/max(vr,1e-3))+mu*g[:,None])*.95); x[-300:]*=np.linspace(1,0,300)[:,None]; (x/max(1,np.abs(x).max()/.95)).astype(np.float32).tofile('/tmp/rank.f32')
if len(sys.argv)>2 and sys.argv[2]=='frames':
    L=[cv2.resize(frame(min(N-1,int(float(q)*FPS))),(360,640),interpolation=cv2.INTER_AREA) for q in sys.argv[3].split(',')]
    while len(L)%6: L.append(np.zeros_like(L[0]))
    cv2.imwrite(sys.argv[4],np.vstack([np.hstack(L[i:i+6]) for i in range(0,len(L),6)])); sys.exit()
audio(); out=sys.argv[sys.argv.index('--out')+1] if '--out' in sys.argv else '/tmp/video.mp4'
p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-f','f32le','-ar',str(SR),'-ac','2','-i','/tmp/rank.f32','-af','loudnorm=I=-14:TP=-1.5','-c:v','libx264','-preset','medium','-crf','19','-maxrate','14M','-bufsize','28M','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart','-shortest',out],stdin=subprocess.PIPE)
os.makedirs(P+'/prev',exist_ok=True); os.makedirs('/tmp/thumbs',exist_ok=True); KEY={0:'thumb'}; KEY.update({int((TIMES[str(r)]+(.9 if r!=1 else 2.6))*FPS):f's{i}' for i,r in enumerate(ORDER)})
for n in range(N):
    g=frame(n); p.stdin.write(g[...,::-1].tobytes())
    if KEY.get(n)=='thumb': cv2.imwrite('/tmp/thumbs/thumb1.jpg',g,[1,92]); cv2.imwrite(P+'/prev/thumb1.jpg',cv2.resize(g,(270,480),interpolation=cv2.INTER_AREA),[1,84])
    elif n in KEY: cv2.imwrite(f'{P}/prev/{KEY[n]}.jpg',cv2.resize(g,(270,480),interpolation=cv2.INTER_AREA),[1,84])
p.stdin.close()
if p.wait(): raise SystemExit('Error: the video could not be written.')
subprocess.run(['ffmpeg','-v','error','-y','-i',out,'-vn','-c:a','copy',P+'/sound.m4a'],check=True); q=json.load(open(P+'/lines.json')); q['duration']=T; json.dump(q,open(P+'/lines.json','w')); print('done',out)
