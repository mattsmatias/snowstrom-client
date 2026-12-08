#!/usr/bin/env python3
"""PixelLab avatar build v2 (Snowstorm Avatar Engine, phase 2).

Sources (never changed): avatar/pixellab/source/*.zip
  base_character.zip     – bald base figure (inventory check only)
  paperdoll_outfit.zip   – canonical Paperdoll pack: base + garments (the base of every other pack must match it)
  packs/*.zip            – garment packs added with tools/pixellab_import.py
  regen/<name>/          – regenerated frames of the canonical pack (regen.json + base/NN.png + fitted garment
                           layers <slot>__<variant>/NN.png). They replace those frames of paperdoll_outfit.zip;
                           the ZIP itself stays untouched.

Editable inputs (written by the Avatar Studio export / by hand):
  pixellab/catalog.json  – packs, garment sets, approval status, rarity, price, names
  pixellab/fixes.json    – manual frame offsets, hand anchors, release frames, item depth, locked frames

Outputs:
  pixellab/atlas/*.png               lossless packed atlases (originals, derived base frames, one per garment, fitted hair)
  pixellab/items/*.png               the approved item models (cut 1:1 from one PixelLab frame)
  pixellab/pixellab.json             runtime manifest: actions, frames, offsets, items, flags
  pixellab/FigureData.json           catalogue of PixelLab sets (same categories / palettes as data/FigureData.json)
  pixellab/FigureMap.json            set -> atlas rects per action / direction / frame
  pixellab/report.json               QA, transitions before/after, regenerate list

Pixel rules: copy 1:1, alpha 0/255, no scaling / rotation / smoothing. Corrections are whole-frame integer offsets and
derived base frames where baked item pixels are erased (only exposed, non-skin, non-body-palette pixels; never skin).
"""
import hashlib, io, json, os, sys, zipfile
from collections import Counter, defaultdict
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
AV = os.path.normpath(os.path.join(HERE, '..'))
ROOT = os.path.join(AV, 'pixellab')
SRC = os.path.join(ROOT, 'source')
CATALOG = os.path.join(ROOT, 'catalog.json')
FIXES = os.path.join(ROOT, 'fixes.json')
LEGACY_OVR = os.path.join(ROOT, 'anchors_override.json')

PL_DIRS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west']
CODE = {'south': 's', 'south-east': 'se', 'east': 'e', 'north-east': 'ne', 'north': 'n', 'north-west': 'nw', 'west': 'w', 'south-west': 'sw'}
DC = [CODE[d] for d in PL_DIRS]
SLOT_CAT = {'base': 'hd', 'bottoms': 'lg', 'shoes': 'sh', 'top': 'ch', 'hands': 'gl', 'hair': 'hr', 'head': 'hat'}
DEPTH = ['hd', 'item_mid', 'lg', 'sh', 'ch', 'gl', 'hr', 'hat', 'item_front']
CANVAS, ATLAS_W = 144, 2048
K8 = np.ones((3, 3), bool)

# Paperdoll animation number -> game action. Prompts checked one by one (report.inventory.animations).
ACTIONS = [
    # code, folder no, loop, fps, item, next, policy
    ('idle', 0, True, 1, None, None, 'rest'),
    ('walk', 1, True, 8, None, None, 'walk'),
    ('snow_pickup', 2, False, 10, 'snowball', 'snow_hold', 'stand'),
    ('snow_hold', 15, True, 6, 'snowball', None, 'stand'),
    ('snow_aim', 4, True, 6, 'snowball', None, 'stand'),
    ('snow_throw', 3, False, 12, 'snowball', 'idle', 'stand'),
    ('hit', 5, False, 12, None, 'idle', 'stand'),
    ('fall', 6, False, 10, None, 'knocked_out', 'fall'),
    ('knocked_out', 6, True, 1, None, None, 'ko'),
    ('getup', 7, False, 10, None, 'idle', 'getup'),
    ('victory', 8, False, 10, None, 'idle', 'stand'),
    ('cocoa_drink', 9, False, 8, 'mug', 'idle', 'stand'),
    ('sit', 10, False, 8, None, None, 'sit'),
    ('wave', 11, False, 10, None, 'idle', 'stand'),
    ('basketball_pickup', 12, False, 10, 'basketball', 'basketball_dribble', 'stand'),
    ('basketball_dribble', 13, True, 12, 'basketball', None, 'stand'),
    ('basketball_shoot', 14, False, 12, 'basketball', 'idle', 'stand'),
]
REQUIRED = [a[0] for a in ACTIONS]
THROWS = {'snow_throw': 'snowball', 'basketball_shoot': 'basketball'}
# items replaced by the one approved model (baked pixels erased). Mug and basketball stay as drawn: their pixels share the
# body palette, so erasing them leaves remnants (checked visually) – they keep anchors for game logic and are listed for
# regeneration where their colour / count is wrong.
UNIFY = {'snowball'}


def png(z, name):
    return np.array(Image.open(io.BytesIO(z.read(name))).convert('RGBA'))


def bbox(a):
    m = a[..., 3] > 0
    if not m.any():
        return None
    ys, xs = np.where(m)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def keyof(rgb):
    rgb = rgb.astype(np.int64)
    return (rgb[..., 0] << 16) | (rgb[..., 1] << 8) | rgb[..., 2]


def hexc(c):
    return '#%02x%02x%02x' % tuple(int(v) for v in c[:3])


def shift(a, dx, dy):
    """integer translation of a mask / image inside the canvas (pixels pushed off the edge are dropped)"""
    out = np.zeros_like(a)
    h, w = a.shape[:2]
    xs0, xs1 = max(0, -dx), min(w, w - dx)
    ys0, ys1 = max(0, -dy), min(h, h - dy)
    out[ys0 + dy:ys1 + dy, xs0 + dx:xs1 + dx] = a[ys0:ys1, xs0:xs1]
    return out


class Packer:
    def __init__(self):
        self.items, self.by_hash = [], {}

    def add(self, a):
        b = bbox(a)
        if b is None:
            return None
        x0, y0, x1, y1 = b
        crop = np.ascontiguousarray(a[y0:y1, x0:x1])
        h = hashlib.md5(crop.tobytes() + str(crop.shape).encode()).hexdigest()
        if h not in self.by_hash:
            self.by_hash[h] = len(self.items)
            self.items.append(crop)
        return [self.by_hash[h], x0, y0]

    def pack(self):
        order = sorted(range(len(self.items)), key=lambda i: -self.items[i].shape[0])
        rects, x, y, shelf = [None] * len(self.items), 0, 0, 0
        for i in order:
            h, w = self.items[i].shape[:2]
            if x + w > ATLAS_W:
                x, y, shelf = 0, y + shelf + 1, 0
            rects[i] = (x, y, w, h)
            x += w + 1
            shelf = max(shelf, h)
        H = max(1, y + shelf)
        H = 1 << (H - 1).bit_length()
        img = np.zeros((H, ATLAS_W, 4), np.uint8)
        for i, (x, y, w, h) in enumerate(rects):
            img[y:y + h, x:x + w] = self.items[i]
        return img, rects


