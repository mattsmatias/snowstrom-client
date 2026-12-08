#!/usr/bin/env python3
"""Snowstorm – PixelLab face fix (writes pixel patches to pixellab/source/fix/10_face/, originals untouched).

PixelLab draws the fringe right on top of the eyes, so in many frames the eye runs into the hair. For every frame of
the canonical outfit this finds the eyes (an interior cluster of dark pixels with a white highlight, below the fringe)
and opens a 1 px skin line between eye and fringe: the hair pixel straight above each eye column is erased and the base pixels under
them become skin – a colour of the base's own skin palette, so the skin tones still recolour. Eye size, head shape and
expression stay as drawn.

  python3 tools/pixellab_facefix.py            # rewrite 10_face patches, print a summary
"""
import os, sys, json, shutil
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
import pixellab_build as B

OUT = os.path.join(B.SRC, 'fix', '10_face')
K8 = np.ones((3, 3), bool)


def main():
    P = B.Pack(os.path.join(B.SRC, 'paperdoll_outfit.zip'))
    P.load_regen(os.path.join(B.SRC, 'regen'))
    keys = {s['slot']: s['key'] for s in P.slots if s['present']}
    hk, hatk = keys['hair'], keys['head']
    order = ['bottoms', 'shoes', 'top', 'hair', 'head']
    # skin palette = warm light colours of the rest frames (same rule as the build)
    skin = set()
    for d in B.PL_DIRS:
        a = P.get(0, d, 'base', 0)
        for c in map(tuple, a[a[..., 3] > 0][:, :3].tolist()):
            if c[0] > c[1] >= c[2] and c[0] - c[2] >= 45 and c[0] >= 140:
                skin.add(c)
    skin = np.array(sorted(skin), int)
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    stats = {'frames': 0, 'frames_fixed': 0, 'px': 0, 'eyes': 0, 'by': {}}
    nos = [0] + sorted(P.folder)
    for no in nos:
        for d in B.PL_DIRS:
            for i in range(P.nframes(no, d)):
                stats['frames'] += 1
                b = P.get(no, d, 'base', i)
                hair, hat = P.get(no, d, hk, i), P.get(no, d, hatk, i)
                if b is None or hair is None:
                    continue
                cov = np.zeros(b.shape[:2], bool)
                comp_a = b[..., 3] > 0
                for s in order:
                    g = P.get(no, d, keys[s], i)
                    if g is not None:
                        cov |= g[..., 3] > 0
                        comp_a |= g[..., 3] > 0
                rgb = b[..., :3].astype(int)
                vis = (b[..., 3] > 0) & ~cov
                dark = vis & (rgb.sum(axis=2) < 150)
                white = vis & (rgb.min(axis=2) >= 200)
                outline = ndimage.binary_dilation(~comp_a, structure=K8)          # touches the background
                feat = (dark | white) & ~outline
                lab, n = ndimage.label(feat, structure=K8)
                hairvis = (hair[..., 3] > 0) & ~((hat[..., 3] > 0) if hat is not None else False)
                gap = np.zeros_like(feat)
                eyes = 0
                for j in range(1, n + 1):
                    m = lab == j
                    nd, nw = int((m & dark).sum()), int((m & white).sum())
                    if nw < 1 or nd < 2 or m.sum() > 24:
                        continue
                    # only the fringe pixel straight above each eye column (a 1 px skin line, the side locks stay)
                    above = np.zeros_like(m)
                    above[:-1] = m[1:]
                    near = above & hairvis & ~m
                    if near.any():
                        gap |= near
                        eyes += 1
                if not gap.any():
                    continue
                # hair patch: erase; base patch: skin colour from the nearest base skin pixels (or the palette)
                hp = np.zeros(b.shape[:2] + (4,), np.uint8)
                hp[gap] = [255, 0, 255, 255]
                bp = np.zeros_like(hp)
                for y, x in zip(*np.nonzero(gap)):
                    cand = []
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            yy2, xx2 = y + dy, x + dx
                            if 0 <= yy2 < b.shape[0] and 0 <= xx2 < b.shape[1] and b[yy2, xx2, 3] and not gap[yy2, xx2]:
                                c = rgb[yy2, xx2]
                                if (np.abs(skin - c).sum(axis=1) == 0).any():
                                    cand.append(tuple(c))
                    c = max(set(cand), key=cand.count) if cand else tuple(skin[np.argsort(-(skin @ [0.299, 0.587, 0.114]))[len(skin) // 3]])
                    bp[y, x] = list(c) + [255]
                for key, p in ((hk, hp), ('base', bp)):
                    f = os.path.join(OUT, str(no), d, key, f'{i:02d}.png')
                    os.makedirs(os.path.dirname(f), exist_ok=True)
                    Image.fromarray(p).save(f)
                stats['frames_fixed'] += 1
                stats['px'] += int(gap.sum())
                stats['eyes'] += eyes
                stats['by'].setdefault(f'{no}/{B.CODE[d]}', 0)
                stats['by'][f'{no}/{B.CODE[d]}'] += 1
    print(json.dumps({k: v for k, v in stats.items() if k != 'by'}))
    return stats


if __name__ == '__main__':
    main()
