"""Pack the original-size (master) frames into a few sheets: each frame cropped to its pixels, one sheet per animation /
clothing item / effect group. metadata/master_atlas.json maps every master file path to [sheet, x, y, w, h, ox, oy]
(ox, oy = where the crop sits on the 1024×1720 master canvas). The single files stay as the source of truth."""
from PIL import Image; import numpy as np, json, os
ROOT = '/home/claude/game/avatar'
groups = {}
for r, d, f in os.walk(ROOT):
    if '/master' not in r or os.path.relpath(r, ROOT).startswith('atlas'): continue
    for x in sorted(f):
        p = os.path.relpath(os.path.join(r, x), ROOT)
        parts = p.split('/')
        g = ('base_' + parts[2]) if parts[0] == 'base' else ('fx_' + parts[1]) if parts[0] == 'effects' else ('cl_' + parts[2] + ('_hide' if x.endswith('_hide.png') else ''))
        groups.setdefault(g, []).append(p)
out = {'sheets': {}, 'frames': {}}
os.makedirs(ROOT + '/atlas/master', exist_ok=True)
for g, ps in sorted(groups.items()):
    crops = []
    for p in ps:
        a = np.array(Image.open(f'{ROOT}/{p}'))
        ys, xs = np.where(a[:, :, 3] > 0)
        if not len(ys): continue
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        crops.append((p, a[y0:y1, x0:x1], int(x0), int(y0)))
    W = sum(c[1].shape[1] + 2 for c in crops); H = max(c[1].shape[0] for c in crops)
    sheet = np.zeros((H, W, 4), np.uint8); x = 0
    for p, c, ox, oy in crops:
        h, w = c.shape[:2]; sheet[:h, x:x + w] = c
        out['frames'][p] = [g, x, 0, w, h, ox, oy]; x += w + 2
    Image.fromarray(sheet).save(f'{ROOT}/atlas/master/{g}.png', optimize=True)
    out['sheets'][g] = f'atlas/master/{g}.png'
    print(g, sheet.shape[1], 'x', sheet.shape[0], len(crops))
json.dump(out, open(f'{ROOT}/metadata/master_atlas.json', 'w'), separators=(',', ':'))
