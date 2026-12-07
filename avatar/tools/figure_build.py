"""Snowstorm figure data – builds avatar/data/*.json from the existing asset metadata (base.json, clothing.json).

  FigureData.json        categories, sets (garments) with parts, palettes, colourable regions, hidden body parts,
                         compatibility rules, rarity (common / rare / ltd), unlock + ownership requirements.
                         SOURCE OF TRUTH once it exists: this script only creates it when missing (the Avatar Studio
                         edits and exports it). Use --reset-figuredata to start over.
  FigureMap.json         libraries (graphics packages) → per action, direction and frame → asset references
                         (atlas key, game file, original file, body mask), versions. Regenerated from the assets.
  AvatarGeometry.json    canvas, ground anchor, body parts, attachment points per action/direction/frame, depth order
                         per direction, body-mask regions. Regenerated.
  AvatarActions.json     the 19 actions (posture / gesture / hand item / looping / follow-up). Regenerated.
  AvatarAnimations.json  frames, durations, base-figure pose per frame, release frames, events, layer-order changes.
                         Regenerated.
"""
import json, os, sys
import numpy as np
from PIL import Image

ROOT = os.environ.get('AVATAR_OUT', '/home/claude/game/avatar')
DATA = f'{ROOT}/data'
DIRS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']

def lum(hexc):
    r, g, b = int(hexc[1:3], 16), int(hexc[3:5], 16), int(hexc[5:7], 16)
    return .299 * r + .587 * g + .114 * b

# ---------------------------------------------------------------- categories (set types)
CATEGORIES = {
    'hd':  {'name': 'Head & body', 'nameFi': 'Pää ja vartalo', 'slot': 'base',   'mandatory': True,  'palette': 'skin',   'maxSets': 1},
    'hr':  {'name': 'Hair',        'nameFi': 'Hiukset',        'slot': 'hair',   'mandatory': False, 'palette': 'hair',   'maxSets': 1},
    'hat': {'name': 'Headwear',    'nameFi': 'Päähineet',      'slot': 'hat',    'mandatory': False, 'palette': 'fabric', 'maxSets': 1},
    'ch':  {'name': 'Jackets & tops', 'nameFi': 'Takit ja paidat', 'slot': 'torso', 'mandatory': False, 'palette': 'fabric', 'maxSets': 1},
    'lg':  {'name': 'Trousers',    'nameFi': 'Housut',         'slot': 'legs',   'mandatory': False, 'palette': 'fabric', 'maxSets': 1},
    'sh':  {'name': 'Shoes',       'nameFi': 'Kengät',         'slot': 'shoes',  'mandatory': False, 'palette': 'fabric', 'maxSets': 1},
    'gl':  {'name': 'Gloves',      'nameFi': 'Hanskat',        'slot': 'gloves', 'mandatory': False, 'palette': 'fabric', 'maxSets': 1},
    'sc':  {'name': 'Scarves',     'nameFi': 'Kaulahuivit',    'slot': 'scarf',  'mandatory': False, 'palette': 'fabric', 'maxSets': 1},
    'ac':  {'name': 'Accessories', 'nameFi': 'Asusteet',       'slot': 'accessory', 'mandatory': False, 'palette': 'fabric', 'maxSets': 1},
}
# body regions a garment can hide (realised by the garment's body-mask graphics in FigureMap)
BODY_REGIONS = ['head', 'hair', 'torso', 'armL', 'armR', 'handL', 'handR', 'hips', 'legL', 'legR', 'footL', 'footR']

