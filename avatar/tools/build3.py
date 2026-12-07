"""Snowstorm Avatar Engine – asset build (base figure, effects, clothing test pack).

Inputs (kept unchanged, never overwritten):
  src/01.png … src/29.png      the user's single drawings (1024×1536)
  ../basework/sheet.png        the first animation sheet (+ boxes.json, frames.npy, table.json from build_base.py)
  clothes.png                  the clothing test pack (6 items × 8 directions)

Outputs (../game/avatar/):
  base/master/<anim>/<dir>/<anim>_<dir>_<nn>.png      original pixels: background cleaned, effects split off, cropped
                                                      onto a common master canvas, aligned on the ground point. NOT scaled.
  base/game/<anim>/<dir>/<anim>_<dir>_<nn>.png        game size (64×110, lying frames 96×110), 1 px outline, no AA
  effects/<anim>/{game,master}/<dir>/<anim>_<dir>_<nn>_<type>.png
  clothing/<slot>/<item>/{game,master}/idle/<dir>/idle_<dir>_00.png   (+ _hide.png body masks)
  atlas/base.png, atlas/clothing.png, atlas/effects.png               runtime atlases (game size)
  metadata/base.json, metadata/clothing.json                          animation + attachment metadata
"""
from PIL import Image
import numpy as np, json, os, hashlib
from scipy import ndimage

OUTROOT = '/home/claude/game/avatar'
DIRS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
GW, GH, GFX, GFY = 64, 110, 32, 104          # game canvas + ground anchor (feet's last row is y 103)
WIDE = 96                                    # lying frames
MW, MH, MFX, MFY = 1024, 1720, 512, 1640     # master canvas + ground anchor (room above the head for hats)
OUT = (0x1b, 0x22, 0x35)
KEYS = [(0xff, 0xe0, 0xc4), (0xf2, 0xc2, 0x9b), (0xd9, 0x99, 0x7a), (0xa8, 0x67, 0x4f)]
SKINP = [(255, 206, 172), (251, 183, 141), (240, 162, 116), (214, 138, 94)]
OTHER = [(120, 62, 44), (246, 246, 248), (226, 226, 234), (198, 198, 208), (228, 82, 82), (244, 130, 130), (40, 118, 210),
         (250, 212, 44), (176, 204, 240), (140, 170, 220)]
P = np.array(SKINP + OTHER, float)

def mk(p): os.makedirs(os.path.dirname(p), exist_ok=True)
def save(arr, p): mk(p); Image.fromarray(arr).save(p, optimize=True)

# ---------------------------------------------------------------- cleaning
def clean_rgba(a):
    """100 % transparent background: alpha < 128 → 0 (glow, shadow, black/white residue), ≥ 128 → 255. RGB untouched."""
    a = a.copy(); op = a[:, :, 3] >= 128
    a[~op] = 0; a[op, 3] = 255
    return a

def split(a, minfx=400):
    """body = largest connected part; detached parts ≥ minfx px = effects; smaller specks = stray pixels (removed)."""
    op = a[:, :, 3] > 0
    lab, k = ndimage.label(op); sz = ndimage.sum(op, lab, range(1, k + 1))
    big = int(np.argmax(sz)) + 1
    body = a.copy(); body[lab != big] = 0
    fx = []
    for i in range(1, k + 1):
        if i == big or sz[i - 1] < minfx: continue
        e = a.copy(); e[lab != i] = 0; fx.append(e)
    stray = int(sum(s for i, s in enumerate(sz) if i + 1 != big and s < minfx))
    return body, fx, stray

def fx_type(e):
    m = e[:, :, 3] > 0; ys, xs = np.where(m); px = e[m][:, :3].astype(int)
    w, h = np.ptp(xs) + 1, np.ptp(ys) + 1; fill = m.sum() / (w * h)
    yel = ((px[:, 0] > 200) & (px[:, 1] > 160) & (px[:, 2] < 90)).mean()
    light = (px.min(1) > 170).mean()
    if yel > .25: return 'sparkle'
    if light > .45 and fill > .55 and 0.75 < w / h < 1.33 and m.sum() > 2500: return 'snowball'
    if light > .3: return 'steam' if h > w * 1.2 else 'trail'
    return 'impact'

