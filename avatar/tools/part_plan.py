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
           'happy': ('iloiset kaaret ^ ^ (voitto)', 'happy arcs ^ ^ (victory)'),
           'squeeze': ('puristetut kiinni (kipu)', 'squeezed shut (hurt)'), 'ko': ('ristisilmät X X (tyrmätty)', 'X X eyes (knocked out)')},
 'brows': {'neutral': ('neutraalit', 'neutral'), 'angry': ('kurtussa (tähtäys, heitto)', 'frown (aim, throw)'), 'raised': ('koholla (osuma, yllätys)', 'raised (hit, surprise)'),
           'sad': ('surulliset, sisäkulmat ylös', 'sad, inner ends up')},
 'mouth': {'closed': ('kiinni', 'closed'), 'smile': ('avoin hymy (voitto, vilkutus)', 'open smile (victory, wave)'),
           'shout': ('huuto / ponnistus (heitto, osuma)', 'shout / effort (throw, hit)'), 'drink': ('juo (huulet mukilla)', 'drinking (lips on the mug)'),
           'frown': ('suupielet alas (suru)', 'corners down (sad)'), 'o': ('pyöreä O (yllättynyt)', 'round O (surprised)'),
           'slack': ('veltto, hieman auki (tyrmätty)', 'slack, a little open (knocked out)')},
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
 'foot':  {'flat': ('koko jalkapohja maassa', 'flat on the ground'), 'flat_fwd': ('jalkapohja maassa askeleen etupuolella (kaukainen jalka näkyvissä)', 'flat on the ground in front of the step (far foot visible)'), 'toe': ('kantapää ilmassa, varpaat maassa', 'heel up, toes down'),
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
# aim: the approved idle head, face and upright torso (owner's decision 2026-12-07); the far shoulder sits forward in this pose
aim = F(armR='throw_windup', handR='grip_ball', armL='aim_point', handL='open', legL='step_fwd', footL='flat_fwd', item='snowball',
        joints={'e': {'shoulderL': [33, 59], 'hipL': [33, 85]}})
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
            'fall': 2, 'getup': 2, 'knocked_out': 2, 'hit': 2, 'basketball_pickup': 2, 'basketball_hold': 2, 'basketball_dribble': 2, 'wave': 3, 'victory': 3, 'idle': 0}
ITEMS = {
 'snowball': {'views': ['*'], 'anchor': 'handR', 'fi': 'lumipallo kädessä', 'en': 'snowball in the hand', 'size': [9, 9],
              'existing': 'items/snowball/game.png'},
 'basketball': {'views': ['*'], 'anchor': 'basketball', 'fi': 'koripallo (pyöreä, sama joka suuntaan)', 'en': 'basketball (round, same in every view)', 'size': [12, 12], 'existing': None},
 'cocoa_mug': {'views': ['s', 'se', 'e'], 'anchor': 'cocoa', 'fi': 'kaakaomuki (kahva käden puolella)', 'en': 'cocoa mug (handle on the hand side)', 'size': [9, 9], 'existing': None},
}
# poses whose reference is an existing whole drawing (pose reference only – different angle or drawing, not cut)
REFS = {('e', 'walk'): 'walk', ('e', 'run'): 'run', ('e', 'snow_aim'): 'snow_aim', ('e', 'snow_throw'): 'snow_throw', ('e', 'cocoa_drink'): 'cocoa_drink',
        ('e', 'hit'): 'hit', ('s', 'victory'): 'victory', ('e', 'snow_pickup'): 'snow_pickup', ('e', 'snow_hold'): 'snow_hold',
        ('e', 'basketball_hold'): 'basketball_hold', ('e', 'basketball_shoot'): 'basketball_shoot', ('e', 'fall'): 'fall', ('e', 'knocked_out'): 'knocked_out', ('e', 'getup'): 'getup'}


