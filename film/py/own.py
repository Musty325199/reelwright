# His own voice. own.py hear <audio> <out.txt>   writes what was said (a recording that comes before any script)
#               own.py fit <project>           reads own.bin + script.json, finds every script word in the recording -> vo.wav, words.json, lines.json, mouth.json
import sys,json,re,os,subprocess,difflib,numpy as np
from scipy.io import wavfile
MD=os.environ.get('FILM_MODELS',os.path.expanduser('~/film-models')); FS=48000
n=lambda w:re.sub(r'[^a-z0-9]','',w.lower())
def stop(m): print('Error: '+m); sys.exit(3)
def load(p,rate,af='anull'):
    r=subprocess.run(['ffmpeg','-v','error','-i',p,'-vn','-ac','1','-ar',str(rate),'-af',af,'-f','s16le','-'],capture_output=True)
    a=np.frombuffer(r.stdout,np.int16).astype(np.float32)/32768
    if len(a)<rate: stop('That file has no usable sound in it. Upload an MP3, M4A or WAV recording.')
    if len(a)>rate*60*14: stop('The recording is longer than 14 minutes.')
    return a
def hear(x):
    """Every word with its start and end, in seconds. Long recordings are cut at pauses, never inside a word."""
    import sherpa_onnx
    D=MD+'/parakeet/'; R=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=D+'encoder.int8.onnx',decoder=D+'decoder.int8.onnx',joiner=D+'joiner.int8.onnx',tokens=D+'tokens.txt',num_threads=os.cpu_count() or 2,model_type='nemo_transducer')
    h=160; e=np.sqrt(np.convolve(np.add.reduceat(x**2,np.arange(0,len(x),h))/h,np.ones(20)/20,'same')); cut=[0]; N=len(e)
    while N-cut[-1]>2400: a=cut[-1]+1200; b=min(cut[-1]+2400,N-1); cut.append(a+int(e[a:b].argmin()))
    cut.append(N); O=[]
    for a,b in zip(cut,cut[1:]):
        y=np.concatenate([np.zeros(1600),x[a*h:b*h],np.zeros(4800)]).astype(np.float32); s=R.create_stream(); s.accept_waveform(16000,y); R.decode_stream(s); W=[]
        for tk,ts in zip(s.result.tokens,s.result.timestamps):
            if tk[0] in ' ▁' or not W: W.append([tk.strip(' ▁'),max(0,ts-.1)+a*h/16000])
            else: W[-1][0]+=tk
        O+=[w for w in W if w[0]]
    return O,e