class Pack:
    """one Paperdoll ZIP: base + garment slots, per animation folder"""
    def __init__(self, path):
        self.path = path
        self.z = zipfile.ZipFile(path)
        self.names = set(self.z.namelist())
        self.doll = json.loads(self.z.read('layers/paperdoll.json'))
        adirs = sorted({n.split('/')[2] for n in self.names if n.startswith('layers/animations/') and n.count('/') >= 3},
                       key=lambda s: int(s.split('_')[0]))
        self.folder = {int(s.split('_')[0]): s for s in adirs}
        self.slots = []                                   # [(slot, variant folder, present)]
        for s in self.doll['slots']:
            for v in s['variants']:
                vf = v['folder'].split('/')[1]
                key = f"{s['name']}__{vf}"
                present = any(f'/{key}/' in n for n in self.names)
                self.slots.append({'slot': s['name'], 'variant': vf, 'name': v['name'], 'key': key, 'present': present})
        self.prompts = {i: a['action'] for i, a in enumerate(self.doll['animations'], 1)}
        self.cache = {}
        self.over = {}                                    # (no, dir) -> regen folder (canonical pack only)
        self.fixdirs = []                                 # pixel patches over the source layers (canonical pack only)

    def load_fix(self, root):
        """source/fix/<set>/<anim no>/<PixelLab dir>/<layer key>/<frame>.png – pixel patches applied over the source
        layers when they are read (originals untouched). Opaque pixels replace, magenta #ff00ff erases. Sets are applied
        in name order (e.g. 10_face before 20_outfit)."""
        if os.path.isdir(root):
            self.fixdirs = [os.path.join(root, n) for n in sorted(os.listdir(root)) if os.path.isdir(os.path.join(root, n))]
        n = 0
        for fd in self.fixdirs:
            for _, _, fs in os.walk(fd):
                n += sum(1 for f in fs if f.endswith('.png'))
        return {'sets': [os.path.basename(f) for f in self.fixdirs], 'patches': n}

    def patched(self, no, d, key, i, a):
        for fd in self.fixdirs:
            p = os.path.join(fd, str(no), d, key, f'{i:02d}.png')
            if os.path.exists(p):
                f = np.array(Image.open(p).convert('RGBA'))
                if a is None:
                    a = np.zeros_like(f)
                a = a.copy()
                m = f[..., 3] > 0
                er = m & (f[..., 0] == 255) & (f[..., 1] == 0) & (f[..., 2] == 255)
                a[m & ~er] = f[m & ~er]
                a[m & ~er, 3] = 255
                a[er] = 0
        return a

    def load_regen(self, root):
        if not os.path.isdir(root):
            return []
        out = []
        for name in sorted(os.listdir(root)):
            f = os.path.join(root, name, 'regen.json')
            if not os.path.exists(f):
                continue
            m = json.load(open(f))
            no, d = int(m['animation']), m['direction']
            n = self.nframes(no, d)
            for key in ['base'] + [s['key'] for s in self.slots if s['present']]:
                for i in range(n):
                    if not os.path.exists(os.path.join(root, name, key, f'{i:02d}.png')):
                        raise SystemExit(f'regen {name}: missing {key}/{i:02d}.png')
            self.over[(no, d)] = (os.path.join(root, name), m)
            out.append({'name': name, 'animation': no, 'direction': CODE[d], 'frames': n, 'source': m.get('source'),
                        'garments_from': m.get('garments_from'), 'interim': bool(m.get('interim'))})
        return out

    def nframes(self, no, d):
        if no == 0:
            return 1
        f = self.folder.get(no)
        return 0 if f is None else len([n for n in self.names if n.startswith(f'layers/animations/{f}/{d}/base/') and n.endswith('.png')])

    def path_of(self, no, d, key, i):
        if no == 0:
            if key == 'base':
                return f'layers/poses/base/{d}.png'
            s, v = key.split('__', 1)
            return f'layers/layers/{s}/{v}/base/{d}.png'
        return f'layers/animations/{self.folder[no]}/{d}/{key}/{i:02d}.png'

    def get(self, no, d, key, i):
        ck = ('fix', no, d, key, i)
        if self.fixdirs:
            if ck not in self.cache:
                self.cache[ck] = self.patched(no, d, key, i, self.get_raw(no, d, key, i))
            return self.cache[ck]
        return self.get_raw(no, d, key, i)

    def get_raw(self, no, d, key, i):
        if (no, d) in self.over:
            p = os.path.join(self.over[(no, d)][0], key, f'{i:02d}.png')
            if not os.path.exists(p):
                return None
            if p not in self.cache:
                a = np.array(Image.open(p).convert('RGBA'))
                a[a[..., 3] == 0] = 0
                self.cache[p] = a
            return self.cache[p]
        p = self.path_of(no, d, key, i)
        if p not in self.names:
            return None
        if p not in self.cache:
            self.cache[p] = png(self.z, p)
        return self.cache[p]

    def sheet_for(self, no, comp_fn):
        """PixelLab's own composite sheet ('with the outfit') that matches this animation"""
        sheets = [n for n in self.names if n.startswith('with the outfit/') and n.endswith('.png')]
        n = self.nframes(no, 'south')
        best = None
        for sn in sheets:
            img = png(self.z, sn)
            if no == 0 and img.shape[:2] != (CANVAS, CANVAS * 8):
                continue
            if no != 0 and img.shape[:2] != (CANVAS * 8, CANVAS * n):
                continue
            diff = 0
            for r, d in enumerate(PL_DIRS):
                for i in range(n):
                    ref = img[:, r * CANVAS:(r + 1) * CANVAS] if no == 0 else img[r * CANVAS:(r + 1) * CANVAS, i * CANVAS:(i + 1) * CANVAS]
                    diff += int(np.any(comp_fn(no, d, i) != ref, axis=2).sum())
            if best is None or diff < best[1]:
                best = (img, diff)
        return best[0] if best else None


