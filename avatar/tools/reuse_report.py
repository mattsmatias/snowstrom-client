"""Which existing animation frames can be split into body-part variants that fit the approved idle part set?
For every own (non-idle) frame: the view, the drawing it came from, style (new drawings 01–29 vs the older first sheet), baked hand
items, and how far its head / torso / legs are from the idle parts of the same view (best whole-pixel offset, no scaling).
Writes metadata/reuse_report.json. A region 'fits' only if ≥ 90 % of its pixels match the idle part exactly."""
import json, os
import numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
P = lambda *a: os.path.join(ROOT, *a)
base = json.load(open(P('metadata/base.json'))); lib = json.load(open(P('data/PartLibrary.json')))['variants']
review = base.get('review', {})
DEF = {'head': 'front', 'torso': 'upright', 'pelvis': 'stand', 'legL': 'straight', 'legR': 'straight'}
def best(frame, vid):
    v = lib.get(vid)
    if not v or v.get('empty') or 'game' not in v: return None
    a = np.array(Image.open(P(v['game']['file'])).convert('RGBA')); m = a[:, :, 3] > 0
    H, W = frame.shape[:2]; o = v['game']['origin']; bst = None
    for dy in range(-10, 11):
        for dx in range(-12, 13):
            y0, x0 = o[1] + dy, o[0] + dx
            if y0 < 0 or x0 < 0 or y0 + a.shape[0] > H or x0 + a.shape[1] > W: continue
            sub = frame[y0:y0 + a.shape[0], x0:x0 + a.shape[1]]
            same = int((sub[m] == a[m]).all(1).sum())
            if bst is None or same > bst[0]: bst = (same, dx, dy)
    return {'match': round(bst[0] / m.sum(), 3), 'offset': [bst[1], bst[2]]} if bst else None
out = []
for an, A in base['animations'].items():
    if an == 'idle': continue
    for d, D in A['directions'].items():
        if D['source'] != 'own': continue
        for i, f in enumerate(D['frames']):
            fr = np.array(Image.open(P(f['file'])).convert('RGBA'))
            key = os.path.basename(f['file']).replace('.png', '')
            old = review.get(key, '').startswith('first sheet')
            reg = {p: best(fr, f'{p}.{d}.{a}') for p, a in DEF.items()}
            fits = [p for p, r in reg.items() if r and r['match'] >= .9]
            notes = []
            if old: notes.append('older drawing style (first sheet) – redraw on the new base figure')
            if f.get('bakedItem'): notes.append(f"{f['bakedItem']} drawn into the hands – the hands cannot be reused, the item must be its own layer")
            if review.get(key) and not old: notes.append(review[key])
            if not old and d == 'e' and reg['head'] and reg['head']['match'] < .9: notes.append('three-quarter angle (both eyes, chest showing) – not the approved idle E profile')
            verdict = 'cut' if len(fits) >= 3 and not old else 'pose-reference'
            out.append({'frame': key, 'anim': an, 'view': d, 'index': i, 'drawing': f.get('source'), 'style': 'old' if old else 'new',
                        'bakedItem': f.get('bakedItem'), 'match': reg, 'fits': fits, 'verdict': verdict, 'notes': notes})
summary = {'frames': len(out), 'cut': sum(1 for r in out if r['verdict'] == 'cut'), 'poseReference': sum(1 for r in out if r['verdict'] == 'pose-reference'),
           'oldStyle': sum(1 for r in out if r['style'] == 'old'), 'bakedItems': sum(1 for r in out if r['bakedItem'])}
json.dump({'note': __doc__, 'summary': summary, 'frames': out}, open(P('metadata/reuse_report.json'), 'w'), indent=1, ensure_ascii=False)
print(json.dumps(summary))
for r in out: print(r['frame'], r['style'], r['verdict'], {p: (x['match'] if x else None) for p, x in r['match'].items()}, '|', '; '.join(r['notes'])[:110])
