from PIL import Image; import numpy as np, json
from scipy import ndimage
W,H,FX,FY=96,110,48,104
OUT=(0x1b,0x22,0x35)
KEYS=[(0xff,0xe0,0xc4),(0xf2,0xc2,0x9b),(0xd9,0x99,0x7a),(0xa8,0x67,0x4f)]
SKINP=[(255,206,172),(251,183,141),(240,162,116),(214,138,94)]
OTHER=[(120,62,44),(246,246,248),(226,226,234),(198,198,208),(228,82,82),(244,130,130),(40,118,210),(250,212,44),(176,204,240),(140,170,220)]
P=np.array(SKINP+OTHER,float)
def load(n): return Image.open(f'src/{n:02d}.png').convert('RGBA')
def bbox(a):
    ys,xs=np.where(a[:,:,3]>128); return ys.min(),ys.max(),xs.min(),xs.max()
def hipx(a,y0,y1):
    wm=(a[:,:,3]>128)&(a[:,:,:3].min(2)>205)
    lab,n=ndimage.label(wm); best=None
    for i in range(1,n+1):
        ys,xs=np.where(lab==i)
        if len(ys)<3000: continue
        cy=ys.mean()
        if cy<y0+(y1-y0)*0.45: continue      # underwear sits in the lower half
        if best is None or len(ys)>best[2]: best=(cy,xs.mean(),len(ys))
    return best[1] if best else None
def make(n,s,dy=0,hx=None):
    im=load(n); a=np.array(im)
    al=a[:,:,3]>128
    lab,nn=ndimage.label(al); sz=ndimage.sum(al,lab,range(1,nn+1))
    keep=np.isin(lab,1+np.where(sz>=400)[0]); a=a.copy(); a[~keep,3]=0
    y0,y1,x0,x1=bbox(a)
    hx=hx if hx is not None else hipx(a,y0,y1)
    if hx is None: hx=(x0+x1)/2
    sub=a[y0:y1+1,x0:x1+1]; m=sub[:,:,3]>128
    px=sub[:,:,:3].astype(float); lum=px@[.299,.587,.114]
    # classify every source pixel: 0 = transparent, 1 = outline, 2.. = palette
    cls=np.zeros(m.shape,np.int16)
    idx=np.argmin(((px[:,:,None,:]-P[None,None])**2).sum(3),2)
    cls[m]=idx[m]+2; cls[m&(lum<95)]=1
    nh,nw=max(1,round(sub.shape[0]*s)),max(1,round(sub.shape[1]*s))
    K=len(P)+2; frac=np.zeros((nh,nw,K))
    for k in range(K):
        frac[:,:,k]=np.array(Image.fromarray(((cls==k)*255).astype(np.uint8)).resize((nw,nh),Image.BOX))/255
    opaque=frac[:,:,0]<0.5
    f2=frac[:,:,1:].copy(); f2[:,:,0]*=2.6          # outline wins when it covers ~30 % of the cell
    win=np.argmax(f2,2)
    col=np.zeros((nh,nw,3)); col[win==0]=OUT
    for i in range(len(P)):
        c=KEYS[i] if i<4 else (OUT if i==4 else P[i]); col[win==i+1]=c
    # despeckle skin: a lone skin pixel whose 4 neighbours share another skin tone takes that tone
    sk=np.where((win>=1)&(win<=4),win,-1)
    for _ in range(2):
        p=np.pad(sk,1,constant_values=-1); nb=[p[:-2,1:-1],p[2:,1:-1],p[1:-1,:-2],p[1:-1,2:]]
        same=(nb[0]==nb[1])&(nb[1]==nb[2])&(nb[2]==nb[3])&(nb[0]>=1)&(sk>=1)&(sk!=nb[0])
        sk[same]=nb[0][same]
    for i in range(1,5): col[sk==i]=KEYS[i-1]
    out=np.zeros((nh,nw,4),np.uint8); out[...,:3]=col; out[...,3]=np.where(opaque,255,0)
    ys,xs=np.where(opaque); bot=ys.max()
    ox=round(FX-(hx-x0)*s); oy=(FY-1)-bot+dy
    l,r=xs.min()+ox,xs.max()+ox
    if l<1: ox+=1-l
    if r>W-2: ox-=r-(W-2)
    cv=np.zeros((H,W,4),np.uint8)
    for y,x in zip(ys,xs):
        Y,X=y+oy,x+ox
        if 0<=Y<H and 0<=X<W: cv[Y,X]=out[y,x]
    return cv
def height(cv): ys=np.where(cv[:,:,3]>0)[0]; return ys.max()-ys.min()+1
def fit81(n):
    a=np.array(load(n)); y0,y1,_,_=bbox(a); s=81/(y1-y0+1)
    for _ in range(10):
        h=height(make(n,s))
        if h==81: break
        s*=81/h if abs(h-81)>1 else 1+0.006*(81-h)
    return s
IDLE={'S':2,'SE':1,'E':4,'NE':5,'N':6,'NW':7,'W':9,'SW':3}
cells=[];key={}
def add(tag,cv):
    if tag not in key: key[tag]=len(cells); cells.append(cv)
    return key[tag]
