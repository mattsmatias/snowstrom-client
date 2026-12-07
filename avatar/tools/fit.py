from PIL import Image; import numpy as np, json, sys
from scipy import ndimage
ROOT='/home/claude/game/avatar'
DIRS=['s','se','e','ne','n','nw','w','sw']
def base(d): return np.array(Image.open(f'{ROOT}/base/master/idle/{d}/idle_{d}_00.png'))
def piece(it,d): return np.array(Image.open(f'pc_{it}_{d}.png'))
def anchors(b):
    m=b[:,:,3]>0; ys,xs=np.where(m); y0,y1=ys.min(),ys.max(); H=y1-y0
    w=np.array([(np.ptp(np.where(m[y])[0])+1) if m[y].any() else 0 for y in range(y0,y1+1)])
    mx=int(np.argmax(w[:int(H*.4)])); nk=mx+int(np.argmin(w[mx:int(H*.5)]))
    hrow=np.where(m[y0+mx])[0]
    A=dict(top=y0,bot=y1,H=H,neck=y0+nk,headH=nk,headW=int(w[mx]),headCx=(hrow.min()+hrow.max())/2,headL=hrow.min(),headR=hrow.max())
    wm=m&(b[:,:,:3].min(2)>205); lab,n=ndimage.label(wm); best=None
    for i in range(1,n+1):
        yy,xx=np.where(lab==i)
        if len(yy)>3000 and yy.mean()>y0+H*.45 and (best is None or len(yy)>best[0]): best=(len(yy),yy.min(),yy.max(),xx.min(),xx.max())
    _,A['uwTop'],A['uwBot'],A['uwL'],A['uwR']=best
    band=[(np.where(m[y])[0].min(),np.where(m[y])[0].max()) for y in range(A['neck'],A['uwTop'])]
    A['spanL']=min(b_[0] for b_ in band); A['spanR']=max(b_[1] for b_ in band)
    fb=np.where(m[y1-int(H*.05):y1+1].any(0))[0]; A['feetL'],A['feetR']=fb.min(),fb.max()
    lw=np.where(m[A['uwBot']+int(H*.06)])[0]; A['legL'],A['legR']=lw.min(),lw.max()
    # hands: body pixels outside the shorts' x-range, in the hip band
    r0,r1=A['uwTop']-int(H*.08),A['uwBot']+int(H*.06)
    sub=m[r0:r1]; yy,xx=np.where(sub)
    L=xx<A['uwL']-4; R=xx>A['uwR']+4
    A['handL']=(xx[L].mean(),yy[L].mean()+r0) if L.sum()>200 else None
    A['handR']=(xx[R].mean(),yy[R].mean()+r0) if R.sum()>200 else None
    return A
def scaled(p,k):
    h,w=p.shape[:2]; return np.array(Image.fromarray(p).resize((max(1,round(w*k)),max(1,round(h*k))),Image.NEAREST))
def put(cv,p,x,y):
    h,w=p.shape[:2]; x,y=int(round(x)),int(round(y)); H,W=cv.shape[:2]
    sx,sy=max(0,-x),max(0,-y); ex,ey=min(w,W-x),min(h,H-y)
    if ex<=sx or ey<=sy: return
    pp=p[sy:ey,sx:ex]; sub=cv[y+sy:y+ey,x+sx:x+ex]; mm=pp[:,:,3]>0; sub[mm]=pp[mm]
# per item, per direction tweaks: (dx, dy, kmul) in master px / factor
TW=json.load(open('tweaks.json')) if len(sys.argv)<2 else {}
KM={'hat':1.0,'hair':0.95,'jacket':0.8,'pants':0.78,'shoes':0.85,'gloves':0.8}
def tw(it,d):
    t=TW.get(f'{it}_{d}',[0,0,1.0]); return t[0],t[1],t[2]*KM[it]
KCOMMON=None
def kc():
    global KCOMMON
    if KCOMMON is None:
        ks=[]
        for d in DIRS:
            A=anchors(base(d)); ks.append(A['headW']*1.06/piece('hat',d).shape[1])
        KCOMMON=float(np.median(ks))
    return KCOMMON
