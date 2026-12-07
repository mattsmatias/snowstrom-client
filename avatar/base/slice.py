from PIL import Image; import numpy as np, json
from scipy import ndimage
S=Image.open('sheet.png').convert('RGBA')
a=np.array(S); m=a[:,:,3]>40
lab,n=ndimage.label(ndimage.binary_dilation(m,iterations=3))
bs=[(s[0].start,s[0].stop,s[1].start,s[1].stop) for s in ndimage.find_objects(lab)]
bs=[b for b in bs if (b[1]-b[0])*(b[3]-b[2])>200 and (b[1]-b[0])<400]  # drop portrait
rows=[[] for _ in range(7)]
cent=[110,310,500,672,852,1022,1200]
for b in bs:
    cy=(b[0]+b[1])/2; r=0 if cy<216 else 1 if cy<404 else 2 if cy<588 else 3 if cy<760 else 4 if cy<940 else 5 if cy<1100 else 6; rows[r].append(list(b))
for r in rows: r.sort(key=lambda b:b[2])
# merge small extras (balls, sparks) into the nearest main sprite in the row
out=[]
for ri,r in enumerate(rows):
    main=[b for b in r if b[1]-b[0]>100]; ex=[b for b in r if b[1]-b[0]<=100]
    if ri==5: main=r; ex=[]   # fall row: lying sprites are short
    for e in ex:
        cx=(e[2]+e[3])/2
        t=min(main,key=lambda b:abs((b[2]+b[3])/2-cx))
        t[0]=min(t[0],e[0]);t[1]=max(t[1],e[1]);t[2]=min(t[2],e[2]);t[3]=max(t[3],e[3])
    out.append(main)
for i,r in enumerate(out): print(i,len(r),[ (b[1]-b[0],b[3]-b[2]) for b in r])
json.dump(out,open('boxes.json','w'))