PALETTES = {
    'skin': {'mode': 'keys', 'note': 'exact swap of the skin key ramp (engine SKIN palettes)', 'colors': [
        {'id': 1, 'name': 'Base', 'nameFi': 'Perus', 'value': 'base'}, {'id': 2, 'name': 'Porcelain', 'nameFi': 'Posliini', 'value': 'porcelain'},
        {'id': 3, 'name': 'Light', 'nameFi': 'Vaalea', 'value': 'light'}, {'id': 4, 'name': 'Warm', 'nameFi': 'Lämmin', 'value': 'warm'},
        {'id': 5, 'name': 'Tan', 'nameFi': 'Ruskettunut', 'value': 'tan'}, {'id': 6, 'name': 'Brown', 'nameFi': 'Ruskea', 'value': 'brown'},
        {'id': 7, 'name': 'Deep', 'nameFi': 'Tumma', 'value': 'deep'}]},
    'hair': {'mode': 'tint', 'colors': [
        {'id': 1, 'name': 'As drawn', 'nameFi': 'Alkuperäinen', 'hex': None}, {'id': 2, 'name': 'Brown', 'nameFi': 'Ruskea', 'hex': '#6b4a2e'},
        {'id': 3, 'name': 'Blond', 'nameFi': 'Vaalea', 'hex': '#d8b56a'}, {'id': 4, 'name': 'Red', 'nameFi': 'Punainen', 'hex': '#b5462a'},
        {'id': 5, 'name': 'White', 'nameFi': 'Valkoinen', 'hex': '#e8e6e2'}, {'id': 6, 'name': 'Ice blue', 'nameFi': 'Jäänsininen', 'hex': '#6fb8e8', 'rarity': 'rare'}]},
    'fabric': {'mode': 'tint', 'colors': [
        {'id': 1, 'name': 'As drawn', 'nameFi': 'Alkuperäinen', 'hex': None}, {'id': 2, 'name': 'Red', 'nameFi': 'Punainen', 'hex': '#c8323c'},
        {'id': 3, 'name': 'Blue', 'nameFi': 'Sininen', 'hex': '#2f6fd0'}, {'id': 4, 'name': 'Green', 'nameFi': 'Vihreä', 'hex': '#2f9a54'},
        {'id': 5, 'name': 'Yellow', 'nameFi': 'Keltainen', 'hex': '#e8b923'}, {'id': 6, 'name': 'Purple', 'nameFi': 'Violetti', 'hex': '#7a4ac8'},
        {'id': 7, 'name': 'Black', 'nameFi': 'Musta', 'hex': '#2a2a30'}, {'id': 8, 'name': 'White', 'nameFi': 'Valkoinen', 'hex': '#eceef2'},
        {'id': 9, 'name': 'Pink', 'nameFi': 'Pinkki', 'hex': '#e46aa8'}, {'id': 10, 'name': 'Orange', 'nameFi': 'Oranssi', 'hex': '#e8752a'},
        {'id': 11, 'name': 'Teal', 'nameFi': 'Turkoosi', 'hex': '#1fa3a8'}, {'id': 12, 'name': 'Gold', 'nameFi': 'Kulta', 'hex': '#d4a72c', 'rarity': 'rare'}]},
}

def region_stats(lib, lo, hi, cloth, atlas):
    """median luminance of the colourable region of a library's game frames (reference for tinting)"""
    vals = []
    for anim in cloth['items'][lib]['anims'].values():
        for L in anim.values():
            for r in L:
                if not r: continue
                x, y, w, h = cloth['atlas']['rects'][r['atlas']]; a = atlas[y:y + h, x:x + w]; m = a[:, :, 3] > 0
                px = a[m][:, :3].astype(float); l = px @ [.299, .587, .114]
                out = (px[:, 0] == 0x1b) & (px[:, 1] == 0x22) & (px[:, 2] == 0x35)
                vals += list(l[(l >= lo) & (l <= hi) & ~out])
    return round(float(np.median(vals)), 1) if vals else None

