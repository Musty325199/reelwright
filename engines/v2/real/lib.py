import numpy as np,cv2,json,glob,math,re,functools,random
from PIL import Image,ImageDraw,ImageFont
W,H,FPS=1080,1920,30
RED=(255,59,48);WHITE=(245,245,245);GREY=(160,166,176);DIM=(62,67,76);DARK=(20,23,28);YEL=(255,214,10);GRN=(60,210,120)
G="/usr/share/fonts/truetype/google-fonts/ofl/"
A=G+"anton/Anton-Regular.ttf";M=G+"montserrat/Montserrat[wght].ttf"
@functools.lru_cache(None)
def font(k,s,w=700):
    if k=='a': return ImageFont.truetype(A,s)
    f=ImageFont.truetype(M,s); f.set_variation_by_axes([w]); return f
def ease(x): x=min(max(x,0.),1.); return x*x*(3-2*x)
def fin(u,a=0,d=.3): return ease((u-a)/d)
def back(x): x=min(max(x,0.),1.); return 1+2.7*(x-1)**3+1.7*(x-1)**2
@functools.lru_cache(4000)
def spr(t,k='a',s=80,c=WHITE,w=700,sp=0,st=0,sc=(0,0,0),shadow=False):
    f=font(k,s,w); wd=int(sum(f.getlength(ch)+sp for ch in t)) if sp else int(f.getlength(t)); p=st+(14 if shadow else 4)
    im=Image.new('RGBA',(wd+2*p,int(s*1.5)+2*p)); d=ImageDraw.Draw(im)
    def dr(x,y,col,stw,stc):
        if sp:
            for ch in t: d.text((x,y),ch,font=f,fill=col,stroke_width=stw,stroke_fill=stc); x+=f.getlength(ch)+sp
        else: d.text((x,y),t,font=f,fill=col,stroke_width=stw,stroke_fill=stc)
    if shadow:
        from PIL import ImageFilter
        dr(p,p+4,(0,0,0,220),st+2,(0,0,0,220)); im=im.filter(ImageFilter.GaussianBlur(6)); d=ImageDraw.Draw(im)
    dr(p,p,c+(255,),st,sc+(255,)); a=np.array(im); ys=np.where(a[...,3].max(1)>8)[0]
    return a[max(ys.min()-2,0):ys.max()+3] if len(ys) else a
def blit(f,s,cx,cy,al=1.,anc='c',sc=1.):
    if al<=.01: return
    if abs(sc-1)>.004: s=cv2.resize(s,None,fx=sc,fy=sc,interpolation=cv2.INTER_AREA if sc<1 else cv2.INTER_LINEAR)
    h,w=s.shape[:2]; x=int(cx-(w/2 if anc=='c' else 0 if anc=='l' else w)); y=int(cy-h/2)
    x0,y0,x1,y1=max(x,0),max(y,0),min(x+w,W),min(y+h,H)
    if x0>=x1 or y0>=y1: return
    q=s[y0-y:y1-y,x0-x:x1-x]; r=f[y0:y1,x0:x1]
    if q.shape[2]==3:
        if al>=.99: r[:]=q
        else: cv2.addWeighted(q,al,r,1-al,0,r)
        return
    a=q[...,3:4].astype(np.float32)*(min(al,1)/255); r[:]=(r*(1-a)+q[...,:3]*a).astype(np.uint8)
