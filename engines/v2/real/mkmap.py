import cv2,numpy as np,json
c=cv2.VideoCapture('img/marble.webm'); F=[]
while 1:
    o,f=c.read()
    if not o: break
    F.append(cv2.cvtColor(f,4))
F=np.array(F); W,H=3600,1800; lon=(np.arange(W)/W*360-180); lat=np.radians(90-np.arange(H)/H*180); out=np.zeros((H,W,3),np.uint8); n=len(F)
for x0 in range(0,W,10):
    lc=lon[x0+5]; k=int(round(((-lc)%360)*n/360))%n; cen=-(k*360/n); d=np.radians(((lon[x0:x0+10]-cen+180)%360)-180); mx=(239.5+233.5*np.cos(lat)[:,None]*np.sin(d)[None]).astype(np.float32); my=(240-233.5*np.sin(lat)[:,None]*np.ones((1,10))).astype(np.float32); out[:,x0:x0+10]=cv2.remap(F[k],mx,my,cv2.INTER_CUBIC)
land=np.zeros((H,W),np.uint8); P=[]
for r in json.load(open('../shared/land.json')):
    x=[r[0][0]]
    for a in r[1:]: d=a[0]-(x[-1]); x.append(a[0]-360*round(d/360))
    y=[a[1] for a in r]
    if min(y)<-80: continue
    for o in(-360,0,360): P.append(np.int32([((u+180+o)*160,(90-v)*160) for u,v in zip(x,y)]))
for q in P: cv2.fillPoly(land,[q],255,cv2.LINE_AA,4)
m=(land/255.)[...,None]; col=out.astype(np.float32); lum=col.mean(2,keepdims=True); landc=np.clip(col*1.55+28,0,255); wet=(col[...,2:3]>col[...,1:2]+18); landc=np.where(wet,np.array([96,104,66]),landc); landc=cv2.GaussianBlur(landc.astype(np.float32),(0,0),3)
yy=np.linspace(-1,1,H)[:,None,None]; dist=cv2.distanceTransform(255-land,cv2.DIST_L2,5)[...,None]; sea=np.array([14,40,84])*(1-.35*yy**2)+np.array([28,72,104])*np.exp(-dist/26)
s=cv2.Sobel(cv2.GaussianBlur(lum[...,0],(0,0),2),cv2.CV_32F,1,1)[...,None]; o=np.clip(landc*m+sea*(1-m)+s*2.2*m,0,255).astype(np.uint8); cv2.polylines(o,P,True,(170,205,220),2,cv2.LINE_AA,4); cv2.imwrite('img/flatmap.png',cv2.cvtColor(o,4)); cv2.imwrite('prev/x.jpg',cv2.resize(cv2.cvtColor(o,4),(1400,700)))
