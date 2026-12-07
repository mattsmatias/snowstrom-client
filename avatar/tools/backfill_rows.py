"""Builds back-fills for cut torso edges: per row, extend the row's own nearest non-outline colour out to a new outline pixel.
Writes fixes/game/<owner>.<variant>.png (only pixels that are transparent in the part)."""
import json, sys, numpy as np
from PIL import Image
A = '/home/claude/game/avatar/'
O = np.array([0x1b, 0x22, 0x35, 255], np.uint8)
L = json.load(open(A + 'data/PartLibrary.json'))['variants']; G = json.load(open(A + 'data/GarmentParts.json'))['libs']

def is_out(p): return p[3] and abs(int(p[0]) - 0x1b) + abs(int(p[1]) - 0x22) + abs(int(p[2]) - 0x35) < 12

def build(owner, vid, spec):
    """spec: list of (y0, y1, side, outline_x) – rows y0..y1, side 'L' or 'R', outline column (None = no outline, fill to edge)"""
    e = (L[vid] if owner == 'base' else G[owner]['pieces'][vid])['game']
    a = np.array(Image.open(A + e['file']).convert('RGBA')); H, W = a.shape[:2]
    fx = np.zeros_like(a)
    for y0, y1, side, xo in spec:
        for y in range(y0, y1 + 1):
            row = a[y]; xs = [x for x in range(W) if row[x, 3]]
            if not xs: continue
            lum = lambda q: .299 * int(row[q, 0]) + .587 * int(row[q, 1]) + .114 * int(row[q, 2])
            inner = [x for x in xs if not is_out(row[x]) and lum(x) > 140]
            if side == 'L':
                start = xs[0]; rng = range(xo + 1 if xo is not None else 0, start)
            else:
                start = xs[-1]; rng = range(start + 1, xo if xo is not None else W)
            for x in rng:
                src = min(inner, key=lambda q: abs(q - x)) if inner else None
                if not row[x, 3]: fx[y, x] = row[src] if src is not None else O   # a dark band (waistband) continues as a dark band
            if xo is not None and not row[xo, 3]: fx[y, xo] = O
    Image.fromarray(fx).save(A + f'fixes/game/{owner}.{vid}.png')
    return int((fx[..., 3] > 0).sum())

SPECS = {
    ('base', 'torso.se.upright'): [(4, 22, 'L', 2), (4, 7, 'R', 20), (21, 22, 'R', 19)],
    ('parka_white', 'torso.se.upright'): [(6, 26, 'L', 0), (27, 28, 'L', 1), (29, 32, 'L', 2), (6, 22, 'R', 20), (23, 32, 'R', 19)],
    ('base', 'torso.ne.upright'): [(3, 21, 'L', 0), (5, 21, 'R', 16)],
    ('parka_white', 'torso.ne.upright'): [(4, 26, 'L', 0), (6, 26, 'R', 20), (27, 31, 'R', 15)],
    ('base', 'pelvis.se.stand'): [(0, 10, 'L', 0)],
    ('base', 'pelvis.ne.stand'): [(0, 3, 'L', 0), (0, 8, 'R', 19)],
}
if __name__ == '__main__':
    for (o, v), sp in SPECS.items(): print(o, v, build(o, v, sp))
