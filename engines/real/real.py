# Generic scene-list player for the real-image style (vertical). Reads scenes.json. No per-video code.
import sys,json,subprocess
from lib import *
import lib
J=json.load(open('scenes.json')); LN=json.load(open('lines.json')); DUR=LN['duration']; WD=json.load(open('ewords.json'))
nm=lambda w:re.sub(r'[^a-z0-9]','',w.lower())
def Wd(w,l): return next(x['s'] for x in WD if x['line']==l and nm(x['w']).startswith(nm(w)))
ST=[0. if i==0 else (Wd(s['at'][1],s['at'][0]) if s['at'][1] else LN['lines'][s['at'][0]]['start'])-s.get('lead',.08) for i,s in enumerate(J['scenes'])]+[DUR]
COL=dict(yellow=YEL,red=RED,white=WHITE)
@functools.lru_cache(None)
def src(n):
    a=cv2.cvtColor(cv2.imread(f'img/{n}.jpg'),cv2.COLOR_BGR2RGB); k=2200/a.shape[0]
    a=cv2.resize(a,None,fx=k,fy=k,interpolation=cv2.INTER_CUBIC if k>1 else cv2.INTER_AREA); 
    b=cv2.GaussianBlur(a,(0,0),1.2); a=cv2.addWeighted(a,1.5,b,-.5,0)
    m=cv2.cvtColor(a,cv2.COLOR_RGB2GRAY); a=cv2.addWeighted(a,1.12,cv2.cvtColor(m,cv2.COLOR_GRAY2RGB),-.12,0); return cv2.LUT(a,np.array([min(255,int(255*((v/255)**.92))) for v in range(256)],np.uint8))
