"""Snowstorm Avatar Engine – modular part plan: every frame of the 19 actions as body-part anatomy, the variants that
gives per view, their status against what exists, and the exact list of PNG files still to be drawn.

Reads   data/PartLibrary.json, data/GarmentParts.json, data/BodyParts.json, data/AvatarActions.json, metadata/base.json
Writes  data/PartPlan.json            catalogue (variant → view, pose, pivot, frame size, used by, reference, status)
        metadata/parts_needed.csv     the delivery list (one row per PNG file), Finnish column names
Rules   - drawn views: s, se, e, ne, n. sw / w / nw are whole-view mirrors of se / e / ne (L↔R swap), except the idle set,
          which has its own approved drawings in all 8 views.
        - a variant is 'ready' only if it exists in PartLibrary.json (cut losslessly or imported) and is not flagged;
          'fix' = exists but flagged for review; 'mirror' = made by mirroring a drawn view; 'missing' = must be drawn.
        - the template frame: a PNG exactly W×H px with the joint (pivot) at the given pixel. Same rule at original
          size (optional): W×k × H×k, pivot × k, k = the view's original scale.
"""
import json, os, csv, math
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
P = lambda *a: os.path.join(ROOT, *a)

DRAWN = ['s', 'se', 'e', 'ne', 'n']
MIRROR = {'sw': 'se', 'w': 'e', 'nw': 'ne'}
ALL = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
FACELESS = {'n', 'ne', 'nw'}                 # no face features drawn in back views (ne/nw: eyebrow edge baked in head)
PROFILE_NO_MOUTH = set()                     # side views get small mouth parts at the profile edge for expressions

