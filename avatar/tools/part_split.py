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


def label_map(cut, shape, k=None):
    """int map of region index (0 = default) over the canvas. k=None → game, else master with scale k"""
    H, W = shape
    lab = np.zeros((H, W), np.int16)
    done = np.zeros((H, W), bool)
    names = [cut['default']] + [n for n, _ in cut['regions'] if n != cut['default']]   # same index in game + master
    for name, rects in (cut.get('regionsMaster') if k is not None and cut.get('regionsMaster') else cut['regions']):
        if name not in names: names.append(name)
        idx = names.index(name)
        for x0, y0, x1, y1 in rects:
            if k is None: xa, ya, xb, yb = x0, y0, x1 + 1, y1 + 1
            else: xa, ya, xb, yb = g2m(x0, k, 0), g2m(y0, k, 1), g2m(x1 + 1, k, 0), g2m(y1 + 1, k, 1)
            xa, ya, xb, yb = max(0, xa), max(0, ya), min(W, xb), min(H, yb)
            if xa >= xb or ya >= yb: continue
            sub = ~done[ya:yb, xa:xb]
            lab[ya:yb, xa:xb][sub] = idx
            done[ya:yb, xa:xb] = True
    return lab, names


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


def fold_to(fold, src_part, covers, x, view, W):
    if isinstance(fold, str):                      # '*:head'
        return fold.split(':')[1]
    if src_part in covers: return src_part
    t = fold.get(src_part)
    if t == '@side':
        left = x < W / 2
        charR = left if view in ('s', 'se', 'sw', 'e', 'w') else not left
        pair = [c for c in covers if c.endswith('R' if charR else 'L')]
        return pair[0] if pair else covers[0]
    return t or covers[0]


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
        rep = report['frames'][fid] = {'checks': {}}
        ga, ma = load(P(rec['file'])), load(P(rec['master']))
        jg = cut['joints']; jm = {n: [g2m(x, k, 0), g2m(y, k, 1)] for n, (x, y) in jg.items()}
        pieces = {}   # (mode, part) -> full-canvas array
        for mode, a in (('game', ga), ('master', ma)):
            lab, names = label_map(cut, a.shape[:2], None if mode == 'game' else k)
            op = a[:, :, 3] > 0
            sk = skin_like(a, mode == 'game')
            for i, nm in enumerate(names):
                m = (lab == i) & op
                if nm in FACE: m &= ~sk                # skin inside a face box stays with the head
                pa = np.zeros_like(a); pa[m] = a[m]; pieces[(mode, nm)] = pa
            # skin pixels inside face boxes → head
            for nm in FACE:
                if nm not in names: continue
                m = (lab == names.index(nm)) & op & sk
                pieces[(mode, 'head')][m] = a[m]
            # recomposition check (before underpaint)
            out = np.zeros_like(a)
            for nm in names: pm = pieces[(mode, nm)][:, :, 3] > 0; out[pm] = pieces[(mode, nm)][pm]
            diff = int((out != a).any(2).sum())
            rep['checks'][f'base_{mode}'] = diff
            # underpaint under the face parts (nearest skin pixel of the head)
            if cut.get('underpaint'):
                hd = pieces[(mode, 'head')]
                hole = np.zeros(op.shape, bool)
                for nm in cut['underpaint']:
                    if (mode, nm) in pieces: hole |= pieces[(mode, nm)][:, :, 3] > 0
                src = skin_like(hd, mode == 'game')
                if hole.any() and src.any():
                    _, (iy, ix) = ndimage.distance_transform_edt(~src, return_indices=True)
                    hd[hole] = hd[iy[hole], ix[hole]]
                rep['underpaint_' + mode] = int(hole.sum())
        # write variants
        for part, vid in cut['variants'].items():
            entry = {'part': part, 'view': view, 'anatomy': vid.split('.', 2)[2], 'source': {'cut': fid, 'anim': cut['anim'], 'dir': cut['dir'], 'frame': cut['frame']},
                     'face': 'baked' if part in cut.get('faceBaked', []) else ('separate' if part == 'head' else None),
                     'underpaint': part == 'head' and bool(cut.get('underpaint')), 'mirrorOk': False, 'masterScale': k}
            pv = body['parts'][part]['pivot']
            for mode, J in (('game', jg), ('master', jm)):
                arr, org = crop(pieces[(mode, part)])
                if arr is None: continue
                f = f'base/parts/{mode}/{vid}.png'; save(arr, P(f))
                piv = J.get(pv) or J.get('neck')
                entry[mode] = {'file': f, 'origin': org, 'size': [int(arr.shape[1]), int(arr.shape[0])], 'pivot': [piv[0] - org[0], piv[1] - org[1]]}
            lib['variants'][vid] = entry
        # garments
        rep['garments'] = {}
        for lname, L in fmap['libraries'].items():
            if L.get('kind') != 'garment': continue
            A = (L['assets'].get(cut['anim']) or {}).get(cut['dir'])
            if not A or not A.get('frames'): continue
            fr = A['frames'][min(cut['frame'], len(A['frames']) - 1)]
            slot = L['slot']; rule = body['garments'].get(slot)
            if not rule: continue
            covers = rule['covers']
            if cut.get('split') == 'head-only' and covers != ['head']: continue
            G_ = gp['libs'].setdefault(lname, {'slot': slot, 'pieces': {}, 'hides': {}})
            G_['slot'] = slot
            grep = rep['garments'][lname] = {}
            for mode, J in (('game', jg), ('master', jm)):
                a = load(P(fr['file'] if mode == 'game' else fr['master']))
                lab, names = label_map(cut, a.shape[:2], None if mode == 'game' else k)
                H, W = lab.shape
                tgt = np.empty((H, W), object)
                xs = np.arange(W)[None, :].repeat(H, 0)
                dest = {}
                op = a[:, :, 3] > 0
                for i, nm in enumerate(names):
                    m = (lab == i) & op
                    if not m.any(): continue
                    if isinstance(rule['fold'], str) or nm in covers or rule['fold'].get(nm) != '@side':
                        t = fold_to(rule['fold'], nm, covers, 0, view, W)
                        dest.setdefault(t, np.zeros((H, W), bool))
                        dest[t] |= m
                    else:
                        for half, sel in (('l', xs < W / 2), ('r', xs >= W / 2)):
                            mm = m & sel
                            if not mm.any(): continue
                            t = fold_to(rule['fold'], nm, covers, 0 if half == 'l' else W, view, W)
                            dest.setdefault(t, np.zeros((H, W), bool)); dest[t] |= mm
                out = np.zeros_like(a)
                for t, m in dest.items():
                    vid = cut['variants'].get(t)
                    if not vid: continue
                    pa = np.zeros_like(a); pa[m] = a[m]; out[m] = a[m]
                    arr, org = crop(pa)
                    f = f'clothing/parts/{lname}/{mode}/{vid}.png'; save(arr, P(f))
                    pv = body['parts'][t]['pivot']; piv = J.get(pv) or J.get('neck')
                    pc = G_['pieces'].setdefault(vid, {'cut': fid})
                    pc[mode] = {'file': f, 'origin': org, 'size': [int(arr.shape[1]), int(arr.shape[0])], 'pivot': [piv[0] - org[0], piv[1] - org[1]]}
                grep[mode] = int((out != a).any(2).sum())
                # body mask → pieces per BASE part (no folding: the mask is about the body under the garment)
                if fr.get('hide'):
                    h = load(P(fr['hide']['file'] if mode == 'game' else fr['hide']['master']))
                    hm = h[:, :, 3] > 0; outh = np.zeros(hm.shape, bool)
                    for i, nm in enumerate(names):
                        m = (lab == i) & hm
                        vid = cut['variants'].get(nm)
                        if not m.any() or not vid: continue
                        pa = np.zeros_like(h); pa[m] = h[m]; outh |= m
                        arr, org = crop(pa)
                        f = f'clothing/parts/{lname}/{mode}/{vid}_hide.png'; save(arr, P(f))
                        hc = G_['hides'].setdefault(vid, {'cut': fid})
                        hc[mode] = {'file': f, 'origin': org, 'size': [int(arr.shape[1]), int(arr.shape[0])]}
                    grep[mode + '_hide'] = int((outh != hm).sum())
        allz = all(v == 0 for v in rep['checks'].values()) and all(v == 0 for g in rep['garments'].values() for v in g.values())
        rep['lossless'] = allz; report['ok'] &= allz

    # usage index: which poses use each variant (filled after poses are known)
    if reset_poses or not os.path.exists(pose_path):
        poses = make_poses(cuts, lib)
    else:
        poses = json.load(open(pose_path)); poses['plan'] = PLAN
        gen = make_poses(cuts, lib); poses['frameMapNote'] = gen['frameMapNote']; poses['frameMapNoteFi'] = gen['frameMapNoteFi']
        for k, v in make_poses(cuts, lib)['poses'].items():          # refresh the Finnish/English notes of the generated poses
            if k in poses['poses']: poses['poses'][k]['note'] = v['note']; poses['poses'][k]['noteFi'] = v['noteFi']      # the plan is code-owned; poses are studio-owned
    json.dump(poses, open(pose_path, 'w'), indent=1, ensure_ascii=False)
    lib['note'] = ('Body-part variants. id = <part>.<view>.<anatomy>. origin = where the piece sat on its source canvas; '
                   'pivot = the joint point inside the piece (game / master px). A pose places the pivot on its joint. '
                   "face: 'separate' = eyes/brows/mouth are their own parts; 'baked' = drawn into the head. "
                   "underpaint = the head has skin filled in under the face parts (never seen in a normal pose).")
    gp['note'] = ('Garment pieces per BODY-PART VARIANT (not per frame). pieces[<variant>] is drawn wherever a pose uses that variant; '
                  'hides[<variant>] is the body mask cut out of that base part. cut = made from an existing whole layer by tools/part_split.py.')
    json.dump(lib, open(lib_path, 'w'), indent=1, ensure_ascii=False)
    json.dump(gp, open(gp_path, 'w'), indent=1, ensure_ascii=False)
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

