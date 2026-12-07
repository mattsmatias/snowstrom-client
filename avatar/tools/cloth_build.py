"""Clothing test pack → engine assets (master + game size), fitted on the base figure's idle pose in 8 directions.
Pieces come from clothes.png (pieces.py). Placement rules live in fit.py; per-piece fine-tuning in tweaks.json.
Only the idle pose is produced: the pack has no drawings for other poses (see the report)."""
from PIL import Image
import numpy as np, json, os
from scipy import ndimage
import fit
from build3 import MW, MH, MFX, MFY, GW, GH, GFX, GFY, OUT, KEYS, save, OUTROOT, despeck

ITEMS = {   # item id → slot (engine layer), file folder, display name
    'beanie_navy': ('hat', 'hats', 'hat', 'Navy beanie'),
    'hair_messy_black': ('hair', 'hair', 'hair', 'Messy hair (black)'),
    'parka_white': ('torso', 'jackets', 'jacket', 'White parka'),
    'mittens_black': ('gloves', 'gloves', 'gloves', 'Black mittens'),
    'cargo_black': ('legs', 'pants', 'pants', 'Black cargo pants'),
    'sneakers_white': ('shoes', 'shoes', 'shoes', 'White sneakers'),
}
SLOTORDER = ['legs', 'shoes', 'torso', 'gloves', 'hair', 'hat']

DIR_NOW = ['s']
def stubs_to_skin(p):
    """the parka's sleeve ends hold dark hand stubs: paint them with the skin key ramp so bare hands show without mittens
    (outline kept). Mittens cover them when worn."""
    p = p.copy(); a = p.astype(int)
    lum = a[:, :, :3] @ [.299, .587, .114]
    for _, small in fit.jacket_hands(DIR_NOW[0]):
        if small.shape != p.shape[:2]:       # mask is in sheet-piece pixels: scale to this piece
            small = np.array(Image.fromarray((small * 255).astype(np.uint8)).resize((p.shape[1], p.shape[0]), Image.NEAREST)) > 0
        mm = small & (p[:, :, 3] > 0) & (lum > 25) & (lum < 95)
        if not mm.any(): continue
        l = lum[mm]
        cut = np.median(l)
        cols = np.where((l >= cut)[:, None], np.array(KEYS[1]), np.array(KEYS[2]))
        p[mm, :3] = cols
    return p

def to_game_cloth(layer, s, skin=False):
    """majority-per-cell downscale with a palette taken from the piece itself (dark fabric kept apart from the outline)"""
    m = layer[:, :, 3] > 0
    ys, xs = np.where(m); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    sub = layer[y0:y1 + 1, x0:x1 + 1]; mm = sub[:, :, 3] > 0
    px = sub[mm][:, :3].astype(float)
    keyset = {tuple(k) for k in KEYS}
    # palette: k-means (8) on the piece; pure skin keys kept exact
    rng = np.random.default_rng(3); k = min(8, len(px))
    C = px[rng.choice(len(px), k, replace=False)]
    for _ in range(18):
        lab = np.argmin(((px[:, None] - C[None]) ** 2).sum(2), 1)
        for i in range(k):
            if (lab == i).any(): C[i] = px[lab == i].mean(0)
    if skin: C = np.vstack([C, np.array(KEYS, float)])
    lumC = C @ [.299, .587, .114]; outl = lumC < 28      # the drawn black outline
    cls = np.zeros(mm.shape, np.int16)
    allpx = sub[:, :, :3].astype(float)
    idx = np.argmin(((allpx[:, :, None] - C[None, None]) ** 2).sum(3), 2)
    cls[mm] = idx[mm] + 1
    nh, nw = max(1, round(sub.shape[0] * s)), max(1, round(sub.shape[1] * s))
    K = len(C) + 1; frac = np.zeros((nh, nw, K))
    for kk in range(K):
        frac[:, :, kk] = np.array(Image.fromarray(((cls == kk) * 255).astype(np.uint8)).resize((nw, nh), Image.BOX)) / 255
    opaque = frac[:, :, 0] < 0.5
    f2 = frac[:, :, 1:].copy(); f2[:, :, outl] *= 1.7
    win = np.argmax(f2, 2)
    col = C[win].copy(); col[outl[win]] = OUT
    out = np.zeros((nh, nw, 4), np.uint8); out[..., :3] = np.clip(np.round(col), 0, 255); out[..., 3] = np.where(opaque, 255, 0)
    al = out[..., 3] > 0; p = np.pad(al, 1); nbr = p[:-2, 1:-1].astype(int) + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]
    out[al & (nbr <= 1)] = 0          # lone specks left by the downscale
    if skin:
        for i, kk in enumerate(KEYS):   # snap near-skin to exact keys (palette swap)
            d = np.abs(out[..., :3].astype(int) - np.array(kk)).sum(2) < 6; out[d, :3] = kk
    else:   # never leave an exact skin key in a garment (it would be recoloured as skin)
        for kk in KEYS:
            d = (out[..., :3].astype(int) == np.array(kk)).all(2); out[d, :3] = np.array(kk) + np.array([0, 1, 1])
    return out, (x0, y0)

def master_to_game(mx, my, s): return GFX + (mx - MFX) * s, (GFY - 1) + (my - (MFY - 1)) * s