# ---------------------------------------------------------------- anatomy vocabulary (view-independent)
A = {
 'head':  {'front': ('perusasento, katse suoraan kuvakulman suuntaan', 'neutral, looking along the view'),
           'tilt_down': ('pää kallistettu alas (katse maahan/mukiin)', 'tilted down (looking at the ground / mug)'),
           'tilt_up': ('pää kallistettu ylös (katse koriin/ylös)', 'tilted up (looking at the hoop / up)'),
           'lying': ('pää maassa makuuasennossa (selällään)', 'resting on the ground, lying on the back')},
 'eyes':  {'open': ('auki', 'open'), 'closed': ('kiinni (räpäytys, tyrmätty)', 'closed (blink, knocked out)'),
           'squint': ('siristetty (tähtäys, ponnistus)', 'squint (aiming, effort)'), 'wide': ('ammollaan (osuma, säikähdys)', 'wide (hit, startle)'),
           'happy': ('iloiset kaaret ^ ^ (voitto)', 'happy arcs ^ ^ (victory)')},
 'brows': {'neutral': ('neutraalit', 'neutral'), 'angry': ('kurtussa (tähtäys, heitto)', 'frown (aim, throw)'), 'raised': ('koholla (osuma, yllätys)', 'raised (hit, surprise)')},
 'mouth': {'closed': ('kiinni', 'closed'), 'smile': ('avoin hymy (voitto, vilkutus)', 'open smile (victory, wave)'),
           'shout': ('huuto / ponnistus (heitto, osuma)', 'shout / effort (throw, hit)'), 'drink': ('juo (huulet mukilla)', 'drinking (lips on the mug)')},
 'torso': {'upright': ('suora seisonta', 'upright'), 'lean_fwd': ('kallistunut eteen ~15° (juoksu, heiton loppu)', 'leaning forward ~15° (run, throw release)'),
           'lean_back': ('kallistunut taakse (osuma, kaatuminen)', 'leaning back (hit, falling)'),
           'twist_back': ('kiertynyt taakse heittoa varten (heittokäden olka taakse)', 'twisted back for the throw (throwing shoulder back)'),
           'bend_down': ('kumartunut maahan ~60° (lumen otto, nousu)', 'bent down ~60° (picking up snow, getting up)'),
           'arms_up': ('suora, molemmat kädet ylhäällä (olkapäät nousseet)', 'upright with both arms up (shoulders raised)'),
           'sit': ('istuu suorassa (lantio maassa / penkillä)', 'sitting upright'),
           'lying_back': ('makaa selällään', 'lying on the back')},
 'pelvis': {'stand': ('seisonta', 'standing'), 'sit': ('istuu (reidet eteen)', 'sitting (thighs forward)'), 'lying': ('makaa selällään', 'lying on the back')},
 'arm':   {'hang': ('roikkuu vartalon vieressä', 'hanging at the side'), 'swing_fwd': ('heilahdus eteen (kävely)', 'swung forward (walk)'),
           'swing_back': ('heilahdus taakse (kävely)', 'swung back (walk)'), 'run_fwd': ('kyynärpää 90°, käsi edessä (juoksu)', 'elbow 90°, hand forward (run)'),
           'run_back': ('kyynärpää 90°, kyynärpää takana (juoksu)', 'elbow 90°, elbow back (run)'), 'run_mid': ('kyynärpää 90° vartalon vieressä (juoksun välivaihe)', 'elbow 90° beside the body (run passing)'),
           'reach_down': ('ojentuu maahan asti (lumi, pallo)', 'reaching down to the ground (snow, ball)'),
           'hold_front': ('kyynärvarsi eteen rinnan korkeudelle, pitää esinettä', 'forearm forward at chest height, holding an item'),
           'throw_windup': ('heittokäsi taakse pään taakse, pallo kädessä', 'throwing arm back behind the head, ball in hand'),
           'throw_release': ('heittokäsi ojentunut eteen (irrotus)', 'throwing arm stretched forward (release)'),
           'aim_point': ('vapaa käsi ojennettu eteen tähtäykseen', 'free arm stretched forward to aim'),
           'raise_up': ('käsi suoraan ylös', 'arm straight up'), 'shoot_set': ('pallo otsan edessä, kyynärpää ylhäällä (heiton lataus)', 'ball in front of the forehead, elbow up (shot set)'),
           'dribble': ('käsi alhaalla eteen, painaa palloa (kuljetus)', 'arm down-forward pushing the ball (dribble)'),
           'mug_to_mouth': ('kyynärvarsi ylös, muki suulla', 'forearm up, mug at the mouth'),
           'wave_out': ('kyynärvarsi ylös, kämmen ulospäin (vilkutus 1)', 'forearm up, hand out (wave 1)'),
           'wave_in': ('kyynärvarsi ylös, kämmen sisäänpäin (vilkutus 2)', 'forearm up, hand in (wave 2)'),
           'sit_rest': ('kädet polvilla istuessa', 'hands resting on the knees when sitting'),
           'push_ground': ('kämmen maassa, tukee nousua', 'palm on the ground, pushing up'),
           'lying': ('makaa vartalon vieressä maassa', 'lying beside the body on the ground')},
 'hand':  {'relaxed': ('rento', 'relaxed'), 'fist': ('nyrkki (juoksu, voitto)', 'fist (run, victory)'), 'open': ('avoin kämmen', 'open palm'),
           'grip_ball': ('pyöreä ote (lumipallo, koripallo)', 'round grip (snowball, basketball)'), 'grip_mug': ('ote mukin kahvasta', 'gripping the mug handle')},
 'leg':   {'straight': ('suora seisonta', 'straight, standing'), 'step_fwd': ('askel eteen (kantapää edellä)', 'step forward (heel first)'),
           'step_back': ('askel taakse (työntävä jalka)', 'step back (pushing leg)'), 'passing': ('ohittava jalka, polvi hieman koukussa', 'passing leg, knee slightly bent'),
           'run_fwd': ('polvi ylhäällä eteen (juoksu)', 'knee up and forward (run)'), 'run_back': ('jalka potkaistu taakse (juoksu)', 'leg kicked back (run)'),
           'knee_bent': ('polvi koukussa (kyykky, lataus)', 'knee bent (crouch, dip)'), 'kneel': ('polvi maassa (nousu)', 'knee on the ground (getting up)'),
           'sit': ('istuessa: reisi eteen, sääri alas', 'sitting: thigh forward, shin down'), 'lying': ('makaa suorana maassa', 'lying straight on the ground')},
 'foot':  {'flat': ('koko jalkapohja maassa', 'flat on the ground'), 'toe': ('kantapää ilmassa, varpaat maassa', 'heel up, toes down'),
           'heel': ('kantapää maassa, varpaat ylhäällä', 'heel down, toes up'), 'air': ('ilmassa (juoksun lento)', 'in the air (run flight)'), 'lying': ('makuuasennossa, varpaat ylös', 'lying, toes up')},
}
KIND = {'armL': 'arm', 'armR': 'arm', 'handL': 'hand', 'handR': 'hand', 'legL': 'leg', 'legR': 'leg', 'footL': 'foot', 'footR': 'foot'}
DEFAULT = {'head': 'front', 'eyes': 'open', 'brows': 'neutral', 'mouth': 'closed', 'torso': 'upright', 'pelvis': 'stand',
           'armL': 'hang', 'armR': 'hang', 'handL': 'relaxed', 'handR': 'relaxed', 'legL': 'straight', 'legR': 'straight', 'footL': 'flat', 'footR': 'flat'}
