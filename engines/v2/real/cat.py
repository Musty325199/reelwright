import requests,re,sys,time,html,urllib.parse as U
S=requests.Session();S.headers['User-Agent']='WentDarkDocs/1.0 (https://www.youtube.com/@wentdarkhq; documentary image research) python-requests'
def get(u):
    for k in range(5):
        r=S.get(u,timeout=30)
        if r.status_code==200: time.sleep(1.5); return r.text
        if r.status_code==404: return ''
        print('  ',r.status_code,r.headers.get('retry-after'),file=sys.stderr); time.sleep(min(int(r.headers.get('retry-after',8)),40)+1)
    return ''
if __name__=='__main__':
    for c in sys.argv[1:]:
        t=get('https://commons.wikimedia.org/wiki/Category:'+U.quote(c.replace(' ','_')))
        f=list(dict.fromkeys(html.unescape(U.unquote(x)) for x in re.findall(r'href="/wiki/File:([^"]+)"',t)))
        sub=re.findall(r'href="/wiki/Category:([^"]+)"',t)
        print('##',c,len(f)); print('  '+'\n  '.join(f[:45]))
        print('   SUB:',[U.unquote(s) for s in dict.fromkeys(sub)][:14])