# ---------------------------------------------------------------- optimisation V2
ACTIONS_ORIG = ACTIONS
# A) anatomically identical poses → one variant. Each was checked: same joint (the arm hangs from the shoulder, the leg from
#    the hip), same angle of the limb on the screen, same bend, same side visible. The hand is its own part, so the hand
#    shape (open / fist / grip) still differs where the pose needs it.
MERGES = [
 {'kind': 'arm', 'from': 'reach_down', 'to': 'hang', 'fi': 'Kurotus maahan: käsi roikkuu pystysuoraan olkapäästä kuten seisoessa; vain vartalo on kumarassa. Kämmen (avoin/ote) on oma osansa.',
  'en': 'Reaching down: the arm hangs straight down from the shoulder as when standing; only the torso is bent. The hand is its own part.'},
 {'kind': 'arm', 'from': 'push_ground', 'to': 'hang', 'fi': 'Tuki maasta noustessa: suora käsi pystysuoraan alas olkapäästä maahan; sama piirros kuin roikkuva käsi, avoin kämmen omana osana.',
  'en': 'Pushing up from the ground: a straight arm straight down from the shoulder; the same drawing as hanging, open hand as its own part.'},
 {'kind': 'arm', 'from': 'dribble', 'to': 'swing_fwd', 'fi': 'Kuljetus: käsi suorana alaviistoon eteen – sama kulma kuin kävelyn eteenheilahduksessa. Avoin kämmen omana osana.',
  'en': 'Dribble: the arm straight, down and forward – the same angle as the walk swing forward. Open hand as its own part.'},
 {'kind': 'arm', 'from': 'run_mid', 'to': 'hold_front', 'fi': 'Juoksun välivaihe: kyynärpää 90° vartalon vieressä, kyynärvarsi eteen – sama kuin esineen pito edessä. Nyrkki omana osana.',
  'en': 'Run passing: elbow 90° beside the body, forearm forward – the same as holding an item in front. Fist as its own part.'},
 {'kind': 'arm', 'from': 'sit_rest', 'to': 'hold_front', 'fi': 'Kädet polvilla istuessa: kyynärpää 90°, kyynärvarsi eteen polville – sama kuin pito edessä; vartalon nivelet ovat istuessa alempana.',
  'en': 'Hands on the knees when sitting: elbow 90°, forearm forward – the same as holding in front; the joints sit lower.'},
 {'kind': 'leg', 'from': 'run_fwd', 'to': 'sit', 'fi': 'Juoksun polvi ylhäällä: reisi vaakaan eteen, sääri pystyyn alas – sama muoto kuin istuvan jalka lantiosta katsottuna.',
  'en': 'Run knee up: thigh forward level, shin straight down – the same shape as a sitting leg from the hip.'},
 {'kind': 'foot', 'from': 'air', 'to': 'toe', 'fi': 'Jalkaterä ilmassa juoksussa: kantapää ylhäällä, varpaat alas – sama kulma säären suhteen kuin varpaillaan seistessä.',
  'en': 'Foot in the air when running: heel up, toes down – the same angle to the shin as standing on the toes.'},
]
def _merge_frame(f):
    o = dict(f)
    for p in PARTS:
        k = KIND.get(p, p)
        for m in MERGES:
            if m['kind'] == k and o.get(p) == m['from']: o[p] = m['to']
    return o
