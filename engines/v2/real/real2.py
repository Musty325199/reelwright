# Real-image player 2.0: depth photos, real clips, map flights, film look. Reads scenes.json; no per-video code.
import sys,json,subprocess,re,math,functools,random,numpy as np,cv2,glob
from PIL import Image,ImageDraw,ImageFont,ImageFilter
cv2.setNumThreads(2); W,H,FPS=1080,1920,30; SH_='../shared/'; J=json.load(open('scenes.json')); LN=json.load(open(SH_+'lines.json')); WD=json.load(open(SH_+'words.json')); DUR=LN['duration']; S=J['scenes']
G="/usr/share/fonts/truetype/google-fonts/ofl/"; A=G+"anton/Anton-Regular.ttf"; MO=G+"montserrat/Montserrat[wght].ttf"; YEL=(255,214,40);WHITE=(248,248,246);RED=(232,44,36);INK=(12,14,20)
nm=lambda w:re.sub(r'[^a-z0-9]','',w.lower())
def Wd(w,l): return next(x['s'] for x in WD if x['line']==l and nm(x['w']).startswith(nm(w)))
ST=[0. if i==0 else (Wd(s['at'][1],s['at'][0]) if s['at'][1] else LN['lines'][s['at'][0]]['start'])-s.get('lead',.08) for i,s in enumerate(S)]+[DUR]
tm=lambda r,st:0. if r is None else (Wd(r[0],r[1])+(r[2] if len(r)>2 else 0)-st if isinstance(r,list) else float(r))
cl=lambda x,a=0.,b=1.:min(max(x,a),b); eo=lambda x:1-(1-cl(x))**3; es=lambda x:cl(x)**2*(3-2*cl(x))
def eob(x): x=cl(x); return 1+2.7*(x-1)**3+1.7*(x-1)**2
@functools.lru_cache(None)
def font(k,s,w=900):
    if k=='a': return ImageFont.truetype(A,s)
    f=ImageFont.truetype(MO,s); f.set_variation_by_axes([w]); return f
