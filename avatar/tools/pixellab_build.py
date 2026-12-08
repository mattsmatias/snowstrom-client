#!/usr/bin/env python3
"""PixelLab avatar build (Snowstorm Avatar Engine, phase 1).

Reads the two original PixelLab exports straight from their ZIPs (never unpacked, never changed):
  avatar/pixellab/source/base_character.zip    – bald base figure, rotations + 15 animations
  avatar/pixellab/source/paperdoll_outfit.zip  – the same animations as a Paperdoll: base + 5 garment layers

Writes:
  avatar/pixellab/atlas/<layer>.png        lossless packed atlases (trimmed, deduplicated, no scaling)
  avatar/pixellab/items/<item>.png         canonical item sprites cut 1:1 from one PixelLab frame
  avatar/pixellab/pixellab.json            manifest: actions, directions, frames, atlas rects, anchors, flags
  avatar/pixellab/report.json              analysis: inventory, QA results, transitions, visual issues

Rules kept: pixels are copied 1:1 (alpha 0/255), nothing is scaled, rotated, smoothed or redrawn.
The only derived layer is `hrf` (hair fitted under the beanie), taken from PixelLab's own outfit composite.
Manual anchor overrides: avatar/pixellab/anchors_override.json (exported from the Avatar Studio).
"""
import hashlib, io, json, os, re, sys, zipfile
from collections import Counter, defaultdict
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', 'pixellab'))
SRC_BASE = os.path.join(ROOT, 'source', 'base_character.zip')
SRC_DOLL = os.path.join(ROOT, 'source', 'paperdoll_outfit.zip')
OVR = os.path.join(ROOT, 'anchors_override.json')

PL_DIRS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west']
CODE = {'south': 's', 'south-east': 'se', 'east': 'e', 'north-east': 'ne', 'north': 'n', 'north-west': 'nw', 'west': 'w', 'south-west': 'sw'}
ENGINE_DIRS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']          # engine.js order
# PixelLab slot folder -> Snowstorm FigureData category
SLOT = {'base': 'hd', 'bottoms': 'lg', 'shoes': 'sh', 'top': 'ch', 'hands': 'gl', 'hair': 'hr', 'head': 'hat'}
DEPTH = ['hd', 'lg', 'sh', 'ch', 'gl', 'hr', 'hat']                   # paperdoll.json slot order, base first
# Paperdoll animation number -> game action. Prompts checked one by one (see report.inventory).
ACTIONS = [
    # code,            folder no, loop,  fps, item,         next,         notes
    ('idle',            0,  True,  1,  None,         None,        'PixelLab rotations (static rest pose)'),
    ('walk',            1,  True,  8,  None,         None,        ''),
    ('snow_pickup',     2,  False, 10, None,         'snow_hold', 'prompt: no visible snowball'),
    ('snow_hold',      15,  True,  6,  'snowball',   None,        ''),
    ('snow_aim',        4,  True,  6,  'snowball',   None,        'holds the last frame'),
    ('snow_throw',      3,  False, 12, 'snowball',   'idle',      'release frame per direction'),
    ('hit',             5,  False, 12, None,         'idle',      ''),
    ('fall',            6,  False, 10, None,         'knocked_out', ''),
    ('knocked_out',     6,  True,  1,  None,         None,        'last frame of fall'),
    ('getup',           7,  False, 10, None,         'idle',      ''),
    ('victory',         8,  False, 10, None,         'idle',      ''),
    ('cocoa_drink',     9,  False, 8,  'mug',        'idle',      ''),
    ('sit',            10,  False, 8,  None,         None,        'ends seated, holds last frame'),
    ('wave',           11,  False, 10, None,         'idle',      ''),
    ('basketball_pickup', 12, False, 10, 'basketball', 'basketball_dribble', ''),
    ('basketball_dribble', 13, True, 12, 'basketball', None,      ''),
    ('basketball_shoot', 14, False, 12, 'basketball', 'idle',      'release frame per direction'),
]
REQUIRED = ['idle', 'walk', 'snow_pickup', 'snow_hold', 'snow_aim', 'snow_throw', 'hit', 'fall', 'knocked_out', 'getup',
            'victory', 'cocoa_drink', 'sit', 'wave', 'basketball_pickup', 'basketball_dribble', 'basketball_shoot']