def default_figuredata(cloth, atlas):
    # existing graphics libraries → sets. ids follow the example figure hd-100-1.hr-101-2.hat-200-3.ch-300-1.lg-400-2.sh-500-1.gl-600-2
    S = {
        'hd-100': {'category': 'hd', 'name': 'Snowstorm base figure', 'nameFi': 'Snowstorm-hahmopohja', 'parts': [{'type': 'bd', 'lib': 'base_figure', 'colorable': True, 'palette': 'skin'}],
                   'hides': [], 'rarity': 'common', 'unlock': {'type': 'free'}, 'selectable': True, 'defaultColor': 1},
        'hr-101': {'category': 'hr', 'name': 'Messy hair', 'nameFi': 'Pörrötukka', 'lib': 'hair_messy_black', 'region': [22, 90], 'hides': [], 'rarity': 'common', 'unlock': {'type': 'free'}, 'defaultColor': 1},
        'hat-200': {'category': 'hat', 'name': 'Snowflake beanie', 'nameFi': 'Lumihiutalepipo', 'lib': 'beanie_navy', 'region': [36, 110], 'hides': [], 'rarity': 'common', 'unlock': {'type': 'shop', 'price': 150, 'currency': 'crowns'}, 'defaultColor': 1},
        'ch-300': {'category': 'ch', 'name': 'Winter parka', 'nameFi': 'Talviparka', 'lib': 'parka_white', 'region': [140, 236], 'hides': ['torso', 'armL', 'armR', 'handL', 'handR'], 'rarity': 'rare', 'unlock': {'type': 'shop', 'price': 900, 'currency': 'crowns'}, 'defaultColor': 1},
        'lg-400': {'category': 'lg', 'name': 'Cargo trousers', 'nameFi': 'Cargohousut', 'lib': 'cargo_black', 'region': [36, 110], 'hides': ['hips', 'legL', 'legR'], 'rarity': 'common', 'unlock': {'type': 'shop', 'price': 300, 'currency': 'crowns'}, 'defaultColor': 1},
        'sh-500': {'category': 'sh', 'name': 'Snow sneakers', 'nameFi': 'Lumitennarit', 'lib': 'sneakers_white', 'region': [140, 236], 'hides': ['footL', 'footR'], 'rarity': 'common', 'unlock': {'type': 'free'}, 'defaultColor': 1},
        'gl-600': {'category': 'gl', 'name': 'Mittens', 'nameFi': 'Lapaset', 'lib': 'mittens_black', 'region': [36, 110], 'hides': ['handL', 'handR'], 'rarity': 'ltd', 'ltd': {'limit': 500, 'series': 'Winter 2026'}, 'unlock': {'type': 'event', 'event': 'winter_2026'}, 'defaultColor': 1},
    }
    sets = {}
    for sid, s in S.items():
        cat, num = sid.split('-')
        if 'lib' in s:
            lo, hi = s.pop('region'); lib = s.pop('lib')
            s['parts'] = [{'type': cat, 'lib': lib, 'colorable': True, 'palette': CATEGORIES[cat]['palette'],
                           'region': {'lum': [lo, hi], 'ref': region_stats(lib, lo, hi, cloth, atlas), 'excludeOutline': True}}]
        s.update({'id': int(num), 'selectable': s.get('selectable', True), 'compat': {'excludes': [], 'requires': []}})
        sets[sid] = s
    # an example rule: the parka's fur collar does not go with a scarf
    sets['ch-300']['compat']['excludes'] = ['sc']
    return {'format': 'snowstorm-figuredata', 'version': 1, 'categories': CATEGORIES, 'bodyRegions': BODY_REGIONS, 'palettes': PALETTES,
            'rarities': {'common': {'name': 'Common', 'nameFi': 'Tavallinen'}, 'rare': {'name': 'Rare', 'nameFi': 'Harvinainen'},
                         'ltd': {'name': 'Limited', 'nameFi': 'Rajoitettu', 'needs': 'ltd.limit + serial number per owned copy'}},
            'unlockTypes': {'free': 'everyone owns it', 'shop': 'bought with crowns', 'event': 'given during an event',
                            'achievement': 'given for an achievement', 'admin': 'given by an administrator'},
            'defaultFigure': 'hd-100-1', 'sets': sets}

def figuremap(base, cloth):
    libs = {}
    # the base figure: one whole-body drawing per action/direction/frame
    A = {}
    for an, a in base['animations'].items():
        A[an] = {}
        for d in DIRS:
            D = a['directions'].get(d, {'source': 'missing'}); src = D.get('source', 'missing')
            if src == 'own' or src.startswith('copy:'):
                A[an][d] = {'source': src, 'frames': [None if not r else {'atlas': 'base', 'key': r['atlas'], 'file': r['file'], 'master': r.get('master'),
                                                                        'effects': [{'type': e['type'], 'key': e['atlas'], 'file': e['file'], 'master': e.get('master')} for e in r.get('effects', [])],
                                                                        'bakedItem': r.get('bakedItem')} for r in D['frames']]}
            else: A[an][d] = {'source': src}
    libs['base_figure'] = {'version': 1, 'kind': 'body', 'mode': 'canvas', 'assets': A}
    for lib, it in cloth['items'].items():
        A = {}
        for an, dd in it['anims'].items():
            A[an] = {}
            for d, L in dd.items():
                A[an][d] = {'source': 'own', 'frames': [None if not r else dict({'atlas': 'clothing', 'key': r['atlas'], 'file': r['file'], 'master': r.get('master')},
                                                                                **({'hide': {'key': r['hide']['atlas'], 'file': r['hide']['file'], 'master': r['hide'].get('master')}} if r.get('hide') else {})) for r in L]}
        libs[lib] = {'version': 1, 'kind': 'garment', 'slot': it['slot'], 'mode': 'canvas', 'assets': A}
    return {'format': 'snowstorm-figuremap', 'version': 1, 'atlases': {'base': base['atlas']['file'], 'clothing': cloth['atlas']['file'],
            'masterIndex': 'metadata/master_atlas.json'}, 'directions': DIRS,
            'modes': {'canvas': 'the frame is a full canvas aligned on the ground anchor', 'anchor': 'a small sprite placed on an attachment point (offset in px)'},
            'libraries': libs}