def shot(n,c,sh=(0,0)):
    a=src(n); h,w=a.shape[:2]; vh=h/c[2]; vw=vh*W/H
    if vw>w: vw=w; vh=vw*H/W
    x=min(max(c[0]*w-vw/2,0),w-vw); y=min(max(c[1]*h-vh/2,0),h-vh); s=W/vw
    return cv2.warpAffine(a,np.float32([[s,0,-x*s+sh[0]],[0,s,-y*s+sh[1]]]),(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT),(x,y,s,w,h)
CH=[];cur=[]
for i,w in enumerate(WD):
    cur.append(w); e=w['w'][-1] in '.,?!'; 
    if e or len(cur)==3 or sum(len(x['w'])+1 for x in cur)>13: CH.append(cur); cur=[]
def caps(f,t):
    for k,c in enumerate(CH):
        a=c[0]['s']-.04; b=CH[k+1][0]['s']-.04 if k+1<len(CH) else DUR
        if a<=t<b:
            sz=118; S=[spr(x['w'].rstrip('.,').upper(),'m',sz,WHITE,900,st=9,sc=(10,11,14),shadow=True) for x in c]; tw=sum(s.shape[1] for s in S)-8*(len(S)-1)
            while tw>930: sz-=6; S=[spr(x['w'].rstrip('.,').upper(),'m',sz,WHITE,900,st=9,sc=(10,11,14),shadow=True) for x in c]; tw=sum(s.shape[1] for s in S)-8*(len(S)-1)
            x=530-tw/2; p=.86+.14*back((t-a)/.14)
            for q,s in zip(c,S):
                on=q is ([y for y in c if y['s']-.03<=t] or [None])[-1]; cx=x+s.shape[1]/2; X=530+(cx-530)*p
                if on: rr(f,X-s.shape[1]/2+8,1395-sz*.72,X+s.shape[1]/2-8,1395+sz*.72,RED,18)
                blit(f,s,X,1395,sc=p); x+=s.shape[1]-8
def frame(t):
    i=max(k for k in range(len(ST)-1) if ST[k]<=t+1e-6); s=J['scenes'][i]; u=t-ST[i]; d=ST[i+1]-ST[i]; e=u/d
    c=[a+(b-a)*(e if j<2 else ease(e)*.5+e*.5) for j,(a,b) in enumerate(zip(s['from'],s['to']))]
    if i: c[2]*=1+.10*max(0,1-u/.22)**2
    k=max(0,1-u/.35) if s.get('hit') else 0; f,V=shot(s['img'],c,(22*k*math.sin(u*70),16*k*math.cos(u*60)))
    G=cv2.LUT(f,_lut); f=(f*_sh+G*(1-_sh)).astype(np.uint8)
    for q in s.get('fx',[]):
        t0=Wd(*q['word'])-ST[i] if q.get('word') else 0
        if u<t0: continue
        v=u-t0; y=q['type']
        if q.get('until') and t>Wd(*q['until']): continue
        if y=='title':
            a=1-fin(u,2.0,.2)
            for n,l in enumerate(q['text'].split('|')): blit(f,spr(l,'a',185 if n else 200,YEL if n else WHITE,st=12,sc=(8,9,12),shadow=True),540,270+n*200,a)
        if y=='blank': k=ease(v/.35); g=cv2.resize(cv2.GaussianBlur(cv2.resize(f,(135,240)),(0,0),1+9*k),(W,H),interpolation=cv2.INTER_CUBIC); f=cv2.addWeighted(g,1-.55*k,np.full_like(f,244),.55*k,0)
        if y=='big': blit(f,spr(q['text'],'a',q['size'],COL[q['color']],st=12,sc=(8,9,12),shadow=True),540,q['y'],fin(v,0,.08),sc=max(1.25-.25*back(v/.2),.2))
        if y=='strike': blit(f,spr(q['text'],'a',230,WHITE,st=12,sc=(8,9,12),shadow=True),540,480,fin(v,0,.1)); g=ease((v-.25)/.2); cv2.line(f,(110,520),(110+int(860*g),440),RED,30,16) if g>0 else 0
        if y=='box':
            x,Y,z,w,h=V; r=q['rect']; p=[int((r[0]*w-x)*z),int((r[1]*h-Y)*z),int((r[2]*w-x)*z),int((r[3]*h-Y)*z)]; m=np.zeros((H,W),np.uint8); cv2.rectangle(m,p[:2],p[2:],255,-1); g=cv2.convertScaleAbs(f,alpha=1-.35*ease(v/.2)); f=np.where(m[...,None]>0,f,g); f=np.ascontiguousarray(f); o=int(14+8*math.sin(v*12)); cv2.rectangle(f,(p[0]-6,p[1]-6),(p[2]+6,p[3]+6),YEL,o,16)
        if y=='chip': g=back(v/.25); w=960; rr(f,540-w/2*g,250,540+w/2*g,350,(10,14,24),16); T(f,q['text'],540,300,48,WHITE,fin(v,.1,.15),'m',w=850)
        if y=='stamp': stamp(f,q['text'],540,520,v+.02,s=230)
    if i and u<.07: f=cv2.addWeighted(f,.6,np.full_like(f,255),.4,0)
    caps(f,t); return f
_y=np.linspace(0,1,H)[:,None,None]; _sh=np.clip(1-np.clip((_y-.55)/.25,0,1)*.75-np.clip((.22-_y)/.22,0,1)*.45,0,1).astype(np.float32)*np.ones((1,W,1),np.float32); _lut=np.array([int(v*.35) for v in range(256)],np.uint8)
if sys.argv[1]=='sheet':
    R=[cv2.resize(frame(t),(216,384)) for t in np.arange(.02,DUR,1.0)]
    while len(R)%7: R.append(R[0]*0)
    cv2.imwrite('sheet.jpg',cv2.cvtColor(np.vstack([np.hstack(R[k:k+7]) for k in range(0,len(R),7)]),4))
else:
    p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','30','-i','-','-i','mix.wav','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',sys.argv[2]],stdin=subprocess.PIPE)
    for n in range(int(DUR*30)): p.stdin.write(frame(n/30).tobytes())
    p.stdin.close(); p.wait()