ACTIONS = {a: [_merge_frame(f) for f in fr] for a, fr in ACTIONS_ORIG.items()}
for m in MERGES: A[m['kind']][m['to']] = (A[m['kind']][m['to']][0] + ' · myös: ' + A[m['kind']][m['from']][0], A[m['kind']][m['to']][1] + ' · also: ' + A[m['kind']][m['from']][1])
# B) in the front (S) and back (N) views left and right arms and hands are mirror images (measured on the approved idle drawings:
#    arms 99–100 %, hands 98–99 % the same pixels). Legs and feet are NOT: their shading differs (85–95 %), so they stay separate.
SYMMETRIC = {'s': ('arm', 'hand'), 'n': ('arm', 'hand')}
# C) a garment piece that fits several poses of a part. Mittens have no fingers: one closed mitten covers the relaxed, fist and
#    gripping hands (checked against the hand art when it is imported – Part Library flags a mitten that does not cover).
SHARE = {'mittens_black': {'hand': [['relaxed', 'fist', 'grip_ball', 'grip_mug'], ['open']]}}
# expressions: independent of the action; face parts on the same head (never a new head)
EXPRESSIONS = {
 'neutral': {'eyes': 'open', 'brows': 'neutral', 'mouth': 'closed'},
 'happy': {'eyes': 'happy', 'brows': 'neutral', 'mouth': 'smile'},
 'angry': {'eyes': 'squint', 'brows': 'angry', 'mouth': 'shout'},
 'sad': {'eyes': 'open', 'brows': 'sad', 'mouth': 'frown'},
 'surprised': {'eyes': 'wide', 'brows': 'raised', 'mouth': 'o'},
 'blink': {'eyes': 'closed', 'brows': 'neutral', 'mouth': 'closed'},
 'eyes_closed': {'eyes': 'closed', 'brows': 'neutral', 'mouth': 'closed'},
 'hurt': {'eyes': 'squeeze', 'brows': 'raised', 'mouth': 'shout'},
 'knocked_out': {'eyes': 'ko', 'brows': 'neutral', 'mouth': 'slack'},
}
# hand items: separate layers on the hand joint; never drawn into the body parts
HANDITEMS = {
 'none': None,
 'snowball': {'grip': 'grip_ball', 'hands': ['handR'], 'twoHanded': False, 'views': '*', 'release': {'snow_throw': 1},
              'sprite': {'game': 'items/snowball/game.png', 'master': 'items/snowball/master.png', 'from': 'effects/hit/*/e/hit_e_00_snowball3.png (the snowball of drawing 26, cropped)'},
              'fi': 'lumipallo', 'en': 'snowball'},
 'basketball': {'grip': 'grip_ball', 'hands': ['handL', 'handR'], 'twoHanded': True, 'views': '*', 'release': {'basketball_shoot': 5},
                'sprite': None, 'fi': 'koripallo', 'en': 'basketball'},
 'cocoa': {'grip': 'grip_mug', 'hands': ['handR'], 'twoHanded': False, 'views': ['s', 'se', 'e'], 'mirror': {'sw': 'se', 'w': 'e'}, 'hidden': ['n', 'ne', 'nw'],
           'sprite': None, 'fi': 'kaakaomuki', 'en': 'cocoa mug'},
}
# action composition: what each action controls, how it layers, what goes with what
BODY_ALL = PARTS
ARM_R = ['armR', 'handR']; ARMS = ['armL', 'armR', 'handL', 'handR']; FACE = ['eyes', 'brows', 'mouth']
COMPOSE = {
 'idle':              {'layer': 'base', 'controls': BODY_ALL, 'priority': 0, 'headTurn': True, 'compatible': ['wave', 'snow_hold', 'cocoa_drink', 'basketball_hold', 'victory'], 'interrupt': 'any', 'resume': 'idle'},
 'walk':              {'layer': 'base', 'controls': BODY_ALL, 'priority': 1, 'headTurn': False, 'compatible': ['wave', 'snow_hold', 'cocoa_drink', 'basketball_hold'], 'interrupt': 'any', 'resume': 'idle'},
 'run':               {'layer': 'base', 'controls': BODY_ALL, 'priority': 1, 'headTurn': False, 'compatible': ['snow_hold', 'basketball_hold'], 'interrupt': 'any', 'resume': 'idle'},
 'sit':               {'layer': 'base', 'controls': BODY_ALL, 'priority': 1, 'headTurn': True, 'compatible': ['wave', 'snow_hold', 'cocoa_drink', 'basketball_hold'], 'interrupt': 'any', 'resume': 'sit'},
 'snow_pickup':       {'layer': 'base', 'controls': BODY_ALL, 'priority': 3, 'headTurn': False, 'compatible': [], 'interrupt': 'hit', 'resume': 'snow_hold', 'item': 'snowball'},
 'snow_aim':          {'layer': 'base', 'controls': BODY_ALL, 'priority': 3, 'headTurn': False, 'compatible': [], 'interrupt': 'hit', 'resume': 'snow_hold', 'item': 'snowball'},
 'snow_throw':        {'layer': 'base', 'controls': BODY_ALL, 'priority': 4, 'headTurn': False, 'compatible': [], 'interrupt': 'hit', 'resume': 'idle', 'item': 'snowball'},
 'basketball_pickup': {'layer': 'base', 'controls': BODY_ALL, 'priority': 3, 'headTurn': False, 'compatible': [], 'interrupt': 'hit', 'resume': 'basketball_hold', 'item': 'basketball'},
 'basketball_dribble':{'layer': 'base', 'controls': BODY_ALL, 'priority': 3, 'headTurn': False, 'compatible': [], 'interrupt': 'hit', 'resume': 'basketball_hold', 'item': 'basketball'},
 'basketball_shoot':  {'layer': 'base', 'controls': BODY_ALL, 'priority': 4, 'headTurn': False, 'compatible': [], 'interrupt': 'hit', 'resume': 'idle', 'item': 'basketball'},
 'hit':               {'layer': 'base', 'controls': BODY_ALL, 'priority': 6, 'headTurn': False, 'compatible': [], 'interrupt': 'fall', 'resume': 'previous'},
 'fall':              {'layer': 'base', 'controls': BODY_ALL, 'priority': 7, 'headTurn': False, 'compatible': [], 'interrupt': 'none', 'resume': 'knocked_out', 'dropsItem': True},
 'knocked_out':       {'layer': 'base', 'controls': BODY_ALL, 'priority': 7, 'headTurn': False, 'compatible': [], 'interrupt': 'getup', 'resume': 'getup', 'dropsItem': True},
 'getup':             {'layer': 'base', 'controls': BODY_ALL, 'priority': 7, 'headTurn': False, 'compatible': [], 'interrupt': 'none', 'resume': 'idle'},
 'victory':           {'layer': 'base', 'controls': BODY_ALL, 'priority': 5, 'headTurn': False, 'compatible': [], 'interrupt': 'hit', 'resume': 'idle'},
 'wave':              {'layer': 'overlay', 'controls': ARM_R + ['mouth'], 'priority': 2, 'headTurn': True, 'compatible': ['idle', 'walk', 'sit'], 'interrupt': 'any', 'resume': 'stop'},
 'snow_hold':         {'layer': 'overlay', 'controls': ARM_R, 'priority': 2, 'headTurn': True, 'compatible': ['idle', 'walk', 'run', 'sit'], 'interrupt': 'any', 'resume': 'stop', 'item': 'snowball'},
 'cocoa_drink':       {'layer': 'overlay', 'controls': ARM_R + ['head', 'eyes', 'mouth'], 'priority': 2, 'headTurn': True, 'compatible': ['idle', 'walk', 'sit'],
                       'whileMoving': {'frames': [0], 'controls': ARM_R}, 'faceLock': ['mouth'], 'interrupt': 'any', 'resume': 'stop', 'item': 'cocoa'},
 'basketball_hold':   {'layer': 'overlay', 'controls': ARMS, 'priority': 2, 'headTurn': True, 'compatible': ['idle', 'walk', 'run', 'sit'], 'interrupt': 'any', 'resume': 'stop', 'item': 'basketball'},
}
for a, c in COMPOSE.items():
    others = [b for b in COMPOSE if b != a]
    c['blocks'] = sorted(b for b in others if b not in c['compatible'] and not (COMPOSE[b]['layer'] == 'base' and c['layer'] == 'base'))
    if c['layer'] == 'base': c['blocks'] = sorted(b for b in others if COMPOSE[b]['layer'] == 'overlay' and b not in c['compatible'])