def main():
    base_meta = json.load(open(f'{OUTROOT}/metadata/base.json'))
    meta = {'version': 1, 'note': 'idle pose only – the test pack has no drawings for other poses', 'slots': SLOTORDER, 'items': {}}
    cells = []
    for d in fit.DIRS:
        b = np.array(Image.open(f'{OUTROOT}/base/master/idle/{d}/idle_{d}_00.png')); A = fit.anchors(b)
        s = 1 / base_meta['animations']['idle']['directions'][d]['frames'][0]['masterScale']
        k = fit.kc(); jx = jy = None; layers = {}; DIR_NOW[0] = d
        for iid, (slot, folder, piece, name) in ITEMS.items():
            if piece == 'gloves': continue
            q, x, y = fit.place(piece, d, A)
            if piece == 'jacket':
                jx, jy = x, y; dx, dy, km = fit.tw('jacket', d)
                q = stubs_to_skin(fit.scaled(fit.piece('jacket', d), k * km))
            L = np.zeros((MH, MW, 4), np.uint8); fit.put(L, q, x, y); layers[iid] = L
        L = np.zeros((MH, MW, 4), np.uint8)
        for q, x, y in fit.glove_places(d, A, jx, jy): fit.put(L, q, x, y)
        layers['mittens_black'] = L
        # body masks: what each garment hides of the base figure (arms out of the sleeves, legs out of the trousers)
        bm = b[:, :, 3] > 0
        hide = {}
        jm = layers['parka_white'][:, :, 3] > 0; jys = np.where(jm.any(1))[0]
        h = np.zeros_like(bm); h[jys.min():jys.max() + 1] = (bm & ~jm)[jys.min():jys.max() + 1]
        # the parka has its own hands at the sleeve ends: hide the bare arms/hands beside the shorts too
        xs_ = np.arange(MW)[None, :]; pad = (A['uwR'] - A['uwL']) * .04
        side = (xs_ < A['uwL'] - pad) | (xs_ > A['uwR'] + pad)
        rows = np.zeros((MH, 1), bool); rows[A['neck']:int(A['uwBot'] + A['H'] * .10)] = True
        h |= bm & ~jm & side & rows
        h[:A['neck'] + 4] = False; hide['parka_white'] = h
        pm = layers['cargo_black'][:, :, 3] > 0; pys = np.where(pm.any(1))[0]
        h = np.zeros_like(bm); h[pys.min():pys.max() + 1] = (bm & ~pm)[pys.min():pys.max() + 1]
        # only the legs/shorts – not the arms beside the hips
        h[:, :int(A['uwL'] - (A['uwR'] - A['uwL']) * .15)] = False; h[:, int(A['uwR'] + (A['uwR'] - A['uwL']) * .15):] = False
        hide['cargo_black'] = h
        sm = layers['sneakers_white'][:, :, 3] > 0; sys_ = np.where(sm.any(1))[0]
        h = np.zeros_like(bm); h[sys_.min():] = (bm & ~sm)[sys_.min():]; hide['sneakers_white'] = h
        for iid, (slot, folder, piece, name) in ITEMS.items():
            L = layers[iid]
            mp = f'clothing/{folder}/{iid}/master/idle/{d}/idle_{d}_00.png'; save(L, f'{OUTROOT}/{mp}')
            g, (x0, y0) = to_game_cloth(L, s, skin=(iid == 'parka_white'))
            gx, gy = master_to_game(x0, y0, s)
            G = np.zeros((GH, GW, 4), np.uint8); fit.put(G, g, gx, gy)
            G, _ = despeck(G, keep=4)
            gp = f'clothing/{folder}/{iid}/game/idle/{d}/idle_{d}_00.png'; save(G, f'{OUTROOT}/{gp}')
            key = f'{iid}_idle_{d}_00'; cells.append((key, G))
            rec = {'file': gp, 'master': mp, 'atlas': key}
            if iid in hide:
                H = np.zeros((MH, MW, 4), np.uint8); H[hide[iid]] = (255, 0, 255, 255)
                hp = f'clothing/{folder}/{iid}/master/idle/{d}/idle_{d}_00_hide.png'; save(H, f'{OUTROOT}/{hp}')
                hm = hide[iid]; hy, hx = np.where(hm)
                if len(hy):
                    sub = (hm[hy.min():hy.max() + 1, hx.min():hx.max() + 1] * 255).astype(np.uint8)
                    nh, nw = max(1, round(sub.shape[0] * s)), max(1, round(sub.shape[1] * s))
                    sm2 = np.array(Image.fromarray(sub).resize((nw, nh), Image.BOX)) >= 40
                    gx2, gy2 = master_to_game(hx.min(), hy.min(), s)
                    HG = np.zeros((GH, GW, 4), np.uint8); hh = np.zeros((nh, nw, 4), np.uint8); hh[sm2] = (255, 0, 255, 255)
                    fit.put(HG, hh, gx2, gy2)
                else: HG = np.zeros((GH, GW, 4), np.uint8)
                hgp = f'clothing/{folder}/{iid}/game/idle/{d}/idle_{d}_00_hide.png'; save(HG, f'{OUTROOT}/{hgp}')
                cells.append((key + '_hide', HG)); rec['hide'] = {'file': hgp, 'master': hp, 'atlas': key + '_hide'}
            it = meta['items'].setdefault(iid, {'slot': slot, 'name': name, 'source': f'clothes.png row "{piece}"', 'anims': {'idle': {}}})
            it['anims']['idle'][d] = [rec]
    # atlas
    cols = 12; rows = (len(cells) + cols - 1) // cols
    at = np.zeros((rows * GH, cols * GW, 4), np.uint8); rect = {}
    for i, (key, G) in enumerate(cells):
        r, c = divmod(i, cols); at[r * GH:(r + 1) * GH, c * GW:(c + 1) * GW] = G; rect[key] = [c * GW, r * GH, GW, GH]
    save(at, f'{OUTROOT}/atlas/clothing.png'); meta['atlas'] = {'file': 'atlas/clothing.png', 'rects': rect}
    json.dump(meta, open(f'{OUTROOT}/metadata/clothing.json', 'w'), separators=(',', ':'))
    print('items', len(meta['items']), 'cells', len(cells))

if __name__ == '__main__':
    main()
