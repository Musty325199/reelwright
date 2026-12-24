import sys,os,re,html,json,time,hashlib,urllib.parse as U
from cat import S,get
meta=json.load(open('img/meta.json')) if os.path.exists('img/meta.json') else {}
L=[l.strip().split('|') for l in open(sys.argv[1]) if l.strip()]
for key,name in L:
    if key in meta and os.path.exists(meta[key]['file']) and (meta[key].get('v')==2 or key in('heliland','hdd','megalogo','fbi')): continue
    t=get('https://commons.wikimedia.org/wiki/File:'+U.quote(name))
    t=t.replace('&#95;','_')
    if not t: print('MISSING',key,name); continue
    lic=re.search(r'licensetpl_short[^>]*>([^<]+)',t); art=re.search(r'id="fileinfotpl_aut"[^>]*>.*?</td>\s*<td[^>]*>(.*?)</td>',t,re.S)
    a=html.unescape(re.sub(r'<[^>]+>','',art.group(1))).strip()[:80] if art else ''
    vid=name.lower().endswith(('webm','ogv'))
    orig=re.search(r'class="(?:fullImageLink|fullMedia)".*?href="([^"]+)"',t,re.S); 
    if vid:
        c=re.findall(r'src="([^"]+transcoded[^"]+\.(\d+)p\.[^"]*webm)"',t)
        c=[x for x in c if int(x[1])<=1080]; u=html.unescape(max(c,key=lambda x:int(x[1]))[0]) if c else html.unescape(re.search(r'href="(https?://upload[^"]+|//upload[^"]+)"',t).group(1))
    else:
        m=re.findall(r'href="((?:https?:)?//upload\.wikimedia\.org/wikipedia/commons/(?!thumb)[^"]+)"',t); u=html.unescape(m[0]).split('?')[0]; w=int((re.search(r'data-file-width="(\d+)"',t) or [0,'0'])[1].replace(',','')); base=u.split('/')[-1]
        if w>500 or base.endswith('.svg'):
            z=1920 if (w>1920 or base.endswith('.svg')) else (1280 if w>1280 else (960 if w>960 else 500)); u=u.replace('/commons/','/commons/thumb/')+f'/{z}px-{base}'+('.png' if base.endswith('.svg') else '')
    if u.startswith('//'): u='https:'+u
    for k in range(2):
        try: r=S.get(u,timeout=180)
        except Exception as e: print('ERR',str(e)[:60]); time.sleep(5); continue
        if r.status_code==200: break
        ra=r.headers.get('retry-after'); print('   429' if r.status_code==429 else r.status_code,key,ra); time.sleep(min(int(ra or 5),12))
    if r.status_code!=200: print('FAIL',key,r.status_code); continue
    ext=os.path.splitext(U.urlparse(r.url).path)[1].lower() or os.path.splitext(name)[1]
    fn=f'img/{key}{ext}'; open(fn,'wb').write(r.content)
    meta[key]=dict(file=fn,v=2,name=name,lic=lic.group(1) if lic else '?',art=a); json.dump(meta,open('img/meta.json','w'),indent=1)
    print(key,r.status_code,len(r.content)//1024,'KB',meta[key]['lic'],'|',a); time.sleep(1.2)