# ---------------------------------------------------------------- game-size conversion (majority per cell, outline kept)
def to_game(a, s):
    m = a[:, :, 3] > 0
    ys, xs = np.where(m); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    sub = a[y0:y1 + 1, x0:x1 + 1]; mm = sub[:, :, 3] > 0
    px = sub[:, :, :3].astype(float); lum = px @ [.299, .587, .114]
    cls = np.zeros(mm.shape, np.int16)
    idx = np.argmin(((px[:, :, None, :] - P[None, None]) ** 2).sum(3), 2)
    cls[mm] = idx[mm] + 2; cls[mm & (lum < 95)] = 1
    nh, nw = max(1, round(sub.shape[0] * s)), max(1, round(sub.shape[1] * s))
    K = len(P) + 2; frac = np.zeros((nh, nw, K))
    for k in range(K):
        frac[:, :, k] = np.array(Image.fromarray(((cls == k) * 255).astype(np.uint8)).resize((nw, nh), Image.BOX)) / 255
    opaque = frac[:, :, 0] < 0.5
    f2 = frac[:, :, 1:].copy(); f2[:, :, 0] *= 2.6
    win = np.argmax(f2, 2)
    col = np.zeros((nh, nw, 3)); col[win == 0] = OUT
    for i in range(len(P)):
        col[win == i + 1] = KEYS[i] if i < 4 else (OUT if i == 4 else P[i])
    sk = np.where((win >= 1) & (win <= 4), win, -1)
    for _ in range(2):
        p = np.pad(sk, 1, constant_values=-1); nb = [p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]]
        same = (nb[0] == nb[1]) & (nb[1] == nb[2]) & (nb[2] == nb[3]) & (nb[0] >= 1) & (sk >= 1) & (sk != nb[0])
        sk[same] = nb[0][same]
    for i in range(1, 5): col[sk == i] = KEYS[i - 1]
    out = np.zeros((nh, nw, 4), np.uint8); out[..., :3] = col; out[..., 3] = np.where(opaque, 255, 0)
    return out, (x0, y0)      # piece + its master-space origin

def paste(canvas, piece, ox, oy):
    h, w = piece.shape[:2]; H, W = canvas.shape[:2]
    for y in range(h):
        Y = y + oy
        if not 0 <= Y < H: continue
        row = piece[y]; m = row[:, 3] > 0
        for x in np.where(m)[0]:
            X = x + ox
            if 0 <= X < W: canvas[Y, X] = row[x]
    return canvas

def hip_x(a):
    """centre of the white shorts (the figure's root), master px"""
    m = a[:, :, 3] > 0; ys, _ = np.where(m); y0, y1 = ys.min(), ys.max()
    wm = m & (a[:, :, :3].min(2) > 205)
    lab, n = ndimage.label(wm); best = None
    for i in range(1, n + 1):
        yy, xx = np.where(lab == i)
        if len(yy) < 3000 or yy.mean() < y0 + (y1 - y0) * .45: continue
        if best is None or len(yy) > best[1]: best = (xx.mean(), len(yy))
    return best[0] if best else (np.where(m)[1].min() + np.where(m)[1].max()) / 2