PARTS = list(DEFAULT)

# ---------------------------------------------------------------- the 19 actions, frame by frame (only what differs from DEFAULT)
def F(**k): return k
def sw(f):   # swap left/right
    o = {}
    for k, v in f.items():
        if k.endswith('L'): o[k[:-1] + 'R'] = v
        elif k.endswith('R'): o[k[:-1] + 'L'] = v
        else: o[k] = v
    return o
LYING = F(head='lying', eyes='closed', torso='lying_back', pelvis='lying', armL='lying', armR='lying', legL='lying', legR='lying', footL='lying', footR='lying')
walk0 = F(legL='step_fwd', footL='heel', legR='step_back', footR='toe', armL='swing_back', armR='swing_fwd')
walk2 = F(legR='passing', footR='toe')
run0 = F(torso='lean_fwd', legL='run_fwd', footL='air', legR='step_back', footR='toe', armL='run_back', armR='run_fwd', handL='fist', handR='fist')
run1 = F(torso='lean_fwd', legL='step_fwd', footL='flat', legR='run_back', footR='air', armL='run_back', armR='run_fwd', handL='fist', handR='fist')
run2 = F(torso='lean_fwd', legL='straight', legR='passing', footR='air', armL='run_mid', armR='run_mid', handL='fist', handR='fist')
pick_dn = F(head='tilt_down', torso='bend_down', legL='knee_bent', legR='knee_bent', armL='reach_down', armR='reach_down')
aim = F(torso='twist_back', armR='throw_windup', handR='grip_ball', armL='aim_point', handL='open', legL='step_fwd', footL='flat', eyes='squint', brows='angry', item='snowball')
hold_ball = F(armL='hold_front', armR='hold_front', handL='grip_ball', handR='grip_ball')
ACTIONS = {
 'idle': [F()],
 'walk': [walk0, walk0, walk2, sw(walk0), sw(walk0), sw(walk2)],
 'run': [run0, run1, run2, sw(run0), sw(run1), sw(run2)],
 'snow_pickup': [F(), pick_dn, dict(pick_dn, handL='open', handR='open'), dict(pick_dn, handL='grip_ball', handR='grip_ball'), dict(pick_dn, handL='grip_ball', handR='grip_ball', item='snowball'),
                 F(head='tilt_down', torso='bend_down', legL='knee_bent', legR='knee_bent', armR='hold_front', handR='grip_ball', item='snowball'),
                 F(torso='lean_fwd', legL='knee_bent', legR='knee_bent', armR='hold_front', handR='grip_ball', item='snowball'),
                 F(armR='hold_front', handR='grip_ball', item='snowball'), F(armR='hold_front', handR='grip_ball', item='snowball'), F(armR='hold_front', handR='grip_ball', item='snowball')],
 'snow_hold': [F(armR='hold_front', handR='grip_ball', item='snowball')],
 'snow_aim': [aim, aim],
 'snow_throw': [aim, F(torso='lean_fwd', armR='throw_release', handR='open', armL='swing_back', legL='step_fwd', legR='step_back', footR='toe', mouth='shout', brows='angry'),
                F(torso='lean_fwd', armR='throw_release', handR='relaxed', armL='swing_back', legL='step_fwd', legR='step_back', footR='toe'),
                F(torso='lean_fwd', armR='swing_fwd', armL='swing_back', legL='step_fwd', legR='step_back', footR='toe'),
                F(armR='swing_fwd', legL='step_fwd', legR='passing'), F(armR='swing_fwd'), F(), F(), F()],
 'hit': [F(torso='lean_back', armL='swing_back', armR='swing_back', eyes='closed', brows='raised', mouth='shout'),
         F(torso='lean_back', armL='swing_back', armR='swing_back', eyes='wide', brows='raised', mouth='shout'), F(eyes='wide', brows='raised')],
 'fall': [F(torso='lean_back', armL='raise_up', armR='swing_fwd', legL='step_fwd', footL='heel', eyes='wide', brows='raised', mouth='shout'),
          F(torso='sit', pelvis='sit', legL='sit', legR='sit', armL='push_ground', armR='push_ground', handL='open', handR='open', eyes='closed', mouth='shout'), LYING, LYING],
 'knocked_out': [LYING],
 'getup': [LYING, F(torso='sit', pelvis='sit', legL='sit', legR='sit', armL='push_ground', armR='push_ground', handL='open', handR='open'),
           F(torso='lean_fwd', pelvis='sit', legL='sit', legR='kneel', armR='push_ground', handR='open'),
           F(head='tilt_down', torso='bend_down', legL='knee_bent', legR='kneel', armR='push_ground', handR='open', eyes='squint'),
           F(torso='bend_down', legL='knee_bent', legR='knee_bent'), F(torso='lean_fwd', legL='knee_bent', legR='knee_bent'), F()],
 'basketball_pickup': [pick_dn, dict(pick_dn, handL='grip_ball', handR='grip_ball', item='basketball'),
                       dict(hold_ball, torso='bend_down', head='tilt_down', legL='knee_bent', legR='knee_bent', item='basketball'),
                       dict(hold_ball, torso='lean_fwd', item='basketball'), dict(hold_ball, item='basketball')],
 'basketball_hold': [dict(hold_ball, item='basketball')],
 'basketball_dribble': [dict(hold_ball, item='basketball'), F(armR='dribble', handR='open', armL='hold_front', legL='knee_bent', legR='knee_bent', item='basketball'),
                        F(armR='dribble', handR='open', armL='hold_front', legL='knee_bent', legR='knee_bent', item='basketball'),
                        F(armR='dribble', handR='open', armL='hold_front', legL='knee_bent', legR='knee_bent', item='basketball'), dict(hold_ball, item='basketball')],
 'basketball_shoot': [dict(hold_ball, item='basketball'), dict(hold_ball, legL='knee_bent', legR='knee_bent', item='basketball'),
                      dict(hold_ball, legL='knee_bent', legR='knee_bent', item='basketball'), dict(hold_ball, legL='knee_bent', legR='knee_bent', item='basketball'),
                      F(head='tilt_up', torso='arms_up', armL='shoot_set', armR='shoot_set', handL='grip_ball', handR='grip_ball', item='basketball'),
                      F(head='tilt_up', torso='arms_up', armL='raise_up', armR='raise_up', handL='open', handR='open', footL='toe', footR='toe'),
                      F(head='tilt_up', torso='arms_up', armL='raise_up', armR='raise_up', handL='open', handR='open', footL='toe', footR='toe'),
                      F(head='tilt_up', torso='arms_up', armL='raise_up', armR='raise_up', handL='open', handR='open'),
                      F(head='tilt_up', armR='raise_up', handR='open'), F(armR='swing_fwd'), F(), F(), F()],
 'cocoa_drink': [F(armR='hold_front', handR='grip_mug', item='cocoa_mug'), F(armR='mug_to_mouth', handR='grip_mug', head='tilt_up', item='cocoa_mug'),
                 F(armR='mug_to_mouth', handR='grip_mug', head='tilt_up', eyes='closed', mouth='drink', item='cocoa_mug'),
                 F(armR='mug_to_mouth', handR='grip_mug', head='tilt_up', eyes='closed', mouth='drink', item='cocoa_mug'),
                 F(armR='mug_to_mouth', handR='grip_mug', head='tilt_up', item='cocoa_mug'), F(armR='hold_front', handR='grip_mug', item='cocoa_mug')],
 'sit': [F(torso='sit', pelvis='sit', legL='sit', legR='sit', armL='sit_rest', armR='sit_rest'),
         F(torso='sit', pelvis='sit', legL='sit', legR='sit', armL='sit_rest', armR='sit_rest'),
         F(torso='sit', pelvis='sit', legL='sit', legR='sit', armL='sit_rest', armR='sit_rest', eyes='closed')],
 'wave': [F(armR='wave_out', handR='open', mouth='smile'), F(armR='wave_in', handR='open', mouth='smile'),
          F(armR='wave_out', handR='open', mouth='smile'), F(armR='wave_in', handR='open', mouth='smile')],
 'victory': [F(torso='arms_up', armL='raise_up', armR='raise_up', handL='fist', handR='fist', eyes='happy', mouth='smile'),
             F(torso='arms_up', armL='raise_up', armR='raise_up', handL='fist', handR='fist', eyes='happy', mouth='smile', footL='toe', footR='toe'),
             F(torso='arms_up', armL='raise_up', armR='raise_up', handL='fist', handR='fist', eyes='happy', mouth='smile'),
             F(armR='raise_up', handR='fist', eyes='happy', mouth='smile'), F(armR='raise_up', handR='fist', eyes='happy', mouth='smile')],
}
PRIORITY = {'walk': 1, 'run': 1, 'snow_pickup': 1, 'snow_throw': 1, 'snow_aim': 1, 'snow_hold': 1, 'basketball_shoot': 2, 'cocoa_drink': 2, 'sit': 2,
            'fall': 2, 'getup': 2, 'knocked_out': 2, 'hit': 3, 'basketball_pickup': 3, 'basketball_hold': 3, 'basketball_dribble': 3, 'wave': 3, 'victory': 3, 'idle': 0}
