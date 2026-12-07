"""Merge sprites imported in the Avatar Studio into the avatar build.

    python3 merge_imports.py store  package.json   # keep the package as a build source (tools/imports/)
    python3 merge_imports.py apply                 # write every stored package into avatar/ (files, metadata, atlases)

Build order: build3.py → cloth_build.py → merge_imports.py apply → pack_masters.py
A later package overrides an earlier one for the same slot (kind, item, animation, direction, frame).
"""
from PIL import Image
import numpy as np, json, os, sys, base64, io, glob, shutil
from build3 import OUTROOT, MW, MH, MFX, MFY, GH, clean_rgba, split, hip_x, anchors_of, save, despeck

STORE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'imports')
FOLDER = {'legs': 'pants', 'shoes': 'shoes', 'torso': 'jackets', 'gloves': 'gloves', 'hair': 'hair', 'hat': 'hats'}
LYING = {'fall', 'knocked_out', 'getup', 'hit'}

def png(data_url):
    if not data_url: return None
    raw = base64.b64decode(data_url.split(',', 1)[1])
    return np.array(Image.open(io.BytesIO(raw)).convert('RGBA'))

def on_master_canvas(a, kind):
    """an original that is not already on the 1024×1720 master canvas is aligned like the build does (shorts centre, feet on the ground)"""
    if a.shape[0] == MH and a.shape[1] == MW: return a
    a = clean_rgba(a)
    M = np.zeros((MH, MW, 4), np.uint8); ys, xs = np.where(a[:, :, 3] > 0)
    hx = hip_x(a) if kind == 'base' else (xs.min() + xs.max()) / 2
    ox, oy = int(round(MFX - hx)), int((MFY - 1) - ys.max())
    ok = (ys + oy >= 0) & (ys + oy < MH) & (xs + ox >= 0) & (xs + ox < MW)
    M[ys[ok] + oy, xs[ok] + ox] = a[ys[ok], xs[ok]]
    return M

