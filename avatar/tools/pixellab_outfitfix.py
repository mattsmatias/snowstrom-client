#!/usr/bin/env python3
"""Snowstorm – hand-made pixel fixes to the default outfit (writes pixellab/source/fix/20_outfit/, originals untouched).

SW rest pose (the avatar's default view): the jacket front between the right sleeve and the zip was a cluster of
broken black strokes (drawstring, pocket and seam lines run together). It is redrawn in the jacket's own palette:
one zip line, two short drawstrings, two slanted pockets, the puffer seams of the sleeve continued across the front,
a dark ribbed hem – and dark ribbed cuffs at both sleeve ends with the hands below them, as in the reference.
Every colour comes from the jacket layer's palette, so the jacket colour variants recolour these pixels as well.

All other frames get the same dark ribbed cuffs automatically: where a hand (a small visible skin area of the base)
comes out right below the jacket, the last two jacket rows above it become the cuff.

  python3 tools/pixellab_outfitfix.py
"""
import os, sys, shutil
import numpy as np
from scipy import ndimage
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import pixellab_build as B

OUT = os.path.join(B.SRC, 'fix', '20_outfit')
TOP = 'top__6_Copy_this_jackets'
PAL = {                                      # jacket palette (colours already in the SW rest jacket)
    'L': (213, 209, 215), 'l': (209, 205, 211), 'm': (183, 179, 184), 's': (174, 170, 176), 't': (196, 192, 197),
    'v': (152, 150, 155), 'd': (127, 125, 132), 'z': (59, 58, 65), 'q': (48, 47, 53), 'k': (5, 3, 6), 'u': (50, 51, 64),
}
# front panel x 62..77, rows 63..88 ('.' = keep the source pixel)
FRONT_X0, FRONT_Y0 = 62, 63
FRONT = [
    #6666666677777777
    #2345678901234567
    "k.zkk.k.kk.....k",  # 63
    "kLzLkzkzLzLLLLkm",  # 64
    "kLzLkzkzLzLLLLkL",  # 65
    "kLzLLkzkLzLLLLkL",  # 66
    "kLzLLkzkLzLLLLkL",  # 67
    "kLkLLkzkLkLLLLkL",  # 68
    "kLLLLkzkLLLLLLkL",  # 69
    "kLLLLkzkLLLLLLkL",  # 70
    "klLLLkzklLLLLLkl",  # 71
    "klLLLkzklLLLLlkl",  # 72
    "ksllLkzkslllllks",  # 73
    "ksssskzksssssskm",  # 74
    "kLLLLkzkLLLLLLkL",  # 75
    "kLLLqkzkLqLLLLkL",  # 76
    "kLLqqkzkLqqLLLkL",  # 77
    "kLLqqkzkLqqLLLkL",  # 78
    "kLqqLkzkLLqqLlkl",  # 79
    "kssqqkzkssqqssks",  # 80
    "klqllkzkllllqlkl",  # 81
    "kmlmmkzkmmmmmmkm",  # 82
    "kmmmmkzkmmmmmmkm",  # 83
    "kmmmmkzkmmmmmmkm",  # 84
    "kssssskksssssskk",  # 85
    "kuuuuuuuuuuuuuuk",  # 86
    "kquququququququk",  # 87
    "kkkkkkkkkkkkkkkk",  # 88
]
# dark ribbed cuffs: (x0, x1, y) rows, drawn over the existing sleeve ends
CUFFS = [((57, 61), (78, 79)), ((79, 88), (84, 85))]


def main():
    P = B.Pack(os.path.join(B.SRC, 'paperdoll_outfit.zip'))
    top = P.get(0, 'south-west', TOP, 0)
    patch = np.zeros(top.shape[:2] + (4,), np.uint8)
    for r, row in enumerate(FRONT):
        assert len(row) == 16, (r, row)
        for c, ch in enumerate(row):
            if ch != '.':
                patch[FRONT_Y0 + r, FRONT_X0 + c] = list(PAL[ch]) + [255]
    for (x0, x1), (y0, y1) in CUFFS:
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if top[y, x, 3] or patch[y, x, 3]:
                    edge = not top[y, x - 1, 3] or not top[y, x + 1, 3]
                    patch[y, x] = list(PAL['k'] if edge else (PAL['u'] if (x + y) % 2 else PAL['q'])) + [255]
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    f = os.path.join(OUT, '0', 'south-west', TOP, '00.png')
    os.makedirs(os.path.dirname(f), exist_ok=True)
    Image.fromarray(patch).save(f)
    print('20_outfit: idle SW jacket', int((patch[..., 3] > 0).sum()), 'px')
    auto_cuffs(P)


def auto_cuffs(P):
    P.load_regen(os.path.join(B.SRC, 'regen'))
    keys = {s['slot']: s['key'] for s in P.slots if s['present']}
    n_frames = n_px = 0
    for no in [0] + sorted(P.folder):
        for d in B.PL_DIRS:
            if no == 0 and d == 'south-west':
                continue                                   # drawn by hand above
            for i in range(P.nframes(no, d)):
                b, top = P.get(no, d, 'base', i), P.get(no, d, TOP, i)
                if b is None or top is None:
                    continue
                cov = np.zeros(b.shape[:2], bool)
                for k in keys.values():
                    g = P.get(no, d, k, i)
                    if g is not None:
                        cov |= g[..., 3] > 0
                rgb = b[..., :3].astype(int)
                r = np.maximum(rgb[..., 0], 1)
                skinv = (b[..., 3] > 0) & ~cov & (rgb[..., 0] >= 120) & (rgb[..., 1] / r >= .6) & (rgb[..., 1] / r <= .8) & (rgb[..., 2] / r <= .64)
                lab, n = ndimage.label(skinv, structure=np.ones((3, 3), bool))
                jt = top[..., 3] > 0
                patch = np.zeros(b.shape[:2] + (4,), np.uint8)
                for j in range(1, n + 1):
                    m = lab == j
                    ys = np.where(m.any(axis=1))[0]
                    if m.sum() > 70 or ys.min() < 50:          # a hand, not the face / neck
                        continue
                    for y, x in zip(*np.nonzero(m)):
                        for yy in (y - 1, y - 2):              # the two jacket rows right above the hand
                            if yy < 0 or not jt[yy, x] or (yy == y - 2 and not jt[y - 1, x]):
                                break
                            c = top[yy, x, :3].astype(int)
                            if c.sum() < 60:                   # keep the outline
                                continue
                            patch[yy, x] = list(PAL['u'] if (x + yy) % 2 else PAL['q']) + [255]
                if patch[..., 3].any():
                    f = os.path.join(OUT, str(no), d, TOP, f'{i:02d}.png')
                    os.makedirs(os.path.dirname(f), exist_ok=True)
                    Image.fromarray(patch).save(f)
                    n_frames += 1
                    n_px += int((patch[..., 3] > 0).sum())
    print('20_outfit: cuffs in', n_frames, 'frames,', n_px, 'px')


if __name__ == '__main__':
    main()