def jacket_hands(d):
    p=piece('jacket',d).astype(int); h,w=p.shape[:2]; rgb=p[:,:,:3]; lum=rgb@[.299,.587,.114]
    dk=(p[:,:,3]>0)&(lum>25)&(lum<95)&(np.abs(rgb[:,:,2]-rgb[:,:,0])<40); dk[:int(h*.85)]=False
    lab,n=ndimage.label(dk); sz=ndimage.sum(dk,lab,range(1,n+1))
    out=[]
    for i,s_ in enumerate(sz):
        if s_<=60: continue
        cy,cx=ndimage.center_of_mass(dk,lab,i+1)
        out.append(((cy,cx),lab==i+1,s_))
    if len(out)>2:      # e.g. the zipper pull between the hands in the front view: keep the two outermost blobs
        out.sort(key=lambda t:t[0][1]); out=[out[0],out[-1]]
    return [(c,m) for c,m,_ in out]
def place(it,d,A,k=None):
    k=k or kc(); p=piece(it,d); dx,dy,km=tw(it,d); q=scaled(p,k*km)
    if it=='hat': x=A['headCx']-q.shape[1]/2; y=A['top']+A['headH']*.56-q.shape[0]
    elif it=='hair': x=A['headCx']-q.shape[1]/2; y=A['top']-A['headH']*.08
    elif it=='jacket': x=(A['spanL']+A['spanR'])/2-q.shape[1]/2; y=A['neck']-A['headH']*.06
    elif it=='pants': x=(A['uwL']+A['uwR'])/2-q.shape[1]/2; y=A['uwTop']-A['H']*.015
    elif it=='shoes': x=(A['feetL']+A['feetR'])/2-q.shape[1]/2; y=A['bot']+A['H']*.006-q.shape[0]
    elif it=='gloves': return None
    return q,x+dx,y+dy
def glove_places(d,A,jx,jy,k=None):
    k=k or kc(); g=piece('gloves',d); lab,n=ndimage.label(g[:,:,3]>0); sz=ndimage.sum(g[:,:,3]>0,lab,range(1,n+1))
    mitts=[]
    for i in np.argsort(-sz)[:2]:
        ys,xs=np.where(lab==i+1); mp=np.zeros_like(g); mm=lab==i+1; mp[mm]=g[mm]
        mitts.append((xs.mean(), mp[ys.min():ys.max()+1, xs.min():xs.max()+1]))
    mitts.sort(key=lambda t:t[0])
    hands=jacket_hands(d); hands.sort(key=lambda t:t[0][1]); out=[]
    for j,((cy,cx),_) in enumerate(hands):
        if len(hands)==2: mt=mitts[j][1]
        else: mt=mitts[0][1] if cx< piece('jacket',d).shape[1]/2 else mitts[-1][1]
        q=scaled(mt,k*KM['gloves']); out.append((q, jx+cx*k*KM['jacket']-q.shape[1]/2, jy+cy*k*KM['jacket']-q.shape[0]*.5))
    return out
ORDER=['pants','shoes','jacket','gloves','hair','hat']
def compose(d,items=ORDER):
    b=base(d); A=anchors(b); cv=b.copy(); jx=jy=None
    for it in items:
        if it=='gloves':
            if jx is None: continue
            for q,x,y in glove_places(d,A,jx,jy): put(cv,q,x,y)
            continue
        q,x,y=place(it,d,A); put(cv,q,x,y)
        if it=='jacket': jx,jy=x,y
    return cv,A
if __name__=='__main__':
    tiles=[]
    for d in DIRS:
        cv,A=compose(d)
        ys,xs=np.where(cv[:,:,3]>0)
        crop=Image.fromarray(cv[0:1480,100:924]); bg=Image.new('RGBA',crop.size,(200,220,240,255)); bg.alpha_composite(crop)
        tiles.append(bg.resize((186,334),Image.LANCZOS))
    s=Image.new('RGB',(186*8,334),'white')
    for i,t in enumerate(tiles): s.paste(t,(i*186,0))
    s.save('fit.png')