def main():
    issues = []

    def issue(sev, code, text, where=None):
        issues.append({'severity': sev, 'code': code, 'text': text, **({'where': where} if where else {})})

    # ---------- catalogue / fixes ----------
    cat = json.load(open(CATALOG)) if os.path.exists(CATALOG) else None
    if cat is None:
        cat = {'format': 'snowstorm-pixellab-catalog', 'version': 1,
               'packs': [{'id': 'outfit1', 'file': 'paperdoll_outfit.zip', 'canonical': True}],
               'sets': {}}
    fixes = json.load(open(FIXES)) if os.path.exists(FIXES) else {}
    if os.path.exists(LEGACY_OVR):
        lo = json.load(open(LEGACY_OVR))
        fixes.setdefault('anchors', {}).update(lo.get('anchors', {}))
        for a, m in lo.get('release', {}).items():
            fixes.setdefault('release', {}).setdefault(a, {}).update(m)
    for k in ('offsets', 'anchors', 'release', 'locked', 'depth', 'noItem', 'itemModel', 'approved', 'eraseItem', 'loopFrom'):
        fixes.setdefault(k, {})

    packs = []
    for p in cat['packs']:
        f = os.path.join(SRC, p['file'])
        if not os.path.exists(f):
            issue('error', 'pack_missing', f"pack {p['id']}: {p['file']} not found")
            continue
        packs.append((p, Pack(f)))
    canon_p, P0 = next(((p, k) for p, k in packs if p.get('canonical')), packs[0])
    regen_used = P0.load_regen(os.path.join(SRC, 'regen'))
    fix_used = P0.load_fix(os.path.join(SRC, 'fix'))

    # ---------- inventory of the canonical pack + base ZIP ----------
    inv = {'packs': {}, 'animations': []}
    zb = zipfile.ZipFile(os.path.join(SRC, 'base_character.zip')) if os.path.exists(os.path.join(SRC, 'base_character.zip')) else None
    if zb:
        meta = json.loads(zb.read('metadata.json'))
        inv['base_zip'] = {'files': len(zb.namelist()), 'export_date': meta.get('export_date'), 'character': meta['states'][0]['character']}
    for no, pr in P0.prompts.items():
        inv['animations'].append({'no': no, 'folder': P0.folder.get(no), 'prompt': pr, 'frames': {CODE[d]: P0.nframes(no, d) for d in PL_DIRS}})

    nos = sorted({a[1] for a in ACTIONS})
    alpha_vals, sizes = Counter(), Counter()

    # garments present in the canonical pack, in paperdoll slot order
    canon_garments = [s for s in P0.slots if s['present'] and s['slot'] in SLOT_CAT]
    for s in P0.slots:
        if not s['present']:
            issue('warn', 'slot_missing', f"paperdoll.json declares slot \"{s['slot']}\" ({s['variant']}) but the ZIP has no files for it")

    def base0(no, d, i):
        return P0.get(no, d, 'base', i)

    def comp_canon(no, d, i):
        c = np.zeros((CANVAS, CANVAS, 4), np.uint8)
        for key in ['base'] + [s['key'] for s in canon_garments]:
            a = P0.get(no, d, key, i)
            if a is None:
                continue
            m = a[..., 3] > 0
            c[m] = a[m]
        return c

    for no in nos:
        for d in PL_DIRS:
            n = P0.nframes(no, d)
            if n == 0:
                issue('error', 'direction_missing', f'animation {no} {CODE[d]}: no frames')
            for i in range(n):
                for key in ['base'] + [s['key'] for s in canon_garments]:
                    a = P0.get(no, d, key, i)
                    if a is None:
                        issue('error', 'frame_missing', P0.path_of(no, d, key, i))
                        continue
                    sizes[a.shape[:2]] += 1
                    alpha_vals.update(np.unique(a[..., 3]).tolist())
    inv['png_sizes'] = {f'{w}x{h}': n for (h, w), n in sizes.items()}
    inv['alpha_values'] = sorted(alpha_vals)

    # ---------- palettes ----------
    rest_cols = set()
    for d in PL_DIRS:
        a = base0(0, d, 0)
        rest_cols |= set(map(tuple, a[a[..., 3] > 0][:, :3].tolist()))
    warm = {c for c in rest_cols if c[0] > c[1] >= c[2] and c[0] - c[2] >= 25}
    rest_keys = np.array(sorted((c[0] << 16) | (c[1] << 8) | c[2] for c in rest_cols), np.int64)
    warm_keys = np.array(sorted((c[0] << 16) | (c[1] << 8) | c[2] for c in warm), np.int64)
    skin = sorted([c for c in warm if c[0] >= 140 and c[0] - c[2] >= 45], key=lambda c: -(0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]))
    lum = [0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] for c in skin]
    skin_map = [[hexc(c), round((max(lum) - l) / (max(lum) - min(lum)), 3)] for c, l in zip(skin, lum)]

    # ---------- feet registration ----------
    def feet_mask(a, bot=None):
        m = a[..., 3] > 0
        ys = np.where(m.any(axis=1))[0]
        b = ys.max() if bot is None else bot
        out = np.zeros_like(m)
        out[max(0, b - 13):b + 1] = m[max(0, b - 13):b + 1]
        return out

    rest_feet = {d: feet_mask(base0(0, d, 0)) for d in PL_DIRS}
    rest_bot = {d: int(np.where((base0(0, d, 0)[..., 3] > 0).any(axis=1))[0].max()) for d in PL_DIRS}
    ground_y = max(rest_bot.values()) + 1

    def register(a, ref, rx=14, ry=8):
        m = a[..., 3] > 0
        best = (-1, 0, 0)
        rows = np.where(ref.any(axis=1))[0]
        r0, r1 = rows.min(), rows.max() + 1
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                s = shift(m, dx, dy)[r0:r1]
                r = ref[r0:r1]
                u = (s | r).sum()
                if not u:
                    continue
                iou = (s & r).sum() / u
                if iou > best[0]:
                    best = (iou, dx, dy)
        return best

    def register_body(a, b, r=12):
        ma, mb = a[..., 3] > 0, b[..., 3] > 0
        best = (-1, 0, 0)
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                s = shift(ma, dx, dy)
                u = (s | mb).sum()
                iou = (s & mb).sum() / u if u else 0
                if iou > best[0]:
                    best = (iou, dx, dy)
        return best

    # ---------- item detection on the base layer (with the full canonical outfit on top) ----------
    def detect(no, d, i):
        b = base0(no, d, i)
        al = b[..., 3] > 0
        cov = np.zeros(al.shape, bool)
        for s in canon_garments:
            g = P0.get(no, d, s['key'], i)
            if g is not None:
                cov |= g[..., 3] > 0
        exp = al & ~cov
        rgb = b[..., :3].astype(int)
        luma = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
        k = keyof(b[..., :3])
        wk = np.isin(k, warm_keys)
        rk = np.isin(k, rest_keys)
        white = rgb.min(axis=2) >= 225
        core = exp & ~wk & (luma >= 70) & (~rk | white)
        skinm = al & wk
        skin_n = ndimage.binary_dilation(skinm, structure=K8)
        lab, kk = ndimage.label(core, structure=K8)
        comps = []
        for j in range(1, kk + 1):
            m = lab == j
            if m.sum() < 8:
                continue
            ys, xs = np.where(m)
            if np.ptp(xs) < 2 or np.ptp(ys) < 2:
                continue
            ring = ndimage.binary_dilation(m, structure=K8) & exp & (luma < 70) & ~m & ~skin_n
            full = m | ring
            rest_of_body = al & ~full
            free = not (ndimage.binary_dilation(full, structure=K8, iterations=2) & rest_of_body).any()
            touch = int((ndimage.binary_dilation(full, structure=K8, iterations=2) & skinm).sum())
            comps.append({'core': int(m.sum()), 'px': int(full.sum()), 'cx': float(xs.mean()), 'cy': float(ys.mean()),
                          'bb': [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1], 'free': free, 'touch': touch,
                          'rgb': [int(v) for v in np.median(rgb[m], axis=0)], 'mask': full})
        # big exposed patch in body-grey (item drawn in the body palette, not separable)
        greyexp = exp & rk & ~wk & (luma >= 70) & ~white
        glab, gk = ndimage.label(greyexp, structure=K8)
        grey_big = max([int((glab == j).sum()) for j in range(1, gk + 1)] or [0])
        # exposed skin pieces (hands) – not the face (touches hair / headwear)
        head = np.zeros(al.shape, bool)
        for s in canon_garments:
            if SLOT_CAT[s['slot']] in ('hr', 'hat'):
                g = P0.get(no, d, s['key'], i)
                if g is not None:
                    head |= g[..., 3] > 0
        sl, sk = ndimage.label(exp & wk, structure=K8)
        hands = []
        head_n = ndimage.binary_dilation(head, structure=K8, iterations=3)
        pieces = []
        for j in range(1, sk + 1):
            m = sl == j
            if m.sum() < 6:
                continue
            pieces.append((m, bool((m & head_n).any())))
        face = max([p for p in pieces if p[1]], key=lambda p: p[0].sum(), default=None)   # the face: biggest piece at the head
        for m, at_head in pieces:
            if face is not None and m is face[0]:
                continue
            ys, xs = np.where(m)
            hands.append({'px': int(m.sum()), 'cx': float(xs.mean()), 'cy': float(ys.mean()), 'top': int(ys.min()), 'atHead': at_head})
        return comps, grey_big, hands, exp

    # ---------- canonical garments + fitted hair from PixelLab's own composite ----------
    fit = {}            # (no,d,i) -> fitted hair array (for the canonical hair + hat pair)
    hair_slot = next((s for s in canon_garments if s['slot'] == 'hair'), None)
    hat_slot = next((s for s in canon_garments if s['slot'] == 'head'), None)
    fit_stats = {'frames': 0, 'residual_px': 0, 'hair_px_removed': 0}
    if hair_slot and hat_slot:
        for no in nos:
            sheet = P0.sheet_for(no, comp_canon)
            if sheet is None:
                issue('warn', 'sheet_missing', f'animation {no}: no PixelLab outfit sheet – hair under the beanie not fitted')
                continue
            for r, d in enumerate(PL_DIRS):
                if (no, d) in P0.over:
                    continue                                # regenerated frames: PixelLab's sheet shows the old pose
                for i in range(P0.nframes(no, d)):
                    ref = sheet[:, r * CANVAS:(r + 1) * CANVAS] if no == 0 else sheet[r * CANVAS:(r + 1) * CANVAS, i * CANVAS:(i + 1) * CANVAS]
                    hr = P0.get(no, d, hair_slot['key'], i)
                    keep = (hr[..., 3] > 0) & np.all(ref == hr, axis=2)
                    f2 = np.zeros_like(hr)
                    f2[keep] = hr[keep]
                    fit[(no, d, i)] = f2
                    fit_stats['frames'] += 1
                    fit_stats['hair_px_removed'] += int((hr[..., 3] > 0).sum() - keep.sum())
                    c = comp_canon(no, d, i)
                    c2 = np.zeros_like(c)
                    for key in ['base'] + [s['key'] for s in canon_garments]:
                        a = f2 if key == hair_slot['key'] else P0.get(no, d, key, i)
                        m = a[..., 3] > 0
                        c2[m] = a[m]
                    fit_stats['residual_px'] += int(np.any(c2 != ref, axis=2).sum())
        # regenerated frames: fitted hair of the frame the garments were taken from, limited to the fitted hair layer
        for (no, d), (folder, m) in P0.over.items():
            src = m.get('hair_fit_from')
            for i in range(P0.nframes(no, d)):
                hr = P0.get(no, d, hair_slot['key'], i)
                f2 = np.zeros_like(hr)
                if src and tuple([src[0], src[1], src[2]]) in fit:
                    rf = fit[(src[0], src[1], src[2])]
                    keep = (hr[..., 3] > 0) & (rf[..., 3] > 0)
                    f2[keep] = hr[keep]
                else:
                    f2 = hr.copy()
                fit[(no, d, i)] = f2
                fit_stats['frames'] += 1

    # ---------- per action / direction / frame ----------
    acts = {}
    raw_geo = {}
    det = {}
    for code, no, loop, fps, item, nxt, policy in ACTIONS:
        n = P0.nframes(no, 'south')
        sel = [n - 1] if code == 'knocked_out' else list(range(n))
        acts[code] = {'src': no, 'prompt': P0.prompts.get(no), 'frames': len(sel), 'fps': fps, 'loop': loop, 'item': item, 'next': nxt,
                      'policy': policy, 'sel': sel, 'dirs': {}, 'release': {}}
        for d in PL_DIRS:
            for i in sel:
                if (no, d, i) not in det:
                    det[(no, d, i)] = detect(no, d, i)

    # offsets
    def main_piece(alpha):
        """largest 8-connected piece of an alpha mask = the figure; smaller detached pieces are balls / trails"""
        lab, n = ndimage.label(alpha, structure=K8)
        if n <= 1:
            return alpha
        sz = ndimage.sum(alpha, lab, range(1, n + 1))
        return lab == (1 + int(np.argmax(sz)))

    def body_only(no, d, i):
        """base frame without detected item pixels and without detached pieces (a ball or a motion trail on the
        ground must not count as a foot)"""
        b = base0(no, d, i).copy()
        for c in det[(no, d, i)][0]:
            b[c['mask']] = 0
        keep = main_piece(b[..., 3] > 0)
        b[~keep] = 0
        return b

    def soles(a, rows=6):
        m = a[..., 3] > 0
        ys = np.where(m.any(axis=1))[0]
        bot = ys.max()
        out = np.zeros_like(m)
        out[bot - rows + 1:bot + 1] = m[bot - rows + 1:bot + 1]
        return out, int(bot)

    def reg_x(a_mask, b_mask, r=10):
        best = (-1, 0)
        for dx in range(-r, r + 1):
            s_ = shift(a_mask, dx, 0)
            u = (s_ | b_mask).sum()
            iou = (s_ & b_mask).sum() / u if u else 0
            if iou > best[0]:
                best = (iou, dx)
        return best

    def auto_offsets(code, d):
        """whole-frame integer offsets.
        dy: the lowest body row (items excluded) is put on the ground line of the rest pose – no floating, no sinking.
        dx: the soles (lowest 6 rows) are registered to the previous corrected frame (chained), frame 0 to the rest
        pose, so a planted foot never slides. One-shots back to idle / loops are closed by at most 1 px per frame.
        walk: one constant offset for the whole cycle. getup: chained backwards from the last (standing) frame."""
        A = acts[code]
        no, sel, pol = A['src'], A['sel'], A['policy']
        if pol == 'rest':
            return [(0, 0, 1.0, 'rest')]
        frs = [body_only(no, d, i) for i in sel]
        rs, rb = soles(base0(0, d, 0))
        sol0 = [soles(f) for f in frs]
        dys = [rb - sb for (_, sb) in sol0]
        sol = [(shift(m, 0, dys[k]), rb) for k, (m, _) in enumerate(sol0)]      # soles on the ground line
        if pol == 'walk':
            # strides never match the standing feet: line up the upper body (head + torso rows) with the rest pose
            def upper_cx(a):
                m = a[..., 3] > 0
                ys = np.where(m.any(axis=1))[0]
                return np.where(m[ys.min():ys.min() + 40].any(axis=0))[0].mean()
            rc = upper_cx(base0(0, d, 0))
            mx = int(round(np.median([rc - upper_cx(f) for f in frs])))
            return [(mx, dys[k], 1.0, 'walk') for k in range(len(sel))]   # every stride frame stands on the ground line
        order = list(range(len(sel)))
        if pol == 'getup':
            order = order[::-1]
        if pol in ('fall', 'getup'):
            # lying frames: keep the body on the ground only while the feet are still the lowest point
            pass
        i0 = order[0]
        iou0, dx0 = reg_x(sol[i0][0], rs)
        cur = dx0 if iou0 >= 0.3 else 0
        res = {i0: [cur, dys[i0], iou0, 'rest']}
        prev = i0
        for k in order[1:]:
            a_ = shift(sol[k][0], cur, 0)
            b_ = shift(sol[prev][0], cur, 0)
            iou, dx = reg_x(a_, b_, 6)
            if iou >= 0.5 and abs(dx) >= 2:
                cur += dx
                res[k] = [cur, dys[k], iou, 'chain']
            else:
                res[k] = [cur, dys[k], iou, 'hold']
            prev = k
        out = [res[k] for k in range(len(sel))]
        if pol == 'stand' and (A['next'] == 'idle' or A['loop']):
            last = len(sel) - 1
            tgt = shift(sol[0][0], out[0][0], 0) if A['loop'] else rs
            iou, ex = reg_x(shift(sol[last][0], out[last][0], 0), tgt, 6)
            if iou >= 0.45 and ex and abs(ex) <= len(sel) - 1:
                st_ = abs(ex)
                for j in range(1, st_ + 1):
                    k = len(sel) - st_ - 1 + j
                    out[k][0] += int(round(ex * j / st_))
                    out[k][3] = 'close'
        if pol in ('fall', 'getup'):
            # lying: ground contact from the whole body is right as well (it lies on the snow)
            pass
        return [tuple(o) for o in out]

    offs_cache = {}
    for code in ['idle', 'walk', 'snow_pickup', 'snow_hold', 'snow_aim', 'snow_throw', 'hit', 'fall', 'knocked_out', 'getup', 'victory',
                 'cocoa_drink', 'sit', 'wave', 'basketball_pickup', 'basketball_dribble', 'basketball_shoot']:
        for d in PL_DIRS:
            if code == 'knocked_out':
                offs_cache[(code, d)] = [offs_cache[('fall', d)][-1]]
            else:
                offs_cache[(code, d)] = auto_offsets(code, d)

    # one-shots that lead into another action (pickup -> hold / dribble): close the last frames onto its first frame
    for code, A in acts.items():
        nxt = A['next']
        if A['policy'] != 'stand' or A['loop'] or nxt in (None, 'idle') or acts[nxt]['policy'] != 'stand':
            continue
        for d in PL_DIRS:
            o = [list(x) for x in offs_cache[(code, d)]]
            n = len(o)
            la = shift(body_only(A['src'], d, A['sel'][-1]), o[-1][0], o[-1][1])
            B = acts[nxt]
            o2 = offs_cache[(nxt, d)][0]
            fb = shift(body_only(B['src'], d, B['sel'][0]), o2[0], o2[1])
            (sa, _), (sb_, _) = soles(la), soles(fb)
            iou, ex = reg_x(sa, sb_, 8)
            if iou >= 0.5 and ex and abs(ex) <= n - 1:
                st_ = abs(ex)
                for j in range(1, st_ + 1):
                    k = n - st_ - 1 + j
                    o[k][0] += int(round(ex * j / st_))
                    o[k][3] = 'close'
            offs_cache[(code, d)] = [tuple(x) for x in o]

    # getup after fall: keep the lying body where the fall left it (whole getup shifted); the avatar's ground point moves
    # by the same amount when getup ends (rootMotion) so getup -> idle stays continuous as well
    root_motion = {}
    for d in PL_DIRS:
        fo = offs_cache[('fall', d)][-1]
        go = offs_cache[('getup', d)]
        fa = shift(base0(acts['fall']['src'], d, acts['fall']['sel'][-1]), fo[0], fo[1])
        gb = shift(base0(acts['getup']['src'], d, acts['getup']['sel'][0]), go[0][0], go[0][1])
        iou, dx, dy = register_body(gb, fa, 16)
        if iou >= 0.5 and (dx or dy):
            offs_cache[('getup', d)] = [(o[0] + dx, o[1] + dy, o[2], o[3] + '+root') for o in go]
            root_motion[CODE[d]] = [dx, dy]

    # ---------- items: model sprites ----------
    def comp_rgb_kind(c):
        r, g, b = c['rgb']
        if min(c['rgb']) >= 215:
            return 'snowball'
        if r - b >= 60 and r >= 140:
            return 'basketball'
        if b >= r:
            return 'mug'
        return 'other'

    def pick_model(kind, code):
        """approved model: fixes.itemModel['kind'] = 'action/dir/frame', else the most complete free / in-hand instance"""
        want = fixes['itemModel'].get(kind)
        cands = []
        for c2, A in acts.items():
            if A['item'] != kind or c2 in ('snow_pickup', 'basketball_pickup'):
                continue
            for d in PL_DIRS:
                for k, i in enumerate(A['sel']):
                    comps = det[(A['src'], d, i)][0]
                    for c in comps:
                        if comp_rgb_kind(c) != kind:
                            continue
                        x0, y0, x1, y1 = c['bb']
                        roundness = c['core'] / max(1, (x1 - x0) * (y1 - y0))
                        cands.append(((1 if c['free'] else 0), roundness, c['px'], f'{c2}/{CODE[d]}/{k}', c, A['src'], d, i))
        if not cands:
            return None
        if want:
            m = [x for x in cands if x[3] == want]
            if m:
                cands = m
        def aspect(x):
            bx = x[4]['bb']
            w, h = bx[2] - bx[0], bx[3] - bx[1]
            return max(w, h) / max(1, min(w, h))
        cands = [x for x in cands if aspect(x) <= 1.3 and x[4]['core'] >= 16] or cands
        sizes_ = sorted(x[2] for x in cands)
        med = sizes_[len(sizes_) // 2]
        cands.sort(key=lambda x: (-x[0], round(aspect(x), 1), abs(x[2] - med)))
        best = cands[0]
        c = best[4]
        b = base0(best[5], best[6], best[7])
        x0, y0, x1, y1 = c['bb']
        x0, y0, x1, y1 = max(0, x0 - 1), max(0, y0 - 1), min(CANVAS, x1 + 1), min(CANVAS, y1 + 1)
        crop = b[y0:y1, x0:x1].copy()
        crop[~c['mask'][y0:y1, x0:x1]] = 0
        bb = bbox(crop)
        crop = crop[bb[1]:bb[3], bb[0]:bb[2]]
        return {'img': crop, 'from': best[3], 'free': bool(best[0]), 'w': int(crop.shape[1]), 'h': int(crop.shape[0]), 'core': c['core']}

    os.makedirs(os.path.join(ROOT, 'items'), exist_ok=True)
    models = {}
    for kind in ('snowball', 'basketball', 'mug'):
        m = pick_model(kind, None)
        if m:
            Image.fromarray(m['img']).save(os.path.join(ROOT, 'items', kind + '.png'))
            models[kind] = {k: v for k, v in m.items() if k != 'img'}
        else:
            issue('error', 'item_model', f'no clean {kind} found to use as the item model')

    # ---------- frames: derived base, offsets, items, flags ----------
    regen = []

    def add_regen(code, d, k, reason, fixable_by=None):
        e = {'action': code, 'dir': CODE[d] if len(d) > 2 else d, 'frame': k, 'reason': reason}
        if e not in regen:
            regen.append(e)

    derived = {}           # (code,d,k) -> derived base array (only when changed)
    for code, A in acts.items():
        item = A['item']
        for d in PL_DIRS:
            dc = CODE[d]
            out = []
            offs = offs_cache[(code, d)]
            for k, i in enumerate(A['sel']):
                comps, grey_big, hands, exp = det[(A['src'], d, i)]
                key = f'{code}/{dc}/{k}'
                e = {'src': i, 'flags': []}
                dx, dy, iou, osrc = offs[k]
                if key in fixes['locked']:
                    lk = fixes['locked'][key]
                    dx, dy = lk.get('off', [dx, dy])
                    osrc = 'locked'
                elif key in fixes['offsets']:
                    dx, dy = fixes['offsets'][key]
                    osrc = 'manual'
                e['off'] = [int(dx), int(dy)]
                e['offSrc'] = osrc
                e['feetIoU'] = round(float(iou), 2)
                b = base0(A['src'], d, i)
                erase = np.zeros(b.shape[:2], bool)
                inhand = []
                for c in comps:
                    kind = comp_rgb_kind(c)
                    near_ground = c['bb'][3] >= rest_bot[d] - 3
                    if code == 'sit':
                        if c['px'] >= 60:
                            e['flags'].append('baked_furniture')
                        continue
                    if code == 'snow_pickup' and near_ground:
                        erase |= c['mask']
                        e['flags'].append('erased_ground_snow')
                        continue
                    if item is None:
                        if c['px'] >= 30:
                            e['flags'].append('unexpected_object')
                        continue
                    if c['free'] and code in THROWS:
                        erase |= c['mask']
                        e['flags'].append('erased_flying_ball')
                        continue
                    inhand.append(c)
                if code in THROWS:
                    # whatever is left detached from the figure in a throw frame (outline of a flying ball, a motion
                    # trail on the ground) is not part of the character: erase the whole detached piece
                    al = (b[..., 3] > 0) & ~erase
                    loose = al & ~main_piece(al)
                    if loose.any() and loose.sum() <= 300:
                        erase |= loose
                        e['flags'].append('erased_detached_piece')
                if key in fixes['eraseItem']:
                    # manual: an item drawn by PixelLab after it should have left the hand (e.g. a basketball drawn in flight)
                    # inside the given box: pixels in non-body colours + the outline left detached from the figure
                    x0, y0, x1, y1 = fixes['eraseItem'][key]
                    box = np.zeros(b.shape[:2], bool)
                    box[y0:y1 + 1, x0:x1 + 1] = True
                    al = b[..., 3] > 0
                    foreign = al & box & ~np.isin(keyof(b[..., :3]), rest_keys)
                    erase |= foreign
                    al2 = al & ~erase
                    loose = al2 & ~main_piece(al2) & ndimage.binary_dilation(box, structure=K8, iterations=2)
                    erase |= loose
                    e['flags'].append('erased_manual_item')
                if item and len([c for c in inhand if c['px'] >= 0.5 * models.get(item, {}).get('core', 40)]) > 1:
                    e['flags'].append('duplicate_item')
                    if item == 'basketball':
                        add_regen(code, d, k, 'two basketballs drawn in one frame')
                # item anchor
                it = None
                if item:
                    if inhand:
                        main = max(inhand, key=lambda c: c['px'])
                        if item in UNIFY:
                            for c in inhand:
                                erase |= c['mask']
                            if (A['src'], d) in P0.over and not P0.over[(A['src'], d)][1].get('interim'):
                                # regenerated frames: the drawn ball is larger than the model – also erase its outline and
                                # shading ring (neutral colours around the ball; warm finger pixels stay), then any crumbs
                                # left detached from the figure
                                rgb = b[..., :3].astype(int)
                                neutral = (rgb[..., 0] - rgb[..., 2]) < 25
                                near = ndimage.binary_dilation(erase, structure=K8, iterations=2) & (b[..., 3] > 0)
                                erase |= near & (neutral | (rgb.min(axis=2) >= 200))   # outline, shading and white remnants
                                al = (b[..., 3] > 0) & ~erase
                                loose = al & ~main_piece(al)
                                # crumbs left detached: neutral bits only – a hand that held the ball stays even when the
                                # erased ball was what joined it to the body (the model ball is drawn over it again)
                                lab_, n_ = ndimage.label(loose, structure=K8)
                                for j in range(1, n_ + 1):
                                    pc = lab_ == j
                                    if pc.sum() <= 6 or (neutral & pc).sum() >= 0.8 * pc.sum():
                                        erase |= pc
                                # give the hand its outline back where the (smaller) model ball will not cover it
                                ac = fixes['anchors'].get(key) or [main['cx'], main['cy']]
                                yy, xx = np.mgrid[0:b.shape[0], 0:b.shape[1]]
                                foot = (xx - ac[0]) ** 2 + (yy - ac[1]) ** 2 <= 5.5 ** 2
                                warm = (b[..., 3] > 0) & ~erase & ~neutral
                                dark = rgb.sum(axis=2) < 210
                                # ball drawn behind the hand (depth 'back'): the finger outline over the ball comes back too
                                behind = fixes['depth'].get(key) == 'back'
                                erase &= ~(dark & (np.ones_like(foot) if behind else ~foot) & ndimage.binary_dilation(warm, structure=K8))
                                e['flags'].append('erased_ball_outline')
                        it = {'kind': item, 'anchor': [int(round(main['cx'])), int(round(main['cy']))], 'src': 'detected', 'baked': item not in UNIFY}
                    elif grey_big >= 40 and code not in ('snow_aim',):
                        e['flags'].append('item_in_body_colours')
                        add_regen(code, d, k, f'{item} drawn in body colours – cannot be separated')
                if key in fixes['anchors']:
                    it = {'kind': item or 'hand', 'anchor': list(fixes['anchors'][key]), 'src': 'manual'}
                if key in fixes['locked'] and 'anchor' in fixes['locked'][key]:
                    la = fixes['locked'][key]['anchor']
                    it = None if la is None else {'kind': item or 'hand', 'anchor': list(la), 'src': 'locked'}
                if key in fixes['noItem']:
                    it = None
                e['item'] = it
                e['_hands'] = hands
                if erase.any():
                    nb = b.copy()
                    nb[erase] = 0
                    derived[(code, dc, k)] = nb
                    e['erased'] = int(erase.sum())
                out.append(e)
            A['dirs'][dc] = out

    # hand anchors where nothing was detected: interpolate in the same direction, else the hand that fits the action
    for code, A in acts.items():
        item = A['item']
        if not item:
            continue
        for dc, out in A['dirs'].items():
            have = [k for k, e in enumerate(out) if e['item']]
            for k, e in enumerate(out):
                if e['item'] or f'{code}/{dc}/{k}' in fixes['noItem']:
                    continue
                if code in THROWS:
                    continue                                    # filled after the release frames are known
                if code == 'snow_pickup':
                    continue                                    # the snowball appears in the hand only where it was drawn
                lo = max([j for j in have if j < k], default=None)
                hi = min([j for j in have if j > k], default=None)
                if lo is not None and hi is not None and hi - lo <= 3:
                    a0, a1, t = out[lo]['item']['anchor'], out[hi]['item']['anchor'], (k - lo) / (hi - lo)
                    e['item'] = {'kind': item, 'anchor': [int(round(a0[0] + (a1[0] - a0[0]) * t)), int(round(a0[1] + (a1[1] - a0[1]) * t))], 'src': 'interp'}
                elif e['_hands']:
                    ref = out[lo]['item']['anchor'] if lo is not None else (out[hi]['item']['anchor'] if hi is not None else None)
                    if ref:
                        h = min(e['_hands'], key=lambda h: (h['cx'] - ref[0]) ** 2 + (h['cy'] - ref[1]) ** 2)
                    elif code == 'snow_aim':
                        h = min(e['_hands'], key=lambda h: h['top'])
                    else:
                        h = max(e['_hands'], key=lambda h: h['px'])
                    e['item'] = {'kind': item, 'anchor': [int(round(h['cx'])), int(round(h['cy']))], 'src': 'hand'}
                else:
                    e['flags'].append('anchor_needed')

    # release frames: manual (fixes.release) > detection (last in-hand frame + 1)
    for code, kind in THROWS.items():
        A = acts[code]
        for dc, out in A['dirs'].items():
            have = [k for k, e in enumerate(out) if e['item'] and e['item']['src'] in ('detected', 'manual', 'locked')]
            auto = (have[-1] + 1) if have and have[-1] + 1 < len(out) else None
            man = fixes['release'].get(code, {}).get(dc)
            rel = man if man is not None else auto
            A['release'][dc] = rel
            A.setdefault('releaseSrc', {})[dc] = 'confirmed' if man is not None else ('auto' if auto is not None else 'missing')
            if rel is None:
                issue('warn', 'release_missing', f'{code} {dc}: release frame not set', f'{code}/{dc}')
                continue
            # before the release the ball is in the hand: fill missing anchors from the nearest hand
            last = None
            for k, e in enumerate(out):
                if k >= rel:
                    if e['item'] and e['item']['src'] not in ('manual', 'locked'):
                        e['item'] = None
                    continue
                if e['item']:
                    last = e['item']['anchor']
                    continue
                if e['_hands']:
                    h = min(e['_hands'], key=lambda h: ((h['cx'] - last[0]) ** 2 + (h['cy'] - last[1]) ** 2) if last else h['top'])
                    e['item'] = {'kind': kind, 'anchor': [int(round(h['cx'])), int(round(h['cy']))], 'src': 'hand'}
                    last = e['item']['anchor']
                else:
                    e['flags'].append('anchor_needed')
            if kind not in UNIFY:
                d_ = [p for p in PL_DIRS if CODE[p] == dc][0]
                for k in range(rel, len(out)):
                    if f'{code}/{dc}/{k}' in fixes['eraseItem']:
                        continue
                    if any(not c['free'] and c['px'] >= 40 for c in det[(A['src'], d_, out[k]['src'])][0]):
                        add_regen(code, d_, k, f'{kind} still drawn in the hands after the release frame {rel}')
            A['releaseAnchor'] = A.get('releaseAnchor', {})
            prev = out[rel - 1]['item'] if rel > 0 and out[rel - 1]['item'] else None
            A['releaseAnchor'][dc] = prev['anchor'] if prev else None

    # loops that raise into their pose once: fixes.loopFrom['action/dir'] = first frame of the loop (0-based)
    for key, l in fixes['loopFrom'].items():
        code, dc = key.split('/')
        if code in acts and acts[code]['loop'] and 0 < int(l) < acts[code]['frames']:
            acts[code].setdefault('loopFrom', {})[dc] = int(l)
    for code, A in acts.items():
        if A['item'] and A['item'] not in UNIFY:
            for out in A['dirs'].values():
                for e in out:
                    if e['item']:                       # mug / basketball stay as drawn (or hidden): never add the model on top
                        e['item']['baked'] = True
    # depth: in front of the garments unless the hand itself is hidden behind the body
    for code, A in acts.items():
        for dc, out in A['dirs'].items():
            for k, e in enumerate(out):
                if not e['item']:
                    continue
                key = f'{code}/{dc}/{k}'
                if key in fixes['depth']:
                    e['item']['depth'] = fixes['depth'][key]
                    continue
                d = [p for p in PL_DIRS if CODE[p] == dc][0]
                exp = det[(A['src'], d, e['src'])][3]
                x, y = e['item']['anchor']
                win = exp[max(0, y - 2):y + 3, max(0, x - 2):x + 3]
                e['item']['depth'] = 'front' if e['item']['src'] in ('detected', 'hand', 'manual', 'locked') or win.any() else 'mid'

    # ---------- regenerate list: things no offset / anchor can fix ----------
    for code in ('sit',):
        for dc, out in acts[code]['dirs'].items():
            for k, e in enumerate(out):
                if 'baked_furniture' in e['flags']:
                    add_regen(code, dc, k, 'chair / bench drawn into the base figure (prompt: invisible bench)')
    # visual review results kept in fixes.json -> review: {"action/dir/frame": "reason"}  (frame may be a range "4-7")
    for key, why in fixes.get('review', {}).items():
        code, dc, fr = key.split('/')
        a0, a1 = (fr.split('-') + [fr])[:2] if '-' in fr else (fr, fr)
        for k in range(int(a0), int(a1) + 1):
            add_regen(code, dc, k, why)
    # mirrored directions with the item / wave in the left hand
    mirrors = {}
    for code, A in acts.items():
        no = A['src']
        for p, q in (('east', 'west'), ('south-east', 'south-west'), ('north-east', 'north-west')):
            k = sum(np.array_equal(P0.get_raw(no, p, 'base', i)[:, ::-1], P0.get_raw(no, q, 'base', i)) for i in A['sel'])   # as exported (before pixel fixes)
            if k:
                mirrors.setdefault(code, []).append([CODE[q], CODE[p], int(k)])
                if A['item'] or code == 'wave':
                    for kk in range(len(A['sel'])):
                        add_regen(code, CODE[q], kk, f'mirror of {CODE[p]}: {"item" if A["item"] else "waving hand"} in the left hand' + (' (optional)' if code == 'wave' else ''))
    # fall -> getup that cannot be joined by an offset
    for dc in DC:
        fo, go = acts['fall']['dirs'][dc][-1], acts['getup']['dirs'][dc][0]
        d = [p for p in PL_DIRS if CODE[p] == dc][0]
        a = shift(base0(acts['getup']['src'], d, acts['getup']['sel'][0]), *go['off'])
        b = shift(base0(acts['fall']['src'], d, acts['fall']['sel'][-1]), *fo['off'])
        iou, rx, ry = register_body(a, b, 2)
        if iou < 0.5:
            add_regen('getup', dc, 0, f'first frame does not match the end of the fall (overlap {iou:.2f}) – pose differs, a joining frame is needed')

    # ---------- transitions before / after ----------
    def feet_res(a_code, a_k, b_code, b_k, dc, use_off):
        d = [p for p in PL_DIRS if CODE[p] == dc][0]
        A, B = acts[a_code], acts[b_code]
        ea, eb = A['dirs'][dc][a_k], B['dirs'][dc][b_k]
        fa = body_only(A['src'], d, A['sel'][a_k])
        fb = body_only(B['src'], d, B['sel'][b_k])
        if use_off:
            fa, fb = shift(fa, *ea['off']), shift(fb, *eb['off'])
            if a_code == 'getup' and dc in root_motion:
                fb = shift(fb, root_motion[dc][0], root_motion[dc][1])
        if a_code == 'fall' and b_code == 'getup':
            iou, dx, dy = register_body(fb, fa, 14)
            return float(iou), -int(dx), -int(dy)
        if 'walk' in (a_code, b_code):
            # a stride never matches standing feet: compare the upper body column and the ground contact
            def ucx(a):
                m = a[..., 3] > 0
                ys = np.where(m.any(axis=1))[0]
                return np.where(m[ys.min():ys.min() + 40].any(axis=0))[0].mean(), ys.max()
            (ca, ga), (cb, gb_) = ucx(fa), ucx(fb)
            return 1.0, int(round(cb - ca)), int(gb_ - ga)
        sa, ba_ = soles(fa)
        sb_, bb_ = soles(fb)
        iou, dx = reg_x(sb_, sa, 14)
        return float(iou), -int(dx), int(bb_ - ba_)

    pairs = [('idle', c) for c in REQUIRED if c not in ('idle', 'knocked_out', 'getup')] + [
        (c, 'idle') for c in ('walk', 'snow_throw', 'hit', 'getup', 'victory', 'cocoa_drink', 'wave', 'basketball_shoot', 'snow_hold')] + [
        ('snow_pickup', 'snow_hold'), ('snow_hold', 'snow_aim'), ('snow_aim', 'snow_throw'), ('fall', 'getup'),
        ('basketball_pickup', 'basketball_dribble'), ('basketball_dribble', 'basketball_shoot')]
    trans = []
    for a, b in pairs:
        row = {'from': a, 'to': b, 'before': {}, 'after': {}}
        for dc in DC:
            for use in (False, True):
                iou, dx, dy = feet_res(a, len(acts[a]['dirs'][dc]) - 1, b, 0, dc, use)
                row['after' if use else 'before'][dc] = [dx, dy, round(iou, 2)]
        def worst(m):
            return max(m.items(), key=lambda kv: abs(kv[1][0]) + abs(kv[1][1]))
        wb, wa = worst(row['before']), worst(row['after'])
        row['worstBefore'] = [wb[0]] + wb[1]
        row['worstAfter'] = [wa[0]] + wa[1]
        row['ok'] = all(abs(v[0]) + abs(v[1]) <= 1 or v[2] < 0.5 for v in row['after'].values())
        row['poseDiffers'] = [dc for dc, v in row['after'].items() if v[2] < 0.5]
        row['note'] = 'pose differs in ' + ','.join(row['poseDiffers']) + ' (different stance, not a slide)' if row['poseDiffers'] else ''
        trans.append(row)
        if not row['ok']:
            issue('warn', 'transition', f"{a} → {b}: after fixes worst {wa[0]} {wa[1][0]:+d},{wa[1][1]:+d} px (overlap {wa[1][2]})", f'{a}>{b}')

    # within-animation slides after fixes (stand policy)
    slides_before, slides_after = 0, 0
    for code, A in acts.items():
        if A['policy'] != 'stand':
            continue
        for dc, out in A['dirs'].items():
            d = [p for p in PL_DIRS if CODE[p] == dc][0]
            for k in range(1, len(out)):
                for use, cnt in ((False, 'b'), (True, 'a')):
                    fa = body_only(A['src'], d, A['sel'][k - 1])
                    fb = body_only(A['src'], d, A['sel'][k])
                    if use:
                        fa, fb = shift(fa, *out[k - 1]['off']), shift(fb, *out[k]['off'])
                    sa, ba_ = soles(fa)
                    sb_, bb_ = soles(fb)
                    iou, dx = reg_x(sb_, sa, 6)
                    dy = ba_ - bb_
                    if (iou >= 0.5 and abs(dx) >= 2) or abs(dy) >= 2:
                        if use:
                            slides_after += 1
                            out[k]['flags'].append(f'slide_{dx:+d}_{dy:+d}')
                        else:
                            slides_before += 1

    # ---------- atlases ----------
    os.makedirs(os.path.join(ROOT, 'atlas'), exist_ok=True)
    for f in os.listdir(os.path.join(ROOT, 'atlas')):
        os.remove(os.path.join(ROOT, 'atlas', f))
    P_hd, P_hdx = Packer(), Packer()
    for code, A in acts.items():
        for dc, out in A['dirs'].items():
            d = [p for p in PL_DIRS if CODE[p] == dc][0]
            for k, e in enumerate(out):
                e['L'] = {'hd': P_hd.add(base0(A['src'], d, e['src']))}
                if (code, dc, k) in derived:
                    r = P_hdx.add(derived[(code, dc, k)])
                    if r:
                        e['L']['hdx'] = r
                    else:
                        e['L']['hdx'] = 0
    atlas_meta = {}

    def finish(name, P, getters):
        img, rects = P.pack()
        Image.fromarray(img).save(os.path.join(ROOT, 'atlas', f'{name}.png'), optimize=True)
        atlas_meta[name] = {'file': f'pixellab/atlas/{name}.png', 'w': ATLAS_W, 'h': int(img.shape[0]), 'images': len(rects), 'bytes': int(ATLAS_W * img.shape[0] * 4)}
        for holder, key in getters:
            v = holder.get(key)
            if isinstance(v, list) and len(v) == 3:
                x, y, w, h = rects[v[0]]
                holder[key] = [x, y, w, h, v[1], v[2]]

    finish('hd', P_hd, [(e['L'], 'hd') for A in acts.values() for out in A['dirs'].values() for e in out])
    finish('hdx', P_hdx, [(e['L'], 'hdx') for A in acts.values() for out in A['dirs'].values() for e in out if 'hdx' in e['L']])

    # ---------- garment sets (all packs) ----------
    fdata_sets, fmap = [], {}
    fabric = json.load(open(os.path.join(AV, 'data', 'FigureData.json')))['palettes']
    pack_reports = {}

    def recolor_ramp(images):
        cnt = Counter()
        for a in images:
            m = a[..., 3] > 0
            cnt.update(map(tuple, a[m][:, :3].tolist()))
        groups = defaultdict(int)
        info = {}
        for c, n in cnt.items():
            r, g, b = [v / 255 for v in c]
            mx, mn = max(r, g, b), min(r, g, b)
            L = (mx + mn) / 2
            s = 0 if mx == mn else (mx - mn) / (1 - abs(2 * L - 1) + 1e-9)
            lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]
            if lum < 45 or lum > 235:
                continue                                    # outlines and white details stay as drawn
            if s < 0.15:
                grp = 'neutral'
            else:
                h = (np.degrees(np.arctan2(np.sqrt(3) * (g - b), 2 * r - g - b)) + 360) % 360
                grp = int(h // 30)
            groups[grp] += n
            info[c] = (grp, lum)
        if not groups:
            return []
        main = max(groups, key=groups.get)
        cols = sorted([c for c, (g, l) in info.items() if g == main], key=lambda c: info[c][1])
        lo, hi = info[cols[0]][1], info[cols[-1]][1]
        return [[hexc(c), round((info[c][1] - lo) / max(1, hi - lo), 3)] for c in cols]

    sets_cfg = cat['sets']
    for pcfg, PK in packs:
        rep = {'file': pcfg['file'], 'slots': [], 'baseMismatch': 0, 'baseCompared': 0, 'missing': [], 'animations': len(PK.folder)}
        # base must be the canonical base (pixel for pixel) for every frame the game uses
        if PK is not P0:
            for code, A in acts.items():
                for d in PL_DIRS:
                    for i in A['sel']:
                        a, b = PK.get(A['src'], d, 'base', i), base0(A['src'], d, i)
                        rep['baseCompared'] += 1
                        if a is None:
                            rep['missing'].append(f"base {code}/{CODE[d]}/{i}")
                        elif not np.array_equal(a, b):
                            rep['baseMismatch'] += 1
        for s in PK.slots:
            if not s['present'] or s['slot'] not in SLOT_CAT:
                continue
            catg = SLOT_CAT[s['slot']]
            sid = None
            for k, v in sets_cfg.items():
                if v.get('pack') == pcfg['id'] and v.get('variant') == s['variant']:
                    sid = k
            if sid is None:
                slug = ''.join(ch if ch.isalnum() else '_' for ch in s['variant'].split('_', 1)[-1].lower()).strip('_')
                sid = f"pl_{catg}_{slug}"[:40]
                sets_cfg[sid] = {'pack': pcfg['id'], 'variant': s['variant'], 'slot': s['slot'], 'cat': catg, 'name': s['name'],
                                 'status': 'pending', 'rarity': 'common', 'price': 0, 'colors': [1]}
            cfg = sets_cfg[sid]
            P = Packer()
            lib = {'atlas': None, 'cat': catg, 'frames': {}}
            missing, images = [], []
            for code, A in acts.items():
                lib['frames'][code] = {}
                for d in PL_DIRS:
                    arr = []
                    for k, i in enumerate(A['sel']):
                        a = PK.get(A['src'], d, s['key'], i)
                        if a is None:
                            missing.append(f'{code}/{CODE[d]}/{k}')
                            arr.append(None)
                            continue
                        images.append(a) if len(images) < 400 else None
                        arr.append(P.add(a))
                    lib['frames'][code][CODE[d]] = arr
            name = sid
            holders = [(lst, j) for fr in lib['frames'].values() for lst in fr.values() for j in range(len(lst))]
            img, rects = P.pack()
            Image.fromarray(img).save(os.path.join(ROOT, 'atlas', f'{name}.png'), optimize=True)
            atlas_meta[name] = {'file': f'pixellab/atlas/{name}.png', 'w': ATLAS_W, 'h': int(img.shape[0]), 'images': len(rects), 'bytes': int(ATLAS_W * img.shape[0] * 4)}
            for lst, j in holders:
                v = lst[j]
                if isinstance(v, list):
                    x, y, w, h = rects[v[0]]
                    lst[j] = [x, y, w, h, v[1], v[2]]
                elif v is None:
                    lst[j] = 0
            lib['atlas'] = name
            fmap[sid] = lib
            ramp = recolor_ramp(images)
            total = sum(len(A['sel']) for A in acts.values()) * 8
            rep['slots'].append({'set': sid, 'cat': catg, 'frames': total - len(missing), 'of': total, 'missing': missing[:50], 'missingCount': len(missing)})
            ent = {'id': sid, 'cat': catg, 'name': cfg.get('name', sid), 'nameFi': cfg.get('nameFi'), 'status': cfg.get('status', 'pending'),
                   'rarity': cfg.get('rarity', 'common'), 'price': cfg.get('price', 0), 'colors': cfg.get('colors', [1]),
                   'limit': cfg.get('limit'), 'pack': pcfg['id'], 'recolor': ramp, 'complete': not missing}
            if missing:
                issue('warn', 'garment_incomplete', f'{sid}: {len(missing)} frames missing', sid)
            fdata_sets.append(ent)
        if rep['baseMismatch']:
            issue('error', 'pack_base', f"pack {pcfg['id']}: base differs from the canonical base in {rep['baseMismatch']} frames – garments will not line up", pcfg['id'])
        pack_reports[pcfg['id']] = rep

    # fitted hair (canonical hair under canonical hat)
    hair_id = next((x['id'] for x in fdata_sets if x['cat'] == 'hr' and x['pack'] == canon_p['id']), None)
    hat_id = next((x['id'] for x in fdata_sets if x['cat'] == 'hat' and x['pack'] == canon_p['id']), None)
    if fit and hair_id and hat_id:
        P = Packer()
        lid = f'{hair_id}@{hat_id}'
        lib = {'atlas': None, 'cat': 'hr', 'fitFor': hat_id, 'frames': {}}
        for code, A in acts.items():
            lib['frames'][code] = {CODE[d]: [P.add(fit[(A['src'], d, i)]) for i in A['sel']] for d in PL_DIRS}
        img, rects = P.pack()
        an = 'hrfit_' + hair_id
        Image.fromarray(img).save(os.path.join(ROOT, 'atlas', f'{an}.png'), optimize=True)
        atlas_meta[an] = {'file': f'pixellab/atlas/{an}.png', 'w': ATLAS_W, 'h': int(img.shape[0]), 'images': len(rects), 'bytes': int(ATLAS_W * img.shape[0] * 4)}
        for fr in lib['frames'].values():
            for lst in fr.values():
                for j, v in enumerate(lst):
                    if isinstance(v, list):
                        x, y, w, h = rects[v[0]]
                        lst[j] = [x, y, w, h, v[1], v[2]]
                    else:
                        lst[j] = 0
        lib['atlas'] = an
        fmap[lid] = lib
        for x in fdata_sets:
            if x['id'] == hair_id:
                x['fitted'] = {hat_id: lid}

    # hair / headwear compatibility for every pair
    compat = []
    hairs = [x for x in fdata_sets if x['cat'] == 'hr']
    hats = [x for x in fdata_sets if x['cat'] == 'hat']
    for h in hairs:
        for t in hats:
            compat.append({'hair': h['id'], 'hat': t['id'], 'fitted': bool(h.get('fitted', {}).get(t['id']))})

    # ---------- write ----------
    for A in acts.values():
        for out in A['dirs'].values():
            for e in out:
                e.pop('_hands', None)
                if not e['flags']:
                    e.pop('flags')
        A.pop('sel')
    acts['getup']['rootMotion'] = root_motion
    manifest = {
        'format': 'snowstorm-pixellab', 'version': 2, 'canvas': {'w': CANVAS, 'h': CANVAS},
        'ground': {'x': int(round(np.mean([np.where(rest_feet[d].any(axis=0))[0].mean() for d in PL_DIRS]))), 'y': ground_y},
        'dirs': DC, 'engineDirs': ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'],
        'depth': {dc: DEPTH for dc in DC},
        'depthNote': 'PixelLab order (base, then paperdoll slots) verified pixel-exact; item_mid = between the base and the garments, item_front = on top',
        'skinMap': skin_map, 'atlas': {k: v for k, v in atlas_meta.items() if k in ('hd', 'hdx')},
        'items': models, 'unify': sorted(UNIFY), 'actions': acts, 'required': REQUIRED,
        'missing': ['gloves (hands slot declared, no PNGs)'] if not any(x['cat'] == 'gl' for x in fdata_sets) else [],
    }
    json.dump(manifest, open(os.path.join(ROOT, 'pixellab.json'), 'w'), separators=(',', ':'))
    cats = json.load(open(os.path.join(AV, 'data', 'FigureData.json')))['categories']
    fd = {'format': 'snowstorm-figuredata-pixellab', 'version': 1, 'note': 'Generated by tools/pixellab_build.py from catalog.json + packs. Edit catalog.json, not this file.',
          'categories': {k: v for k, v in cats.items()}, 'palettes': fabric, 'sets': fdata_sets, 'compat': compat}
    json.dump(fd, open(os.path.join(ROOT, 'FigureData.json'), 'w'), indent=1)
    json.dump({'format': 'snowstorm-figuremap-pixellab', 'version': 1, 'atlas': {k: v for k, v in atlas_meta.items() if k not in ('hd', 'hdx')}, 'libraries': fmap},
              open(os.path.join(ROOT, 'FigureMap.json'), 'w'), separators=(',', ':'))
    json.dump(cat, open(CATALOG, 'w'), indent=1)
    if not os.path.exists(FIXES):
        json.dump({k: {} for k in ('offsets', 'anchors', 'release', 'locked', 'depth', 'noItem', 'itemModel')}, open(FIXES, 'w'), indent=1)

    # report
    stats = Counter()
    for A in acts.values():
        for out in A['dirs'].values():
            for e in out:
                stats['frames'] += 1
                if e['off'] != [0, 0]:
                    stats['offset_frames'] += 1
                if e.get('erased'):
                    stats['derived_frames'] += 1
                    stats['erased_px'] += e['erased']
                if e.get('item'):
                    stats['item_' + e['item']['src']] += 1
                for f in e.get('flags', []):
                    stats['flag_' + f.split('_+')[0].split('_-')[0]] += 1
    regen.sort(key=lambda r: (REQUIRED.index(r['action']), DC.index(r['dir']), r['frame']))
    report = {'inventory': inv, 'issues': issues, 'issueCounts': dict(Counter(i['code'] for i in issues)), 'transitions': trans,
              'slides': {'before': slides_before, 'after': slides_after}, 'mirrors': mirrors, 'hairFit': fit_stats, 'compat': compat,
              'models': models, 'stats': dict(stats), 'regenerate': regen, 'regenFrames': regen_used, 'pixelFixes': fix_used, 'packs': pack_reports, 'atlas': atlas_meta,
              'release': {c: {'frames': acts[c]['release'], 'source': acts[c].get('releaseSrc')} for c in THROWS}}
    json.dump(report, open(os.path.join(ROOT, 'report.json'), 'w'), indent=1)
    print('stats', dict(stats))
    print('slides before/after', slides_before, slides_after, '| transitions ok', sum(t['ok'] for t in trans), '/', len(trans))
    print('regenerate', len(regen), Counter(r['reason'].split(':')[0][:40] for r in regen))
    print('models', models)
    print('release', {c: acts[c]['release'] for c in THROWS})


if __name__ == '__main__':
    main()