def pack_atlas():
    """pack every part / garment-piece picture into one sheet per size (game, master): fewer requests, fewer files.
    Pixels are copied 1:1 (no scaling). metadata/parts_atlas.json maps file → [sheet, x, y, w, h]."""
    import glob
    out = {'format': 'snowstorm-parts-atlas', 'sheets': {}, 'frames': {}}
    for mode, maxw in (('game', 512), ('master', 4096)):
        files = sorted(glob.glob(P('base/parts', mode, '*.png')) + glob.glob(P('clothing/parts', '*', mode, '*.png')))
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


def make_poses(cuts, lib):
    s = cuts['frames']['idle_s_00']
    parts = dict(s['variants'])
    look = dict(parts); look.update({'head': 'head.se.front', 'eyes': None, 'brows': None, 'mouth': None})
    return {
        'format': 'snowstorm-poses', 'version': 1,
        'note': ('A pose = one view + a variant for every part + joint positions (canvas px, whole pixels). '
                 'Animations can point a frame at a pose (frameMap); frames without one use the whole sprite as before. '
                 'Edited in Avatar Studio → Pose Editor (draft in this browser, export Poses.json).'),
        'poses': {
            'idle_s': {'view': 's', 'canvas': [64, 110], 'ground': [32, 104], 'joints': s['joints'], 'parts': parts,
                       'compare': {'anim': 'idle', 'dir': 4, 'frame': 0},
                       'note': 'The S idle frame rebuilt from 14 parts. Must match the whole sprite pixel for pixel (bare and dressed).',
                       'noteFi': 'S-suunnan seisoma-asento koottuna 14 osasta. Oltava pikselilleen sama kuin kokonainen sprite (paljaana ja puettuna).'},
            'idle_s_look_se': {'view': 's', 'canvas': [64, 110], 'ground': [32, 104], 'joints': s['joints'], 'parts': look,
                               'headView': 'se',
                               'noteFi': 'TESTIASENTO: vartalo kohti S, pää kääntyneenä SE (katsoo johonkin oikealle). Ei uutta piirrosta: SE-pään variantti ja sille tehdyt hius- ja pipokappaleet käytetään S-vartalon päällä; takin, housujen, kenkien ja hanskojen kappaleet ovat S-kappaleet. Niska-nivel (30,53) löydetty Pose Editorissa 1 px askelin.',
                               'note': 'TEST POSE: body facing S, head turned to SE (looking at something to the right). No new drawing: the SE head variant + the hair and hat pieces made for it are reused on the S body; the parka, pants, shoes and mittens pieces are the S ones.'},
        },
        'frameMap': {'idle': {'s': ['idle_s']}},
        'plan': PLAN,
        'frameMapNote': 'Studio-only for now: the game keeps drawing whole sprites.',
        'frameMapNoteFi': 'Toistaiseksi vain studiossa: peli piirtää edelleen kokonaiset spritet.',
    }


if __name__ == '__main__':
    sys.exit(main())