# ---------------------------------------------------------------- automatic attachment points (game frame)
def anchors_of(cv, fx, fy):
    m = cv[:, :, 3] > 0; ys, xs = np.where(m)
    A = {'root': [fx, fy], 'ground': [fx, fy]}
    if not len(ys): return A
    y0, y1 = ys.min(), ys.max(); Hh = y1 - y0
    w = [(np.ptp(np.where(m[y])[0]) + 1) if m[y].any() else 0 for y in range(y0, y1 + 1)]
    lim = max(3, int(Hh * .45)); mx = int(np.argmax(w[:lim])); nk = mx + int(np.argmin(w[mx:max(mx + 1, int(Hh * .55))]))
    hy0, hy1 = y0, y0 + nk
    hx = np.where(m[y0 + mx])[0]; cx = int(round((hx.min() + hx.max()) / 2))
    A['head'] = [cx, int((hy0 + hy1) // 2)]; A['hair'] = A['head'][:]; A['hat'] = [cx, int(hy0)]
    nx = np.where(m[hy1])[0]; A['neck'] = [int(round((nx.min() + nx.max()) / 2)), int(hy1)]
    white = m & (cv[:, :, :3].min(2) > 215)
    wy, wx = np.where(white[hy1:]);
    if len(wy):
        top = wy.min() + hy1; A['hip'] = [int(round(wx.mean())), int(top)]
    bot = m[y1 - 2:y1 + 1].any(0); xs_b = np.where(bot)[0]
    if len(xs_b):
        gaps = np.where(np.diff(xs_b) > 1)[0]
        if len(gaps): A['footL'] = [int(xs_b[:gaps[0] + 1].mean()), int(y1)]; A['footR'] = [int(xs_b[gaps[0] + 1:].mean()), int(y1)]
        else: A['footL'] = A['footR'] = [int(xs_b.mean()), int(y1)]
    if 'hip' in A:
        for s in 'LR': A['knee' + s] = [int((A['hip'][0] + A['foot' + s][0]) // 2), int((A['hip'][1] + A['foot' + s][1]) // 2)]
        # shoulders: the widest row between neck and hip; hands: lowest skin pixels at the far left / right of that band
        band = range(A['neck'][1] + 1, A['hip'][1])
        if len(band):
            sy = max(band, key=lambda y: (np.ptp(np.where(m[y])[0]) if m[y].any() else 0))
            sx = np.where(m[A['neck'][1] + 2])[0] if m[A['neck'][1] + 2].any() else np.where(m[sy])[0]
            A['shoulderL'] = [int(sx.min()), int(A['neck'][1] + 2)]; A['shoulderR'] = [int(sx.max()), int(A['neck'][1] + 2)]
            lo = A['hip'][1] + 8; xl = [np.where(m[y])[0].min() for y in range(A['neck'][1] + 3, min(lo, y1)) if m[y].any()]
            xr = [np.where(m[y])[0].max() for y in range(A['neck'][1] + 3, min(lo, y1)) if m[y].any()]
            yl = [y for y in range(A['neck'][1] + 3, min(lo, y1)) if m[y].any()]
            iL = int(np.argmin(xl)); iR = int(np.argmax(xr))
            A['handL'] = [int(xl[iL]) + 2, int(yl[iL])]; A['handR'] = [int(xr[iR]) - 2, int(yl[iR])]
            for s in 'LR':
                A['elbow' + s] = [int((A['shoulder' + s][0] + A['hand' + s][0]) // 2), int((A['shoulder' + s][1] + A['hand' + s][1]) // 2)]
                A['wrist' + s] = [int((A['elbow' + s][0] + 3 * A['hand' + s][0]) // 4), int((A['elbow' + s][1] + 3 * A['hand' + s][1]) // 4)]
    A['snowball'] = A.get('handR', [fx, fy - 40]); A['basketball'] = [A['head'][0], A['head'][1] + 16] if 'head' in A else [fx, fy - 50]
    A['cocoa'] = A.get('handR', [fx, fy - 40]); A['back'] = A.get('neck', [fx, fy - 60]); A['effect'] = A.get('head', [fx, fy - 60])
    return A

# ---------------------------------------------------------------- frame table
SRC = lambda n: f'src/{n:02d}.png'
NEW = {   # anim → {dir: [drawing numbers]} ; east-facing actions are mirrored for the west by the engine
    'idle': {'s': [2], 'se': [1], 'e': [4], 'ne': [5], 'n': [6], 'nw': [7], 'w': [9], 'sw': [3]},
    'walk': {'e': [11, 12, 13, 14, 15]},
    'run': {'e': [16, 17, 18, 19, 20, 21, 22, 23]},
    'snow_aim': {'e': [24]},
    'snow_throw': {'e': [24, 25]},
    'hit': {'e': [26]},
    'cocoa_drink': {'e': [29]},
    'victory': {'s': [27]},
}
OLD = {   # from the first sheet (frames.npy / table.json) – side view east
    'snow_pickup': [('pickup', 0, (2, 0)), ('pickup', 1, (2, 1)), ('pickup', 2, (2, 2)), ('pickup', 3, (2, 3))],
    'snow_hold': [('hold', 0, (2, 4)), ('hold', 1, (2, 5))],
    'basketball_hold': [('shoot', 0, (4, 0)), ('shoot', 1, (4, 1)), ('shoot', 2, (4, 2))],
    'basketball_shoot': [('shoot', 3, (4, 3)), ('shoot', 4, (4, 4)), ('shoot', 5, (4, 5)), ('shoot', 6, (4, 6)), ('shoot', 7, (4, 7))],
    'fall': [('fall', 0, (5, 1)), ('fall', 1, (5, 2))],
    'knocked_out': [('fall', 2, (5, 3)), ('fall', 3, (5, 4))],
    'getup': [('getup', 0, (5, 5)), ('getup', 1, (5, 6)), ('getup', 2, (5, 7))],
}
TIMING = {'idle': (500, True), 'walk': (110, True), 'run': (80, True), 'snow_pickup': (110, False), 'snow_hold': (500, True),
          'snow_aim': (500, True), 'snow_throw': (160, False), 'hit': (300, False), 'fall': (110, False), 'knocked_out': (400, True),
          'getup': (180, False), 'basketball_hold': (300, True), 'basketball_shoot': (110, False), 'cocoa_drink': (500, True), 'victory': (250, True)}
EVENTS = {'snow_throw': [{'frame': 1, 'event': 'release', 'item': 'snowball'}], 'basketball_shoot': [{'frame': 4, 'event': 'release', 'item': 'basketball'}],
          'snow_pickup': [{'frame': 2, 'event': 'snow_contact'}], 'hit': [{'frame': 0, 'event': 'impact'}], 'fall': [{'frame': 1, 'event': 'ground_contact'}]}
BAKED = {   # held items still drawn into the body art (cannot be removed without redrawing the hands)
    'snow_pickup': {2: 'snowball', 3: 'snowball'}, 'snow_hold': {0: 'snowball', 1: 'snowball'}, 'snow_aim': {0: 'snowball'},
    'snow_throw': {0: 'snowball'}, 'basketball_hold': {0: 'basketball', 1: 'basketball', 2: 'basketball'},
    'basketball_shoot': {0: 'basketball', 1: 'basketball', 2: 'basketball', 3: 'basketball'}, 'cocoa_drink': {0: 'cocoa_mug'}}
LYING = {'fall', 'knocked_out', 'getup', 'hit'}

def main():
    meta = {'version': 2, 'canvas': [GW, GH], 'ground': [GFX, GFY], 'standHeight': 81, 'masterCanvas': [MW, MH], 'masterGround': [MFX, MFY],
            'directions': DIRS, 'mirror': {'sw': 'se', 'w': 'e', 'nw': 'ne'}, 'animations': {}}
    report = {'frames': [], 'effects': [], 'stray': {}}
    # ---- scales: each idle drawing fitted to exactly 81 px; every other new drawing uses the idle average (same head size)
    def body_of(n):
        a = clean_rgba(np.array(Image.open(SRC(n)).convert('RGBA'))); b, fx, st = split(a); return a, b, fx, st
    sc = {}
    for d, (n,) in NEW['idle'].items():
        _, b, _, _ = body_of(n); s = 81 / (np.ptp(np.where(b[:, :, 3] > 0)[0]) + 1)
        for _ in range(12):
            g, _ = to_game(b, s); h = np.ptp(np.where(g[:, :, 3] > 0)[0]) + 1
            if h == 81: break
            s *= 81 / h if abs(h - 81) > 1 else 1 + .005 * (81 - h)
        sc[n] = s
    S = float(np.mean(list(sc.values())))
    cells = []   # (kind, key, game array) for the atlases
    def frame_out(anim, d, f, body, fx, s, src, master_scale_note):
        wide = anim in LYING
        cw, fxg = (WIDE, WIDE // 2) if wide else (GW, GFX)
        # master: original pixels, aligned (hip on the centre line, feet on the ground line), not scaled
        ys, xs = np.where(body[:, :, 3] > 0); hx = hip_x(body)
        mox, moy = int(round(MFX - hx)), int((MFY - 1) - ys.max())
        if anim == 'hit': moy -= 90
        M = np.zeros((MH, MW, 4), np.uint8); bys, bxs = np.where(body[:, :, 3] > 0)
        M[bys + moy, bxs + mox] = body[bys, bxs]
        mp = f'base/master/{anim}/{d}/{anim}_{d}_{f:02d}.png'; save(M, f'{OUTROOT}/{mp}')
        # game
        g, (x0, y0) = to_game(body, s)
        gys, gxs = np.where(g[:, :, 3] > 0)
        ox = int(round(fxg - (hx - x0) * s)); oy = (GFY - 1) - gys.max()
        if anim == 'hit': oy -= 6
        l, r = gxs.min() + ox, gxs.max() + ox
        if l < 1: ox += 1 - l
        if r > cw - 2: ox -= r - (cw - 2)
        G = paste(np.zeros((GH, cw, 4), np.uint8), g, ox, oy)
        gp = f'base/game/{anim}/{d}/{anim}_{d}_{f:02d}.png'; save(G, f'{OUTROOT}/{gp}')
        cells.append(('base', f'{anim}_{d}_{f:02d}', G))
        # effects: same transform
        effs = []
        for i, e in enumerate(fx):
            t = fx_type(e)
            t = {'hit': 'snowball' if t == 'snowball' else 'impact', 'snow_throw': 'snowball' if t == 'snowball' else 'trail', 'cocoa_drink': 'steam', 'victory': 'sparkle'}.get(anim, t)
            em = np.zeros((MH, MW, 4), np.uint8); eys, exs = np.where(e[:, :, 3] > 0); ok = (eys + moy >= 0) & (eys + moy < MH) & (exs + mox >= 0) & (exs + mox < MW); em[eys[ok] + moy, exs[ok] + mox] = e[eys[ok], exs[ok]]
            ep = f'effects/{anim}/master/{d}/{anim}_{d}_{f:02d}_{t}{i}.png'; save(em, f'{OUTROOT}/{ep}')
            eg_full = np.zeros_like(body); eg_full[:] = e
            eg, (ex0, ey0) = to_game(eg_full, s)
            egx, egy = int(round(ox + (ex0 - x0) * s)), int(round(oy + (ey0 - y0) * s))
            EG = paste(np.zeros((GH, cw, 4), np.uint8), eg, egx, egy)
            gp2 = f'effects/{anim}/game/{d}/{anim}_{d}_{f:02d}_{t}{i}.png'; save(EG, f'{OUTROOT}/{gp2}')
            cells.append(('fx', f'{anim}_{d}_{f:02d}_{t}{i}', EG))
            effs.append({'type': t, 'file': gp2, 'master': ep, 'atlas': f'{anim}_{d}_{f:02d}_{t}{i}'})
            report['effects'].append({'anim': anim, 'dir': d, 'frame': f, 'type': t, 'source': src})
        A = anchors_of(G, fxg, GFY)
        rec = {'file': gp, 'master': mp, 'atlas': f'{anim}_{d}_{f:02d}', 'source': src, 'masterScale': round(1 / s, 3),
               'canvas': [cw, GH], 'ground': [fxg, GFY], 'anchors': A, 'effects': effs,
               'bakedItem': BAKED.get(anim, {}).get(f), 'masterNote': master_scale_note}
        report['frames'].append({'anim': anim, 'dir': d, 'frame': f, 'source': src, 'h': int(np.ptp(gys) + 1), 'w': int(np.ptp(gxs) + 1)})
        return rec
    # ---- new drawings
    for anim, dirs in NEW.items():
        T, loop = TIMING[anim]
        AM = meta['animations'].setdefault(anim, {'frameMs': T, 'loop': loop, 'events': EVENTS.get(anim, []), 'directions': {}})
        for d, ns in dirs.items():
            recs = []
            for f, n in enumerate(ns):
                _, b, fx, st = body_of(n)
                if st: report['stray'][f'{n:02d}'] = st
                s = sc.get(n, S) if anim == 'idle' else S
                recs.append(frame_out(anim, d, f, b, fx, s, f'{n:02d}.png', 'original drawing'))
            AM['directions'][d] = {'source': 'own', 'frames': recs}
        AM['frames'] = max(len(v['frames']) for v in AM['directions'].values())
    # ---- first sheet (already quantised at game size by build_base.py; master = the sheet crop at the sheet's own size)
    fr = np.load('/home/claude/basework/frames.npy'); T0 = json.load(open('/home/claude/basework/table.json'))['T']
    boxes = json.load(open('/home/claude/basework/boxes.json')); sheet = np.array(Image.open('/home/claude/basework/sheet.png').convert('RGBA'))
    for anim, lst in OLD.items():
        Tm, loop = TIMING[anim]
        recs = []
        for f, (oa, of, (ri, fi)) in enumerate(lst):
            y0, y1, x0, x1 = boxes[ri][fi]
            crop = clean_rgba(sheet[y0 - 3:y1 + 3, x0 - 3:x1 + 3])
            big = np.zeros((1536, 1024, 4), np.uint8); big[:crop.shape[0], :crop.shape[1]] = crop
            b, fx, st = split(big, minfx=60)
            cell = fr[T0[f'{oa}_E_{of}']]      # 96×110, ground (48,104)
            wide = anim in LYING
            cb, _, _ = split(cell, minfx=20); cxs = np.where(cb[:, :, 3] > 0)[1]
            if wide or np.ptp(cxs) + 1 > GW - 2: G = cell.copy(); cw, fxg = WIDE, WIDE // 2; wide = True
            else:
                sh = -16
                if cxs.min() + sh < 1: sh = 1 - cxs.min()
                if cxs.max() + sh > GW - 2: sh = GW - 2 - cxs.max()
                G = np.zeros((GH, GW, 4), np.uint8); src = cell[:, max(0, -sh):]; G[:, max(0, sh):max(0, sh) + min(GW, src.shape[1])] = src[:, :GW - max(0, sh)]
                cw, fxg = GW, GFX
            # split detached ball in the game cell too
            gb, gfx, _ = split(G, minfx=20)
            ys, xs = np.where(b[:, :, 3] > 0); hx = hip_x(b) if True else 0
            mox, moy = int(round(MFX - hx)), int((MFY - 1) - ys.max())
            M = np.zeros((MH, MW, 4), np.uint8); bys, bxs = np.where(b[:, :, 3] > 0); M[bys + moy, bxs + mox] = b[bys, bxs]
            mp = f'base/master/{anim}/e/{anim}_e_{f:02d}.png'; save(M, f'{OUTROOT}/{mp}')
            gp = f'base/game/{anim}/e/{anim}_e_{f:02d}.png'; save(gb, f'{OUTROOT}/{gp}')
            cells.append(('base', f'{anim}_e_{f:02d}', gb))
            effs = []
            for i, (e, eg) in enumerate(zip(fx, gfx)):
                t = 'basketball' if anim.startswith('basketball') else fx_type(e)
                em = np.zeros((MH, MW, 4), np.uint8); eys, exs = np.where(e[:, :, 3] > 0); em[eys + moy, exs + mox] = e[eys, exs]
                ep = f'effects/{anim}/master/e/{anim}_e_{f:02d}_{t}{i}.png'; save(em, f'{OUTROOT}/{ep}')
                gp2 = f'effects/{anim}/game/e/{anim}_e_{f:02d}_{t}{i}.png'; save(eg, f'{OUTROOT}/{gp2}')
                cells.append(('fx', f'{anim}_e_{f:02d}_{t}{i}', eg))
                effs.append({'type': t, 'file': gp2, 'master': ep, 'atlas': f'{anim}_e_{f:02d}_{t}{i}'})
                report['effects'].append({'anim': anim, 'dir': 'e', 'frame': f, 'type': t, 'source': 'sheet1'})
            A = anchors_of(gb, fxg, GFY)
            recs.append({'file': gp, 'master': mp, 'atlas': f'{anim}_e_{f:02d}', 'source': f'sheet1 r{ri + 1} #{fi + 1}', 'masterScale': None,
                         'canvas': [cw, GH], 'ground': [fxg, GFY], 'anchors': A, 'effects': effs, 'bakedItem': BAKED.get(anim, {}).get(f),
                         'masterNote': 'first sheet at its own size (≈2.4× game size)'})
            gys = np.where(gb[:, :, 3] > 0)[0]
            report['frames'].append({'anim': anim, 'dir': 'e', 'frame': f, 'source': 'sheet1', 'h': int(np.ptp(gys) + 1)})
        meta['animations'][anim] = {'frameMs': Tm, 'loop': loop, 'events': EVENTS.get(anim, []), 'frames': len(recs),
                                    'directions': {'e': {'source': 'own', 'frames': recs}}}
    # ---- direction fallbacks: east-facing art serves e/se/ne (+ mirrored w/sw/nw); n and s use the idle frame of that direction
    for anim, AM in meta['animations'].items():
        D = AM['directions']; own = set(D)
        for d in DIRS:
            if d in own: continue
            if d in ('se', 'ne') and 'e' in own: D[d] = {'source': 'copy:e', 'frames': D['e']['frames']}
            elif d in ('sw', 'w', 'nw') and 'e' in own: D[d] = {'source': 'mirror:' + ('e' if d == 'w' else 'e')}
            elif d in ('sw', 'w', 'nw', 'se', 'e', 'ne') and 's' in own: D[d] = {'source': 'copy:s', 'frames': D['s']['frames']}
            elif d in ('n', 's'): D[d] = {'source': 'fallback:idle'}
            else: D[d] = {'source': 'missing'}
        AM['canvas'] = [WIDE if anim in LYING else GW, GH]
        AM['ground'] = [(WIDE if anim in LYING else GW) // 2, GFY]
        AM['releaseFrame'] = next((e['frame'] for e in AM['events'] if e['event'] == 'release'), None)
        AM['layerOrder'] = 'engine.order()'
        AM['requiredClothing'] = ['torso', 'arms', 'legs', 'shoes', 'gloves', 'hat', 'hair'] if anim != 'idle' else []
    # ---- atlas (base + effects)
    pack(cells, 'atlas/base.png', meta)
    os.makedirs(f'{OUTROOT}/metadata', exist_ok=True); json.dump(report, open(f'{OUTROOT}/metadata/build_report.json', 'w'), indent=1)
    return meta

def pack(cells, path, meta):
    cols = 12; cw = WIDE
    rows = (len(cells) + cols - 1) // cols
    at = np.zeros((rows * GH, cols * cw, 4), np.uint8); rect = {}
    for i, (kind, key, G) in enumerate(cells):
        r, c = divmod(i, cols); at[r * GH:r * GH + G.shape[0], c * cw:c * cw + G.shape[1]] = G
        rect[key] = [c * cw, r * GH, G.shape[1], G.shape[0]]
    save(at, f'{OUTROOT}/{path}')
    meta['atlas'] = {'file': path, 'rects': rect}

if __name__ == '__main__':
    import sys
    meta = main()
    os.makedirs(f'{OUTROOT}/metadata', exist_ok=True)
    json.dump(meta, open(f'{OUTROOT}/metadata/base.json', 'w'), separators=(',', ':'))
    n = sum(len(v['frames']) for a in meta['animations'].values() for v in a['directions'].values() if v.get('source') == 'own')
    print('animations', len(meta['animations']), 'own frames', n)
