# Piirtää käyttöliittymän omat pikselikuvakkeet (kaveripyynnöt, nuolet) samaan tyyliin kuin käyttäjän kuvakkeet:
# musta ääriviiva, vaalea täyttö, varjo oikealla alhaalla, korostus vasemmalla ylhäällä. python3 tools/ikonit.py
import numpy as np
from PIL import Image
OUT = 'assets/ui/icons/'
K = (16, 19, 26, 255)                           # ääriviiva
W, S, H = (223, 229, 238, 255), (165, 175, 192, 255), (255, 255, 255, 255)   # vaalea, varjo, korostus
G, GS, GH = (85, 201, 79, 255), (44, 132, 44, 255), (166, 240, 154, 255)    # vihreä plus
def outline(img, mask):
    m = np.pad(mask, 1); n = np.zeros_like(m)
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)): n |= np.roll(np.roll(m, dy, 0), dx, 1)
    o = (n & ~m)[1:-1, 1:-1]; img[o] = K; return o
def shade(img, mask, base, sh, hi, cx, cy, k=0.35):
    ys, xs = np.nonzero(mask)
    for y, x in zip(ys, xs):
        img[y, x] = base
        edge_r = not mask[y, min(x + 1, mask.shape[1] - 1)] or not mask[min(y + 1, mask.shape[0] - 1), x]
        edge_l = not mask[y, max(x - 1, 0)] or not mask[max(y - 1, 0), x]
        if edge_r or (x - cx) + (y - cy) > k * (mask.sum() ** 0.5) * 1.6: img[y, x] = sh
        elif edge_l and (x - cx) + (y - cy) < 0: img[y, x] = hi
def save(img, name, scale=6):
    im = Image.fromarray(img, 'RGBA'); im.resize((im.width * scale, im.height * scale), Image.NEAREST).save(OUT + name)
# ---- kaveripyynnöt: ihminen + vihreä plus (22 × 22) ----
N = 22; yy, xx = np.mgrid[0:N, 0:N]
head = (xx - 8.5) ** 2 + (yy - 6.5) ** 2 <= 3.9 ** 2
body = (((xx - 8.5) / 7.0) ** 2 + ((yy - 18.5) / 6.5) ** 2 <= 1) & (yy <= 19) & (yy >= 12)
person = head | body
plus = (((xx >= 15) & (xx <= 17) & (yy >= 11) & (yy <= 19)) | ((xx >= 12) & (xx <= 20) & (yy >= 14) & (yy <= 16)))
img = np.zeros((N, N, 4), np.uint8)
gap = np.zeros_like(plus); 
for dx in (-1, 0, 1):
    for dy in (-1, 0, 1): gap |= np.roll(np.roll(plus, dy, 0), dx, 1)
person &= ~gap                                   # plussan ympärille väli (ääriviiva)
shade(img, head, W, S, H, 8.5, 6.5, 0.5); shade(img, body & ~head, W, S, H, 8.5, 16, 0.6)
outline(img, person)
img[gap & ~plus] = K
shade(img, plus, G, GS, GH, 16, 15, 0.9); outline(img, plus)
save(img, 'kaveripyynnot.png')
# ---- nuolet (12 × 16): paksu kulmanuoli ----
def arrow(left):
    w, h = 12, 16; yy, xx = np.mgrid[0:h, 0:w]; c = h / 2 - 0.5
    d = np.abs(yy - c)
    m = (xx >= 2 + d) & (xx <= 5 + d) & (d <= 5.5) if left else (xx <= 9 - d) & (xx >= 6 - d) & (d <= 5.5)
    img = np.zeros((h, w, 4), np.uint8); shade(img, m, W, S, H, w / 2, c, 0.7); outline(img, m); return img
save(arrow(True), 'nuoli_vasen.png'); save(arrow(False), 'nuoli_oikea.png')
print('ok')
