# Sound engine 2: voice + layered effects + music that follows the story (mood sections), ducked, looped, -14 LUFS.
# python3 mix.py <project> : reads cues.json, vo.wav, lines.json, words.json, storyboard.json (music: [{line, mood}]) -> <project>/mix.wav
import json,sys,re,subprocess,numpy as np
from pathlib import Path
from scipy import signal
from scipy.io import wavfile
P=Path(sys.argv[1]); S=P; SR=48000; rng=np.random.default_rng(5)
LN=json.load(open(S/'lines.json')); WD=json.load(open(S/'words.json')); DUR=LN['duration']; N=int(DUR*SR); cues=json.load(open(P/'cues.json'))['cues']
nm=lambda w:re.sub(r'[^a-z0-9]','',w.lower())
def tm(r):
    if not isinstance(r,list): return float(r)
    return (LN['lines'][r[0]]['start'] if r[1] is None else next(w['s'] for w in WD if w['line']==r[0] and nm(w['w']).startswith(nm(r[1]))))+r[2]
def flt(x,f,k='low',o=2): return signal.sosfilt(signal.butter(o,np.array(f)/(SR/2),k,output='sos'),x)
T=lambda d:np.arange(int(d*SR))/SR
noise=lambda d:rng.standard_normal(int(d*SR))
def ad(n,a,r): t=np.arange(n)/SR; return np.minimum(1,t/max(a,1e-4))*np.exp(-np.maximum(0,t-a)*r)
def osc(f,d,h=(1,)): 
    t=T(d); f=np.broadcast_to(f,t.shape); ph=2*np.pi*np.cumsum(f)/SR; return sum(a*np.sin((k+1)*ph) for k,a in enumerate(h))