sc={}
for d,n in IDLE.items(): sc[n]=fit81(n); add(f'n{n}',make(n,sc[n]))
S=float(np.mean(list(sc.values())))
print('scale',S,{k:round(v,5) for k,v in sc.items()})
for n in [x for x in range(11,30) if x!=28]:
    if n in (26,):
        add(f'n{n}',make(n,S,dy=-6))
    else: add(f'n{n}',make(n,S))
add('n27hop',make(27,S,dy=-3))
# old sheet cells (pickup, hold, shoot, fall, getup)
old=json.load(open('/home/claude/game/avatar/base/base.json')); oat=np.array(Image.open('/home/claude/game/avatar/base/base.png'))
def oldcell(k):
    i=old['frames'][k]; c=old['cols']; r,cc=divmod(i,c); return oat[r*110:(r+1)*110,cc*96:(cc+1)*96].copy()
F={}
DIRS=['N','NE','E','SE','S','SW','W','NW']
ANIMS={'idle':{'frames':1,'fps':2,'loop':True},'walk':{'frames':5,'fps':8,'loop':True},'run':{'frames':8,'fps':12,'loop':True},
 'pickup':{'frames':4,'fps':9,'loop':False},'hold':{'frames':2,'fps':2,'loop':True},'aim':{'frames':1,'fps':2,'loop':True},
 'throw':{'frames':2,'fps':5,'loop':False},'shoot':{'frames':8,'fps':10,'loop':False},'hit':{'frames':1,'fps':2,'loop':False},
 'fall':{'frames':4,'fps':8,'loop':False},'getup':{'frames':3,'fps':5,'loop':False},'drink':{'frames':1,'fps':2,'loop':True},
 'victory':{'frames':2,'fps':4,'loop':True}}
for d in DIRS:
    side_e = d in ('E','SE','NE','N','S')   # east-facing action art; west side mirrored by the engine
    F[f'idle_{d}_0']=key[f'n{IDLE[d]}']
    if d in ('E','SE','NE'):
        for f,n in enumerate([11,12,13,14,15]): F[f'walk_{d}_{f}']=key[f'n{n}']
        for f,n in enumerate(range(16,24)): F[f'run_{d}_{f}']=key[f'n{n}']
    elif d in ('N','S'):
        for f in range(5): F[f'walk_{d}_{f}']=key[f'n{IDLE[d]}']
        for f in range(8): F[f'run_{d}_{f}']=key[f'n{IDLE[d]}']
    if d in ('N','NE','E','SE','S'):
        F[f'aim_{d}_0']=key['n24']; F[f'throw_{d}_0']=key['n24']; F[f'throw_{d}_1']=key['n25']
        F[f'hit_{d}_0']=key['n26']; F[f'drink_{d}_0']=key['n29']
        F[f'victory_{d}_0']=key['n27']; F[f'victory_{d}_1']=key['n27hop']
        for an,cnt in (('pickup',4),('hold',2),('shoot',8),('fall',4),('getup',3)):
            for f in range(cnt): F[f'{an}_{d}_{f}']=add(f'old_{an}_{f}',oldcell(f'{an}_E_{f}'))
baked=['pickup_2','pickup_3','hold_0','hold_1','aim_0','throw_0','throw_1','hit_0','drink_0']+[f'shoot_{i}' for i in range(8)]
notes={'idle':'own drawing in all 8 directions','walk':'side walk (5 frames) for E/SE/NE, west mirrored; N and S use the standing frame',
 'run':'side run (8 frames) for E/SE/NE, west mirrored; N and S use the standing frame','aim':'wind-up drawing (snowball in hand)',
 'throw':'wind-up → release (ball and trail drawn in)','hit':'hit by a snowball (drawn)','drink':'cocoa mug drawing (1 frame)',
 'victory':'front cheer (1 drawing + 3 px hop)','pickup':'first sheet, side view','hold':'first sheet, side view','shoot':'first sheet, side view (basketball)',
 'fall':'first sheet, side view','getup':'first sheet, side view'}
cols=8; n=len(cells); rows=(n+cols-1)//cols
at=np.zeros((rows*H,cols*W,4),np.uint8)
for i,c in enumerate(cells): r,cc=divmod(i,cols); at[r*H:(r+1)*H,cc*W:(cc+1)*W]=c
Image.fromarray(at).save('/home/claude/game/avatar/base/base.png',optimize=True)
json.dump({'cell':[W,H],'cols':cols,'anims':ANIMS,'frames':F,'bakedObject':baked,'notes':notes,
  'unused':{'08':'same pose as 01 (SE)','10':'same pose as 03 (SW)','28':'side-standing pose (E) – not mapped yet'},
  'source':'user drawings (29 images) + first sheet for pickup/hold/shoot/fall/getup; built by build2.py'},
  open('/home/claude/game/avatar/base/base.json','w'),separators=(',',':'))
pv=Image.new('RGBA',(at.shape[1],at.shape[0]),(200,220,240,255)); pv.alpha_composite(Image.fromarray(at))
pv.resize((pv.width*2,pv.height*2),Image.NEAREST).save('preview.png')
print(n,'cells', len(np.unique(at[at[:,:,3]>0][:,:3],axis=0)),'colours', [height(cells[key[f'n{IDLE[d]}']]) for d in IDLE])