ITEMS = {
 'snowball': {'views': ['*'], 'anchor': 'handR', 'fi': 'lumipallo kädessä', 'en': 'snowball in the hand', 'size': [8, 8],
              'existing': 'effects/snow_throw/game/e/snow_throw_e_01_snowball0.png'},
 'basketball': {'views': ['*'], 'anchor': 'basketball', 'fi': 'koripallo (pyöreä, sama joka suuntaan)', 'en': 'basketball (round, same in every view)', 'size': [12, 12], 'existing': None},
 'cocoa_mug': {'views': ['s', 'se', 'e'], 'anchor': 'cocoa', 'fi': 'kaakaomuki (kahva käden puolella)', 'en': 'cocoa mug (handle on the hand side)', 'size': [9, 9], 'existing': None},
}
# poses whose reference is an existing whole drawing (pose reference only – different angle or drawing, not cut)
REFS = {('e', 'walk'): 'walk', ('e', 'run'): 'run', ('e', 'snow_aim'): 'snow_aim', ('e', 'snow_throw'): 'snow_throw', ('e', 'cocoa_drink'): 'cocoa_drink',
        ('e', 'hit'): 'hit', ('s', 'victory'): 'victory', ('e', 'snow_pickup'): 'snow_pickup', ('e', 'snow_hold'): 'snow_hold',
        ('e', 'basketball_hold'): 'basketball_hold', ('e', 'basketball_shoot'): 'basketball_shoot', ('e', 'fall'): 'fall', ('e', 'knocked_out'): 'knocked_out', ('e', 'getup'): 'getup'}