ONES='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(); TENS='x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
def say(k):
    if k<20: return [ONES[k]]
    if k<100: return [TENS[k//10]]+([ONES[k%10]] if k%10 else [])
    if k<1000: return [ONES[k//100],'hundred']+(say(k%100) if k%100 else [])
    for d,w in((10**9,'billion'),(10**6,'million'),(1000,'thousand')):
        if k>=d: return say(k//d)+[w]+(say(k%d) if k%d else [])
def spell(w):
    """'$4,500' and 'forty-five hundred' must be able to meet, so numbers become words on both sides."""
    t=w.lower().replace(',',''); m=re.fullmatch(r'[^a-z0-9]*(\$?)(\d{1,12})(%|s|st|nd|rd|th)?[^a-z0-9]*',t)
    if m: return say(int(m[2]))+(['dollars'] if m[1] else [])+(['percent'] if m[3]=='%' else [])
    return [q for q in(n(p) for p in re.split(r'[-–—/]',t)) if q]
def short(t):
    # one line is one picture: a long sentence is split at its commas, and a very long one at a joining word
    O=[]
    for s in re.findall(r'(?:[^.!?]|(?<=\d)\.(?=\d))+[.!?]*["\']?',t):
        c=''
        for p in re.findall(r'(?:[^,;]|(?<=\d),(?=\d))+[,;]?',s):
            if len(c.split())>=5 and len((c+p).split())>13: O.append(c.strip()); c=''
            c+=p
        w=c.split()
        while len(w)>20: k=next((i for i in range(9,17) if w[i].lower() in('and','but','because','so','when','while','which','that','until')),14); O.append(' '.join(w[:k])); w=w[k:]
        O.append(' '.join(w))
    return O
if sys.argv[1]=='hear':
    H,_=hear(load(sys.argv[2],16000,'highpass=f=70')); t=' '.join(w for w,_ in H)
    if len(H)<8: stop('No clear speech was heard in that recording.')
    open(sys.argv[3],'w').write('\n'.join('NARRATOR: '+s for s in short(t) if s.strip()).replace(':  ',': ')); print(len(H),'words heard'); sys.exit()
P=sys.argv[2]; C=json.load(open(P+'/script.json')); src=P+'/own.bin'; x=load(src,16000,'highpass=f=70'); H,e=hear(x)
S=[(i,w,q) for i,l in enumerate(C['lines']) for w in l['text'].split() for q in [spell(w)]]; A=[(k,p) for k,(_,_,q) in enumerate(S) for p in q]; B=[(k,p) for k,(w,_) in enumerate(H) for p in spell(w)]
sm=difflib.SequenceMatcher(None,[p for _,p in A],[p for _,p in B],autojunk=False); T={}; hit=0
for a,b,z in sm.get_matching_blocks():
    for r in range(z): T.setdefault(A[a+r][0],B[b+r][0]); hit+=1
# near misses between two sure words ("grey"/"gray", a name spelled another way)
ks=sorted(T)
for k0,k1 in zip([-1]+ks,ks+[len(S)]):
    h0=T.get(k0,-1); h1=T.get(k1,len(H))
    if k1-k0>1 and k1-k0==h1-h0:
        for r in range(1,k1-k0): T[k0+r]=h0+r
ok=len(T)/max(1,len(S))
if ok<.55:
    i=next((S[k][0] for k in range(len(S)) if all(k+r not in T for r in range(min(5,len(S)-k)))),0); stop(f"Your recording does not match the script (only {round(ok*100)}% of the words were found, first problem at line {i+1}). Record it again reading the script, or change the script to what you said.")
# sound: clean, even, and pauses longer than 0.8 s shortened. The cut map keeps every word time exact.
y=load(src,FS,'highpass=f=75,afftdn=nr=10:nf=-32,acompressor=threshold=-21dB:ratio=2.6:attack=8:release=140,equalizer=f=300:t=q:w=1:g=-2,equalizer=f=3600:t=q:w=1.1:g=2.5')
hop=.01; m=np.convolve(e,np.ones(9)/9,'same'); q=m<max(np.percentile(m,90)*.12,np.percentile(m,8)*1.8); first=H[min(T.values())][1]; last=H[max(T.values())][1]; runs=[]; a=None
for k in range(len(q)+1):
    if k<len(q) and q[k]: a=k if a is None else a
    elif a is not None: runs.append((a*hop,k*hop)); a=None
keep=[]; st=max(0,first-.12); fin=next((u for u,w in runs if w>last+.35 and w-u>.35),len(x)/16000)
for u,w in runs:
    if w-u>.8 and u>first and w<=last+.05: keep.append((st,u+.2)); st=w-.25
keep.append((st,min(fin+.25,len(x)/16000)))
def at(t):
    o=0.
    for a,b in keep:
        if t<=b: return o+max(0,t-a)
        o+=b-a
    return o
out=[]
for a,b in keep:
    s=y[int(a*FS):int(b*FS)].copy(); f=min(240,len(s)//2); s[:f]*=np.linspace(0,1,f); s[-f:]*=np.linspace(1,0,f); out.append(s)
out=np.concatenate(out); real=len(out)/FS; ST=[at(H[T[k]][1]) if k in T else None for k in range(len(S))]
ST[0]=ST[0] if ST[0] is not None else 0.; kn=[k for k,v in enumerate(ST) if v is not None]+[len(S)]; E=ST+[real]
for a,b in zip(kn,kn[1:]):
    L=[len(S[r][1])+1 for r in range(a,b)]; c=0
    for r in range(a,b): E[r]=E[a]+(max(E[a]+.04*(b-a),E[b])-E[a])*c/sum(L); c+=L[r-a]
for k in range(1,len(E)): E[k]=max(E[k],E[k-1]+.03)
W=[]
for k,(i,w,_) in enumerate(S):
    end=E[k+1]
    if k+1<len(S) and end-E[k]>.55:    # a pause after this word: the word ends when the sound does
        z=np.abs(out[int((E[k]+.12)*FS):int(end*FS)]); z=np.sqrt(np.convolve(z**2,np.ones(960)/960,'same')); j=np.where(z>np.percentile(np.abs(out),92)*.16)[0]; end=min(end,E[k]+.12+(j[-1]/FS if len(j) else 0)+.06)
    W.append(dict(w=w,line=i,who=C['lines'][i]['who'],s=round(E[k],3),e=round(end,3)))
LN=[]; 
for i,l in enumerate(C['lines']):
    q=[w for w in W if w['line']==i]; LN.append(dict(i=i,who=l['who'],text=l['text'],start=q[0]['s'] if q else LN[-1]['end'],end=q[-1]['e'] if q else LN[-1]['end']))
DUR=round((real+.15)*30)/30; v=np.zeros(int(DUR*FS)+FS//2); v[:len(out)]=out; v=v[:int(DUR*FS)]; MO={}; g=np.sqrt((v[np.abs(v)>.02]**2).mean()) if (np.abs(v)>.02).any() else .1; h=FS//30
for l in LN:
    for f in range(int(l['start']*30),int(l['end']*30)+1):
        s=v[f*h:(f+1)*h+400]/g*.1
        if len(s)<500: continue
        r=np.sqrt((s**2).mean()); F=np.abs(np.fft.rfft(s*np.hanning(len(s)))); fr=np.fft.rfftfreq(len(s),1/FS); lo=F[(fr>250)&(fr<900)].sum(); mi=F[(fr>1300)&(fr<3200)].sum(); MO[f]=[l['who'],round(float(min(1,max(0,(r-.012)/.10))),2),round(float(mi/(lo+mi+1e-9)),2)]
wavfile.write(P+'/vo.wav',FS,(v/np.abs(v).max()*.89*32767).astype(np.int16)); json.dump(W,open(P+'/words.json','w')); json.dump(dict(duration=DUR,lines=LN),open(P+'/lines.json','w'),indent=1); json.dump(MO,open(P+'/mouth.json','w'))
print(f'own voice: {round(ok*100)}% of the words found, {len(keep)-1} long pauses shortened, {DUR}s')