ACTIONS = [  # id, code, type, loop, hand item, can move, follow-up, priority
    ('idle', 'std', 'posture', True, None, True, None, 0), ('walk', 'wlk', 'posture', True, None, True, None, 1), ('run', 'run', 'posture', True, None, True, None, 1),
    ('snow_pickup', 'spk', 'gesture', False, 'snowball', False, 'snow_hold', 3), ('snow_hold', 'sho', 'posture', True, 'snowball', True, None, 2),
    ('snow_aim', 'sai', 'gesture', True, 'snowball', False, None, 3), ('snow_throw', 'sth', 'gesture', False, 'snowball', False, 'idle', 4),
    ('hit', 'hit', 'reaction', False, None, False, 'idle', 5), ('fall', 'fal', 'reaction', False, None, False, 'knocked_out', 6),
    ('knocked_out', 'ko', 'posture', True, None, False, None, 6), ('getup', 'gup', 'gesture', False, None, False, 'idle', 5),
    ('basketball_pickup', 'bpk', 'gesture', False, 'basketball', False, 'basketball_hold', 3), ('basketball_hold', 'bho', 'posture', True, 'basketball', True, None, 2),
    ('basketball_dribble', 'bdr', 'posture', True, 'basketball', True, None, 2), ('basketball_shoot', 'bsh', 'gesture', False, 'basketball', False, 'idle', 4),
    ('cocoa_drink', 'cco', 'gesture', True, 'cocoa_mug', False, None, 3), ('sit', 'sit', 'posture', True, None, False, None, 2),
    ('wave', 'wav', 'gesture', False, None, True, 'idle', 3), ('victory', 'vic', 'expression', True, None, False, None, 4),
]
REQUIRED = {'idle': 1, 'walk': 6, 'run': 6, 'snow_pickup': 10, 'snow_hold': 1, 'snow_aim': 2, 'snow_throw': 9, 'hit': 3, 'fall': 4, 'knocked_out': 1, 'getup': 7,
            'basketball_pickup': 5, 'basketball_hold': 1, 'basketball_dribble': 5, 'basketball_shoot': 13, 'cocoa_drink': 6, 'sit': 3, 'wave': 4, 'victory': 5}
DEPTH = ['base', 'legs', 'shoes', 'torso', 'scarf', 'gloves', 'hair', 'hat', 'accessory', 'handItem', 'effects']

def actions(base):
    out = {}
    for (aid, code, typ, loop, hand, move, nxt, pri) in ACTIONS:
        a = base['animations'].get(aid)
        out[aid] = {'code': code, 'type': typ, 'loop': loop, 'handItem': hand, 'canMove': move, 'next': nxt, 'priority': pri,
                    'animation': aid, 'requiredFrames': REQUIRED[aid], 'implemented': bool(a),
                    'drawnFrames': a['frames'] if a else 0}
    return {'format': 'snowstorm-avatar-actions', 'version': 1, 'note': 'type: posture = held state, gesture = plays once (unless loop), reaction = caused by the game, expression = emote',
            'actions': out}

