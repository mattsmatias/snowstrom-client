from PIL import Image; import numpy as np
from scipy import ndimage
def body(n):
    a=np.array(Image.open(f'src/{n:02d}.png').convert('RGBA'))
    m=a[:,:,3]>=128; lab,k=ndimage.label(m); sz=ndimage.sum(m,lab,range(1,k+1)); return a,lab==(np.argmax(sz)+1)
def head(m):
    ys,xs=np.where(m); y0=ys.min(); H=ys.max()-y0
    w=np.array([ (np.ptp(np.where(m[y])[0])+1) if m[y].any() else 0 for y in range(y0,y0+int(H*.6))])
    mx=int(np.argmax(w[:int(H*.4)]))
    nk=mx+int(np.argmin(w[mx:int(H*.5)]))
    return nk, w[mx], mx
if __name__=='__main__':
    for n in list(range(1,30)):
        if n==26: continue
        a,m=body(n); nk,hw,mx=head(m); ys,_=np.where(m)
        print(n,'headH',nk,'headW',hw,'H',ys.max()-ys.min(),'ratio',round((ys.max()-ys.min())/nk,2))