def apply():
    pk = sorted(glob.glob(os.path.join(STORE, '*.json')))
    if not pk: print('no stored packages'); return
    meta = json.load(open(f'{OUTROOT}/metadata/base.json')); cloth = json.load(open(f'{OUTROOT}/metadata/clothing.json'))
    sprites = {}
    for p in pk:
        for s in json.load(open(p)).get('sprites', []):
            k = (s['kind'], s.get('item', ''), s['anim'], s['dir'], int(s['frame']), s.get('fxType', ''))
            sprites[k] = s
    n = 0
    for (kind, item, anim, d, f, fxt), s in sorted(sprites.items()):
        G = png(s['gamePng']); Mst = png(s.get('masterPng')); Hd = png(s.get('hidePng'))
        if kind == 'base':
            G, _ = despeck(G)
            gp = f'base/game/{anim}/{d}/{anim}_{d}_{f:02d}.png'; save(G, f'{OUTROOT}/{gp}')
            mp = None
            if Mst is not None: mp = f'base/master/{anim}/{d}/{anim}_{d}_{f:02d}.png'; save(on_master_canvas(Mst, 'base'), f'{OUTROOT}/{mp}')
            A = meta['animations'].setdefault(anim, {'frameMs': s.get('ms') or 120, 'loop': True, 'events': [], 'frames': 0, 'directions': {},
                                                     'canvas': [G.shape[1], GH], 'ground': [G.shape[1] // 2, 104], 'releaseFrame': None,
                                                     'layerOrder': 'engine.order()', 'requiredClothing': []})
            if s.get('ms'): A['frameMs'] = s['ms']
            D = A['directions'].get(d)
            if not D or D.get('source') != 'own': D = A['directions'][d] = {'source': 'own', 'frames': []}
            fr = D['frames']
            while len(fr) <= f: fr.append(None)
            anchors = s.get('anchors') or anchors_of(G, G.shape[1] // 2, 104)
            fr[f] = {'file': gp, 'master': mp, 'atlas': f'{anim}_{d}_{f:02d}', 'source': 'import: ' + (s.get('name') or ''), 'masterScale': s.get('masterScale'),
                     'canvas': [G.shape[1], GH], 'ground': s.get('ground') or [G.shape[1] // 2, 104], 'anchors': anchors, 'effects': [], 'bakedItem': None}
            A['frames'] = max(A['frames'], len(fr))
        elif kind == 'clothing':
            folder = s.get('folder') or FOLDER.get(s['slot'], s['slot'])
            root = f'clothing/{folder}/{item}'
            gp = f'{root}/game/{anim}/{d}/{anim}_{d}_{f:02d}.png'; save(G, f'{OUTROOT}/{gp}')
            rec = {'file': gp, 'master': None, 'atlas': f'{item}_{anim}_{d}_{f:02d}'}
            if Mst is not None: rec['master'] = f'{root}/master/{anim}/{d}/{anim}_{d}_{f:02d}.png'; save(on_master_canvas(Mst, 'clothing'), f'{OUTROOT}/{rec["master"]}')
            if Hd is not None:
                hp = f'{root}/game/{anim}/{d}/{anim}_{d}_{f:02d}_hide.png'; save(Hd, f'{OUTROOT}/{hp}')
                rec['hide'] = {'file': hp, 'master': None, 'atlas': rec['atlas'] + '_hide'}
            it = cloth['items'].setdefault(item, {'slot': s['slot'], 'name': s.get('itemName') or item, 'source': 'import', 'anims': {}})
            L = it['anims'].setdefault(anim, {}).setdefault(d, [])
            while len(L) <= f: L.append(None)
            L[f] = rec
        else:   # effect
            gp = f'effects/{anim}/game/{d}/{anim}_{d}_{f:02d}_{fxt or "fx"}.png'; save(G, f'{OUTROOT}/{gp}')
            mp = None
            if Mst is not None: mp = f'effects/{anim}/master/{d}/{anim}_{d}_{f:02d}_{fxt or "fx"}.png'; save(on_master_canvas(Mst, 'effect'), f'{OUTROOT}/{mp}')
            D = meta['animations'][anim]['directions'][d]
            D['frames'][f]['effects'].append({'type': fxt or 'fx', 'file': gp, 'master': mp, 'atlas': f'{anim}_{d}_{f:02d}_{fxt or "fx"}'})
        n += 1
    repack(meta, cloth)
    json.dump(meta, open(f'{OUTROOT}/metadata/base.json', 'w'), separators=(',', ':'))
    json.dump(cloth, open(f'{OUTROOT}/metadata/clothing.json', 'w'), separators=(',', ':'))
    print('merged', n, 'sprites from', len(pk), 'packages')

def repack(meta, cloth):
    """rebuild the game-size atlases from the files the metadata lists"""
    cells = []
    for a in meta['animations'].values():
        for D in a['directions'].values():
            for r in D.get('frames') or []:
                if not r: continue
                cells.append((r['atlas'], r['file']))
                for e in r.get('effects', []): cells.append((e['atlas'], e['file']))
    meta['atlas'] = pack(cells, 'atlas/base.png', 96)
    cc = []
    for it in cloth['items'].values():
        for dd in it['anims'].values():
            for L in dd.values():
                for r in L:
                    if not r: continue
                    cc.append((r['atlas'], r['file']))
                    if r.get('hide'): cc.append((r['hide']['atlas'], r['hide']['file']))
    cloth['atlas'] = pack(cc, 'atlas/clothing.png', 96)

def pack(cells, path, cw):
    seen = {}; [seen.setdefault(k, f) for k, f in cells]
    keys = list(seen); cols = 12; rows = (len(keys) + cols - 1) // cols
    at = np.zeros((rows * GH, cols * cw, 4), np.uint8); rect = {}
    for i, k in enumerate(keys):
        G = np.array(Image.open(f'{OUTROOT}/{seen[k]}').convert('RGBA')); r, c = divmod(i, cols)
        at[r * GH:r * GH + G.shape[0], c * cw:c * cw + G.shape[1]] = G; rect[k] = [c * cw, r * GH, G.shape[1], G.shape[0]]
    save(at, f'{OUTROOT}/{path}')
    return {'file': path, 'rects': rect}

if __name__ == '__main__':
    if len(sys.argv) >= 3 and sys.argv[1] == 'store':
        os.makedirs(STORE, exist_ok=True); dst = os.path.join(STORE, os.path.basename(sys.argv[2])); shutil.copy(sys.argv[2], dst); print('stored', dst)
    elif len(sys.argv) >= 2 and sys.argv[1] == 'apply': apply()
    else: print(__doc__)
