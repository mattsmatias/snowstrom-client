"""Snowstorm Avatar Engine – Body Part & Pose System: lossless split of whole sprites into body-part variants.

Reads   tools/part_cuts.json        cut regions + joints per source frame (game px)
        data/BodyParts.json         parts, skeleton, garment coverage/fold rules
        metadata/base.json          base frames (game + master files, masterScale)
        data/FigureMap.json         garment libraries (idle layers + body masks)
Writes  base/parts/{game,master}/<variant>.png                       body-part variants (cropped)
        clothing/parts/<lib>/{game,master}/<variant>[_hide].png       garment pieces per body-part variant
        data/PartLibrary.json   (variants made here are refreshed; variants added in the studio are kept)
        data/GarmentParts.json  (pieces made here are refreshed; others kept)
        data/Poses.json         (only if missing, or with --reset-poses)
        metadata/parts_report.json   pixel-exact recomposition check + piece counts

Rules: no scaling, no rotation, no smoothing, nothing redrawn. Every pixel of a source layer goes to exactly one
piece; the pieces put back at their origins give the source back pixel for pixel (checked for game AND master).
Only exception, and it is flagged: the pixels under a separate face part (eyes, brows, mouth) are filled in the head
piece from the nearest skin pixel ('underpaint'), so a head can take another face. With the face part on top the
picture is unchanged; the underpaint never shows in a normal pose.
"""
import glob
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.environ.get('AVATAR_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
P = lambda *a: os.path.join(ROOT, *a)
G, MG = (32, 104), (512, 1640)
SKIN_KEYS = np.array([(0xff, 0xe0, 0xc4), (0xf2, 0xc2, 0x9b), (0xd9, 0x99, 0x7a), (0xa8, 0x67, 0x4f)], float)
FACE = ('eyes', 'brows', 'mouth')


def load(p): return np.array(Image.open(p).convert('RGBA'))
def save(a, p): os.makedirs(os.path.dirname(p), exist_ok=True); Image.fromarray(a).save(p, optimize=True)
def g2m(v, k, axis): return int(round(MG[axis] + (v - G[axis]) * k))


SHORTS = np.array([(246, 246, 248), (226, 226, 234), (198, 198, 208)], float)
DEFAULT_ANAT = {'head': 'front', 'eyes': 'open', 'brows': 'neutral', 'mouth': 'closed', 'torso': 'upright', 'pelvis': 'stand',
                'armL': 'hang', 'armR': 'hang', 'handL': 'relaxed', 'handR': 'relaxed', 'legL': 'straight', 'legR': 'straight',
                'footL': 'flat', 'footR': 'flat'}


def classes(a, game, k):
    """per-pixel facts used by region filters: shorts (white/grey underwear), skin, interior (≥2 game px from the
    silhouette edge (3 game px), so a face box never takes the head outline)"""
    op = a[:, :, 3] > 0
    rgb = a[:, :, :3].astype(float)
    if game: sh = (np.abs(rgb[:, :, None, :] - SHORTS[None, None]).sum(3) < 1).any(2) & op
    else:
        lum = rgb @ [.299, .587, .114]; sat = rgb.max(2) - rgb.min(2)
        sh = op & (lum > 150) & (sat < 30)
    dist = ndimage.distance_transform_edt(op)
    return {'shorts': sh, 'notshorts': ~sh, 'interior': dist >= (3 if game else 3 * k), 'skin': skin_like(a, game)}


def label_map(cut, a, k=None):
    """int map of region index (0 = default) over the canvas. k=None → game, else master with scale k.
    region = [name, rects, opts]; opts.only = filter name(s) – the rect only takes pixels that pass all filters"""
    H, W = a.shape[:2]
    cls = classes(a, k is None, k or 1)
    lab = np.zeros((H, W), np.int16)
    done = np.zeros((H, W), bool)
    names = [cut['default']] + [r[0] for r in cut['regions'] if r[0] != cut['default']]
    names = list(dict.fromkeys(names))
    for reg in cut['regions']:
        name, rects = reg[0], reg[1]
        opts = reg[2] if len(reg) > 2 else {}
        if opts.get('gameOnly') and k is not None: continue
        only = opts.get('only') or []
        if isinstance(only, str): only = [only]
        idx = names.index(name)
        for r in rects:
            x0, y0, x1, y1 = r
            if k is None: xa, ya, xb, yb = x0, y0, x1 + 1, y1 + 1
            else: xa, ya, xb, yb = g2m(x0, k, 0), g2m(y0, k, 1), g2m(x1 + 1, k, 0), g2m(y1 + 1, k, 1)
            xa, ya, xb, yb = max(0, xa), max(0, ya), min(W, xb), min(H, yb)
            if xa >= xb or ya >= yb: continue
            sel = np.zeros((H, W), bool); sel[ya:yb, xa:xb] = True
            for f in only: sel &= cls[f]
            sel &= ~done
            lab[sel] = idx; done |= sel
    return lab, names, cls


def skin_like(a, game):
    rgb = a[:, :, :3].astype(float)
    if game:
        return (np.abs(rgb[:, :, None, :] - SKIN_KEYS[None, None]).sum(3) < 1).any(2) & (a[:, :, 3] > 0)
    # master: warm, light pixels near the skin ramp
    d = np.sqrt(((rgb[:, :, None, :] - SKIN_KEYS[None, None]) ** 2).sum(3)).min(2)
    return (d < 40) & (a[:, :, 3] > 0)


def crop(a):
    m = a[:, :, 3] > 0
    if not m.any(): return None, None
    ys, xs = np.where(m)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max(), ys.max()
    return a[y0:y1 + 1, x0:x1 + 1].copy(), [int(x0), int(y0)]


def clean_mask(hm, gm, bm, k=None, protect=None):
    """hm = body mask, gm = garment pixels, bm = body pixels, protect = body pixels never treated as crumbs (hands, feet).
    1) a hidden body pixel that no garment pixel covers is given back when, in the finished picture, it sits between two
       visible pixels (a hole under a hem, above a shoe) – pixels beside a sleeve keep hidden, else the arm pokes out;
    2) tiny pieces of the body (< 6 game px) left visible and cut off by the garment are hidden (outline crumbs)."""
    s = 1 if k is None else k
    w = max(1, int(round(2 * s)))
    out = hm.copy(); restored = np.zeros_like(hm)
    for _ in range(4):
        comp = (bm & ~out) | gm
        cand = out & ~gm & bm
        if not cand.any(): break
        up = np.zeros_like(cand); dn = np.zeros_like(cand); lf = np.zeros_like(cand); rt = np.zeros_like(cand)
        for d in range(1, w + 1):
            up[d:] |= comp[:-d]; dn[:-d] |= comp[d:]; lf[:, d:] |= comp[:, :-d]; rt[:, :-d] |= comp[:, d:]
        r = cand & ((up & dn) | (lf & rt))
        if not r.any(): break
        out &= ~r; restored |= r
    vis = bm & ~out & ~gm
    lab, n = ndimage.label(vis, structure=np.ones((3, 3), bool))
    crumbs = np.zeros_like(hm)
    if n:
        sz = ndimage.sum(vis, lab, range(1, n + 1))
        small = [i + 1 for i, z in enumerate(sz) if z < 6 * s * s]
        crumbs = np.isin(lab, small)
        if protect is not None:
            bad = np.unique(lab[crumbs & protect]); crumbs &= ~np.isin(lab, bad)
        out |= crumbs
    return out, {'restored': int(restored.sum()), 'crumbsHidden': int(crumbs.sum())}


REGIONS = None
def region_mask(arr, gname, k=None):
    """colour-region mask of one garment piece: R primary, G secondary, B protected (see tools/garment_regions.json)"""
    global REGIONS
    if REGIONS is None:
        REGIONS = json.load(open(P('tools/garment_regions.json')))['garments'] if os.path.exists(P('tools/garment_regions.json')) else {}
    spec = REGIONS.get(gname)
    if not spec or arr is None: return None
    op = arr[:, :, 3] > 0
    rgb = arr[:, :, :3].astype(float); lum = rgb @ [.299, .587, .114]
    outline = (np.abs(rgb - np.array([27, 34, 53])).sum(2) < (1 if k is None else 30)) & op
    pr = spec['protect']
    prim = op & ~outline & (lum >= spec['primary']['lum'][0]) & (lum <= spec['primary']['lum'][1])
    sec = op & ~outline & (lum >= spec['secondary']['lum'][0]) & (lum <= spec['secondary']['lum'][1]) & ~prim
    darkp = op & ~outline & (lum < pr['darkBelow']) if 'darkBelow' in pr else np.zeros_like(op)
    prim &= ~darkp
    # light areas: touching the outline / the edge → collar, pom-pom (secondary). Enclosed: a speck inside the fabric is a
    # highlight (primary); a bigger shape inside the fabric, or anything inside a dark badge, is a logo (protected)
    edge = outline | ~op
    lab, n = ndimage.label(sec, structure=np.ones((3, 3), bool))
    s2 = 1 if k is None else k * k
    for i in range(1, n + 1):
        comp = lab == i
        ring = ndimage.binary_dilation(comp, structure=np.ones((3, 3), bool), iterations=1 if k is None else max(1, int(round(k)))) & ~comp
        if (ring & edge).sum() > .15 * ring.sum(): continue                 # reaches the outline: collar / pom-pom
        size = comp.sum()
        if (ring & darkp).sum() > .5 * ring.sum(): sec[comp] = False         # inside a dark badge: logo → protected
        elif size < 6 * s2: sec[comp] = False; prim[comp] = True            # a highlight on the fabric
        else: sec[comp] = False                                              # an emblem on the fabric (snowflake) → protected
    prot = op & ~prim & ~sec
    out = np.zeros_like(arr)
    out[prim] = [255, 0, 0, 255]; out[sec] = [0, 255, 0, 255]; out[prot] = [0, 0, 255, 255]
    return out


def fold_target(rule, src):
    """where a garment pixel over body part `src` goes: a covered part, or '@near' (nearest covered part)"""
    if isinstance(rule['fold'], str): return rule['fold'].split(':')[1]
    if src in rule['covers']: return src
    return rule['fold'].get(src, '@near')


def auto_joints(pieces, view):
    """joint points from the cut geometry (game px): top-centre of each hanging part, face part centres"""
    J = {}
    def top(nm, rows=3, dy=0):
        a = pieces.get(nm)
        if a is None: return None
        m = a[:, :, 3] > 0
        if not m.any(): return None
        ys, xs = np.where(m); y0 = ys.min(); sel = ys < y0 + rows
        return [int(round(xs[sel].mean())), int(y0 + dy)]
    def centre(nm):
        a = pieces.get(nm)
        if a is None or not (a[:, :, 3] > 0).any(): return None
        ys, xs = np.where(a[:, :, 3] > 0); return [int(round(xs.mean())), int(round(ys.mean()))]
    # neck = spine centre on the shoulder line: x = mean of the torso's upper 10 rows, y = first row where the torso is
    # ≥ 70 % of its widest (the same anatomical point in every view, so a head from one view sits on a body from another)
    t = pieces.get('torso')
    if t is not None and (t[:, :, 3] > 0).any():
        m = t[:, :, 3] > 0; ys, xs = np.where(m); y0 = ys.min()
        widths = {y: (xs[ys == y].max() - xs[ys == y].min() + 1) for y in range(y0, ys.max() + 1) if (ys == y).any()}
        mw = max(widths.values()); ysh = next(y for y in sorted(widths) if widths[y] >= .7 * mw)
        sel = ys <= y0 + 10
        J['neck'] = [int(round(xs[sel].mean())), int(ysh)]
        J['head'] = list(J['neck'])
    for s_ in 'LR':
        J['shoulder' + s_] = top('arm' + s_, dy=2); J['wrist' + s_] = top('hand' + s_)
        J['hip' + s_] = top('leg' + s_); J['ankle' + s_] = top('foot' + s_)
    J['hip'] = top('pelvis')
    for f in FACE: J[f] = centre(f)
    return {k: v for k, v in J.items() if v}


def main():
    reset_poses = '--reset-poses' in sys.argv
    cuts = json.load(open(P('tools/part_cuts.json')))
    body = json.load(open(P('data/BodyParts.json')))
    base = json.load(open(P('metadata/base.json')))
    fmap = json.load(open(P('data/FigureMap.json')))
    lib_path = P('data/PartLibrary.json'); gp_path = P('data/GarmentParts.json'); pose_path = P('data/Poses.json')
    lib = json.load(open(lib_path)) if os.path.exists(lib_path) else {'format': 'snowstorm-part-library', 'version': 1, 'variants': {}}
    gp = json.load(open(gp_path)) if os.path.exists(gp_path) else {'format': 'snowstorm-garment-parts', 'version': 1, 'libs': {}}
    lib['variants'] = {k: v for k, v in lib['variants'].items() if not (v.get('source') or {}).get('cut')}
    for L in gp['libs'].values():
        L['pieces'] = {k: v for k, v in L.get('pieces', {}).items() if not v.get('cut')}
        L['hides'] = {k: v for k, v in L.get('hides', {}).items() if not v.get('cut')}
    report = {'frames': {}, 'ok': True}

    for fid, cut in cuts['frames'].items():
        rec = base['animations'][cut['anim']]['directions'][cut['dir']]['frames'][cut['frame']]
        k = rec['masterScale']; view = cut['view']
        rep = report['frames'][fid] = {'checks': {}, 'empty': []}
        ga, ma = load(P(rec['file'])), load(P(rec['master']))
        expected = cut.get('parts') or list(body['parts'])
        pieces, labs = {}, {}
        for mode, a in (('game', ga), ('master', ma)):
            lab, names, cls = label_map(cut, a, None if mode == 'game' else k)
            labs[mode] = (lab, names)
            op = a[:, :, 3] > 0
            facekeep = cls['skin'] | ~cls['interior']          # skin and the silhouette edge stay with the head
            for i, nm in enumerate(names):
                m = (lab == i) & op
                if nm in FACE: m &= ~facekeep
                pa = np.zeros_like(a); pa[m] = a[m]; pieces[(mode, nm)] = pa
            for nm in FACE:
                if nm not in names: continue
                m = (lab == names.index(nm)) & op & facekeep
                pieces[(mode, cut.get('faceParent', 'head'))][m] = a[m]
            out = np.zeros_like(a)
            for nm in names: pm = pieces[(mode, nm)][:, :, 3] > 0; out[pm] = pieces[(mode, nm)][pm]
            rep['checks'][f'base_{mode}'] = int((out != a).any(2).sum())
            # underpaint under the face parts (nearest skin pixel of the head) – never visible with the face on top
            hole = np.zeros(op.shape, bool)
            for nm in FACE:
                if (mode, nm) in pieces: hole |= pieces[(mode, nm)][:, :, 3] > 0
            if hole.any():
                hd = pieces[(mode, 'head')]; src = skin_like(hd, mode == 'game') & ~hole
                _, (iy, ix) = ndimage.distance_transform_edt(~src, return_indices=True)
                hd[hole] = hd[iy[hole], ix[hole]]
            rep['underpaint_' + mode] = int(hole.sum())
        jg = auto_joints({nm: pieces[('game', nm)] for nm in labs['game'][1]}, view)
        jg.update(cut.get('joints') or {})
        jm = {n: [g2m(x, k, 0), g2m(y, k, 1)] for n, (x, y) in jg.items()}
        def joint_for(part, J):
            pv = body['parts'][part]['pivot']
            if pv in J: return J[pv]
            other = pv[:-1] + ('R' if pv.endswith('L') else 'L') if pv[-1] in 'LR' else None
            return J.get(other) or J.get({'hip': 'hip'}.get(pv[:-1], 'hip')) or J.get('neck') or [32, 60]
        vids = {}
        has_face = any((pieces.get(('game', f)) is not None and (pieces[('game', f)][:, :, 3] > 0).any()) for f in FACE)
        for part in expected:
            vid = (cut.get('variants') or {}).get(part) or f'{part}.{view}.{DEFAULT_ANAT[part]}'
            vids[part] = vid
            entry = {'part': part, 'view': view, 'anatomy': vid.split('.', 2)[2], 'source': {'cut': fid, 'anim': cut['anim'], 'dir': cut['dir'], 'frame': cut['frame']},
                     'mirrorOk': False, 'masterScale': k}
            if part == 'head': entry['face'] = 'separate' if has_face else cut.get('face', 'none')
            if part == 'head' and has_face: entry['underpaint'] = True
            if cut.get('notes', {}).get(part): entry['note'] = cut['notes'][part]
            nonempty = False
            for mode, J in (('game', jg), ('master', jm)):
                pa = pieces.get((mode, part))
                arr, org = crop(pa) if pa is not None else (None, None)
                piv = joint_for(part, J)
                if arr is None:
                    entry.setdefault('joint', {})[mode] = piv; continue
                nonempty = True
                f = f'base/parts/{mode}/{vid}.png'; save(arr, P(f))
                entry[mode] = {'file': f, 'origin': org, 'size': [int(arr.shape[1]), int(arr.shape[0])], 'pivot': [piv[0] - org[0], piv[1] - org[1]]}
            if not nonempty:
                entry['empty'] = True; entry['note'] = entry.get('note') or 'not visible in this view (covered by the near side)'
                rep['empty'].append(part)
            lib['variants'][vid] = entry
        cut['_joints'] = jg; cut['_vids'] = vids
        # garments – pixels go to the body part under them (base label map), folded onto the parts the garment covers
        rep['garments'] = {}
        for lname, L in fmap['libraries'].items():
            if L.get('kind') != 'garment': continue
            A = (L['assets'].get(cut['anim']) or {}).get(cut['dir'])
            if not A or not A.get('frames'): continue
            fr = A['frames'][min(cut['frame'], len(A['frames']) - 1)]
            slot = L['slot']; rule = body['garments'].get(slot)
            if not rule: continue
            covers = rule['covers']
            G_ = gp['libs'].setdefault(lname, {'slot': slot, 'pieces': {}, 'hides': {}}); G_['slot'] = slot
            grep = rep['garments'][lname] = {}
            for mode, J in (('game', jg), ('master', jm)):
                a = load(P(fr['file'] if mode == 'game' else fr['master']))
                lab, names = labs[mode]
                base_a = ga if mode == 'game' else ma
                bop = base_a[:, :, 3] > 0
                H, W = lab.shape
                op = a[:, :, 3] > 0
                tgt = np.full((H, W), -1, np.int16)            # index into covers
                near = None
                for i, nm in enumerate(names):
                    m = (lab == i) & op
                    if not m.any(): continue
                    t = fold_target(rule, nm)
                    if t == '@near':
                        if near is None:
                            cm = np.zeros((H, W), bool)
                            for c in covers:
                                if c in names: cm |= (lab == names.index(c)) & bop
                            if not cm.any(): cm = np.zeros((H, W), bool); cm[lab == names.index(names[0])] = True
                            _, (iy, ix) = ndimage.distance_transform_edt(~cm, return_indices=True)
                            near = (iy, ix)
                        src_lab = lab[near[0][m], near[1][m]]
                        tt = np.array([covers.index(names[q]) if names[q] in covers else 0 for q in src_lab], np.int16)
                        tgt[m] = tt
                    else:
                        tgt[m] = covers.index(t) if t in covers else 0
                out = np.zeros_like(a)
                for ci, t in enumerate(covers):
                    m = tgt == ci
                    if not m.any(): continue
                    vid = vids.get(t)
                    if not vid: continue
                    pa = np.zeros_like(a); pa[m] = a[m]; out[m] = a[m]
                    arr, org = crop(pa)
                    f = f'clothing/parts/{lname}/{mode}/{vid}.png'; save(arr, P(f))
                    piv = joint_for(t, J)
                    pc = G_['pieces'].setdefault(vid, {'cut': fid})
                    pc[mode] = {'file': f, 'origin': org, 'size': [int(arr.shape[1]), int(arr.shape[0])], 'pivot': [piv[0] - org[0], piv[1] - org[1]]}
                    rm = region_mask(arr, lname, None if mode == 'game' else k)
                    if rm is not None:
                        fr_ = f'clothing/parts/{lname}/{mode}/{vid}_regions.png'; save(rm, P(fr_))
                        pc.setdefault('regions', {})[mode] = {'file': fr_, 'origin': org, 'size': [int(arr.shape[1]), int(arr.shape[0])]}
                grep[mode] = int((out != a).any(2).sum())
                if fr.get('hide'):
                    h = load(P(fr['hide']['file'] if mode == 'game' else fr['hide']['master']))
                    hm0 = h[:, :, 3] > 0
                    prot = np.isin(lab, [names.index(q) for q in ('handL', 'handR', 'footL', 'footR') if q in names])
                    hm, fixrep = clean_mask(hm0, op, bop, None if mode == 'game' else k, prot)
                    for nm in body.get('maskRules', {}).get('noHide', {}).get(slot, []):
                        if nm in names:
                            m = hm & (lab == names.index(nm)); fixrep['noHide'] = fixrep.get('noHide', 0) + int(m.sum()); hm &= ~m
                    grep[mode + '_maskfix'] = fixrep
                    h = np.zeros_like(h); h[hm] = [0, 0, 0, 255]
                    outh = np.zeros(hm.shape, bool)
                    for i, nm in enumerate(names):
                        m = (lab == i) & hm
                        vid = vids.get(nm)
                        if not m.any() or not vid: continue
                        pa = np.zeros_like(h); pa[m] = h[m]; outh |= m
                        arr, org = crop(pa)
                        f = f'clothing/parts/{lname}/{mode}/{vid}_hide.png'; save(arr, P(f))
                        hc = G_['hides'].setdefault(vid, {'cut': fid})
                        hc[mode] = {'file': f, 'origin': org, 'size': [int(arr.shape[1]), int(arr.shape[0])]}
                    grep[mode + '_hide'] = int((outh != hm).sum())      # pieces vs the CLEANED mask
        allz = all(v == 0 for v in rep['checks'].values()) and all(v == 0 for g in rep['garments'].values() for kk, v in g.items() if not kk.endswith('maskfix'))
        rep['lossless'] = allz; report['ok'] &= allz

    # colour-region reference brightness per garment (median over its game pieces)
    for lname, L in gp['libs'].items():
        acc = {'primary': [], 'secondary': []}
        for pc in L.get('pieces', {}).values():
            rg = (pc.get('regions') or {}).get('game')
            if not rg: continue
            a = load(P(pc['game']['file'])); m = load(P(rg['file']))
            lum = a[:, :, :3].astype(float) @ [.299, .587, .114]
            acc['primary'] += list(lum[m[:, :, 0] > 0]); acc['secondary'] += list(lum[m[:, :, 1] > 0])
        if acc['primary']:
            L['regionRefs'] = {r: round(float(np.median(v)), 1) for r, v in acc.items() if v}
    # usage index: which poses use each variant (filled after poses are known)
    if reset_poses or not os.path.exists(pose_path):
        poses = make_poses(cuts, lib)
    else:
        poses = json.load(open(pose_path)); poses['plan'] = PLAN
        gen = make_poses(cuts, lib)
        for k, v in gen['poses'].items():          # generated poses are refreshed; poses made in the studio are kept
            poses['poses'][k] = v      # the plan is code-owned; poses are studio-owned
    json.dump(poses, open(pose_path, 'w'), indent=1, ensure_ascii=False)
    lib['note'] = ('Body-part variants. id = <part>.<view>.<anatomy>. origin = where the piece sat on its source canvas; '
                   'pivot = the joint point inside the piece (game / master px). A pose places the pivot on its joint. '
                   "face: 'separate' = eyes/brows/mouth are their own parts; 'baked' = drawn into the head. "
                   "underpaint = the head has skin filled in under the face parts (never seen in a normal pose).")
    gp['note'] = ('Garment pieces per BODY-PART VARIANT (not per frame). pieces[<variant>] is drawn wherever a pose uses that variant; '
                  'hides[<variant>] is the body mask cut out of that base part. cut = made from an existing whole layer by tools/part_split.py.')
    report['fixes'] = apply_fixes(lib, gp)
    report['drawn'] = apply_drawn(lib, gp)
    json.dump(lib, open(lib_path, 'w'), indent=1, ensure_ascii=False)
    json.dump(gp, open(gp_path, 'w'), indent=1, ensure_ascii=False)
    report['items'] = build_items()
    report['atlas'] = pack_atlas()
    report['variants'] = len(lib['variants']); report['garmentPieces'] = sum(len(L['pieces']) for L in gp['libs'].values())
    json.dump(report, open(P('metadata/parts_report.json'), 'w'), indent=1)
    print(json.dumps(report, indent=1))
    return 0 if report['ok'] else 1


PLAN = {
    'note': ('Planned body-part variants per drawn view, from the 19 actions. Used for the piece-count comparison. '
             'It is a plan, not finished art: the real list grows or shrinks as the animations are drawn.'),
    'noteFi': ('Suunnitellut vartalo-osien variantit piirrettyä kuvakulmaa kohden, johdettu 19 toiminnosta. Käytetään kappalemäärävertailuun. '
               'Tämä on suunnitelma, ei valmis grafiikka: lista kasvaa tai pienenee, kun animaatiot piirretään.'),
    'drawnViews': ['s', 'se', 'e', 'ne', 'n'],
    'mirroredViews': {'sw': 'se', 'w': 'e', 'nw': 'ne'},
    'variantsPerView': {
        'head': ['front', 'tilt_down', 'lying'],
        'eyes': ['open', 'closed', 'squint', 'wide'],
        'brows': ['neutral', 'angry', 'raised'],
        'mouth': ['closed', 'smile_open', 'shout', 'drink'],
        'torso': ['upright', 'lean_forward', 'twist_windup', 'bend_down', 'sit', 'lying_back', 'lying_side'],
        'armL': ['hang', 'swing_forward', 'swing_back', 'run_bent_forward', 'run_bent_back', 'raised', 'reach_down', 'throw_windup', 'throw_release', 'hold_front', 'dribble_down', 'mug_to_mouth', 'wave', 'lying'],
        'armR': ['hang', 'swing_forward', 'swing_back', 'run_bent_forward', 'run_bent_back', 'raised', 'reach_down', 'throw_windup', 'throw_release', 'hold_front', 'dribble_down', 'mug_to_mouth', 'wave', 'lying'],
        'handL': ['relaxed', 'fist', 'open', 'grip_ball', 'grip_mug', 'wave_open'],
        'handR': ['relaxed', 'fist', 'open', 'grip_ball', 'grip_mug', 'wave_open'],
        'pelvis': ['stand', 'sit', 'lying'],
        'legL': ['straight', 'step_forward', 'step_back', 'run_forward', 'run_back', 'knee_bent', 'sit', 'lying'],
        'legR': ['straight', 'step_forward', 'step_back', 'run_forward', 'run_back', 'knee_bent', 'sit', 'lying'],
        'footL': ['flat', 'toe', 'heel', 'side', 'lying'],
        'footR': ['flat', 'toe', 'heel', 'side', 'lying'],
    },
    'reuseExamples': {
        'armR.*.run_bent_forward': ['run', 'snow_hold (walk with ball)', 'basketball_hold', 'cocoa_drink (resting)'],
        'armR.*.hang': ['idle', 'snow_aim (free arm)', 'hit', 'getup (last frames)', 'sit'],
        'armR.*.raised': ['victory', 'wave (frame 1)', 'basketball_shoot (release)'],
        'legL.*.step_forward': ['walk', 'snow_throw (front leg)', 'basketball_shoot (dip)'],
        'torso.*.upright': ['idle', 'walk', 'wave', 'victory', 'cocoa_drink', 'snow_hold', 'basketball_hold'],
    },
}

FIX_NOTES = json.load(open(P('fixes/fixes.json'))) if os.path.exists(P('fixes/fixes.json')) else {}


def apply_fixes(lib, gp):
    """fixes/<mode>/<base|garment>.<variant>.png: pixels the cut part lacks because another part hid them in the approved
    drawing. Saved as a separate back-fill picture next to the part and drawn BEHIND every part of its layer, so the
    approved pixels – and every part that is visible over it today – never change."""
    done = []
    for mode in ('game', 'master'):
        for f in sorted(glob.glob(P('fixes', mode, '*.png'))):
            name = os.path.basename(f)[:-4]; owner, vid = name.split('.', 1)
            e = (lib['variants'].get(vid) if owner == 'base' else gp['libs'].get(owner, {}).get('pieces', {}).get(vid))
            if not e or mode not in e: done.append({'fix': name, 'mode': mode, 'error': 'no such part'}); continue
            part = load(P(e[mode]['file'])); fx = load(f)
            if fx.shape != part.shape: done.append({'fix': name, 'mode': mode, 'error': f'size {fx.shape[1]}x{fx.shape[0]} != part'}); continue
            add = (part[..., 3] == 0) & (fx[..., 3] == 255)
            if owner != 'base':                      # a garment back-fill only where the garment's other pieces hide it in the approved drawing
                view = vid.split('.')[1]; cov = np.zeros(add.shape, bool); ox, oy = e[mode]['origin']
                for ovid, opc in gp['libs'][owner]['pieces'].items():
                    if ovid == vid or ovid.split('.')[1] != view or mode not in opc or opc.get('drawn'): continue
                    q = load(P(opc[mode]['file'])); qx, qy = opc[mode]['origin']
                    for yy, xx in zip(*np.nonzero(q[..., 3] > 0)):
                        ty, tx = qy + yy - oy, qx + xx - ox
                        if 0 <= ty < cov.shape[0] and 0 <= tx < cov.shape[1]: cov[ty, tx] = True
                add &= cov
            out = np.zeros_like(part); out[add] = fx[add]
            bf = e[mode]['file'][:-4] + '_backfill.png'; save(out, P(bf))
            ent = {'file': bf, 'origin': e[mode]['origin'], 'size': e[mode]['size'], 'pivot': e[mode].get('pivot', [0, 0]), 'pixels': int(add.sum()), 'note': FIX_NOTES.get(name, ''), 'source': os.path.relpath(f, ROOT)}
            rg = (e.get('regions') or {}).get(mode)
            if rg:                                   # filled fabric = primary, filled outline = protected
                dark = (fx[..., :3].astype(int).sum(-1)) < 150
                r = np.zeros_like(part); r[add & ~dark] = [255, 0, 0, 255]; r[add & dark] = [0, 0, 255, 255]
                ent['regions'] = bf[:-4] + '_regions.png'; save(r, P(ent['regions']))
            e.setdefault('backfill', {})[mode] = ent
            done.append({'fix': name, 'mode': mode, 'pixels': int(add.sum())})
    for e in list(lib['variants'].values()) + [pc for L in gp['libs'].values() for pc in L.get('pieces', {}).values()]:
        bfm = e.get('backfill', {})
        if 'game' in bfm and 'master' not in bfm: bfm['masterPending'] = True
    return done


def apply_drawn(lib, gp):
    """drawn/manifest.json (from the Pixel Sprite Editor, via tools/import_drawn.py): game-size parts drawn by hand.
    Registered as variants / garment pieces with 'drawn' (approved or not); never written over an approved cut part."""
    mp = P('drawn', 'manifest.json')
    if not os.path.exists(mp): return []
    man = json.load(open(mp)); done = []
    keep = {(e['owner'], e['id']) for e in man.get('entries', [])}           # drop drawn entries that left the manifest
    for vid in [k for k, v in lib['variants'].items() if v.get('drawn') and ('base', k) not in keep]: del lib['variants'][vid]
    for ln, L in gp['libs'].items():
        for kind in ('pieces', 'hides'):
            for vid in [k for k, v in L.get(kind, {}).items() if v.get('drawn') and (ln, k) not in keep]: del L[kind][vid]
    regions = json.load(open(P('tools/garment_regions.json'))).get('garments', {})
    for en in man.get('entries', []):
        owner, vid = en['owner'], en['id']
        if not os.path.exists(P(en['file'])): done.append({'id': vid, 'owner': owner, 'error': 'file missing'}); continue
        a = load(P(en['file']))
        semi = int(((a[..., 3] > 0) & (a[..., 3] < 255)).sum())
        if semi: done.append({'id': vid, 'owner': owner, 'error': f'{semi} semi-transparent pixels'}); continue
        game = {'file': en['file'], 'origin': en['origin'], 'size': [int(a.shape[1]), int(a.shape[0])], 'pivot': en['pivot']}
        drawn = {'at': en.get('at'), 'approved': en.get('approved') or False, 'by': 'pixel-editor', 'master': 'none (game size is the production asset)'}
        if owner == 'base':
            old = lib['variants'].get(vid)
            if old and not old.get('drawn') and 'review' not in (old.get('note') or ''): done.append({'id': vid, 'owner': owner, 'error': 'an approved cut part exists – not replaced'}); continue
            p, v, an = vid.split('.', 2)
            lib['variants'][vid] = {'part': p, 'view': v, 'anatomy': an, 'source': {'drawn': 'pixel editor'}, 'mirrorOk': False, 'game': game, 'drawn': drawn,
                                    **({'backfill': old['backfill']} if old and old.get('backfill') else {}),
                                    **({'joints': en['joints']} if en.get('joints') else {}), **({'anchors': en['anchors']} if en.get('anchors') else {}),
                                    **({'note': en['note']} if en.get('note') else {})}
        else:
            L = gp['libs'].setdefault(owner, {'slot': '', 'pieces': {}, 'hides': {}})
            old = L['pieces'].get(vid)
            if old and not old.get('drawn'): done.append({'id': vid, 'owner': owner, 'error': 'an approved cut piece exists – not replaced'}); continue
            pc = {'game': game, 'drawn': drawn}
            if owner in regions:
                rg = region_mask(a, owner, None); rf = en['file'][:-4] + '_regions.png'; save(rg, P(rf))
                pc['regions'] = {'game': {'file': rf, 'origin': en['origin'], 'size': game['size']}}
            L['pieces'][vid] = pc
            if en.get('hide') and os.path.exists(P(en['hide'])):
                h = load(P(en['hide'])); L.setdefault('hides', {})[vid] = {'game': {'file': en['hide'], 'origin': en.get('hideOrigin', en['origin']), 'size': [int(h.shape[1]), int(h.shape[0])]}, 'drawn': drawn}
        done.append({'id': vid, 'owner': owner, 'approved': bool(drawn['approved'])})
    return done


ITEM_SOURCES = {   # hand items cut losslessly (crop only) from drawings where they are a separate layer
    'snowball': {'game': 'effects/hit/game/e/hit_e_00_snowball3.png', 'master': 'effects/hit/master/e/hit_e_00_snowball3.png',
                 'note': 'the snowball of the hit drawing (26.png), its own effect layer'},
}


def build_items():
    out = {}
    for name, src in ITEM_SOURCES.items():
        out[name] = {}
        for mode in ('game', 'master'):
            if not os.path.exists(P(src[mode])): continue
            arr, org = crop(load(P(src[mode])))
            if arr is None: out[name][mode] = 'empty'; continue
            f = f'items/{name}/{mode}.png'; save(arr, P(f)); out[name][mode] = {'file': f, 'size': [int(arr.shape[1]), int(arr.shape[0])], 'from': src[mode]}
    return out


def pack_atlas():
    """pack every part / garment-piece picture into one sheet per size (game, master): fewer requests, fewer files.
    Pixels are copied 1:1 (no scaling). metadata/parts_atlas.json maps file → [sheet, x, y, w, h]."""
    import glob
    out = {'format': 'snowstorm-parts-atlas', 'sheets': {}, 'frames': {}}
    for mode, maxw in (('game', 512), ('master', 4096)):
        files = sorted(glob.glob(P('base/parts', mode, '*.png')) + glob.glob(P('clothing/parts', '*', mode, '*.png')) + glob.glob(P('items', '*', mode + '.png')) + glob.glob(P('drawn', mode, '*.png')))
        ims = [(os.path.relpath(f, ROOT), Image.open(f).convert('RGBA')) for f in files]
        ims.sort(key=lambda t: -t[1].height)
        x = y = rowh = 0; pos = []
        for rel, im in ims:
            if x + im.width > maxw: x = 0; y += rowh + 1; rowh = 0
            pos.append((rel, im, x, y)); x += im.width + 1; rowh = max(rowh, im.height)
        H = y + rowh; W = max((p_[2] + p_[1].width for p_ in pos), default=1)
        sheet = Image.new('RGBA', (W, max(1, H)))
        for rel, im, px, py in pos:
            sheet.paste(im, (px, py)); out['frames'][rel] = [mode, px, py, im.width, im.height]
        name = f'atlas/parts_{mode}.png'; sheet.save(P(name), optimize=True); out['sheets'][mode] = name
    json.dump(out, open(P('metadata/parts_atlas.json'), 'w'))
    return {m: out['sheets'][m] for m in out['sheets']}


DIRS8 = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']


def _mask(lib, vid, at):
    """canvas mask of a variant placed with its pivot at `at` (game size)"""
    v = lib['variants'].get(vid) or {}
    m = np.zeros((110, 64), bool)
    if v.get('empty') or 'game' not in v: return m
    a = np.array(Image.open(P(v['game']['file'])))[:, :, 3] > 0
    x0, y0 = at[0] - v['game']['pivot'][0], at[1] - v['game']['pivot'][1]
    h, w = a.shape
    m[max(0, y0):y0 + h, max(0, x0):x0 + w] = a[max(0, -y0):h - max(0, y0 + h - 110), max(0, -x0):w - max(0, x0 + w - 64)]
    return m


def seat_head(lib, body_cut, head_cut):
    """smallest whole-pixel drop (−1…+3) of a head from another view so that no column under the head shows a gap
    between the head and the body (the neck closes). Returns (dy, note)."""
    J = body_cut['_joints']; bv = body_cut['_vids']
    bodym = np.zeros((110, 64), bool)
    for part, vid in bv.items():
        if part in ('head',) + FACE: continue
        piv = {'torso': 'neck', 'pelvis': 'hip'}.get(part) or {'armL': 'shoulderL', 'armR': 'shoulderR', 'handL': 'wristL', 'handR': 'wristR', 'legL': 'hipL', 'legR': 'hipR', 'footL': 'ankleL', 'footR': 'ankleR'}[part]
        if piv in J: bodym |= _mask(lib, vid, J[piv])
    best = None
    for dy in (0, 1, 2, -1, 3):
        hm = _mask(lib, head_cut['_vids']['head'], [J['neck'][0], J['neck'][1] + dy])
        gaps = 0
        nx = J['neck'][0]
        for x in range(nx - 3, nx + 4):
            ys = np.where(hm[:, x])[0]
            if not len(ys): continue
            yb = ys.max(); below = np.where(bodym[yb + 1:yb + 4, x])[0]
            if len(below) and below.min() > 0: gaps += 1          # body continues just below, with a hole between
        if gaps == 0: return dy, f'head moved {dy:+d} px to close the neck' if dy else 'fits as is'
        if best is None or gaps < best[1]: best = (dy, gaps)
    return best[0], f'REVIEW: {best[1]} column(s) still open at the neck'


REVIEW_TURNS = {   # checked by eye at 6× zoom (bare): the head turned back exposes the front of the neck, which the side-view body has not got
    'idle_e_look_ne': 'a notch shows between the jaw and the chest (front of the neck missing in the E body) – needs a neck piece or a head drawn for it; hidden by a collar',
    'idle_w_look_sw': 'a notch shows between the jaw and the chest (front of the neck missing in the W body) – needs a neck piece or a head drawn for it; hidden by a collar',
}


def make_poses(cuts, lib):
    """idle pose per view (= the whole sprite rebuilt from its parts) + head turns ±1 direction on every body"""
    byview = {c['view']: c for c in cuts['frames'].values() if c['anim'] == 'idle'}
    poses = {}
    for v, c in byview.items():
        poses['idle_' + v] = {'view': v, 'canvas': [64, 110], 'ground': [32, 104], 'joints': dict(c['_joints']), 'parts': dict(c['_vids']),
                              'compare': {'anim': 'idle', 'dir': DIRS8.index(v), 'frame': 0},
                              'note': f'Idle {v.upper()} rebuilt from its parts. Must match the whole sprite pixel for pixel (bare and dressed).',
                              'noteFi': f'Idle {v.upper()} koottuna osistaan. Oltava pikselilleen sama kuin kokonainen sprite (paljaana ja puettuna).'}
    for v, c in byview.items():
        i = DIRS8.index(v)
        for h in (DIRS8[(i + 1) % 8], DIRS8[(i - 1) % 8]):
            hc = byview.get(h)
            if not hc: continue
            J = dict(c['_joints']); P = dict(c['_vids'])
            P['head'] = hc['_vids']['head']
            seat, why = seat_head(lib, c, hc)
            J['head'] = [J['neck'][0], J['neck'][1] + seat]
            for f in FACE:
                fv = hc['_vids'].get(f)
                ok = fv and not lib['variants'].get(fv, {}).get('empty')
                P[f] = fv if ok else None
                if ok and f in hc['_joints'] and 'neck' in hc['_joints']:
                    J[f] = [J['head'][0] + hc['_joints'][f][0] - hc['_joints']['head'][0], J['head'][1] + hc['_joints'][f][1] - hc['_joints']['head'][1]]
            rv = REVIEW_TURNS.get(f'idle_{v}_look_{h}')
            if rv: why = 'REVIEW: ' + rv
            poses[f'idle_{v}_look_{h}'] = {'view': v, 'headView': h, 'seat': seat, 'seatNote': why, 'status': 'review' if rv else 'ok', 'canvas': [64, 110], 'ground': [32, 104], 'joints': J, 'parts': P,
                                            'note': f'Head turn: body {v.upper()}, head {h.upper()}. No new drawing: the {h.upper()} head (with its face, hair and hat pieces) on the {v.upper()} body.',
                                            'noteFi': f'Pään kääntö: vartalo {v.upper()}, pää {h.upper()}. Ei uutta piirrosta: {h.upper()}-pää (kasvot, hius- ja pipokappaleet) {v.upper()}-vartalolla.'}
    # mirror rule test: SW/W/NW built from the SE/E/NE parts, mirrored (lossless) – must equal the mirrored whole sprite
    swap = lambda p: p[:-1] + ('R' if p.endswith('L') else 'L') if p[-1] in 'LR' else p
    for mv, src in (('sw', 'se'), ('w', 'e'), ('nw', 'ne')):
        c = byview.get(src)
        if not c: continue
        J = {swap(n): [63 - x, y] for n, (x, y) in c['_joints'].items()}
        Pp = {swap(p): ('mirror:' + vid) for p, vid in c['_vids'].items()}
        poses[f'mirror_{mv}_from_{src}'] = {'view': mv, 'canvas': [64, 110], 'ground': [32, 104], 'joints': J, 'parts': Pp,
                                            'compare': {'anim': 'idle', 'dir': DIRS8.index(src), 'frame': 0, 'flip': True},
                                            'note': f'Mirror rule: {mv.upper()} made from the {src.upper()} parts (left↔right swapped, flipped without scaling). Must equal the flipped {src.upper()} whole sprite pixel for pixel. (The approved idle {mv.upper()} is its own drawing.)',
                                            'noteFi': f'Peilaussääntö: {mv.upper()} tehty {src.upper()}-osista (vasen↔oikea vaihdettu, peilattu ilman skaalausta). Oltava pikselilleen sama kuin peilattu {src.upper()}-sprite. (Hyväksytty idle {mv.upper()} on oma piirroksensa.)'}
    return {
        'format': 'snowstorm-poses', 'version': 2,
        'note': ('A pose = one view + a variant for every part + joint positions (canvas px, whole pixels). Animations can point a frame '
                 'at a pose (frameMap); frames without one use the whole sprite as before. Edited in Avatar Studio → Pose Editor.'),
        'poses': poses,
        'frameMap': {'idle': {v: ['idle_' + v] for v in byview}},
        'frameMapNote': 'Studio-only for now: the game keeps drawing whole sprites.',
        'frameMapNoteFi': 'Toistaiseksi vain studiossa: peli piirtää edelleen kokonaiset spritet.',
        'plan': PLAN,
    }


if __name__ == '__main__':
    sys.exit(main())