COMPOSE_NOTE = ('A frame = one base action (it sets every part) + at most one overlay action (it replaces only the parts it controls). '
                'compatible = the actions it can be combined with; blocks = the ones it refuses. headTurn = the head may look ±1 direction. '
                'interrupt = which action may cut it off (any / none / a name); resume = what follows (previous = the action that was cut off, '
                'stop = the overlay just ends). whileMoving = the frames an overlay uses on top of walk/run (carrying, not drinking).')


def _views_for_item(it):
    if it['views'] == '*': return ['any']
    return it['views']


def build(actions, sym=None, share=None, expressions=None, write=False):
    """the catalogue: variants per view with status, garment pieces, face parts, hand items, delivery rows"""
    lib = json.load(open(P('data/PartLibrary.json')))['variants']
    gp = json.load(open(P('data/GarmentParts.json')))['libs']
    body = json.load(open(P('data/BodyParts.json')))
    base = json.load(open(P('metadata/base.json')))
    kview = {v: base['animations']['idle']['directions'][v]['frames'][0]['masterScale'] for v in ALL}
    KMAX = {}
    for vv in lib.values():
        kk = KIND.get(vv.get('part'), None)
        if kk and vv.get('game') and (vv.get('source') or {}).get('cut'): KMAX[kk] = max(KMAX.get(kk, 0), *vv['game']['size'])
    review = base.get('review', {})
    sym = sym or {}; share = share or {}; expressions = expressions or {}
    use = {}
    for act, frames in actions.items():
        for i, f in enumerate(frames):
            for p in PARTS:
                an = f.get(p, DEFAULT[p]); use.setdefault((p, an), []).append(f'{act}#{i}')
    for ex, face in expressions.items():
        for p, an in face.items(): use.setdefault((p, an), []).append(f'expression:{ex}')
    for (p, an) in list(use):
        assert an in A[KIND.get(p, p)], (p, an)
    garments = {'torso': 'parka_white', 'legs': 'cargo_black', 'shoes': 'sneakers_white', 'gloves': 'mittens_black', 'hair': 'hair_messy_black', 'hat': 'beanie_navy'}
    cover = {}
    for sl, g in garments.items():
        for p in body['garments'][sl]['covers']: cover.setdefault(p, []).append((sl, g))
    variants, rows, shared_seen = {}, [], {}
    other = lambda p: p[:-1] + ('R' if p.endswith('L') else 'L')
    for v in ALL:
        mv = MIRROR.get(v)
        for (p, an), users in sorted(use.items(), key=lambda t: (PARTS.index(t[0][0]), t[0][1])):
            if p in ('eyes', 'brows', 'mouth') and v in FACELESS: continue
            vid = f'{p}.{v}.{an}'; have = lib.get(vid); k = KIND.get(p, p)
            ref_v = lib.get(f'{p}.{v}.{DEFAULT[p]}') or lib.get(f'{p}.{mv or v}.{DEFAULT[p]}')
            g = (ref_v or {}).get('game') or {}
            w, h = g.get('size', [10, 10])
            if p in ('eyes', 'brows', 'mouth'):
                fv = [x for x in lib.values() if x.get('part') == p and x.get('view') in (v, mv) and x.get('game')]
                if fv: w, h = fv[0]['game']['size']
                else: w, h = (8, 4) if p == 'mouth' else (12, 7)
            if k in ('arm', 'hand', 'leg', 'foot'): w = h = KMAX[k]
            if p in ('eyes', 'brows', 'mouth'): W_, H_ = w + 6, h + 6
            elif p == 'head': W_, H_ = w + 8, h + 8
            elif p in ('torso', 'pelvis'): m = max(w, h); W_, H_ = (2 * m + 6, 2 * m + 6) if an.startswith(('lying', 'sit', 'bend')) else (w + 12, h + 10)
            else: m = max(w, h); W_ = H_ = 2 * m + 5
            W_ += (W_ + 1) % 2; H_ += (H_ + 1) % 2
            piv = [W_ // 2, H_ // 2]
            if p == 'head': piv = [W_ // 2, H_ - 4]
            if p in ('torso', 'pelvis') and not an.startswith(('lying', 'sit', 'bend')): piv = [W_ // 2, 3]
            empty_idle = have and have.get('empty')
            baked = (not have and an == DEFAULT[p] and p in ('eyes', 'brows', 'mouth') and (lib.get(f'head.{v}.front') or {}).get('face') == 'separate')
            symside = k in sym.get(v, ()) and p[-1] in 'LR'
            mirror_of = None
            if have and have.get('drawn'):            # drawn in the Pixel Sprite Editor: ready only once approved
                status = 'ready' if have['drawn'].get('approved') else 'drawn'
            elif have and not have.get('empty'):
                status = 'fix' if 'review' in have.get('note', '') else 'ready'
            elif empty_idle or baked: status = 'ready'
            elif mv:
                status = 'mirror'; mirror_of = f'{other(p) if p[-1] in "LR" else p}.{mv}.{an}'
            elif symside and p.endswith('R') and (other(p), an) in use:
                status = 'mirror'; mirror_of = f'{other(p)}.{v}.{an}'
            else: status = 'missing'
            acts = sorted({u.split('#')[0] for u in users})
            ref = None
            for a_ in ([] if an == DEFAULT[p] else acts):
                r = REFS.get((v if not mv else mv, a_))
                if r: ref = f'base/game/{r}/{v if not mv else mv}/{r}_{v if not mv else mv}_00.png'; break
            if not ref: ref = f'base/game/idle/{v}/idle_{v}_00.png'
            pr = [PRIORITY[a_] for a_ in acts if a_ in PRIORITY] or [2]
            cat = 'ilme' if p in ('eyes', 'brows', 'mouth') else 'vartalo-osa'
            note = (have or {}).get('note') or ''
            if status == 'mirror' and mv: note = f'mirror of the {mv.upper()} variant (L↔R swapped), nothing to draw'
            elif status == 'mirror': note = f'front/back view: mirror of {mirror_of} around its joint (arms and hands are symmetrical here), nothing to draw'
            if empty_idle: note = 'not visible in this view in the idle pose (covered); draw only if a pose shows it'
            if baked: note = 'drawn into the head (profile line); a separate part is only needed for the other expressions'
            ent = {'id': vid, 'part': p, 'kind': k, 'category': cat, 'view': v, 'anatomy': an, 'fi': A[k][an][0], 'en': A[k][an][1],
                   'pivotJoint': body['parts'][p]['pivot'], 'frame': [W_, H_], 'pivot': piv,
                   'masterFrame': [round(W_ * kview[v]), round(H_ * kview[v])], 'masterPivot': [round(piv[0] * kview[v]), round(piv[1] * kview[v])],
                   'usedBy': users, 'actions': acts, 'priority': min(pr),
                   'reference': ref, 'referenceNote': ('older drawing style – pose model only, not cut' if review.get(os.path.basename(ref or '').replace('.png', ''), '').startswith('first sheet')
                                                     else ('pose model only (different angle / drawing than the approved idle set)' if ref and '/idle/' not in ref else '')),
                   'status': status, 'mirrorOf': mirror_of, 'note': note}
            gneed = []
            for sl, gname in cover.get(p, []):
                pc = (gp.get(gname) or {}).get('pieces', {}).get(vid)
                idle_cut = an == DEFAULT[p] and have and (have.get('source') or {}).get('cut')
                if pc and pc.get('drawn') and not pc['drawn'].get('approved'): gs, gnote, fits = 'drawn', 'drawn, waiting for approval', None
                elif pc or empty_idle or idle_cut or baked: gs, gnote, fits = 'ready', ('' if pc else 'the idle layer has no pixels on this part (not visible)'), None
                elif status == 'mirror': gs, gnote, fits = 'mirror', 'mirrored with the body part', None
                else:
                    grp = next((tuple(x) for x in share.get(gname, {}).get(k, []) if an in x), None)
                    key = (gname, v, p, grp)
                    if grp and key in shared_seen: gs, gnote, fits = 'shared', f'the piece of {shared_seen[key]} fits this pose too (closed mitten)', shared_seen[key]
                    else:
                        gs, gnote, fits = 'missing', '', None
                        if grp:
                            shared_seen[key] = vid
                            gnote = 'one closed mitten for: ' + ', '.join(f'{p}.{v}.{x}' for x in grp if (p, x) in use)
                gneed.append({'garment': gname, 'slot': sl, 'status': gs, 'note': gnote, 'fitsFrom': fits})
            ent['garments'] = gneed
            variants[vid] = ent
    items = {}
    for name, it in HANDITEMS.items():
        if not it: continue
        acts = sorted(a for a, c in COMPOSE.items() if c.get('item') == {'cocoa': 'cocoa'}.get(name, name))
        for v in (['any'] if it['views'] == '*' else ALL):
            iid = f'item.{name}.{v}'
            if v != 'any' and v in it.get('hidden', []): st, note = 'hidden', 'behind the body in this view – not drawn'
            elif v != 'any' and v in it.get('mirror', {}): st, note = 'mirror', f"mirror of item.{name}.{it['mirror'][v]}"
            elif v != 'any' and v not in it['views']: continue
            else: st, note = ('ready', 'existing separate sprite') if it['sprite'] else ('missing', '')
            items[iid] = {'id': iid, 'item': name, 'view': v, 'fi': it['fi'], 'en': it['en'], 'frame': [9, 9] if name == 'cocoa' else ([13, 13] if name == 'basketball' else [8, 8]),
                          'pivot': [4, 4] if name == 'cocoa' else ([6, 6] if name == 'basketball' else [4, 4]),
                          'anchor': 'between the wrists' if it['twoHanded'] else 'wristR → grip point', 'grip': it['grip'], 'status': st, 'note': note,
                          'reference': (it['sprite'] or {}).get('game') or 'base/game/cocoa_drink/e/cocoa_drink_e_00.png' if name == 'cocoa' else ((it['sprite'] or {}).get('game') or 'base/game/basketball_hold/e/basketball_hold_e_00.png'),
                          'actions': acts, 'priority': min(PRIORITY.get(a, 2) for a in acts) if acts else 2}
    def add_row(kind, ent, file, size, pivot, garment='', note=''):
        rows.append({'tiedosto': file, 'tyyppi': kind, 'osa': ent.get('part', ent.get('item')), 'kuvakulma': ent['view'], 'asento': ent.get('anatomy', ent.get('grip', '')),
                     'kuvaus': ent['fi'], 'koko_px': f'{size[0]}×{size[1]}', 'nivelpiste_px': f'x{pivot[0]} y{pivot[1]}' if pivot else '',
                     'nivel': ent.get('pivotJoint', ent.get('anchor', '')), 'vaate': garment, 'prioriteetti': ent.get('priority', 1),
                     'toiminnot': ' '.join(ent.get('actions', [])), 'referenssi': ent.get('reference') or '', 'huom': note})
    for vid, e in sorted(variants.items(), key=lambda t: (t[1]['priority'], ALL.index(t[1]['view']), PARTS.index(t[1]['part']), t[0])):
        if e['status'] in ('missing', 'fix', 'drawn'):     # drawn but not approved stays on the delivery list
            kind = e['category'] if e['status'] != 'fix' else e['category'] + ' (korjaus)'
            add_row(kind, e, f'parts/{vid}.png', e['frame'], e['pivot'], note=e['note'] if e['status'] == 'fix' else '')
        for g in e['garments']:
            if g['status'] in ('missing', 'drawn'):
                add_row('vaatekappale', e, f'clothing/{g["garment"]}/{vid}.png', e['frame'], e['pivot'], g['garment'], g['note'])
    for iid, it in items.items():
        if it['status'] == 'missing': add_row('käsitavara', it, f'items/{iid}.png', it['frame'], it['pivot'], note=f"ote: {it['grip']}, kiinnitys: {it['anchor']}")
    names = [r['tiedosto'] for r in rows]; assert len(names) == len(set(names)), 'duplicate file names'
    return variants, items, rows


def main():
    variants, items, rows = build(ACTIONS, SYMMETRIC, SHARE, EXPRESSIONS)
    # before / after (the same counting rules): v1 plan, then each step
    steps = [('v1 (ennen optimointia)', build(ACTIONS_ORIG)[2]), ('A anatomiayhdistämiset', build(ACTIONS)[2]),
             ('A+B S/N-peilaus', build(ACTIONS, SYMMETRIC)[2]), ('A+B+C lapaset', build(ACTIONS, SYMMETRIC, SHARE)[2]),
             ('+ ilmejärjestelmä (9 ilmettä)', rows)]
    per_merge = []
    base_n = len(steps[0][1])
    for m in MERGES:
        acts = {a: [dict(f, **{p: m['to'] for p in PARTS if KIND.get(p, p) == m['kind'] and f.get(p) == m['from']}) for f in fr] for a, fr in ACTIONS_ORIG.items()}
        n = len(build(acts)[2]); per_merge.append(dict(m, removed=base_n - n))
    def cnt(st): return sum(1 for e in variants.values() if e['status'] == st)
    gcount = {}
    for e in variants.values():
        for g in e['garments']: gcount.setdefault(g['garment'], {}).setdefault(g['status'], 0); gcount[g['garment']][g['status']] += 1
    cats = {}
    for r in rows: cats[r['tyyppi']] = cats.get(r['tyyppi'], 0) + 1
    summary = {'variants': len(variants), 'byStatus': {s: cnt(s) for s in ('ready', 'fix', 'missing', 'drawn', 'mirror')},
               'garmentPieces': gcount, 'items': {s: sum(1 for i in items.values() if i['status'] == s) for s in ('ready', 'missing', 'mirror', 'hidden')},
               'deliveryFiles': len(rows), 'byCategory': cats,
               'deliveryBodyParts': sum(v for k, v in cats.items() if k.startswith('vartalo')), 'deliveryFaces': sum(v for k, v in cats.items() if k.startswith('ilme')),
               'deliveryGarments': cats.get('vaatekappale', 0), 'deliveryItems': cats.get('käsitavara', 0),
               'byPriority': {p: sum(1 for r in rows if r['prioriteetti'] == p) for p in (0, 1, 2, 3)},
               'perView': {v: sum(1 for r in rows if r['kuvakulma'] == v) for v in ALL + ['any']},
               'steps': [{'name': n, 'files': len(r)} for n, r in steps], 'merges': per_merge,
               'wholeSpriteEquivalent': {'frames': sum(len(f) for f in ACTIONS.values()), 'layersPerView': 7, 'drawnViews': len(DRAWN),
                                         'files': sum(len(f) for f in ACTIONS.values()) * 7 * len(DRAWN)}}
    plan = {'format': 'snowstorm-part-plan', 'version': 2,
            'note': ('Every frame of the 19 actions as body-part anatomy (after the V2 merges); the variants per view with frame size, pivot, users, '
                     'reference and status; face parts for the expressions; hand items. Generated by tools/part_plan.py – re-run after new parts are added.'),
            'drawnViews': DRAWN, 'mirroredViews': MIRROR, 'symmetricViews': {v: list(k) for v, k in SYMMETRIC.items()},
            'anatomy': {k: {a: {'fi': t[0], 'en': t[1]} for a, t in v.items()} for k, v in A.items()},
            'merges': MERGES, 'garmentShare': SHARE, 'expressions': EXPRESSIONS,
            'actions': {a: [{p: f.get(p, DEFAULT[p]) for p in PARTS} | ({'item': f['item']} if f.get('item') else {}) | ({'joints': f['joints']} if f.get('joints') else {}) for f in fr] for a, fr in ACTIONS.items()},
            'priority': PRIORITY, 'variants': variants, 'items': items, 'summary': summary}
    json.dump(plan, open(P('data/PartPlan.json'), 'w'), indent=1, ensure_ascii=False)
    with open(P('metadata/parts_needed.csv'), 'w', newline='', encoding='utf-8') as fh:
        wr = csv.DictWriter(fh, fieldnames=list(rows[0].keys()), delimiter=';'); wr.writeheader(); wr.writerows(rows)
    gpd = json.load(open(P('data/GarmentParts.json')))
    for lib, sh in SHARE.items():
        if lib in gpd['libs']: gpd['libs'][lib]['share'] = sh
    json.dump(gpd, open(P('data/GarmentParts.json'), 'w'), indent=1, ensure_ascii=False)
    # composition data into the existing AvatarActions / AvatarAnimations (figure_build.py regenerates them – run this after it)
    aa = json.load(open(P('data/AvatarActions.json'))); an = json.load(open(P('data/AvatarAnimations.json')))
    aa['compositionNote'] = COMPOSE_NOTE
    for a, c in COMPOSE.items():
        if a in aa['actions']: aa['actions'][a]['composition'] = c
    an['expressions'] = EXPRESSIONS; an['handItems'] = HANDITEMS
    an['partFramesNote'] = 'partFrames: the body-part anatomy of every frame (variant id = <part>.<view>.<anatomy>); item = the hand item shown in that frame.'
    for a, fr in ACTIONS.items():
        if a in an['animations']:
            an['animations'][a]['partFrames'] = [{p: f.get(p, DEFAULT[p]) for p in PARTS} | ({'item': f['item']} if f.get('item') else {}) for f in fr]
            an['animations'][a]['requiredFrames'] = len(fr)
    json.dump(aa, open(P('data/AvatarActions.json'), 'w'), indent=1, ensure_ascii=False)
    json.dump(an, open(P('data/AvatarAnimations.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print(json.dumps(summary | {'merges': [(m['kind'], m['from'], m['to'], m['removed']) for m in per_merge]}, indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
