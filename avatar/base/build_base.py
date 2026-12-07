from PIL import Image; import numpy as np, json
from scipy import ndimage
W,H,FX,FY=96,110,48,104
S=Image.open('sheet.png').convert('RGBA'); A=np.array(S)
B=json.load(open('boxes.json'))
STAND={0:None,1:183,2:174,3:165,4:169,5:168,6:188}
G=1.0411311053984575
TUNE={(0,3):0.996}
def frame(ri,fi):
    y0,y1,x0,x1=B[ri][fi]; m=3
    crop=S.crop((x0-m,y0-m,x1+m,y1+m)); arr=A[y0-m:y1+m,x0-m:x1+m]
    sh=STAND[ri] or (y1-y0)
    s=81/sh*G*TUNE.get((ri,fi),1.0)
    # underwear: white components (all channels >215), skip small (eye whites)
    wm=(arr[:,:,3]>128)&(arr[:,:,:3].min(2)>215)
    lab,n=ndimage.label(wm); comps=[]
    for i in range(1,n+1):
        ys,xs=np.where(lab==i)
        if len(ys)<250: continue
        comps.append((ys.mean(),xs.mean(),len(ys)))
    pick_high=(ri==2 and fi in (2,3))
    c=(min if pick_high else max)(comps,key=lambda t:t[0]) if comps else (0,(x1-x0)/2+m,0)
    # snowball in hand at chest: for rows 3 hold frames the lowest white comp is the underwear; ok
    hipx=c[1]
    nw,nh=max(1,round(crop.width*s)),max(1,round(crop.height*s))
    sm=crop.resize((nw,nh),Image.LANCZOS)
    a=np.array(sm); a[:,:,3]=np.where(a[:,:,3]>=128,255,0)
    ys,xs=np.where(a[:,:,3]>0); bot=ys.max()
    ox=round(FX-hipx*s); oy=(FY-1)-bot
    l,r=xs.min()+ox, xs.max()+ox
    if l<1: ox+=1-l
    if r>W-2: ox-=r-(W-2)
    return a,ox,oy
frames=[];index={}
def add(name,ri,fi):
    key=(ri,fi)
    if key not in index:
        a,ox,oy=frame(ri,fi); cv=np.zeros((H,W,4),np.uint8)
        h,w=a.shape[:2]
        ys,xs=np.where(a[:,:,3]>0)
        for y,x in zip(ys,xs):
            Y,X=y+oy,x+ox
            if 0<=Y<H and 0<=X<W: cv[Y,X]=a[y,x]
        index[key]=len(frames); frames.append(cv)
    return index[key]
T={}; OBJ=[]; NOTE={}
DIRS=['N','NE','E','SE','S']; R0={'S':0,'SE':1,'E':2,'NE':3,'N':4}
side=lambda ri,fl: fl
seq={'pickup':(2,[0,1,2,3]),'hold':(2,[4,5]),'aim':(3,[2,3]),'throw':(3,[4,5,6,7]),'shoot':(4,list(range(8))),
     'fall':(5,[1,2,3,4]),'getup':(5,[5,6,7]),'victory':(6,[1,2,3,4])}
for d in DIRS:
    for f in range(4): T[f'idle_{d}_{f}']=add('',0,R0[d])
    for f in range(8):
        T[f'walk_{d}_{f}']=add('',1,f) if d in ('E','SE','NE') else add('',0,R0[d])
    for an,(ri,fl) in seq.items():
        for f,fi in enumerate(fl): T[f'{an}_{d}_{f}']=add('',ri,fi)
    for f in range(6): T[f'drink_{d}_{f}']=add('',0,R0[d])
OBJ=['pickup_2','pickup_3','hold_0','hold_1','aim_0','aim_1','throw_0','throw_1','throw_2','throw_3']+[f'shoot_{i}' for i in range(8)]
NOTE={'idle':'one drawn frame per direction (no breathing frames)','walk':'side-view walk (8 frames) for E/SE/NE; N and S: standing frame – no front/back walk drawn',
 'pickup':'side view (E) for all directions, mirrored west','hold':'side view','aim':'side view','throw':'side view, ball drawn in the art',
 'shoot':'side view, basketball drawn in the art','fall':'side view','getup':'side view','victory':'side view / front cheer','drink':'no cocoa frames drawn – standing frame'}
# ---- colour quantisation (shared palette over all frames) ----
allpx=np.concatenate([f[f[:,:,3]>0][:,:3] for f in frames]).astype(float)
rng=np.random.default_rng(1); k=16
C=allpx[rng.choice(len(allpx),k,replace=False)]
for it in range(25):
    lab=np.argmin(((allpx[:,None,:]-C[None])**2).sum(2),1)
    for i in range(k):
        if (lab==i).any(): C[i]=allpx[lab==i].mean(0)
cnt=np.bincount(lab,minlength=k)
for i in np.argsort(-cnt): print(i,C[i].round(),cnt[i])
np.save('pal.npy',C)
json.dump({'T':T,'OBJ':OBJ,'NOTE':NOTE},open('table.json','w'))
np.save('frames.npy',np.array(frames))
print(len(frames))
