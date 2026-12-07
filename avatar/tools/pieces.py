from PIL import Image; import numpy as np, json
from scipy import ndimage
im=np.array(Image.open('clothes.png').convert('RGBA'))
a=im.copy(); op=a[:,:,3]>=128; a[~op]=0; a[op,3]=255; a[:, :265]=0
COLS=[350,522,693,846,983,1130,1290,1445]
ORDER=['s','se','e','ne','n','nw','w','sw']
ROWS={'hat':(0,190),'hair':(190,350),'jacket':(350,580),'gloves':(585,690),'pants':(700,870),'shoes':(890,1000)}
m=a[:,:,3]>0
out={}
for item,(y0,y1) in ROWS.items():
    mm=m.copy(); mm[:y0]=0; mm[y1:]=0
    lab,n=ndimage.label(mm); sz=ndimage.sum(mm,lab,range(1,n+1))
    groups={d:[] for d in ORDER}
    for i in range(1,n+1):
        if sz[i-1]<150: continue
        ys,xs=np.where(lab==i); cx=xs.mean()
        c=int(np.argmin([abs(cx-v) for v in COLS])); groups[ORDER[c]].append(i)
    for d,ids in groups.items():
        msk=np.isin(lab,ids); ys,xs=np.where(msk)
        p=np.zeros_like(a); p[msk]=a[msk]
        crop=p[ys.min():ys.max()+1, xs.min():xs.max()+1]
        Image.fromarray(crop).save(f'pc_{item}_{d}.png')
        out[f'{item}_{d}']=[int(xs.min()),int(ys.min()),int(xs.max()-xs.min()+1),int(ys.max()-ys.min()+1),len(ids)]
json.dump(out,open('pieces.json','w'),indent=0)
for k,v in out.items(): print(k,v)