def T(f,t,cx,cy,s=80,c=WHITE,al=1.,k='a',anc='c',sc=1.,**kw): blit(f,spr(t,k,s,c,**kw),cx,cy,al,anc,sc)
def rr(f,x0,y0,x1,y1,c,r=18,al=1.,th=-1,ec=None):
    x0,y0,x1,y1=[int(v) for v in(x0,y0,x1,y1)]
    X0,Y0,X1,Y1=max(x0-4,0),max(y0-4,0),min(x1+5,W),min(y1+5,H)
    if X0>=X1 or Y0>=Y1 or al<=.01: return
    o=f[Y0:Y1,X0:X1].copy(); a0,b0,a1,b1=x0-X0,y0-Y0,x1-X0,y1-Y0; r=int(min(r,(x1-x0)//2,(y1-y0)//2))
    if th<0:
        cv2.rectangle(o,(a0+r,b0),(a1-r,b1),c,-1); cv2.rectangle(o,(a0,b0+r),(a1,b1-r),c,-1)
        for p in((a0+r,b0+r),(a1-r,b0+r),(a0+r,b1-r),(a1-r,b1-r)): cv2.circle(o,p,r,c,-1,cv2.LINE_AA)
    else:
        cv2.line(o,(a0+r,b0),(a1-r,b0),c,th,16);cv2.line(o,(a0+r,b1),(a1-r,b1),c,th,16);cv2.line(o,(a0,b0+r),(a0,b1-r),c,th,16);cv2.line(o,(a1,b0+r),(a1,b1-r),c,th,16)
        for p,q in(((a0+r,b0+r),180),((a1-r,b0+r),270),((a0+r,b1-r),90),((a1-r,b1-r),0)): cv2.ellipse(o,p,(r,r),0,q,q+90,c,th,16)
    f[Y0:Y1,X0:X1]=o if al>=.99 else cv2.addWeighted(o,al,f[Y0:Y1,X0:X1],1-al,0)
def dark(f,k): np.copyto(f,cv2.convertScaleAbs(f,alpha=k,beta=0))
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); D2=np.sqrt(((xx-W/2)/(W*.62))**2+((yy-H/2)/(H*.72))**2)
VIG=np.clip(1.15-.6*D2,.25,1)[...,None]; VIG8=(VIG[...,0]*255).astype(np.uint8); VIG3=cv2.merge([VIG8]*3)
def vig(f): np.copyto(f,cv2.multiply(f,VIG3,scale=1/255.))
BASE=(np.stack([np.full((H,W),v,np.float32) for v in(24,28,36)],-1)*VIG).astype(np.uint8)
_BG=None
def bg(u=0):
    global _BG
    if _BG is None:
        L=sorted(glob.glob('clips/rackB/*.jpg')); a=cv2.cvtColor(cv2.imread(L[200]),cv2.COLOR_BGR2RGB); a=cv2.GaussianBlur(cv2.resize(a,(2400,1350)),(0,0),26); g=a.astype(np.float32); m=g.mean(-1,keepdims=True); _BG=np.clip((m+(g-m)*.75)*np.array([.62,.72,1.])*.40+np.array([10,12,17]),0,255).astype(np.uint8)
    x=int(240+220*math.sin(u*.11)); y=int(135+120*math.sin(u*.083+1)); f=_BG[y:y+H,x:x+W].copy(); vig(f); return f
def grade(a,sat=.55,br=.8,tint=(.92,.98,1.12),con=1.12):
    a=a.astype(np.float32); g=a.mean(-1,keepdims=True); a=g+(a-g)*sat; a=(a-110)*con+110; a=a*br*np.array(tint,np.float32); return np.clip(a,0,255).astype(np.uint8)
@functools.lru_cache(60)
def pic(n,sat=.6,br=.8,z=1.16):
    p=[x for x in glob.glob(f'img/{n}.*') if not x.endswith('json')][0]; a=cv2.cvtColor(cv2.imread(p),cv2.COLOR_BGR2RGB); h,w=a.shape[:2]; s=max(W*z/w,H*z/h); a=cv2.resize(a,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC if s>1 else cv2.INTER_AREA)
    return grade(a,sat,br)
def kb(n,u,d,z0=1.,z1=1.12,dx=0,dy=0,sat=.6,br=.8,cy=.5):
    a=pic(n,sat,br); h,w=a.shape[:2]; p=u/max(d,.1); z=(z0+(z1-z0)*p)/1.14
    s=z; M=np.float32([[s,0,W/2-s*w/2+dx*(p-.5)],[0,s,H/2-s*(h*cy)+dy*(p-.5)]])
    # keep covered
    M[0,2]=min(0,max(M[0,2],W-s*w)); M[1,2]=min(0,max(M[1,2],H-s*h))
    f=cv2.warpAffine(a,M,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); vig(f); return f
CL={}
def clip(n,u,off=0,sat=.75,br=.85,sp=1.):
    if n not in CL: CL[n]=sorted(glob.glob(f'clips/{n}/*.jpg'))
    L=CL[n]; i=off+int(u*FPS*sp); N=len(L)-1
    if i>N: i=N-((i-N)%max(N-off,1))
    f=grade(cv2.cvtColor(cv2.imread(L[max(i,0)]),cv2.COLOR_BGR2RGB),sat,br); vig(f); return f
def zoom(f,s,ang=0,dx=0,dy=0):
    M=cv2.getRotationMatrix2D((W/2,H/2),ang,s); M[0,2]+=dx;M[1,2]+=dy
    return cv2.warpAffine(f,M,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
def chip(f,t,u=1.,x=80,y=84,c=WHITE):
    a=fin(u,.1); s=spr(t,'m',30,c,700,3); rr(f,x-22,y-30,x+s.shape[1]+18,y+30,(12,14,18),8,a*.82); cv2.rectangle(f,(x-22,y-30),(x-16,y+30),RED,-1) if a>.5 else 0; blit(f,s,x,y,a,'l')
def note(f,t,u=1.): blit(f,spr(t,'m',22,(190,195,204),600,1,shadow=True),W-40,34,fin(u,.2)*.95,'r')
def stamp(f,t,cx,cy,u,c=RED,s=120,ang=-7):
    if u<=0: return
    p=min(u/.16,1); sc=2.2-1.2*ease(p); q=spr(t,'a',s,c,sp=4); h,w=q.shape[:2]; P=46; b=np.zeros((h+2*P,w+2*P,4),np.uint8); b[P:P+h,P:P+w]=q
    cv2.rectangle(b,(10,10),(w+2*P-11,h+2*P-11),c+(255,),8); D=int(math.hypot(*b.shape[:2])); z=np.zeros((D,D,4),np.uint8); y0=(D-b.shape[0])//2;x0=(D-b.shape[1])//2; z[y0:y0+b.shape[0],x0:x0+b.shape[1]]=b
    z=cv2.warpAffine(z,cv2.getRotationMatrix2D((D/2,D/2),-ang,1),(D,D)); blit(f,z,cx,cy,min(p*1.4,1),sc=sc)
def ring(f,cx,cy,r,al=1.,frac=1.,broke=True,th=None,c=RED):
    th=th or max(int(r*.17),3); o=f.copy(); g=22
    cv2.ellipse(o,(cx,cy),(r,r),-90,g,g+(360-2*g)*frac,c,th,16)
    if broke: 
        p=[(cx+r*.45,cy+r*1.25),(cx+r*.6,cy+r*.86),(cx+r*.4,cy+r*.7)]; cv2.polylines(o,[np.int32(p)],False,(14,16,20),int(r*.07)+2,16)
    cv2.line(o,(cx,int(cy-r*1.12)),(cx,int(cy-r*.25)),WHITE,th,16); cv2.addWeighted(o,al,f,1-al,0,f)
def flash(f,u,d=.18,c=255):
    if u<d: k=(1-u/d)**1.5*.85; cv2.addWeighted(np.full_like(f,c),k,f,1-k,0,f)
def glitch(f,k,seed):
    r=random.Random(seed); a=int(6+22*k); g=f.copy(); g[:,a:,0]=f[:,:-a,0]; g[:,:-a,2]=f[:,a:,2]
    for _ in range(int(10*k)+2):
        y=r.randint(0,H-90);h=r.randint(8,80);g[y:y+h]=np.roll(g[y:y+h],r.randint(-160,160),1)
    return g
def num(n): return f"{int(n):,}"
