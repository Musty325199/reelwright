# Multi-voice narration: cast.json -> vo.wav, words.json, lines.json, mouth.json (lip shapes at 30 fps per speaker)
import sys,json,re,os,hashlib,difflib,numpy as np
from scipy.io import wavfile
from scipy.signal import butter,sosfilt,resample_poly

# python voice.py <project>            does everything (when kokoro_onnx and sherpa_onnx share one Python, as in the workflow)
# python voice.py <project> tts|align  the two halves separately
# in: <project>/script.json {voices:{id:{voice,speed,fx}}, lines:[{who,text,say?,gap?}]}   models: $FILM_MODELS (kokoro/, parakeet/)
P=sys.argv[1]; MODE=sys.argv[2] if len(sys.argv)>2 else 'all'; MD=os.environ.get('FILM_MODELS',os.path.expanduser('~/film-models'))
C=json.load(open(P+'/script.json')); SR=24000; FS=48000; os.makedirs(P+'/vc',exist_ok=True)
K=None
def tts(q,v,sp):
    global K
    p=P+'/vc/'+hashlib.md5(f'{q}{v}{sp}'.encode()).hexdigest()+'.npy'
    if not os.path.exists(p):
        from kokoro_onnx import Kokoro
        K=K or Kokoro(MD+'/kokoro/kokoro-v1.0.onnx',MD+'/kokoro/voices-v1.0.bin')
        np.save(p,K.create(q,voice=v,speed=sp,lang='en-gb' if v[0]=='b' else 'en-us')[0])
    a=np.load(p); i=np.where(np.abs(a)>.006)[0]
    if not len(i): return np.zeros(2400)
    a=a[max(i[0]-200,0):i[-1]+700]; l=a[np.abs(a)>.02]; return a/np.sqrt(((l if len(l) else a)**2).mean()+1e-9)*.1
if MODE!='align':
    for l in C['lines']:
        v=C['voices'].get(l['who']) or C['voices']['N']; tts(l.get('say',l['text']),v['voice'],l.get('speed',v.get('speed',1.05)))
    if MODE=='tts': sys.exit()
import sherpa_onnx
D=MD+'/parakeet/'
R=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=D+'encoder.int8.onnx',decoder=D+'decoder.int8.onnx',joiner=D+'joiner.int8.onnx',tokens=D+'tokens.txt',num_threads=os.cpu_count() or 2,model_type='nemo_transducer')
n=lambda w:re.sub(r'[^a-z0-9]','',w.lower())
def heard(a):
    x=np.concatenate([np.zeros(1600),resample_poly(a,2,3),np.zeros(3200)]).astype(np.float32); st=R.create_stream(); st.accept_waveform(16000,x); R.decode_stream(st); r=st.result; o=[]
    for tk,ts in zip(r.tokens,r.timestamps):
        if tk[0] in ' ▁' or not o: o.append([tk.strip(' ▁'),max(ts-.1,0)])
        else: o[-1][0]+=tk
    return o,r.text
f=lambda o,fc,ty:butter(o,np.array(fc)/(FS/2),ty,output='sos')
def master(y):
    y=sosfilt(f(2,75,'high'),y); y=y-.28*sosfilt(f(2,[220,420],'band'),y)+.42*sosfilt(f(2,[2400,5200],'band'),y)+.30*sosfilt(f(2,8000,'high'),y)
    e=np.sqrt(np.convolve(y**2,np.ones(960)/960,'same')+1e-9); g=np.convolve(np.minimum(1,(.10/e)**.45),np.ones(1920)/1920,'same'); return y*g
