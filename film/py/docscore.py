# The documentary score: one key and one tempo for the whole film, so a change of feeling is a change of layers, never a new song.
# score([(start, mood)...], seconds, sr) -> stereo music, already level. Moods: dread tension think warm upbeat silence
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
def score(sec,DUR,SR=48000,seed=3):
    N=int(DUR*SR); rs=np.random.RandomState(seed); MU=np.zeros((N,2)); tt=lambda d:np.arange(int(d*SR))/SR; f0=lambda m:440*2**((m-69)/12)
    def flt(x,lo=None,hi=None):
        w=[lo/(SR/2),hi/(SR/2)] if lo and hi else (lo or hi)/(SR/2); return sosfilt(butter(2,w,'band' if lo and hi else 'high' if lo else 'low',output='sos'),x)
    def add(x,t,g,pan=0.):
        i=int(t*SR); j=min(i+len(x),N)
        if 0<=i<j: MU[i:j,0]+=x[:j-i]*g*(1-max(pan,0)); MU[i:j,1]+=x[:j-i]*g*(1+min(pan,0))
    C={}
    def once(k,f):
        if k not in C: C[k]=f()
        return C[k]
    def pad(ms,d,bright=1.):
        t=tt(d); x=np.zeros((len(t),2)); sw=.75+.25*np.sin(2*np.pi*t/d*1.5-1.2)
        for k,m in enumerate(ms):
            for c,dt in((0,-.06),(1,.06)):
                p=f0(m+dt)*t; x[:,c]+=sum(np.sin(2*np.pi*p*h+k)/h**(1.7/bright) for h in(1,2,3,4))
        return x*(np.minimum(1,t/1.6)*np.minimum(1,(d-t)/1.6)*sw)[:,None]/len(ms)
    def felt(m): t=tt(2.8); f=f0(m); return (np.sin(2*np.pi*f*t)+.35*np.sin(4*np.pi*f*t)*np.exp(-t*4)+.12*np.sin(6*np.pi*f*t)*np.exp(-t*7))*np.exp(-t*1.9)*np.minimum(1,t/.006)
    def bass(m,d=.32,r=9): t=tt(d); return np.tanh(1.6*(np.sin(2*np.pi*f0(m)*t)+.4*np.sin(4*np.pi*f0(m)*t)))*np.exp(-t*r)*np.minimum(1,t/.004)
    def tick(): t=tt(.05); return flt(rs.randn(len(t)),2000,7000)*np.exp(-t*110)
    def low(): t=tt(2.4); return np.sin(2*np.pi*(40*t+10*(1-np.exp(-t*8))))*np.exp(-t*2.1)
    def air(d): t=tt(d); return flt(rs.randn(len(t)),lo=1800)*np.sin(np.pi*t/d)**2*.05
    PR={'t':[(45,57,60,64),(45,57,60,65),(41,53,57,60),(40,52,56,59)],'d':[(45,57,60,63),(44,56,59,63),(41,53,56,60),(40,52,55,58)],'c':[(45,57,60,64),(41,53,57,60),(48,55,60,64),(43,55,59,62)],'p':[(45,57,60,64),(41,53,57,60),(38,50,57,62),(40,52,56,59)],'u':[(45,57,60,64),(41,53,57,60),(48,55,60,64),(43,55,59,62)]}
    K={'tension':'t','dread':'d','think':'c','calm':'c','warm':'p','upbeat':'u','epic':'u','comic':'c','silence':'s'}
    B=60/84; two=8*B; t=0.; k=0; prev=''; since=0
    while t<DUR-1:
        m=K.get([q for a,q in sec if a<=t+.6*two][-1] if any(a<=t+.6*two for a,_ in sec) else sec[0][1],'c')
        if m!=prev: since=0; add(low(),t,.20 if prev else .16) if m in'tdu' else None
        if m!='s':
            ch=PR[m][k%4]; d=min(two,DUR-t); full=since>=2     # a new feeling starts thin and fills up after twenty seconds
            x=pad(ch,d+1.6,1.12 if m=='u' else 1.); i=int(t*SR); j=min(i+len(x),N); MU[i:j]+=x[:j-i]*{'t':.10,'d':.12,'c':.10,'p':.11,'u':.08}[m]
            for b in range(8):
                q=t+b*B
                if m in'tu': add(once(('b',ch[0]),lambda:bass(ch[0])),q,.16); add(once(('b2',ch[0]),lambda:bass(ch[0],.2,14)),q+B/2,.085)
                if m=='t':
                    add(once('tk',tick),q+B/2,.040,.3)
                    if full: add(once('tk',tick),q+B*.75,.018,-.3); add(once('tk',tick),q+B*.25,.012,-.2)
                    if full and b in(0,3,6): add(felt(ch[3]+12+(0 if b else 1)),q,.030,.4)
                if m=='d':
                    if b%4==0: add(once('lo',low),q,.13)
                    if b in(2,5) and full: add(felt(ch[1]+12-(b==5)),q,.040,-.35 if b==2 else .35)
                if m=='c':
                    if b%2==0: add(felt(ch[1+(b//2)%3]+12),q,.060,(-.3,.3)[b//2%2])
                    if full: add(once(('s',ch[0]),lambda:bass(ch[0],.5,6)),q,.07) if b in(0,4) else None; add(once('tk',tick),q+B/2,.014,.4)
                if m=='p':
                    if b%2==0: add(felt(ch[1+(b//2)%3]+12),q,.085,(-.25,.25)[b//2%2])
                    if b in(3,7) and full: add(felt(ch[3]+12+(3 if k%2 else 0)),q,.050)
                if m=='u':
                    add(once('tk',tick),q+B/2,.055,.2); add(felt(ch[1+b%3]+12),q,.045,.3 if b%2 else -.3)
                    if full: add(felt(ch[1+(b+1)%3]+24),q+B/2,.018,-.4)
            if m in'td': a=air(d); add(a,t,.5,.3)
        prev=m; since+=1; t+=two; k+=1
    n=int(2.1*SR); ir=rs.randn(n,2)*np.exp(-np.arange(n)/SR*2.9)[:,None]; MU=MU+.018*np.stack([fftconvolve(MU[:,c],ir[:,c])[:N] for c in(0,1)],-1); MU=np.stack([flt(MU[:,c],lo=32) for c in(0,1)],-1)
    e=np.ones(N); w=int(.5*SR)
    for (a,m),(b,_) in zip(sec,sec[1:]+[(DUR,'')]):
        if m=='silence': e[int(a*SR):int(b*SR)]=.0
    e=np.convolve(e,np.ones(w)/w,'same'); MU*=e[:,None]; f=int(2.2*SR); MU[-f:]*=np.linspace(1,0,f)[:,None]; g=int(.3*SR); MU[:g]*=np.linspace(0,1,g)[:,None]
    return MU/(np.sqrt((MU[np.abs(MU).max(1)>1e-4]**2).mean())+1e-9)
