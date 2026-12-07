# Phase 1 audit of every supplied sprite (29 single drawings) – writes audit.json
from PIL import Image; import numpy as np, json, hashlib
from scipy import ndimage
from collections import Counter
R=[]
def runs(a):
    c=Counter()
    for y in range(0,a.shape[0],5):
        r=a[y,:,:3].astype(int); d=np.abs(np.diff(r,axis=0)).sum(1)>40
        L=np.diff(np.where(d)[0]); c.update(L[(L>8)&(L<40)].tolist())
    return c.most_common(1)[0][0] if c else None
hashes={}
for n in range(1,30):
    im=Image.open(f'src/{n:02d}.png'); a=np.array(im.convert('RGBA'))
    al=a[:,:,3]; semi=int(((al>0)&(al<255)).sum()); op=al>=128
    lab,k=ndimage.label(op); sz=ndimage.sum(op,lab,range(1,k+1))
    big=int(np.argmax(sz))+1; body=lab==big
    det=[(int(s)) for i,s in enumerate(sz) if i+1!=big and s>=400]
    tiny=int(sum(s for s in sz if s<400))
    ys,xs=np.where(body)
    rgb=a[:,:,:3][~op & (al>0)]
    bgdark=int(((al>0)&(al<128)&(a[:,:,:3].max(2)<60)).sum())
    bgred=int(((al>0)&(al<128)&(a[:,:,0]>150)&(a[:,:,1]<90)).sum())
    bglight=int(((al>0)&(al<128)&(a[:,:,:3].min(2)>200)).sum())
    h=hashlib.md5((a[:,:,3]>=128).tobytes()).hexdigest()[:10]
    # near-duplicate by silhouette IoU with earlier ones
    R.append({'file':f'{n:02d}.png','size':im.size,'mode':im.mode,'semiAlpha':semi,'bodyBBox':[int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())],
      'bodyH':int(ys.max()-ys.min()+1),'bodyW':int(xs.max()-xs.min()+1),'detachedParts':det,'strayPixels':tiny,'pixelSize':runs(a),
      'bgResidueDark':bgdark,'bgResidueRed':bgred,'bgResidueLight':bglight,'mask':h})
    hashes[n]=body[::8,::8]
dup=[]
for i in range(1,30):
    for j in range(i+1,30):
        A,B=hashes[i],hashes[j]; iou=(A&B).sum()/max(1,(A|B).sum())
        if iou>0.9: dup.append([i,j,round(float(iou),3)])
json.dump({'sprites':R,'nearDuplicates':dup},open('audit.json','w'),indent=1)
for r in R: print(r['file'],r['bodyH'],r['bodyW'],'px',r['pixelSize'],'semi',r['semiAlpha'],'det',r['detachedParts'],'stray',r['strayPixels'],'bg',r['bgResidueDark'],r['bgResidueRed'],r['bgResidueLight'])
print('dups',dup)