def nz(x): return x/(np.abs(x).max()+1e-9)
def bell(f,d=1.2,r=5): return (osc(f,d)+.5*osc(f*2.76,d)*np.exp(-T(d)*9)+.25*osc(f*5.4,d)*np.exp(-T(d)*16))*ad(int(d*SR),.002,r)
def fx(k,d):
    if k=='whoosh': n=noise(.42); u=np.linspace(0,1,len(n)); return nz((flt(n,[180,900],'band')*(1-u)+flt(n,[700,4200],'band')*u)*np.sin(np.pi*u)**1.8)*.5
    if k=='boom': t=T(1.5); return np.tanh(1.8*(np.sin(2*np.pi*(38*t+26*(1-np.exp(-t*14))/14*4))*np.exp(-t*3.2)+.5*flt(noise(1.5),320)*np.exp(-t*4.5)*3))*.75
    if k=='hit': t=T(.7); return np.tanh(2*(np.sin(2*np.pi*(52*t+3*(1-np.exp(-t*30))))*np.exp(-t*7)+.5*flt(noise(.7),[300,3500],'band')*np.exp(-t*24)))*.6
    if k=='slam': t=T(.8); return np.tanh(2.4*(np.sin(2*np.pi*(60*t+4*(1-np.exp(-t*28))))*np.exp(-t*8)+flt(noise(.8),2600)*np.exp(-t*30)))*.8
    if k=='siren': t=T(d or 1.5); f=430+330*np.sin(2*np.pi*.72*t-1.2); x=osc(f,d or 1.5,(1,.55,.35,.2)); e=np.minimum(1,t/.05)*np.minimum(1,(t[-1]-t)/.35); return flt(np.tanh(x*1.2),[300,3600],'band')*e*.5
    if k=='clatter':
        x=np.zeros(int(.9*SR))
        for q,(s,f) in enumerate([(0,1900),(.07,2500),(.16,1500),(.22,3100),(.33,2200),(.47,2700),(.6,2000)]): b=bell(f,.2,26)*(.9**q); i=int(s*SR); x[i:i+len(b)]+=b[:len(x)-i]
        return nz(x)*.4
    if k=='buzz': t=T(.55); x=np.sign(np.sin(2*np.pi*233*t))+np.sign(np.sin(2*np.pi*236*t)); return flt(x,[250,2600],'band')*np.minimum(1,t/.01)*np.minimum(1,(t[-1]-t)/.05)*.22
    if k=='heartbeat': a=lambda f,g:osc(f+18*np.exp(-T(.22)*30),.22)*ad(int(.22*SR),.004,16)*g; x=np.zeros(int(.6*SR)); b=a(50,1); x[:len(b)]+=b; i=int(.2*SR); b=a(44,.8); x[i:i+len(b)]+=b; return np.tanh(x*2.2)*.8
    if k=='rocket': L=d or 2; t=T(L); n=flt(noise(L),900)*1.4+flt(noise(L),[900,4000],'band')*.4+flt(noise(L),90)*5; m=1+.35*flt(noise(L),18)*9; return nz(n*m*np.minimum(1,t/.25)*np.minimum(1,(L-t)/.7))*.62
    if k=='ping': return bell(1180,.8,6)*.4
    if k=='click': x=np.zeros(int(.3*SR)); b=flt(noise(.03),[900,5000],'band')*ad(int(.03*SR),.001,140); x[:len(b)]+=b; i=int(.09*SR); x[i:i+len(b)]+=b*.7; return nz(x)*.5
    if k in('tick','tock'): return nz(flt(noise(.09),[1600 if k=='tick' else 950,5200 if k=='tick' else 3000],'band')*ad(int(.09*SR),.0008,80)+.4*osc(1700 if k=='tick' else 1150,.09)*ad(int(.09*SR),.001,70))*.5
    if k=='ticks':
        L=d or 1.6; x=np.zeros(int((L+.2)*SR)); s=0; q=0
        while s<L: b=fx('tick' if q%2==0 else 'tock',0); i=int(s*SR); x[i:i+len(b)]+=b; q+=1; s+=.16 if s<L*.7 else .3
        return x
    if k=='powerdown': t=T(.9); return flt(osc(420*np.exp(-t*4.2)+40,.9,(1,.5,.3)),1800)*np.exp(-t*2.6)*.5
    if k=='sigh': n=noise(1.0); u=np.linspace(0,1,len(n)); return nz(flt(n,[420,2400],'band')*np.sin(np.pi*u**.6)**2)*.22
    if k=='shine': x=sum(np.pad(bell(f,1.1,4),(int(i*.06*SR),0))[:int(1.3*SR)] if False else np.pad(bell(f,1.0,4),(int(i*.06*SR),int((.4-i*.06)*SR)))[:int(1.35*SR)] for i,f in enumerate((1047,1319,1568,2093))); return nz(x)*.32
    if k=='sparkle': x=sum(np.pad(bell(f,.7,6),(int(i*.07*SR),int((.5-i*.07)*SR)))[:int(1.15*SR)] for i,f in enumerate((784,988,1175,1568,1976))); return nz(x)*.34
    if k=='shutter': a=flt(noise(.05),[700,6000],'band')*ad(int(.05*SR),.001,90); x=np.zeros(int(.22*SR)); x[:len(a)]+=a; i=int(.1*SR); x[i:i+len(a)]+=a*.8; return nz(x)*.6
    if k=='pop': t=T(.13); return osc(300+520*np.exp(-t*30),.13)*ad(len(t),.002,26)*.6
    if k=='riser': L=d or .45; t=T(L); u=t/L; return (flt(noise(L),[500,4500],'band')*.25+osc(180+520*u**2,L)*.2)*u**2
    if k=='glitch': t=T(.24); return np.sign(np.sin(2*np.pi*np.repeat(rng.uniform(120,1500,13),int(.24*SR)//13+1)[:len(t)]*t))*.16*(rng.random(13).repeat(int(.24*SR)//13+1)[:len(t)]>.3)
    if k=='hum': L=d or 2; t=T(L); return (osc(60,L,(1,.5,.3))+.15*flt(noise(L),600))*np.minimum(1,t/.02)*np.minimum(1,(L-t)/.3)*.12
    if k=='paper': n=noise(.35); return nz(flt(n,[1500,6000],'band')*np.abs(flt(noise(.35),30))*ad(len(n),.03,7))*.4
    if k=='ring': x=np.zeros(int(.7*SR)); t=T(.6); x[:len(t)]=(osc(1320,.6)+osc(1660,.6))*(np.sin(2*np.pi*21*t)>0)*np.minimum(1,(.6-t)/.08); return flt(x,[800,4000],'band')*.3
    print('unknown cue',k); return np.zeros(10)
def tone(f,d,a,r,h=(1,.4,.15)): return osc(f,d,h)*ad(int(d*SR),a,r)
def music(mood,L,lv):
    n=int(L*SR); x=np.zeros(n+SR*3); t=np.arange(len(x))/SR
    def put(b,s,g=1): 
        i=int(s*SR)
        if 0<=i<len(x): x[i:i+len(b)]+=b[:len(x)-i]*g
    def pad(fr,g): return sum(np.sin(2*np.pi*f*t+.6*np.sin(t*.7+f))+.4*np.sin(2*np.pi*f*2.003*t) for f in fr)*g/len(fr)
    if mood=='calm': x+=pad((110,164.8,220,277.2),.5); [put(tone(f,1.6,.005,3),i*.55,.35) for i,f in enumerate((440,554.4,659.3,554.4)*(int(L/2.2)+1)) if i*.55<L]
    if mood=='tension':
        x+=pad((73.4,110,116.5),.35); b=60/132/2
        for i in range(int(L/b)+1): put(np.tanh(2*tone(73.4 if i%8<6 else 77.8,.24,.003,13,(1,.7,.5,.3))),i*b,.5 if i%4 else .8)
        for i in range(int(L/(b*8))+1): put(np.tanh(3*tone(46,.6,.002,7)),i*b*8,.8); put(flt(noise(.12),[2500,7000],'band')*ad(int(.12*SR),.001,40),i*b*8+b*4,.35)
        for i in range(int(L/(b*8))+1): put(tone(587.3,1.4,.4,2),i*b*8,.10); put(tone(622.3,1.4,.4,2),i*b*8,.10)
    if mood=='think':
        for i in range(int(L/.42)+1): put(tone((146.8,174.6,146.8,207.7)[i%4],.5,.004,9),i*.42,.9); put(flt(noise(.05),[3000,8000],'band')*ad(int(.05*SR),.001,80),i*.42+.21,.25)
    if mood=='dread': x+=pad((55,58.3,82.4),.55)*(.6+.4*np.minimum(1,t/L)); x+=pad((440,466.2),.10)*np.minimum(1,t/max(L,1))**2; [put(np.tanh(3*tone(41,.8,.003,5)),i*1.2,.7) for i in range(int(L/1.2)+1)]
    if mood=='warm': x+=pad((130.8,196,261.6,329.6),.55); [put(bell(f,1.4,3.5),i*.36,.28) for i,f in enumerate((523.3,659.3,784,1046.5,784,659.3)*(int(L/2.1)+1)) if i*.36<L]
    if mood=='comic': [put(tone(f,.34,.003,13,(1,.6,.35)),i*.26,1.) for i,f in enumerate((130.8,196,123.5,196,116.5,185,110,164.8)*(int(L/2)+1)) if i*.26<L]; [put(flt(noise(.06),[2500,7000],'band')*ad(int(.06*SR),.001,60),i*.26+.13,.3) for i in range(int(L/.26)+1)]
    if mood=='epic':
        x+=pad((65.4,98,130.8,155.6),.5); b=60/96
        for i in range(int(L/b)+1): put(np.tanh(2.4*tone((65.4,65.4,51.9,58.3)[(i//8)%4],.5,.003,8,(1,.6,.4))),i*b,.8 if i%2==0 else .45); put(tone((261.6,311.1,392,311.1)[i%4],.7,.02,4),i*b,.22)
    if mood=='upbeat':
        b=60/118
        for i in range(int(L/b)+1): f=(130.8,130.8,174.6,196)[(i//4)%4]; put(np.tanh(2*tone(52,.25,.002,16)),i*b,.8); put(flt(noise(.05),[4000,9000],'band')*ad(int(.05*SR),.001,80),i*b+b/2,.3); put(tone(f,.3,.004,9,(1,.5,.3)),i*b+b/2,.6); put(bell(f*(4,5,6,5)[i%4]/1.0*(1 if i%4!=1 else 1.008),.5,7),i*b,.22)
    if mood=='silence': return x[:n]*0
    x=x[:n]; f=min(int(.06*SR),n//3); x[:f]*=np.linspace(0,1,f); x[-f:]*=np.linspace(1,0,f); return flt(x,6500)/ (np.sqrt((x**2).mean())+1e-9)*.055*lv
def verb(x,g=.18,L=.9): ir=rng.standard_normal((int(L*SR),2))*np.exp(-T(L)*6)[:,None]; ir/=np.sqrt((ir**2).sum(0)); w=np.stack([signal.fftconvolve(x[:,c],ir[:,c])[:len(x)] for c in(0,1)],1); return x+g*w
v=wavfile.read(S/'vo.wav')[1].astype(float)/32768; v=np.pad(v,(0,max(0,N-len(v))))[:N]; v*=.11/np.sqrt((v[np.abs(v)>.02]**2).mean())
env=signal.sosfiltfilt(signal.butter(1,5/(SR/2),output='sos'),np.abs(v)); duck=1-.45*np.clip(env/.05,0,1)
J=json.load(open(P/'storyboard.json')); PICK=J.get('track') or {}; TR=PICK.get('track','auto'); LV={'soft':.55,'loud':1.7}.get(PICK.get('level'),1.); MM=J.get('music') or [{'line':0,'mood':'think'}]; M=[]
def shelf(url,L):
    # a real track: fetched once, looped with a two-second overlap, brought to the same level as the studio's own music
    import hashlib; f=P/('track-'+hashlib.md5(url.encode()).hexdigest()[:10])
    if not f.exists(): subprocess.run(['curl','-fsSL','--retry','4','-o',str(f)+'.t',url],check=True); Path(str(f)+'.t').rename(f)
    r=subprocess.run(['ffmpeg','-v','error','-i',str(f),'-vn','-ac','1','-ar',str(SR),'-af','silenceremove=start_periods=1:start_threshold=-50dB','-f','f32le','-'],capture_output=True); a=np.frombuffer(r.stdout,np.float32).astype(float)
    if len(a)<SR*3: raise SystemExit('Error: The music file could not be read. Choose another track or upload an MP3.')
    n=int(L*SR); o=np.zeros(n+len(a)+SR*4); c=min(2*SR,len(a)//4); w=a.copy(); w[-c:]*=np.linspace(1,0,c)**.5; i=0
    while i<n: b=w.copy(); b[:c]*=(np.linspace(0,1,c)**.5 if i else 1); o[i:i+len(b)]+=b; i+=len(w)-c
    o=o[:n]; k=int(1.6*SR); o[-k:]*=np.linspace(1,0,k); return o/(np.sqrt((o**2).mean())+1e-9)*.052
for m in sorted(MM,key=lambda m:m.get('line',0)):
    k=min(max(0,int(m.get('line',0))),len(LN['lines'])-1)
    if not M or M[-1]['mood']!=m['mood']: M.append(dict(at=max(0,LN['lines'][k]['start']-.05) if M else 0.,mood=m['mood']))
st=[m['at'] for m in M]+[DUR]; mu=np.zeros(N); DOC=J.get('style')=='real' and J.get('format')=='16:9'; wide=None
if DOC and TR=='auto': import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from docscore import score; wide=score([(m['at'],m['mood']) for m in M],DUR,SR)*.036*LV
for m,a,b in zip(M,st,st[1:]):
    if TR=='auto' and not DOC: x=music(m['mood'],b-a,m.get('level',1)); i=int(a*SR); mu[i:i+len(x)]+=x[:N-i]
if TR not in('auto','none'): x=shelf(PICK['mine']['url'] if TR=='mine' else f'https://github.com/Musty325199/reelwright/releases/download/music-1/{TR}.mp3',DUR); mu[:min(N,len(x))]+=x[:N]
mu*=LV
E=np.zeros((N,2)); sil=[(a,b) for m,a,b in zip(M,st,st[1:]) if m['mood']=='silence']
for c in cues:
    x=flt(fx(c['type'],c.get('dur')),9000)*c.get('gain',1); i=int(max(0,c['t'])*SR); q=(rng.random()-.5)*.5
    if i<N: x=x[:N-i]; E[i:i+len(x),0]+=x*(1-max(0,q)); E[i:i+len(x),1]+=x*(1+min(0,q))
E=verb(E,.22); E*=.42; mu2=(np.stack([mu,np.roll(mu,int(.011*SR))],1) if wide is None else np.pad(wide,((0,max(0,N-len(wide))),(0,0)))[:N])*duck[:,None]
for a,b in ([] if wide is not None else sil): k=np.arange(N)/SR; mu2*=(1-((k>a)&(k<b)))[:,None]
y=np.stack([v,v],1)+mu2+E*(.55+.45*duck[:,None]); y=y/np.abs(y).max()*.9
def lufs(y): wavfile.write('/tmp/_m.wav',SR,(np.clip(y,-1,1)*32767).astype(np.int16)); r=subprocess.run(['ffmpeg','-nostats','-i','/tmp/_m.wav','-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr; return float(re.findall(r'I:\s+(-?[\d.]+) LUFS',r)[-1])
def lim(y,c=.86): 
    p=np.abs(y).max(1); g=np.minimum(1,c/np.maximum(signal.windows.boxcar(1)[0]*__import__('scipy.ndimage',fromlist=['x']).maximum_filter1d(p,480),1e-9)); return y*signal.fftconvolve(g,np.hanning(480)/np.hanning(480).sum(),'same')[:,None]
for _ in range(3): y=lim(y*10**((-14.0-lufs(y))/20))
wavfile.write(P/'mix.wav',SR,(np.clip(y,-1,1)*32767).astype(np.int16)); print(P.name,'mix',round(lufs(y),1),'LUFS peak',round(20*np.log10(np.abs(y).max()),1),'dB',len(cues),'cues')
