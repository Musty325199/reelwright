# Splits a photo into subject and filled-in background, for the depth effect. Cached.
import cv2,numpy as np,onnxruntime as ort,sys,os,glob
SES={}
def mask(rgb,model):
    if model not in SES: SES[model]=ort.InferenceSession(f'model/{model}.onnx',providers=['CPUExecutionProvider'])
    s=SES[model]; n=1024 if 'isnet' in model else 320; x=cv2.resize(rgb,(n,n),interpolation=cv2.INTER_AREA).astype(np.float32)/255
    x=(x-.5)/1. if 'isnet' in model else (x-np.array([.485,.456,.406],np.float32))/np.array([.229,.224,.225],np.float32)
    o=s.run(None,{s.get_inputs()[0].name:x.transpose(2,0,1)[None].astype(np.float32)})[0][0,0]; o=(o-o.min())/(o.max()-o.min()+1e-6); return cv2.resize(o,(rgb.shape[1],rgb.shape[0]),interpolation=cv2.INTER_CUBIC).clip(0,1)
for a in sys.argv[1:]:
    n,model=a.split(':'); a=cv2.cvtColor(cv2.imread(glob.glob(f'img/{n}.jp*')[0]),cv2.COLOR_BGR2RGB); m=mask(a,model); m=np.clip((m-.35)/.4,0,1); k=max(3,a.shape[1]//600); m8=cv2.GaussianBlur(cv2.erode((m*255).astype(np.uint8),np.ones((k,k))),(0,0),1.2)
    h,w=a.shape[:2]; s=480/max(h,w); sm=cv2.resize(a,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); mm=cv2.dilate((cv2.resize(m8,(sm.shape[1],sm.shape[0]))>20).astype(np.uint8)*255,np.ones((9,9))); f=cv2.inpaint(sm,mm,7,cv2.INPAINT_TELEA); f=cv2.GaussianBlur(f,(0,0),2.5); f=cv2.resize(f,(w,h),interpolation=cv2.INTER_CUBIC); M=cv2.GaussianBlur(cv2.dilate(m8,np.ones((k*5,k*5))),(0,0),k*2)[...,None].astype(np.float32)/255; bg=(a*(1-M)+f*M).astype(np.uint8)
    np.savez(f'cut_{n}.npz',fg=a,m=m8,bg=bg); v=(a*(m8[...,None]/255.)+np.array([255,0,255])*(1-m8[...,None]/255.)).astype(np.uint8); cv2.imwrite(f'prev/cut_{n}.jpg',cv2.cvtColor(np.hstack([cv2.resize(v,(int(w*400/h),400)),cv2.resize(bg,(int(w*400/h),400))]),4))