@functools.lru_cache(600)
def spr(t,k='a',s=80,c=WHITE,st=0,sc=INK,sh=1,w=900):          # premultiplied RGB + alpha text sprite with a soft shadow
    f=font(k,s,w); x0,y0,x1,y1=f.getbbox(t,stroke_width=st); p=26 if sh else 6; im=Image.new('RGBA',(x1-x0+2*p,y1-y0+2*p)); o=(p-x0,p-y0)
    if sh: d=ImageDraw.Draw(im); d.text((o[0],o[1]+7),t,font=f,fill=(0,0,0,210),stroke_width=st+1,stroke_fill=(0,0,0,210)); im=im.filter(ImageFilter.GaussianBlur(8))
    d=ImageDraw.Draw(im); d.text(o,t,font=f,fill=c+(255,),stroke_width=st,stroke_fill=sc+(255,)); a=np.array(im); al=a[...,3:4].astype(np.uint16); return (a[...,:3]*al//255).astype(np.uint8),a[...,3]
def blit(f,s,cx,cy,k=1.,al=1.,rot=0.):
    c,a=s
    if al<=.01 or k<=.02: return
    if rot:
        h,w=a.shape; d=int(math.hypot(h,w)*k)+4; M=cv2.getRotationMatrix2D((w/2,h/2),rot,k); M[0,2]+=d/2-w/2; M[1,2]+=d/2-h/2; c=cv2.warpAffine(c,M,(d,d)); a=cv2.warpAffine(a,M,(d,d))
    elif abs(k-1)>.004: c=cv2.resize(c,None,fx=k,fy=k,interpolation=1 if k>1 else 3); a=cv2.resize(a,(c.shape[1],c.shape[0]),interpolation=1 if k>1 else 3)
    if al<1: c=cv2.convertScaleAbs(c,alpha=al); a=cv2.convertScaleAbs(a,alpha=al)
    h,w=a.shape; x=int(cx-w/2); y=int(cy-h/2); X0,Y0,X1,Y1=max(x,0),max(y,0),min(x+w,W),min(y+h,H)
    if X0>=X1 or Y0>=Y1: return
    q=(slice(Y0-y,Y1-y),slice(X0-x,X1-x)); r=f[Y0:Y1,X0:X1]; ia=cv2.merge([255-a[q]]*3); f[Y0:Y1,X0:X1]=cv2.add(cv2.multiply(r,ia,scale=1/255.),c[q])
def rbox(f,x0,y0,x1,y1,c,r=16):
    x0,y0,x1,y1=map(int,(x0,y0,x1,y1)); r=min(r,(x1-x0)//2,(y1-y0)//2)
    if r<1: return
    cv2.rectangle(f,(x0+r,y0),(x1-r,y1),c,-1); cv2.rectangle(f,(x0,y0+r),(x1,y1-r),c,-1); [cv2.circle(f,p,r,c,-1,16) for p in((x0+r,y0+r),(x1-r,y0+r),(x0+r,y1-r),(x1-r,y1-r))]
# ---- film look
LUTS={}
def lut(n):
    if n in LUTS: return LUTS[n]
    v=np.arange(256)/255.; s=lambda x,k:np.clip(x+k*np.sin(2*np.pi*(x-.5)*1.)*.12*1.,0,1); b=np.clip(1/(1+np.exp(-(v-.55)*6.2)),0,1); b=(b-b[0])/(b[-1]-b[0]); b=.45*v+.55*b
    T={'film':((1.03,.99,.93),(-.012,.008,.045)),'cold':((.88,.98,1.1),(0,.012,.05)),'red':((1.25,.50,.46),(.05,0,.01)),'warm':((1.1,1.0,.84),(.02,.008,.01)),'mono':((1.04,1.,.92),(.01,.01,.03))}[n]
    LUTS[n]=np.stack([np.clip((b*g+o)*255,0,255) for g,o in zip(*T)],-1).astype(np.uint8)[None]; return LUTS[n]
def grade(f,n):
    if n in('mono','red'): g=cv2.cvtColor(f,cv2.COLOR_RGB2GRAY); g=cv2.cvtColor(g,cv2.COLOR_GRAY2RGB); f=g if n=='mono' else cv2.addWeighted(g,.75,f,.25,0)
    return cv2.LUT(f,lut(n))
rg=np.random.default_rng(3); GR=[cv2.GaussianBlur(rg.normal(128,34,(H//2+80,W//2+80)).clip(0,255).astype(np.uint8),(0,0),.7) for _ in range(6)]; GR=[cv2.resize(g,(W+160,H+160)) for g in GR]
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); VG=np.clip(1.12-.42*(((xx-W/2)/(W*.75))**2+((yy-H*.46)/(H*.62))**2),.25,1); VG=cv2.merge([(VG*255).astype(np.uint8)]*3)
def film(f,t,n):
    f=grade(f,n); q=cv2.resize(f,(W//8,H//8),interpolation=3); hi=cv2.subtract(q,(205,205,205,0)); hi=cv2.GaussianBlur(hi,(0,0),9); f=cv2.add(f,cv2.resize(cv2.convertScaleAbs(hi,alpha=.9),(W,H)))
    f=cv2.multiply(f,VG,scale=1/255.); k=int(t*24); g=GR[k%6][(k*37)%160:(k*37)%160+H,(k*53)%160:(k*53)%160+W]; g=cv2.merge([g]*3); return cv2.addWeighted(f,1,g,.11,-14)
# ---- sources
@functools.lru_cache(None)
def photo(n):
    a=cv2.cvtColor(cv2.imread(glob.glob(f'img/{n}.[jp]*')[0]),4); k=max(1,min(2.6,2000/a.shape[0])); a=cv2.resize(a,None,fx=k,fy=k,interpolation=2) if k>1.02 else a; return cv2.addWeighted(a,1.45,cv2.GaussianBlur(a,(0,0),1.5),-.45,0)
@functools.lru_cache(None)
def cut(n):
    z=np.load(f'cut_{n}.npz'); fg,m,b=z['fg'],z['m'],z['bg']; k=max(1,min(2.6,2000/fg.shape[0])); R=lambda a:cv2.resize(a,None,fx=k,fy=k,interpolation=2) if k>1.02 else a; fg,m,b=R(fg),R(m),R(b); fg=cv2.addWeighted(fg,1.4,cv2.GaussianBlur(fg,(0,0),1.5),-.4,0); return cv2.multiply(fg,cv2.merge([m]*3),scale=1/255.),m,b
def cam(a,c,mul=1.,dx=0,dy=0,anc=None,bm=cv2.BORDER_REFLECT):       # c = centre x, centre y, zoom (1 = height fills)
    h,w=a.shape[:2]; vh=h/c[2]; vw=vh*W/H
    if vw>w: vw=w; vh=vw*H/W
    x=cl(c[0]*w,vw/2,w-vw/2); y=cl(c[1]*h,vh/2,max(vh/2,h-vh/2)); s=W/vw; ax,ay=(anc[0]*w,anc[1]*h) if anc else (x,y); S2=s*mul
    M=np.float32([[S2,0,W/2+(ax-x)*s-ax*S2+dx],[0,S2,H/2+(ay-y)*s-ay*S2+dy]]); return cv2.warpAffine(a,M,(W,H),flags=1,borderMode=bm)
def over(f,c,m): return cv2.add(cv2.multiply(f,cv2.merge([255-m]*3),scale=1/255.),c)
CLP={}
def clip(n,ts,c,flip=0):
    if n not in CLP: CLP[n]=[cv2.VideoCapture(glob.glob(f'img/{n}.web*')[0]),-9,None]; CLP[n].append(CLP[n][0].get(5) or 30)
    q=CLP[n]; k=int(ts*q[3])
    if k<q[1] or k>q[1]+60: q[0].set(cv2.CAP_PROP_POS_FRAMES,max(k,0)); q[1]=k-1
    while q[1]<k:
        o,f=q[0].read(); q[1]+=1
        if o: q[2]=f
        else: break
    a=cv2.cvtColor(q[2],4); a=cv2.addWeighted(a,1.5,cv2.GaussianBlur(a,(0,0),1.3),-.5,0) if a.shape[0]<900 else a; a=a[:,::-1].copy() if flip else a; return cam(a,c)
def fitclip(n,ts,z):
    clip(n,ts,[.5,.5,1]); a=cv2.cvtColor(CLP[n][2],4); a=cv2.addWeighted(a,1.6,cv2.GaussianBlur(a,(0,0),1.2),-.6,0); h,w=a.shape[:2]; k=W*z/w; return cv2.warpAffine(a,np.float32([[k,0,W/2-w*k/2],[0,k,840-h*k/2]]),(W,H),flags=2)
MT,MW=(-111.2,47.5),(37.6,55.75); XY=lambda p:((p[0]+180)/360,((90-p[1])*10+1100)/3400)
@functools.lru_cache(None)
def flat():
    a=photo('flatmap'); return cv2.copyMakeBorder(a,1100,500,0,0,cv2.BORDER_CONSTANT,value=(10,28,60))
def maps(s,u,d,st,t):
    a=flat(); e=es(u/d); k=[p+(q-p)*e for p,q in zip(*s['cam'])]; f=cam(a,k); h,w=a.shape[:2]; vh=h/k[2]; vw=vh*W/H; z=W/vw; x0=cl(k[0]*w,vw/2,w-vw/2); y0=cl(k[1]*h,vh/2,h-vh/2); P=lambda p:(W/2+(XY(p)[0]*w-x0)*z,H/2+(XY(p)[1]*h-y0)*z); f=grade(f,s.get('look','red'))
    for i in range(-9,28): X=int(((i*180-x0*z*.5)%3240)-300); cv2.line(f,(X,0),(X,H),(120,60,56) if s.get('look','red')=='red' else (60,90,120),1)
    for i,q in enumerate(s['arcs']):
        g=eo((u-tm(q,st))/s.get('dur',.9))*s.get('reach',.7)
        if u<tm(q,st): continue
        p0,p1=P((MT[0]+(i%3)*4-4,MT[1]-i*1.3)),P(MW)
        if s.get('back'): p0,p1=P(MW),P((MT[0]+i*6,35+(i*7)%14))
        m=((p0[0]+p1[0])/2,(p0[1]+p1[1])/2-150-i*60); B=[((1-v)**2*p0[0]+2*(1-v)*v*m[0]+v*v*p1[0],(1-v)**2*p0[1]+2*(1-v)*v*m[1]+v*v*p1[1]) for v in np.linspace(0,g,36)]; pts=np.int32(np.array(B)*16); o=f.copy(); cv2.polylines(o,[pts],False,(255,150,40),22,16,4); cv2.addWeighted(o,.4,f,.6,0,f); cv2.polylines(f,[pts],False,(255,232,150),7,16,4); hx=tuple(int(v) for v in B[-1]); cv2.circle(f,hx,17,(255,170,60),-1,16); cv2.circle(f,hx,9,(255,255,240),-1,16)
    for p,l in((MT,'MONTANA'),(MW,'MOSCOW')):
        x,y=map(int,P(p)); r=int(22+12*((t*1.3)%1)); cv2.circle(f,(x,y),r+14,(255,255,255),3,16); cv2.circle(f,(x,y),13,(255,255,255),-1,16); cv2.circle(f,(x,y),8,RED,-1,16); q=spr(l,'m',46,WHITE,st=3); blit(f,q,cl(x,150,W-150),y+74)
    return f
RAYS={}
def rays(t,c0,c1,cy=820):
    if (c0,c1) not in RAYS:
        n=2500; y,x=np.mgrid[0:n//4,0:n//4]; a=np.arctan2(y-n/8,x-n/8); m=(np.sin(a*14)>0).astype(np.float32)[...,None]; r=np.hypot(y-n/8,x-n/8)[...,None]/(n/8); im=(np.array(c0)*(1-m)+np.array(c1)*m)*(1.25-.75*np.clip(r,0,1)); RAYS[(c0,c1)]=cv2.GaussianBlur(cv2.resize(np.clip(im,0,255).astype(np.uint8),(n,n)),(0,0),2)
    a=RAYS[(c0,c1)]; M=cv2.getRotationMatrix2D((1250,1250),t*14,1.15); M[0,2]+=W/2-1250; M[1,2]+=cy-1250; return cv2.warpAffine(a,M,(W,H),borderMode=1)
@functools.lru_cache(None)
def page():
    im=Image.new('RGB',(1190,2100),(232,222,198)); d=ImageDraw.Draw(im); f=lambda z,w=700:font('m',z,w); d.rectangle((36,40,1154,2060),outline=(90,80,66),width=5); d.text((595,140),'DUTY LOGBOOK',font=f(98,900),fill=(46,42,40),anchor='mm'); d.text((595,236),'26 SEPTEMBER 1983',font=f(52,700),fill=(150,40,32),anchor='mm'); d.text((595,300),'(illustration)',font=f(30,600),fill=(120,110,94),anchor='mm'); d.line((36,345,1154,345),fill=(90,80,66),width=5); X=(36,300,800,1154)
    for x in X[1:3]: d.line((x,345,x,2060),fill=(90,80,66),width=4)
    for x,z in((168,'TIME'),(550,'EVENT'),(977,'SIGNED')): d.text((x,400),z,font=f(46,800),fill=(60,54,50),anchor='mm')
    r=random.Random(3); d.rectangle((40,896,1150,1034),fill=(255,226,92))
    for k in range(12):
        y=455+k*147; d.line((36,y,1154,y),fill=(150,140,120),width=3)
        if k<3:
            for a,b in((80,250),(340,340+r.randint(260,420)),(840,840+r.randint(170,270))): d.line([(x,y+76+math.sin(x*.19+k)*11+math.sin(x*.07)*8) for x in range(a,b,4)],fill=(40,54,116),width=6)
        if k==3: d.text((168,y+73),'00:15',font=f(66,800),fill=(40,54,116),anchor='mm')
    a=np.array(im); n=cv2.GaussianBlur(np.random.default_rng(1).normal(0,16,a.shape[:2]).astype(np.float32),(0,0),2.2)*2; return np.clip(a+n[...,None],0,255).astype(np.uint8)
ST_={}
def stamp(t,c=RED,s=170):
    if (t,s) in ST_: return ST_[(t,s)]
    f=font('a',s); w=int(f.getlength(t))+90; im=Image.new('RGBA',(w+40,s+120)); d=ImageDraw.Draw(im); d.rounded_rectangle((14,14,w+26,s+106),24,fill=(250,246,238,240),outline=c+(255,),width=16); d.text(((w+40)/2,(s+120)/2-4),t,font=f,fill=c+(255,),anchor='mm'); a=np.array(im); n=cv2.GaussianBlur(np.random.default_rng(2).random(a.shape[:2]).astype(np.float32),(0,0),1.6); n=np.clip((n-.36)*14,0.86,1); al=(a[...,3]*n).astype(np.uint8); ST_[(t,s)]=((a[...,:3]*(al[...,None]/255.)).astype(np.uint8),al); return ST_[(t,s)]
CH=[];cur=[]
for w in WD:
    if cur and cur[0]['line']!=w['line']: CH.append(cur);cur=[]
    cur.append(w)
    if w['w'][-1] in '.,?!' or len(cur)==3 or sum(len(x['w'])+1 for x in cur)>13: CH.append(cur);cur=[]
if cur: CH.append(cur)
def caps(f,t):
    for k,c in enumerate(CH):
        a=c[0]['s']-.05; b=min(CH[k+1][0]['s']-.05 if k+1<len(CH) else DUR,c[-1]['e']+.32)
        if not a<=t<b: continue
        who=c[0]['who']; sz=118 if who!='C' else 150; X=[x['w'].rstrip('.,').upper() for x in c]
        while sum(font('m',sz).getlength(x)+34 for x in X)>960: sz-=6
        L=[font('m',sz).getlength(x) for x in X]; tw=sum(L)+34*(len(L)-1); p=.84+.16*eob((t-a)/.15); x=W/2-5-tw/2; Y=1530
        for i,(q,s,l) in enumerate(zip(c,X,L)):
            on=t>=q['s']-.04 and (i==len(c)-1 or t<c[i+1]['s']-.04); cx=W/2-5+(x+l/2-W/2+5)*p; hi={'N':YEL,'C':RED,'O':(120,226,150)}[who]
            pw=1+.10*(1-eo((t-q['s']+.04)/.14)) if on else 1
            if on: hw=(l/2+16)*p*pw; rbox(f,cx-hw,Y-sz*.62*p*pw,cx+hw,Y+sz*.62*p*pw,hi,12)
            blit(f,spr(s,'m',sz,INK if on and who!='C' else WHITE,st=0 if on else 8,sh=0 if on else 1),cx,Y,p*pw); x+=l+34
        return
def scene(s,u,d,st,t,i):
    y=s['type']; e=u/d; kk=s.get('cam',[[.5,.5,1],[.5,.5,1.1]]); ez=es(e) if s.get('ease')=='s' else (eo(e*1.05) if s.get('ease')=='out' else e); c=[a+(b-a)*ez for a,b in zip(*kk)]
    if i and not s.get('soft'): c[2]*=1+.09*(1-eo(u/.24))
    look=s.get('look','film')
    if y=='photo': f=cam(photo(s['img']),c); return film(f,t,look)
    if y=='depth':
        fg,m,b=cut(s['img']); p=s.get('par',.14)*ez; an=s['anc']; sw=math.sin(t*1.1)*5; B=cam(b,c); 
        if s.get('blur'): B=cv2.resize(cv2.GaussianBlur(cv2.resize(B,(W//4,H//4),interpolation=3),(0,0),s['blur']),(W,H))
        C=cam(fg,c,1+p,sw+s.get('slide',0)*ez,0,an,cv2.BORDER_CONSTANT); mm=cam(m,c,1+p,sw+s.get('slide',0)*ez,0,an,cv2.BORDER_CONSTANT); 
        if s.get('silhouette'):
            B=grade(B,'red'); B=cv2.convertScaleAbs(B,alpha=1.5,beta=22); ed=cv2.subtract(cv2.GaussianBlur(mm,(0,0),16),mm); B=cv2.add(B,cv2.merge([ed,cv2.convertScaleAbs(ed,alpha=.35),cv2.convertScaleAbs(ed,alpha=.25)])); C=cv2.convertScaleAbs(C,alpha=.10)
        else: sh=cv2.warpAffine(cv2.resize(cv2.GaussianBlur(cv2.resize(mm,(W//4,H//4)),(0,0),9),(W,H)),np.float32([[1,0,26],[0,1,20]]),(W,H)); B=cv2.multiply(B,cv2.merge([255-cv2.convertScaleAbs(sh,alpha=.55)]*3),scale=1/255.)
        return film(over(B,C,mm),t,look)
    if y=='clip':
        ts=s['t0']+u*s.get('sp',1); f=clip(s['clip'],ts,c,s.get('flip',0)) if not s.get('fit') else fitclip(s['clip'],ts,c[2])
        if s.get('redden'): r=cl((u-tm(s['redden'],st))/.7); f=cv2.addWeighted(f,1-.35*r,cv2.LUT(cv2.convertScaleAbs(f,alpha=1.6,beta=26),lut('red')),.75*r,0)
        return film(f,t,look)
    if y=='hero':                       # a real object cut out over moving light rays
        B=rays(t,*map(tuple,s['rays'])); fg,m,_=cut(s['img']); h,w=m.shape; k=s['size']/h*(.75+.25*eob(u/.3)); k*=1+.05*e; an=s.get('wob',0)*math.sin(t*s.get('wf',5))+s.get('rot',0); j=s.get('shake',0); mc=cv2.moments(m); qx,qy=mc['m10']/mc['m00'],mc['m01']/mc['m00']; M=cv2.getRotationMatrix2D((qx,qy),an,k); M[0,2]+=W/2-qx+j*math.sin(t*71); M[1,2]+=800-qy+j*math.cos(t*63); C=cv2.warpAffine(fg,M,(W,H)); mm=cv2.warpAffine(m,M,(W,H)); sh=cv2.resize(cv2.GaussianBlur(cv2.resize(mm,(W//4,H//4)),(0,0),12),(W,H)); B=cv2.multiply(B,cv2.merge([255-cv2.convertScaleAbs(cv2.warpAffine(sh,np.float32([[1,0,0],[0,1,46]]),(W,H)),alpha=.6)]*3),scale=1/255.); f=over(B,C,mm); return film(f,t,look)
    if y=='map': return film(maps(s,u,d,st,t),t,'film')
    if y=='panels':
        f=np.full((H,W,3),12,np.uint8); n=len(s['clips']); hh=H//n
        for q,(n_,t0,cx,cy,z) in enumerate(s['clips']):
            v=eob((u-q*.07)/.24)
            if u<q*.07: continue
            a=clip(n_+'',t0+u,[cx,cy,z]) if 0 else PAN(n_,t0+u,cx,cy,z,hh); dx=int((1-v)*W*(1 if q%2 else -1)); a=np.roll(a,dx,1) if dx else a; f[q*hh+5:(q+1)*hh-5]=grade(a,'film')[5:hh-5]; blit(f,spr(str(q+1),'a',150,YEL,st=12),110,q*hh+hh/2,v)
        return film(f,t,'film')
    if y=='grid':
        f=np.full((H,W,3),12,np.uint8); nx,ny=s['n']; w,h=W//nx,H//ny; r=random.Random(4); o=list(range(nx*ny)); r.shuffle(o); g=es(u/s.get('fill',.7)); 
        for q in o[:int(len(o)*g)+1]:
            n_,t0,cx,cy,z=s['clips'][q%len(s['clips'])]; a=TH(n_,t0,cx,cy,z,w,h,int((u+q*.13)*8)%12); X,Y=q%nx*w,q//nx*h; f[Y+2:Y+h-2,X+2:X+w-2]=a[2:h-2,2:w-2]
        f=grade(f,'red' if s.get('look')=='red' else 'film'); return film(f,t,'film')
    if y=='page':
        f=cam(page(),c); return film(f,t,'warm')
@functools.lru_cache(900)
def TH(n,t0,cx,cy,z,w,h,k): f=clip(n,t0+k*.12,[cx,cy,z]); return cv2.resize(f[H//2-int(W*h/w)//2:H//2+int(W*h/w)//2],(w,h),interpolation=3)
@functools.lru_cache(400)
def PANq(n,k,cx,cy,z,hh): f=clip(n,k/30,[cx,cy,z]); return f[H//2-hh//2:H//2-hh//2+hh].copy()
def PAN(n,ts,cx,cy,z,hh): return PANq(n,int(ts*30),cx,cy,z,hh)
def fx(f,s,u,d,st,t):
    for q in s.get('fx',[]):
        y=q['type']; t0=tm(q.get('at'),st); v=u-t0
        if y=='title':
            a=(eob((u-tm(q['in'],st))/.2) if u>=tm(q['in'],st) else 0) if q.get('in') else 1-eo((u-tm(q['out'],st))/.16)
            if a>.02: blit(f,spr(q['a'],'a',104,WHITE,st=8),540,196,a); blit(f,spr(q['b'],'a',140,YEL,st=10),540,346,a)
            continue
        if v<0: continue
        if q.get('until') and u>tm(q['until'],st): continue
        if y=='big': blit(f,spr(q['text'],'a',q['size'],tuple(q.get('c',WHITE)),st=12),540,q['y'],1+.35*(1-eo(v/.16)),eo(v/.08))
        if y=='chip': g=eo(v/.25); w=font('m',44,800).getlength(q['text'])+70; Y=q.get('y',250); rbox(f,540-w/2*g,Y-46,540+w/2*g,Y+46,INK,8); cv2.rectangle(f,(int(540-w/2*g),Y-46),(int(540-w/2*g)+10,Y+46),RED,-1); blit(f,spr(q['text'],'m',44,WHITE,sh=0,w=800),545,Y,1,cl((v-.1)/.12))
        if y=='stamp': blit(f,stamp(q['text'],s=q.get('size',170)),540,q.get('y',420),2.3-1.3*eo(v/.13),cl(v/.06),7)
        if y=='count': A=[tm(z,st) for z in q['times']]; n=sum(u>=z for z in A); l=max([z for z in A if z<=u]+[0]); blit(f,spr(str(n),'a',400,YEL,st=16),540,300,1+.35*(1-eo((u-l)/.2))); blit(f,spr('MISSILE' if n==1 else 'MISSILES','a',92,WHITE,st=8),540,560)
        if y=='timer': m=23*es(v/(d*.7)); blit(f,spr(f'{int(m):02d}:{int(m%1*60):02d}','a',330,WHITE,st=14),540,720); w=int(820*m/23); cv2.rectangle(f,(130,930),(950,952),(60,64,74),-1); cv2.rectangle(f,(130,930),(130+w,952),RED,-1)
        if y=='strike': g=eo(v/.18); [cv2.line(f,(p,440),(int(p+(z-p)*g),int(440+740*g)),RED,46,16) for p,z in((180,900),(900,180))]
        if y=='ring': r=q['r']; o=f.copy(); cv2.ellipse(o,tuple(q['c']),(r,r),-90,0,360*eo(v/.35),YEL,14,16); np.copyto(f,o); blit(f,spr(q['text'],'m',58,YEL,st=5),q['c'][0],q['c'][1]+r+62,1,eo((v-.2)/.15)) if q.get('text') else 0
        if y=='mark': z=page(); g=eo(v/.3); k=q['_c']; pass
        if y=='vig': np.copyto(f,cv2.convertScaleAbs(f,alpha=1-q['k']*eo(v/.3)))
        if y=='pulse': k=.5+.5*math.sin(t*9); np.copyto(f,cv2.add(f,(int(50*k),0,0,0)))
        if y=='flare': k=eo(v/.4)*(1+.06*math.sin(t*9)); z=np.zeros((H//8,W//8,3),np.uint8); cx,cy=q['c'][0]//8,q['c'][1]//8; cv2.circle(z,(cx,cy),int(26*k),(255,240,200),-1,16); cv2.line(z,(0,cy),(W//8,cy),(190,170,130),2); z=cv2.GaussianBlur(z,(0,0),10*k+1); np.copyto(f,cv2.add(f,cv2.resize(cv2.convertScaleAbs(z,alpha=1.5),(W,H))))
def frame(t):
    i=max(k for k in range(len(S)) if ST[k]<=t+1e-6); s=S[i]; u=t-ST[i]; d=ST[i+1]-ST[i]; f=scene(s,u,d,ST[i],t,i); f=np.ascontiguousarray(f)
    if s.get('hit') is not None:
        v=u-tm(s['hit'],ST[i]); 
        if v>=0: k=26*math.exp(-v*6); f=cv2.warpAffine(f,np.float32([[1.03,0,-16+k*math.sin(t*70)],[0,1.03,-29+k*math.cos(t*60)]]),(W,H),borderMode=2) if k>.8 else f
    tr=s.get('trans')
    if tr=='whip' and u<.2: k=(1-eo(u/.2)); n=int(k*420)|1; f=cv2.blur(f,(n,1)) if n>3 else f; f=np.roll(f,int(k*500)*(1 if i%2 else -1),1)
    if tr=='zoom' and u<.2:
        k=1-eo(u/.2); a=cv2.resize(f,(W//2,H//2),interpolation=3); o=a.astype(np.uint16)
        for q in range(1,6): o+=cv2.warpAffine(a,cv2.getRotationMatrix2D((W/4,H/4),0,1+k*.09*q),(W//2,H//2))
        f=cv2.resize((o//6).astype(np.uint8),(W,H)) if k>.05 else f
    if tr=='flash' and u<.18: k=.9*(1-u/.18); f=cv2.addWeighted(f,1-k,np.full_like(f,255) if s.get('flash')!='red' else np.full_like(f,(255,60,40)),k,0)
    if tr=='burn' and u<.4: k=1-u/.4; z=np.zeros((H//8,W//8,3),np.uint8); cv2.ellipse(z,(int(W/8*(1.1-1.1*k)),int(H/16)),(int(60*k)+1,int(150*k)+1),12,0,360,(255,150,50),-1); f=cv2.add(f,cv2.resize(cv2.GaussianBlur(z,(0,0),16),(W,H)))
    fx(f,s,u,d,ST[i],t); caps(f,t); return f
def cues():
    C=[]
    for i,s in enumerate(S):
        if i and s.get('trans'): C.append(dict(t=max(0,ST[i]-.06),type={'whip':'whoosh','zoom':'whoosh','flash':'hit','burn':'riser'}[s['trans']],gain=.8))
        for q in s.get('sfx',[]): C.append(dict(t=round(tm(q[0],ST[i])+ST[i],3),type=q[1],gain=q[2] if len(q)>2 else 1,**(dict(dur=q[3]) if len(q)>3 else {})))
    json.dump(dict(duration=DUR,cues=sorted(C,key=lambda c:c['t'])),open('data/cues.json','w')); print(len(C),'cues')
if __name__=='__main__':
    if sys.argv[1]=='cues': cues()
    elif sys.argv[1]=='sheet':
        T=[float(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 else list(np.arange(.3,DUR,.98)); n=9; R=[cv2.resize(frame(t),(240,427),interpolation=3) for t in T]
        while len(R)%n: R.append(R[0]*0)
        cv2.imwrite('prev/sheet.jpg',cv2.cvtColor(np.vstack([np.hstack(R[k:k+n]) for k in range(0,len(R),n)]),4))
    else:
        p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','30','-i','-','-i','data/mix.wav','-c:v','libx264','-preset','veryfast','-crf','21','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',sys.argv[2]],stdin=subprocess.PIPE)
        for n in range(int(DUR*30)): p.stdin.write(frame(n/30).tobytes())
        p.stdin.close(); p.wait()