def geometry(base):
    G = {'format': 'snowstorm-avatar-geometry', 'version': 1, 'canvas': base['canvas'], 'wideCanvas': [96, 110], 'ground': base['ground'], 'standHeight': base['standHeight'],
         'masterCanvas': base['masterCanvas'], 'masterGround': base['masterGround'], 'directions': DIRS, 'mirror': base['mirror'],
         'bodyParts': {'head': ['head', 'hat', 'hair'], 'neck': ['neck'], 'torso': ['neck', 'hip'], 'armL': ['shoulderL', 'elbowL', 'wristL'], 'armR': ['shoulderR', 'elbowR', 'wristR'],
                       'handL': ['handL'], 'handR': ['handR'], 'hips': ['hip'], 'legL': ['hip', 'kneeL'], 'legR': ['hip', 'kneeR'], 'footL': ['footL'], 'footR': ['footR']},
         'attachmentPoints': ['root', 'ground', 'head', 'hair', 'hat', 'neck', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'handL', 'handR',
                              'hip', 'kneeL', 'kneeR', 'footL', 'footR', 'snowball', 'basketball', 'cocoa', 'back', 'effect'],
         'depth': {d: DEPTH for d in DIRS},
         'depthNote': 'drawn first → last. Animations may override per frame (AvatarAnimations → layerOverrides).',
         'masks': {'mode': 'per garment frame (FigureMap → hide); hides the body pixels the garment covers', 'regions': BODY_REGIONS},
         'anchors': {}}
    for an, a in base['animations'].items():
        G['anchors'][an] = {}
        for d, D in a['directions'].items():
            if D.get('source') != 'own': continue
            G['anchors'][an][d] = [r['anchors'] if r else None for r in D['frames']]
    return G

def animations(base):
    out = {}
    for (aid, code, typ, loop, hand, move, nxt, pri) in ACTIONS:
        a = base['animations'].get(aid)
        if not a:
            out[aid] = {'implemented': False, 'frameMs': None, 'loop': loop, 'frames': [], 'requiredFrames': REQUIRED[aid]}
            continue
        n = a['frames']
        frames = []
        for i in range(n):
            ev = [e for e in a.get('events', []) if e['frame'] == i]
            f = {'index': i, 'ms': a['frameMs'], 'body': {'lib': 'base_figure', 'frame': i}, 'events': ev}
            if hand and i <= (a.get('releaseFrame') if a.get('releaseFrame') is not None else n): f['handItem'] = {'item': hand, 'anchor': 'handR' if hand != 'basketball' else 'basketball', 'z': 'front'}
            frames.append(f)
        lo = []
        if aid == 'cocoa_drink': lo.append({'frames': 'all', 'layer': 'handItem', 'above': 'hat', 'why': 'the mug is in front of the face'})
        if aid in ('snow_throw', 'basketball_shoot', 'victory', 'snow_aim'): lo.append({'frames': 'all', 'layer': 'effects', 'above': 'hat'})
        if aid in ('snow_throw', 'snow_aim'): lo.append({'dirs': ['n', 'ne', 'nw'], 'frames': 'all', 'layer': 'handItem', 'below': 'base', 'why': 'back view: the hand item is behind the body'})
        out[aid] = {'implemented': True, 'frameMs': a['frameMs'], 'loop': a['loop'], 'canvas': a['canvas'], 'ground': a['ground'], 'releaseFrame': a.get('releaseFrame'),
                    'events': a.get('events', []), 'frames': frames, 'layerOverrides': lo, 'requiredFrames': REQUIRED[aid],
                    'directions': {d: a['directions'][d]['source'] for d in DIRS}, 'anchorsIn': 'AvatarGeometry.anchors'}
    return {'format': 'snowstorm-avatar-animations', 'version': 1, 'animations': out}

if __name__ == '__main__':
    base = json.load(open(f'{ROOT}/metadata/base.json')); cloth = json.load(open(f'{ROOT}/metadata/clothing.json'))
    atlas = np.array(Image.open(f'{ROOT}/{cloth["atlas"]["file"]}').convert('RGBA'))
    os.makedirs(DATA, exist_ok=True)
    fd = f'{DATA}/FigureData.json'
    if not os.path.exists(fd) or '--reset-figuredata' in sys.argv:
        json.dump(default_figuredata(cloth, atlas), open(fd, 'w'), indent=1, ensure_ascii=False); print('FigureData.json created')
    else: print('FigureData.json kept (source of truth)')
    json.dump(figuremap(base, cloth), open(f'{DATA}/FigureMap.json', 'w'), separators=(',', ':'))
    json.dump(geometry(base), open(f'{DATA}/AvatarGeometry.json', 'w'), separators=(',', ':'))
    json.dump(actions(base), open(f'{DATA}/AvatarActions.json', 'w'), indent=1)
    json.dump(animations(base), open(f'{DATA}/AvatarAnimations.json', 'w'), separators=(',', ':'))
    for f in sorted(os.listdir(DATA)): print(f, os.path.getsize(f'{DATA}/{f}'))
