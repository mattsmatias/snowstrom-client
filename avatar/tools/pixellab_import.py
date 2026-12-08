#!/usr/bin/env python3
"""Import a PixelLab Paperdoll export (ZIP) as a new garment pack.

  python3 tools/pixellab_import.py path/to/export.zip [--id winter2] [--dry-run]
  python3 tools/pixellab_import.py --approve pl_ch_red_parka [--rarity rare --price 40 --colors 1,2,3]
  python3 tools/pixellab_import.py --reject pl_ch_red_parka
  python3 tools/pixellab_import.py --list

What it does (see pixellab/IMPORT.md):
  1. reads layers/paperdoll.json from the ZIP (the original file is copied, never changed)
  2. finds the garment slots -> Snowstorm categories (bottoms→lg, shoes→sh, top→ch, hands→gl, hair→hr, head→hat)
  3. finds directions, animations and frame counts and matches every animation to the game actions
  4. checks compatibility with the base figure: canvas size, 8 directions, and the pack's own base layer must be
     pixel-identical to the canonical base in every frame the game uses (otherwise the garment cannot line up)
  5. lists missing frames per garment
  6. registers the pack + its sets in pixellab/catalog.json with status "pending" and rebuilds (atlas, FigureData,
     FigureMap) – pending sets show in the Avatar Studio for approval and never in the Locker / shop
"""
import argparse, io, json, os, shutil, subprocess, sys, zipfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', 'pixellab'))
SRC = os.path.join(ROOT, 'source')
CATALOG = os.path.join(ROOT, 'catalog.json')
SLOT_CAT = {'bottoms': 'lg', 'shoes': 'sh', 'top': 'ch', 'hands': 'gl', 'hair': 'hr', 'head': 'hat'}
DIRS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west']


def png(z, n):
    return np.array(Image.open(io.BytesIO(z.read(n))).convert('RGBA'))