def main():
    lib = json.load(open(P('data/PartLibrary.json')))['variants']
    gp = json.load(open(P('data/GarmentParts.json')))['libs']
    body = json.load(open(P('data/BodyParts.json')))
    base = json.load(open(P('metadata/base.json')))
    poses = json.load(open(P('data/Poses.json')))
    kview = {v: base['animations']['idle']['directions'][v]['frames'][0]['masterScale'] for v in ALL}
    KMAX = {}
    for vv in lib.values():
        kk = KIND.get(vv.get('part'), None)
        if kk and vv.get('game') and (vv.get('source') or {}).get('cut'): KMAX[kk] = max(KMAX.get(kk, 0), *vv['game']['size'])
    review = base.get('review', {})
    # usage: (part, anatomy) → [action#frame]
    use = {}
    for act, frames in ACTIONS.items():
        for i, f in enumerate(frames):
            for p in PARTS:
                an = f.get(p, DEFAULT[p]); use.setdefault((p, an), []).append(f'{act}#{i}')
    for (p, an) in list(use):
        k = KIND.get(p, p)
        assert an in A[k], (p, an)
    garments = {'torso': 'parka_white', 'legs': 'cargo_black', 'shoes': 'sneakers_white', 'gloves': 'mittens_black', 'hair': 'hair_messy_black', 'hat': 'beanie_navy'}
    cover = {}
    for sl, g in garments.items():
        for p in body['garments'][sl]['covers']: cover.setdefault(p, []).append((sl, g))
    variants, rows = {}, []
    for v in ALL:
        mv = MIRROR.get(v)
        for (p, an), users in sorted(use.items(), key=lambda t: (PARTS.index(t[0][0]), t[0][1])):
            if p in ('eyes', 'brows', 'mouth') and v in FACELESS: continue
            vid = f'{p}.{v}.{an}'
            have = lib.get(vid)
            k = KIND.get(p, p)
            # frame size + pivot from the idle variant of the same part and view (or the mirrored/drawn view)
            ref_v = lib.get(f'{p}.{v}.{DEFAULT[p]}') or lib.get(f'{p}.{mv or v}.{DEFAULT[p]}')
            g = (ref_v or {}).get('game') or {}
            w, h = g.get('size', [10, 10])
            if k in ('arm', 'hand', 'leg', 'foot'):       # limbs: the biggest idle limb of this kind in any view (a far arm in a side view is only a sliver)
                w = h = KMAX[k]
            if p in ('eyes', 'brows', 'mouth'): W_, H_ = w + 6, h + 6
            elif p == 'head': W_, H_ = w + 8, h + 8
            elif p in ('torso', 'pelvis'): m = max(w, h); W_, H_ = (2 * m + 6, 2 * m + 6) if an.startswith(('lying', 'sit', 'bend')) else (w + 12, h + 10)
            else: m = max(w, h); W_ = H_ = 2 * m + 5
            W_ += (W_ + 1) % 2; H_ += (H_ + 1) % 2          # odd → the pivot sits on a pixel centre
            piv = [W_ // 2, H_ // 2]
            if p == 'head': piv = [W_ // 2, H_ - 4]
            if p in ('torso', 'pelvis') and not an.startswith(('lying', 'sit', 'bend')): piv = [W_ // 2, 3]
            empty_idle = have and have.get('empty')
            baked = (not have and an == DEFAULT[p] and p in ('eyes', 'brows', 'mouth') and (lib.get(f'head.{v}.front') or {}).get('face') == 'separate')
            if have and not have.get('empty'):
                status = 'fix' if (have.get('note', '').startswith('review') or 'review' in have.get('note', '')) else 'ready'
            elif empty_idle: status = 'ready'      # not visible in this view (covered) – nothing to draw
            elif baked: status = 'ready'           # side views: the closed mouth is part of the head's profile line
            elif mv: status = 'mirror'
            else: status = 'missing'
            acts = sorted({u.split('#')[0] for u in users})
            ref = None
            for a_ in ([] if an == DEFAULT[p] else acts):
                r = REFS.get((v if not mv else mv, a_))
                if r: ref = f'base/game/{r}/{v if not mv else mv}/{r}_{v if not mv else mv}_00.png'; break
            if not ref: ref = f'base/game/idle/{v}/idle_{v}_00.png'
            ent = {'id': vid, 'part': p, 'kind': k, 'view': v, 'anatomy': an, 'fi': A[k][an][0], 'en': A[k][an][1],
                   'pivotJoint': body['parts'][p]['pivot'], 'frame': [W_, H_], 'pivot': piv,
                   'masterFrame': [round(W_ * kview[v]), round(H_ * kview[v])], 'masterPivot': [round(piv[0] * kview[v]), round(piv[1] * kview[v])],
                   'usedBy': users, 'actions': acts, 'priority': min(PRIORITY[a_] for a_ in acts),
                   'reference': ref, 'referenceNote': ('older drawing style – pose model only, not cut' if review.get(os.path.basename(ref or '').replace('.png', ''), '').startswith('first sheet')
                                                     else ('pose model only (different angle / drawing than the approved idle set)' if ref and '/idle/' not in ref else '')), 'status': status, 'mirrorOf': f'{p[:-1] + ("R" if p.endswith("L") else "L") if p[-1] in "LR" else p}.{mv}.{an}' if mv else None,
                   'note': (have or {}).get('note') or ('mirror of the ' + mv.upper() + ' variant (L↔R swapped), nothing to draw' if status == 'mirror' else '')}
            if empty_idle: ent['note'] = 'not visible in this view in the idle pose (covered); draw only if a pose shows it'
            if baked: ent['note'] = 'drawn into the head (profile line); a separate part is only needed for the other expressions'
            # garment pieces for the test outfit
            gneed = []
            for sl, gname in cover.get(p, []):
                pc = (gp.get(gname) or {}).get('pieces', {}).get(vid)
                idle_cut = an == DEFAULT[p] and have and (have.get('source') or {}).get('cut')
                gs = 'ready' if pc else ('ready' if (empty_idle or idle_cut or baked) else ('mirror' if mv else 'missing'))
                gneed.append({'garment': gname, 'slot': sl, 'status': gs, 'note': '' if pc or gs != 'ready' else 'the idle layer has no pixels on this part (not visible)'})
            ent['garments'] = gneed
            variants[vid] = ent
    # items
    items = {}
    for name, it in ITEMS.items():
        views = DRAWN if it['views'] == ['*'] else it['views']
        if it['views'] == ['*']: views = ['any']
        for v in views:
            iid = f'item.{name}.{v}'
            st = 'ready' if it['existing'] else 'missing'
            items[iid] = {'id': iid, 'item': name, 'view': v, 'fi': it['fi'], 'en': it['en'], 'frame': it['size'], 'anchor': it['anchor'], 'status': st,
                          'reference': it['existing'], 'actions': sorted(a for a, fr in ACTIONS.items() if any(f.get('item') == name for f in fr))}
    # delivery list
    def add_row(kind, ent, file, size, pivot, garment=''):
        rows.append({'tiedosto': file, 'tyyppi': kind, 'osa': ent.get('part', ent.get('item')), 'kuvakulma': ent['view'], 'asento': ent.get('anatomy', ''),
                     'kuvaus': ent['fi'], 'koko_px': f'{size[0]}×{size[1]}', 'nivelpiste_px': f'x{pivot[0]} y{pivot[1]}' if pivot else '',
                     'nivel': ent.get('pivotJoint', ent.get('anchor', '')), 'vaate': garment, 'prioriteetti': ent.get('priority', 1),
                     'toiminnot': ' '.join(ent.get('actions', [])), 'referenssi': ent.get('reference') or ''})
    for vid, e in sorted(variants.items(), key=lambda t: (t[1]['priority'], DRAWN.index(t[1]['view']) if t[1]['view'] in DRAWN else 9, PARTS.index(t[1]['part']), t[0])):
        if e['status'] in ('missing', 'fix'):
            add_row('vartalo-osa' if e['status'] == 'missing' else 'vartalo-osa (korjaus)', e, f'parts/{vid}.png', e['frame'], e['pivot'])
        for g in e['garments']:
            if g['status'] == 'missing':
                add_row('vaatekappale', e, f'clothing/{g["garment"]}/{vid}.png', e['frame'], e['pivot'], g['garment'])
    for iid, it in items.items():
        if it['status'] == 'missing': add_row('käsitavara', it, f'items/{iid}.png', it['frame'], None)
    # counts
    def cnt(st, kind=None): return sum(1 for e in variants.values() if e['status'] == st)
    gcount = {}
    for e in variants.values():
        for g in e['garments']: gcount.setdefault(g['garment'], {}).setdefault(g['status'], 0); gcount[g['garment']][g['status']] += 1
    summary = {'variants': len(variants), 'byStatus': {s: cnt(s) for s in ('ready', 'fix', 'missing', 'mirror')},
               'garmentPieces': gcount, 'items': {s: sum(1 for i in items.values() if i['status'] == s) for s in ('ready', 'missing')},
               'deliveryFiles': len(rows), 'deliveryBodyParts': sum(1 for r in rows if r['tyyppi'].startswith('vartalo')),
               'deliveryGarments': sum(1 for r in rows if r['tyyppi'] == 'vaatekappale'), 'deliveryItems': sum(1 for r in rows if r['tyyppi'] == 'käsitavara'),
               'byPriority': {p: sum(1 for r in rows if r['prioriteetti'] == p) for p in (1, 2, 3)},
               'perView': {v: sum(1 for r in rows if r['kuvakulma'] == v) for v in DRAWN + ['any']},
               'wholeSpriteEquivalent': {'frames': sum(len(f) for f in ACTIONS.values()), 'layersPerView': 7, 'drawnViews': len(DRAWN),
                                         'files': sum(len(f) for f in ACTIONS.values()) * 7 * len(DRAWN)}}
    plan = {'format': 'snowstorm-part-plan', 'version': 1,
            'note': ('Every frame of the 19 actions as body-part anatomy; the variants per view with frame size, pivot, users, reference and status. '
                     'Generated by tools/part_plan.py from PartLibrary/GarmentParts – re-run after new parts are added.'),
            'drawnViews': DRAWN, 'mirroredViews': MIRROR, 'anatomy': {k: {a: {'fi': t[0], 'en': t[1]} for a, t in v.items()} for k, v in A.items()},
            'actions': {a: [{p: f.get(p, DEFAULT[p]) for p in PARTS} | ({'item': f['item']} if f.get('item') else {}) for f in fr] for a, fr in ACTIONS.items()},
            'priority': PRIORITY, 'variants': variants, 'items': items, 'summary': summary}
    json.dump(plan, open(P('data/PartPlan.json'), 'w'), indent=1, ensure_ascii=False)
    with open(P('metadata/parts_needed.csv'), 'w', newline='', encoding='utf-8') as fh:
        wr = csv.DictWriter(fh, fieldnames=list(rows[0].keys()), delimiter=';'); wr.writeheader(); wr.writerows(rows)
    print(json.dumps(summary, indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