def fx(y,k):
    t=np.arange(len(y))/FS
    if k=='computer':   # flat, metallic loudspeaker
        z=np.concatenate([y,np.zeros(FS//3)]); t=np.arange(len(z))/FS; z=.85*z+.28*z*np.sign(np.sin(2*np.pi*62*t)); z=sosfilt(f(2,[260,5200],'band'),z); z=np.tanh(z*4)/4*1.9
        for d,g in((.031,.22),(.067,.12)): q=int(d*FS); z[q:]+=z[:-q]*g
        return z
    if k=='room':
        z=np.concatenate([y,np.zeros(FS//4)])
        for d,g in((.023,.16),(.041,.11),(.077,.07)): q=int(d*FS); z[q:]+=z[:-q]*g
        return z
    return y
seg=[]; bad=0; t=.10; LN=[];W=[];MO={}
for i,l in enumerate(C['lines']):
    v=C['voices'].get(l['who']) or C['voices']['N']; sp=l.get('speed',v.get('speed',1.05)); st=t; ws=l['text'].split(); k=0
    for part in l.get('split',[l.get('say',l['text'])]):
        a=tts(part,v['voice'],sp); h,txt=heard(a)
        if l.get('cut'):
            j=[q for q,x in enumerate(h) if n(x[0])==l['cut']][0]; e=int(h[j][1]*SR); b=a[e-2400:e+600]; m=np.convolve(np.abs(b),np.ones(240),'same'); e=e-2400+int(m.argmin()); a=a[:e].copy(); a[-240:]*=np.linspace(1,0,240); h=h[:j]
        pw=[part] if 'split' in l else ws
        sm=difflib.SequenceMatcher(None,[n(w) for w in pw],[n(x[0]) for x in h],autojunk=False); T=[None]*len(pw)
        for p,q,z in sm.get_matching_blocks():
            for r in range(z): T[p+r]=h[q+r][1]
        T[0]=0. if T[0] is None else min(T[0],.05); dur=len(a)/SR; kn=[q for q,x in enumerate(T) if x is not None]+[len(pw)]; tt=T+[dur]
        for p,q in zip(kn,kn[1:]):
            L=[len(pw[r])+1 for r in range(p,q)]; c=0
            for r in range(p,q): tt[r]=tt[p]+(tt[q]-tt[p])*c/sum(L); c+=L[r-p]
        for r,w in enumerate(pw): W.append(dict(w=w,line=i,who=l['who'],s=round(t+tt[r],3),e=round(t+tt[r+1],3)))
        if sm.ratio()<.6: bad+=1; print('CHECK',round(sm.ratio(),2),part,'|',txt)
        y=master(resample_poly(a,2,1)); 
        # lip shape: loudness -> open, brightness -> wide (ee/s) or round (oo/oh)
        hop=FS//30
        for q in range(int(len(y)/hop)+1):
            s=y[q*hop:(q+1)*hop+400]
            if len(s)<500: continue
            r=np.sqrt((s**2).mean()); F=np.abs(np.fft.rfft(s*np.hanning(len(s)))); fr=np.fft.rfftfreq(len(s),1/FS); lo=F[(fr>250)&(fr<900)].sum(); mi=F[(fr>1300)&(fr<3200)].sum()
            MO.setdefault(int(round(t*30))+q,[l['who'],round(float(min(1,max(0,(r-.012)/.10))),2),round(float(mi/(lo+mi+1e-9)),2)])
        z=fx(y,v.get('fx')); p=int(t*FS); seg.append((p,z)); t+=dur+(l.get('splitgap',0) if part is not l.get('split',[0])[-1] else 0)
    LN.append(dict(i=i,who=l['who'],text=l['text'],start=round(st,3),end=round(t,3))); t+=l.get('gap',.12)
DUR=round(t*30)/30; out=np.zeros(max([int(DUR*FS)]+[p+len(z) for p,z in seg])+FS)
for p,z in seg: out[p:p+len(z)]+=z
y=out[:int(DUR*FS)]; y=y/np.abs(y).max()*.89
wavfile.write(P+'/vo.wav',FS,(y*32767).astype(np.int16)); json.dump(W,open(P+'/words.json','w')); json.dump(dict(duration=DUR,lines=LN),open(P+'/lines.json','w'),indent=1); json.dump(MO,open(P+'/mouth.json','w'))
print('duration',DUR,'unclear lines',bad); [print(l['start'],l['end'],l['who'],l['text']) for l in LN]
