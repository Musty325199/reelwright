import requests,time,sys,json
UA={'User-Agent':'WentDarkDocs/1.0 (https://www.youtube.com/@wentdarkhq; documentary image research) python-requests'}
S=requests.Session();S.headers.update(UA)
def api(**p):
    p.update(format='json',action='query')
    for k in range(6):
        r=S.get('https://commons.wikimedia.org/w/api.php',params=p,timeout=30)
        if r.status_code==200 and 'json' in r.headers.get('content-type',''):
            time.sleep(1.2); j=r.json()
            if 'error' in j: print('busy',file=sys.stderr); time.sleep(6); continue
            return j
        w=int(r.headers.get('retry-after',8)); print('wait',r.status_code,w,file=sys.stderr); time.sleep(min(w,45)+2)
    return {}
def cat(c,n=60):
    d=api(generator='categorymembers',gcmtitle='Category:'+c,gcmtype='file',gcmlimit=n,prop='imageinfo',iiprop='url|size|extmetadata',iiurlwidth=1920,iiextmetadatafilter='LicenseShortName|Artist')
    return fmt(d)
def fmt(d):
    out=[]
    for p in sorted(d.get('query',{}).get('pages',{}).values(),key=lambda x:x.get('index',0)):
        i=p['imageinfo'][0];m=i.get('extmetadata',{})
        out.append(dict(t=p['title'],w=i['width'],h=i['height'],dur=i.get('duration'),lic=m.get('LicenseShortName',{}).get('value'),url=i['url'],thumb=i.get('thumburl'),art=m.get('Artist',{}).get('value','')))
    return out
def search(q,n=8,kind='bitmap'):
    d=api(generator='search',gsrsearch=f'filetype:{kind} {q}',gsrnamespace=6,gsrlimit=n,prop='imageinfo',iiprop='url|size|extmetadata',iiurlwidth=1920,iiextmetadatafilter='LicenseShortName|Artist')
    out=[]
    for p in sorted(d.get('query',{}).get('pages',{}).values(),key=lambda x:x.get('index',0)):
        i=p['imageinfo'][0];m=i.get('extmetadata',{})
        out.append(dict(t=p['title'],w=i['width'],h=i['height'],dur=i.get('duration'),lic=m.get('LicenseShortName',{}).get('value'),url=i['url'],thumb=i.get('thumburl'),art=m.get('Artist',{}).get('value','')))
    return out
if __name__=='__main__':
    for q in sys.argv[2:]:
        print('##',q)
        for r in search(q,kind=sys.argv[1]): print('  ',r['t'][5:85],r['w'],r['h'],r['dur'],r['lic'])