CANVAS = 144
ATLAS_W = 2048


def png(z, name):
    return np.array(Image.open(io.BytesIO(z.read(name))).convert('RGBA'))


def bbox(a):
    m = a[..., 3] > 0
    if not m.any():
        return None
    ys, xs = np.where(m)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


class Packer:
    """Shelf packer, one atlas per layer. Identical images share one rect."""
    def __init__(self):
        self.items, self.by_hash = [], {}

    def add(self, a):
        b = bbox(a)
        if b is None:
            return None
        x0, y0, x1, y1 = b
        crop = a[y0:y1, x0:x1]
        h = hashlib.md5(crop.tobytes() + bytes([crop.shape[0], crop.shape[1] % 256])).hexdigest()
        if h not in self.by_hash:
            self.by_hash[h] = len(self.items)
            self.items.append(crop)
        return [self.by_hash[h], x0, y0]          # (index, offset x, offset y) – rect filled in pack()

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
        H = y + shelf
        H = 1 << (H - 1).bit_length() if H > 1 else 1
        img = np.zeros((H, ATLAS_W, 4), np.uint8)
        for i, (x, y, w, h) in enumerate(rects):
            img[y:y + h, x:x + w] = self.items[i]
        return img, rects


def main():
    for p in (SRC_BASE, SRC_DOLL):
        if not os.path.exists(p):
            sys.exit('missing source ' + p)
    zb, zd = zipfile.ZipFile(SRC_BASE), zipfile.ZipFile(SRC_DOLL)
    names_d = set(zd.namelist())
    meta = json.loads(zb.read('metadata.json'))
    doll = json.loads(zd.read('layers/paperdoll.json'))
    issues = []                      # (severity, code, text)

    def issue(sev, code, text):
        issues.append({'severity': sev, 'code': code, 'text': text})

    # ---------- inventory ----------
    adirs = sorted({n.split('/')[2] for n in names_d if n.startswith('layers/animations/') and n.count('/') >= 3},
                   key=lambda s: int(s.split('_')[0]))
    folder = {int(s.split('_')[0]): s for s in adirs}
    slots_declared = [s['name'] for s in doll['slots']]
    variant = {s['name']: s['variants'][0]['folder'].split('/')[1] for s in doll['slots']}   # e.g. 4_Pants_copy_this
    slot_dirs = {}
    for s in slots_declared:
        key = f"{s}__{variant[s]}"
        present = any(f'/{key}/' in n for n in names_d)
        slot_dirs[s] = key if present else None
        if not present:
            issue('warn', 'slot_missing', f'paperdoll.json declares slot "{s}" ({variant[s]}) but the ZIP has no files for it')
    inventory = {'base_zip': {'files': len(zb.namelist()), 'export_date': meta.get('export_date'), 'export_version': meta.get('export_version'),
                              'character': meta['states'][0]['character']},
                 'paperdoll_zip': {'files': len(names_d), 'size': doll['size'], 'directions': doll['directions'], 'slots': slots_declared,
                                   'present_slots': [s for s in slots_declared if slot_dirs[s]]},
                 'animations': []}
    for i, a in enumerate(doll['animations'], 1):
        inventory['animations'].append({'no': i, 'folder': folder.get(i), 'prompt': a['action'],
                                        'frames': {CODE[d]: len([n for n in names_d if n.startswith(f'layers/animations/{folder[i]}/{d}/base/') and n.endswith('.png')]) for d in PL_DIRS}})

    # base ZIP vs paperdoll base: identical?
    bm_anims = meta['states'][0]['frames']['animations']
    same, cmp = 0, 0
    first = {k: hashlib.md5(png(zb, v['south'][0]).tobytes()).hexdigest() for k, v in bm_anims.items()}
    base_zip_name = {}
    for no, f in folder.items():
        h = hashlib.md5(png(zd, f'layers/animations/{f}/south/base/00.png').tobytes()).hexdigest()
        m = [k for k, v in first.items() if v == h]
        base_zip_name[no] = m[0] if m else None
        if not m:
            issue('error', 'base_unmatched', f'animation {no} has no identical animation in the base ZIP')
            continue
        for d in PL_DIRS:
            for j, fn in enumerate(bm_anims[m[0]][d]):
                cmp += 1
                same += np.array_equal(png(zb, fn), png(zd, f'layers/animations/{f}/{d}/base/{j:02d}.png'))
    for d in PL_DIRS:
        cmp += 1
        same += np.array_equal(png(zb, meta['states'][0]['frames']['rotations'][d]), png(zd, f'layers/poses/base/{d}.png'))
    inventory['base_zip_vs_paperdoll_base'] = {'compared': cmp, 'identical': same}
    if same != cmp:
        issue('error', 'base_mismatch', f'{cmp - same} base frames differ between the two ZIPs')

    # ---------- load every frame ----------
    layers_present = ['base'] + [s for s in slots_declared if slot_dirs[s]]

    def layer_path(no, d, s, i):
        if no == 0:
            return f'layers/poses/base/{d}.png' if s == 'base' else f'layers/layers/{s}/{variant[s]}/base/{d}.png'
        key = 'base' if s == 'base' else slot_dirs[s]
        return f'layers/animations/{folder[no]}/{d}/{key}/{i:02d}.png'

    nframes = {0: {d: 1 for d in PL_DIRS}}
    for no, f in folder.items():
        nframes[no] = {d: len([n for n in names_d if n.startswith(f'layers/animations/{f}/{d}/base/') and n.endswith('.png')]) for d in PL_DIRS}
    frames = {}                                  # (no, d, i) -> {slot: array}
    alpha_vals, sizes = Counter(), Counter()
    for no in nframes:
        for d in PL_DIRS:
            if nframes[no][d] == 0:
                issue('error', 'direction_missing', f'animation {no} {d}: no frames')
            for i in range(nframes[no][d]):
                fr = {}
                for s in layers_present:
                    p = layer_path(no, d, s, i)
                    if p not in names_d:
                        issue('error', 'frame_missing', f'{p} missing')
                        continue
                    a = png(zd, p)
                    sizes[a.shape[:2]] += 1
                    alpha_vals.update(np.unique(a[..., 3]).tolist())
                    fr[s] = a
                    if s != 'base' and bbox(a) is None:
                        fr.setdefault('_empty', []).append(s)
                frames[(no, d, i)] = fr
        if len({nframes[no][d] for d in PL_DIRS}) > 1:
            issue('error', 'frame_count', f'animation {no}: different frame counts per direction {nframes[no]}')
    inventory['png_sizes'] = {f'{w}x{h}': n for (h, w), n in sizes.items()}
    inventory['alpha_values'] = sorted(alpha_vals)
    if set(alpha_vals) - {0, 255}:
        issue('warn', 'alpha', f'semi-transparent pixels found: {sorted(set(alpha_vals) - {0, 255})[:10]}')

    # ---------- hair fitted under the beanie (from PixelLab's own outfit composite) ----------
    sheets = [n for n in names_d if n.startswith('with the outfit/') and n.endswith('.png')]
    sheet_img = {n: png(zd, n) for n in sheets}

    def composite(fr, use=None):
        c = np.zeros((CANVAS, CANVAS, 4), np.uint8)
        for s in layers_present:
            a = fr.get(s if not (use and s == 'hair') else '_hrf') if (use and s == 'hair') else fr.get(s)
            if a is None:
                continue
            m = a[..., 3] > 0
            c[m] = a[m]
        return c

    def grid(no, d, i, img):
        r = PL_DIRS.index(d)
        if img.shape[0] == CANVAS:                 # rotations: one row, column = direction
            return img[:, r * CANVAS:(r + 1) * CANVAS]
        return img[r * CANVAS:(r + 1) * CANVAS, i * CANVAS:(i + 1) * CANVAS]

    sheet_of = {}
    for no in nframes:
        n = nframes[no]['south']
        best = None
        for sn, img in sheet_img.items():
            if img.shape[1] != (CANVAS * 8 if no == 0 else CANVAS * n) or img.shape[0] != (CANVAS if no == 0 else CANVAS * 8):
                continue
            diff = sum(int(np.any(composite(frames[(no, d, i)]) != grid(no, d, i, img), axis=2).sum()) for d in PL_DIRS for i in range(n))
            if best is None or diff < best[1]:
                best = (sn, diff)
        sheet_of[no] = best[0] if best else None
        if not best:
            issue('warn', 'sheet_missing', f'animation {no}: no PixelLab outfit sheet – hair under beanie not fitted')
    fit_stats = {'hair_px_removed': 0, 'frames': 0, 'residual_px': 0}
    for (no, d, i), fr in frames.items():
        hr = fr.get('hair')
        if hr is None:
            continue
        sh = sheet_of.get(no)
        if not sh:
            fr['_hrf'] = hr
            continue
        ref = grid(no, d, i, sheet_img[sh])
        keep = (hr[..., 3] > 0) & np.all(ref == hr, axis=2)
        f2 = np.zeros_like(hr)
        f2[keep] = hr[keep]
        fr['_hrf'] = f2
        fit_stats['hair_px_removed'] += int((hr[..., 3] > 0).sum() - keep.sum())
        fit_stats['frames'] += 1
        fit_stats['residual_px'] += int(np.any(composite(fr, use=True) != ref, axis=2).sum())

    # ---------- geometry ----------
    def geo(a):
        m = a[..., 3] > 0
        ys, xs = np.where(m)
        bot = int(ys.max())
        return {'top': int(ys.min()), 'bot': bot, 'h': int(bot - ys.min() + 1), 'fx': round(float(xs[ys >= bot - 3].mean()), 1)}
    rest = {d: geo(frames[(0, d, 0)]['base']) for d in PL_DIRS}
    ground_y = max(r['bot'] for r in rest.values()) + 1
    ground_x = int(round(np.mean([r['fx'] for r in rest.values()])))

    # rest palette (body colours only – the rotations hold no items)
    rest_cols = set()
    for d in PL_DIRS:
        a = frames[(0, d, 0)]['base']
        rest_cols |= set(map(tuple, a[a[..., 3] > 0][:, :3].tolist()))
    skin = sorted([c for c in rest_cols if c[0] >= 140 and c[0] > c[1] > c[2] and c[0] - c[2] >= 45],
                  key=lambda c: -(0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]))
    lum = [0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] for c in skin]
    lo, hi = min(lum), max(lum)
    skin_map = [['#%02x%02x%02x' % c, round((hi - l) / (hi - lo), 3)] for c, l in zip(skin, lum)]

    # ---------- items in the base layer ----------
    def item_blobs(a):
        m = a[..., 3] > 0
        rgb = a[..., :3].astype(int)
        white = m & (rgb.min(axis=2) >= 225)
        foreign = np.zeros_like(m)
        ys, xs = np.where(m)
        for y, x in zip(ys, xs):
            if tuple(a[y, x, :3]) not in rest_cols:
                foreign[y, x] = True
        cand = white | foreign
        lab, k = ndimage.label(cand, structure=np.ones((3, 3)))
        out = []
        for j in range(1, k + 1):
            yy, xx = np.where(lab == j)
            if len(yy) < 8:
                continue
            col = a[yy, xx, :3].mean(0)
            out.append({'n': int(len(yy)), 'cx': int(round(xx.mean())), 'cy': int(round(yy.mean())),
                        'bb': [int(xx.min()), int(yy.min()), int(xx.max()) + 1, int(yy.max()) + 1],
                        'rgb': [int(v) for v in col], 'foreign': int(foreign[yy, xx].sum())})
        return out

    ovr_all = json.load(open(OVR)) if os.path.exists(OVR) else {}
    ovr = ovr_all.get('anchors', {})
    ovr_rel = ovr_all.get('release', {})

    # ---------- atlases ----------
    atlas_layers = ['hd', 'lg', 'sh', 'ch', 'hr', 'hrf', 'hat']
    src_of = {'hd': 'base', 'lg': 'bottoms', 'sh': 'shoes', 'ch': 'top', 'hr': 'hair', 'hrf': '_hrf', 'hat': 'head'}
    packers = {l: Packer() for l in atlas_layers}
    acts, flags_all = {}, []
    for code, no, loop, fps, item, nxt, note in ACTIONS:
        n = nframes[no]['south']
        sel = [n - 1] if code == 'knocked_out' else list(range(n))
        A = {'src': no, 'prompt': None if no == 0 else doll['animations'][no - 1]['action'], 'baseZip': base_zip_name.get(no),
             'frames': len(sel), 'fps': fps, 'loop': loop, 'item': item, 'next': nxt, 'note': note, 'dirs': {}, 'release': {}}
        for d in PL_DIRS:
            out = []
            for i in sel:
                fr = frames[(no, d, i)]
                e = {'L': {}, 'src': i}
                for l in atlas_layers:
                    a = fr.get(src_of[l])
                    if a is None:
                        continue
                    r = packers[l].add(a)
                    if r:
                        e['L'][l] = r
                blobs = item_blobs(fr['base'])
                g = geo(fr['base'])
                fl = []
                kind = None
                if blobs:
                    big = max(blobs, key=lambda b: b['n'])
                    near_ground = big['bb'][3] >= ground_y - 3 and big['cy'] > g['top'] + 0.75 * g['h']
                    if code == 'sit' and big['foreign'] > 300:
                        fl.append('artifact_chair'); kind = 'chair'
                    elif code == 'snow_pickup' and near_ground:
                        fl.append('snow_on_ground'); kind = 'snow'
                    elif code == 'snow_pickup':
                        fl.append('item_in_pickup'); kind = 'snowball'
                    elif item:
                        kind = item
                    elif big['n'] >= 12:
                        fl.append('unexpected_object'); kind = 'unknown'
                    if kind:
                        e['item'] = {'kind': kind, 'baked': True, 'px': big['n'], 'anchor': [big['cx'], big['cy']], 'auto': True, 'bb': big['bb']}
                    whites = [b for b in blobs if min(b['rgb']) >= 225 and b['n'] >= 8]
                    if len(whites) > 1 and item == 'snowball':
                        fl.append('duplicate_snowball')
                elif item and code not in ('snow_throw', 'basketball_shoot'):
                    fl.append('item_not_found')
                if fr.get('_empty'):
                    fl.append('empty_layer:' + ','.join(SLOT[s] for s in fr['_empty']))
                key = f'{code}/{CODE[d]}/{len(out)}'
                if key in ovr:
                    e.setdefault('item', {'kind': item or 'hand', 'baked': False})
                    e['item']['anchor'] = ovr[key]
                    e['item']['auto'] = False
                gd = {'bot': g['bot'], 'fx': g['fx'], 'h': g['h']}
                e['g'] = gd
                if fl:
                    e['flags'] = fl
                    flags_all.append((code, CODE[d], len(out), fl))
                out.append(e)
            A['dirs'][CODE[d]] = out
            if code in ('snow_throw', 'basketball_shoot'):
                have = [k for k, e in enumerate(out) if e.get('item')]
                A['release'][CODE[d]] = (have[-1] + 1) if have and have[-1] + 1 < len(out) else None
                if CODE[d] in ovr_rel.get(code, {}):
                    A['release'][CODE[d]] = ovr_rel[code][CODE[d]]
                if A['release'][CODE[d]] is None:
                    issue('warn', 'release_unknown', f'{code} {CODE[d]}: release frame not detected – set it in the Studio')
        acts[code] = A

    os.makedirs(os.path.join(ROOT, 'atlas'), exist_ok=True)
    atlas_meta = {}
    for l, p in packers.items():
        img, rects = p.pack()
        Image.fromarray(img).save(os.path.join(ROOT, 'atlas', f'{l}.png'), optimize=True)
        atlas_meta[l] = {'file': f'pixellab/atlas/{l}.png', 'w': ATLAS_W, 'h': img.shape[0], 'images': len(rects)}
        for A in acts.values():
            for out in A['dirs'].values():
                for e in out:
                    if l in e['L'] and len(e['L'][l]) == 3:
                        idx, ox, oy = e['L'][l]
                        x, y, w, h = rects[idx]
                        e['L'][l] = [x, y, w, h, ox, oy]

    # ---------- canonical item sprites (cut 1:1 from one frame, nothing drawn) ----------
    os.makedirs(os.path.join(ROOT, 'items'), exist_ok=True)
    item_src = {}
    def cut(code, d, k, name):
        e = acts[code]['dirs'][d][k]
        if not e.get('item'):
            return
        x0, y0, x1, y1 = e['item']['bb']
        a = frames[(acts[code]['src'], [p for p in PL_DIRS if CODE[p] == d][0], e['src'])]['base']
        lab = np.zeros(a.shape[:2], bool)
        rgb = a[..., :3].astype(int)
        m = a[..., 3] > 0
        sub = (m & ((rgb.min(axis=2) >= 225) | np.array([[tuple(a[y, x, :3]) not in rest_cols for x in range(CANVAS)] for y in range(CANVAS)])))[y0:y1, x0:x1]
        crop = a[y0:y1, x0:x1].copy()
        crop[~sub] = 0
        Image.fromarray(crop).save(os.path.join(ROOT, 'items', name + '.png'))
        item_src[name] = {'from': f'{code}/{d}/{k}', 'w': x1 - x0, 'h': y1 - y0, 'note': 'colour-detected pixels only; outline pixels shared with the body palette are not included'}
    def biggest(code, kind):
        best = None
        for d, out in acts[code]['dirs'].items():
            for k, e in enumerate(out):
                it = e.get('item')
                if it and it['kind'] == kind and (best is None or it['px'] > best[0]):
                    best = (it['px'], d, k)
        return best
    for code, kind in (('snow_hold', 'snowball'), ('basketball_dribble', 'basketball'), ('cocoa_drink', 'mug')):
        b = biggest(code, kind)
        if b:
            cut(code, b[1], b[2], kind)

    # ---------- item consistency (size / colour per action and direction) ----------
    consistency = {}
    for code, A in acts.items():
        if not A['item']:
            continue
        per = {}
        for d, out in A['dirs'].items():
            px = [e['item']['px'] for e in out if e.get('item')]
            cols = [tuple(e['item'].get('rgb', [])) for e in out if e.get('item')]
            per[d] = {'detected': len(px), 'of': len(out), 'px_min': min(px) if px else 0, 'px_max': max(px) if px else 0}
        consistency[code] = per

    # ---------- mirrored directions ----------
    mirrors = {}
    for code, A in acts.items():
        no = A['src']
        for p, q in (('east', 'west'), ('south-east', 'south-west'), ('north-east', 'north-west')):
            k = sum(np.array_equal(frames[(no, p, i)]['base'][:, ::-1], frames[(no, q, i)]['base']) for i in range(nframes[no]['south']))
            if k:
                mirrors.setdefault(code, []).append(f'{CODE[q]}={CODE[p]} mirrored ({k}/{nframes[no]["south"]})')
    for code, m in mirrors.items():
        if acts[code]['item'] or code == 'wave':
            issue('warn', 'mirrored_hand', f'{code}: ' + '; '.join(m) + ' – the right hand becomes the left hand in the mirrored directions')

    # ---------- transitions (no jump / slide / size change) ----------
    def edge(code, d, which):
        A = acts[code]
        out = A['dirs'][CODE[d]]
        return out[0 if which == 'first' else -1]['g']
    trans = []
    pairs = [('idle', c) for c in REQUIRED if c not in ('idle', 'knocked_out', 'getup')] + [
        (c, 'idle') for c in ('walk', 'snow_throw', 'hit', 'getup', 'victory', 'cocoa_drink', 'wave', 'basketball_shoot', 'snow_hold')] + [
        ('snow_pickup', 'snow_hold'), ('snow_hold', 'snow_aim'), ('snow_aim', 'snow_throw'), ('fall', 'getup'),
        ('basketball_pickup', 'basketball_dribble'), ('basketball_dribble', 'basketball_shoot')]
    for a, b in pairs:
        worst = None
        for d in PL_DIRS:
            ga, gb = edge(a, d, 'last'), edge(b, d, 'first')
            dy, dx, dh = gb['bot'] - ga['bot'], round(gb['fx'] - ga['fx'], 1), gb['h'] - ga['h']
            sc = abs(dy) + abs(dx) + abs(dh) / 3
            if worst is None or sc > worst[0]:
                worst = (sc, CODE[d], dy, dx, dh)
        ok = worst[0] <= 3
        trans.append({'from': a, 'to': b, 'ok': ok, 'worst_dir': worst[1], 'ground_dy': worst[2], 'feet_dx': worst[3], 'height_dh': worst[4]})
    for t in trans:
        if not t['ok']:
            issue('warn', 'transition', f"{t['from']} → {t['to']}: worst {t['worst_dir']} ground {t['ground_dy']:+d} px, feet {t['feet_dx']:+} px, height {t['height_dh']:+d} px")

    # in-animation slide (feet drift between consecutive frames, standing actions)
    standing = ('snow_hold', 'snow_aim', 'wave', 'victory', 'cocoa_drink', 'hit', 'basketball_dribble', 'snow_throw', 'basketball_shoot')
    for code in standing:
        for d, out in acts[code]['dirs'].items():
            bots = [e['g']['bot'] for e in out]
            if max(bots) - min(bots) > 2:
                issue('info', 'ground_change', f'{code} {d}: feet line moves {max(bots) - min(bots)} px inside the animation')

    for code, d, k, fl in flags_all:
        for f in fl:
            if f in ('artifact_chair', 'snow_on_ground', 'duplicate_snowball', 'unexpected_object'):
                issue('warn', f, f'{code} {d} frame {k}')
    # summarise noisy flags
    issues_sum = Counter(i['code'] for i in issues)

    # ---------- hair / beanie compatibility ----------
    hair_compat = {}
    for d in PL_DIRS:
        fr = frames[(0, d, 0)]
        hr, hat = fr['hair'][..., 3] > 0, fr['head'][..., 3] > 0
        hrf = fr['_hrf'][..., 3] > 0
        hair_compat[CODE[d]] = {'hair_px': int(hr.sum()), 'under_hat': int((hr & hat).sum()), 'outside_hat_raw': int((hr & ~hat).sum()),
                                'outside_hat_fitted': int((hrf & ~hat).sum())}

    missing = []
    if not slot_dirs.get('hands'):
        missing.append('gloves / hands layer (declared in paperdoll.json, no PNGs)')
    missing.append('idle: only a static rest pose (rotations); no breathing idle animation')
    manifest = {
        'format': 'snowstorm-pixellab', 'version': 1,
        'canvas': {'w': CANVAS, 'h': CANVAS}, 'ground': {'x': ground_x, 'y': ground_y},
        'dirs': [CODE[d] for d in PL_DIRS], 'engineDirs': ENGINE_DIRS,
        'depth': {CODE[d]: [l for l in DEPTH] for d in PL_DIRS},
        'depthNote': 'PixelLab draws base, then slots in paperdoll order; verified pixel-exact against PixelLab outfit sheets',
        'layers': {'hd': 'Base figure', 'lg': 'Trousers', 'sh': 'Shoes', 'ch': 'Jackets & tops', 'gl': 'Gloves', 'hr': 'Hair', 'hrf': 'Hair (fitted under headwear)', 'hat': 'Headwear'},
        'sets': {'hd': [{'id': 'pl_base', 'name': 'PixelLab base'}], 'lg': [{'id': 'pl_pants', 'name': 'Pants (PixelLab)'}], 'sh': [{'id': 'pl_shoes', 'name': 'Shoes (PixelLab)'}],
                 'ch': [{'id': 'pl_jacket', 'name': 'Jacket (PixelLab)'}], 'hr': [{'id': 'pl_hair', 'name': 'Hair (PixelLab)'}], 'hat': [{'id': 'pl_beanie', 'name': 'Beanie (PixelLab)'}], 'gl': []},
        'skinMap': skin_map, 'atlas': atlas_meta, 'items': item_src, 'actions': acts, 'required': REQUIRED, 'missing': missing,
    }
    json.dump(manifest, open(os.path.join(ROOT, 'pixellab.json'), 'w'), separators=(',', ':'))
    report = {'inventory': inventory, 'issues': issues, 'issueCounts': dict(issues_sum), 'transitions': trans, 'mirrors': mirrors,
              'itemConsistency': consistency, 'hairFit': fit_stats, 'hairCompat': hair_compat, 'rest': {CODE[d]: rest[d] for d in PL_DIRS},
              'ground': manifest['ground'], 'atlas': atlas_meta, 'missing': missing, 'sheets': {str(k): v for k, v in sheet_of.items()}}
    json.dump(report, open(os.path.join(ROOT, 'report.json'), 'w'), indent=1)
    print('actions', len(acts), 'atlas', {l: (m['h'], m['images']) for l, m in atlas_meta.items()})
    print('hair fit', fit_stats, 'issues', dict(issues_sum))


if __name__ == '__main__':
    main()
