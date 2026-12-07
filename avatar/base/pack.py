from PIL import Image; import numpy as np, json, os
F=np.load('frames.npy'); t=json.load(open('table.json'))
P=np.array([(253,200,150),(248,184,130),(215,158,112),(170,125,92),(247,246,247),(190,191,196),(236,152,42),(196,96,20),(250,214,52)],float)
KEYS=[(0xff,0xe0,0xc4),(0xf2,0xc2,0x9b),(0xd9,0x99,0x7a),(0xa8,0x67,0x4f)]
OUT=(0x1b,0x22,0x35)
out=F.copy()
for f in out:
    m=f[:,:,3]>0; px=f[m][:,:3].astype(float)
    lum=px@[.299,.587,.114]
    idx=np.argmin(((px[:,None]-P[None])**2).sum(2),1)
    col=P[idx].copy()
    for i,k in enumerate(KEYS): col[idx==i]=k
    col[lum<100]=OUT
    f[m,:3]=col.astype(np.uint8)
cols=8; n=len(out); rows=(n+cols-1)//cols
at=np.zeros((rows*110,cols*96,4),np.uint8)
for i,f in enumerate(out): r,c=divmod(i,cols); at[r*110:(r+1)*110,c*96:(c+1)*96]=f
os.makedirs('/home/claude/game/avatar/base',exist_ok=True)
Image.fromarray(at).save('/home/claude/game/avatar/base/base.png',optimize=True)
json.dump({'cell':[96,110],'cols':cols,'frames':t['T'],'bakedObject':t['OBJ'],'notes':t['NOTE'],
 'skin':['#fdc896','#f8b882','#d79e70','#aa7d5c'],'source':'Snowstorm base figure sheet (user art), sliced by basework/build_base.py'},
 open('/home/claude/game/avatar/base/base.json','w'),separators=(',',':'))
# preview
pv=Image.new('RGBA',(at.shape[1],at.shape[0]),(200,220,240,255)); pv.alpha_composite(Image.fromarray(at))
for i in range(n):
    r,c=divmod(i,cols)
pv=pv.resize((pv.width*2,pv.height*2),Image.NEAREST); pv.save('preview.png')
print(n, at.shape, len(np.unique(at[at[:,:,3]>0][:,:3],axis=0)))