def inspect(path, canon_path):
    z = zipfile.ZipFile(path)
    names = set(z.namelist())
    out = {'file': os.path.basename(path), 'errors': [], 'warnings': [], 'slots': [], 'animations': [], 'directions': []}
    if 'layers/paperdoll.json' not in names:
        out['errors'].append('not a PixelLab Paperdoll export: layers/paperdoll.json missing')
        return out
    doll = json.loads(z.read('layers/paperdoll.json'))
    out['size'] = doll.get('size')
    if doll.get('size') != {'width': 144, 'height': 144}:
        out['errors'].append(f"canvas {doll.get('size')} – the base figure uses 144×144")
    out['directions'] = doll.get('directions', [])
    if sorted(out['directions']) != sorted(DIRS):
        out['errors'].append(f"directions {out['directions']} – all 8 are needed")
    for s in doll['slots']:
        for v in s['variants']:
            vf = v['folder'].split('/')[1]
            key = f"{s['name']}__{vf}"
            n = len([x for x in names if f'/{key}/' in x and x.endswith('.png')])
            cat = SLOT_CAT.get(s['name'])
            out['slots'].append({'slot': s['name'], 'category': cat, 'variant': vf, 'name': v['name'], 'pngs': n})
            if cat is None:
                out['warnings'].append(f"slot {s['name']} has no Snowstorm category")
            if n == 0:
                out['warnings'].append(f"slot {s['name']} ({vf}) declared but has no PNGs")
    # animations vs the canonical pack: match by prompt text, then compare the base layer pixel for pixel
    cz = zipfile.ZipFile(canon_path)
    cdoll = json.loads(cz.read('layers/paperdoll.json'))
    cprompt = {a['action']: i for i, a in enumerate(cdoll['animations'], 1)}
    cfolders = {int(s.split('_')[0]): s for s in {n.split('/')[2] for n in cz.namelist() if n.startswith('layers/animations/') and n.count('/') >= 3}}
    folders = {int(s.split('_')[0]): s for s in {n.split('/')[2] for n in names if n.startswith('layers/animations/') and n.count('/') >= 3}}
    mism, compared = 0, 0
    for i, a in enumerate(doll['animations'], 1):
        f = folders.get(i)
        frames = {d: len([n for n in names if f and n.startswith(f'layers/animations/{f}/{d}/base/') and n.endswith('.png')]) for d in DIRS}
        cno = cprompt.get(a['action'])
        ent = {'no': i, 'prompt': a['action'][:90], 'frames': frames, 'matches': cno}
        if cno is None:
            out['warnings'].append(f'animation {i} has no match in the base set (new action – ignored by the game until mapped)')
        else:
            cf = cfolders[cno]
            for d in DIRS:
                for k in range(frames[d]):
                    p1, p2 = f'layers/animations/{f}/{d}/base/{k:02d}.png', f'layers/animations/{cf}/{d}/base/{k:02d}.png'
                    if p2 not in cz.namelist():
                        continue
                    compared += 1
                    if not np.array_equal(png(z, p1), png(cz, p2)):
                        mism += 1
        out['animations'].append(ent)
    have = {e['matches'] for e in out['animations'] if e['matches']}
    missing_actions = sorted(set(cprompt.values()) - have)
    if missing_actions:
        out['warnings'].append(f'animations of the base set not in this pack: {missing_actions} – garments will be missing there')
    out['baseCompared'], out['baseMismatch'] = compared, mism
    if mism:
        out['errors'].append(f'base layer differs from the canonical base in {mism}/{compared} frames – generate the pack from the same base character')
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('zip', nargs='?')
    ap.add_argument('--id')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--approve')
    ap.add_argument('--reject')
    ap.add_argument('--rarity', choices=['common', 'rare', 'ltd'])
    ap.add_argument('--price', type=int)
    ap.add_argument('--colors')
    ap.add_argument('--list', action='store_true')
    a = ap.parse_args()
    cat = json.load(open(CATALOG))
    if a.list:
        for k, v in cat['sets'].items():
            print(f"{k:28} {v['cat']:4} {v['status']:9} {v.get('rarity', 'common'):7} {v.get('price', 0):4}  {v.get('name')}")
        return
    if a.approve or a.reject:
        sid = a.approve or a.reject
        if sid not in cat['sets']:
            sys.exit(f'unknown set {sid}')
        s = cat['sets'][sid]
        s['status'] = 'approved' if a.approve else 'rejected'
        if a.rarity:
            s['rarity'] = a.rarity
        if a.price is not None:
            s['price'] = a.price
            s['unlock'] = 'shop' if a.price else 'free'
        if a.colors:
            s['colors'] = [int(x) for x in a.colors.split(',')]
        json.dump(cat, open(CATALOG, 'w'), indent=1)
        print(sid, '→', s['status'])
        return
    if not a.zip:
        ap.error('zip path missing')
    canon = os.path.join(SRC, next(p for p in cat['packs'] if p.get('canonical'))['file'])
    rep = inspect(a.zip, canon)
    print(json.dumps(rep, indent=1))
    if rep['errors']:
        sys.exit('NOT IMPORTED: ' + '; '.join(rep['errors']))
    if a.dry_run:
        return
    pid = a.id or os.path.splitext(os.path.basename(a.zip))[0].lower().replace(' ', '_')
    if any(p['id'] == pid for p in cat['packs']):
        sys.exit(f'pack id {pid} exists – use --id')
    os.makedirs(os.path.join(SRC, 'packs'), exist_ok=True)
    dst = os.path.join(SRC, 'packs', pid + '.zip')
    shutil.copyfile(a.zip, dst)
    cat['packs'].append({'id': pid, 'file': f'packs/{pid}.zip', 'added': __import__('datetime').date.today().isoformat()})
    json.dump(cat, open(CATALOG, 'w'), indent=1)
    print('registered pack', pid, '– building …')
    subprocess.run([sys.executable, '-I', os.path.join(HERE, 'pixellab_build.py')], check=True)
    cat = json.load(open(CATALOG))
    print('new sets (pending approval in the Avatar Studio):', [k for k, v in cat['sets'].items() if v.get('pack') == pid])


if __name__ == '__main__':
    main()
