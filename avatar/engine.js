/* Snowstorm Avatar Engine (SAE) – modular pixel-art avatars, our own graphics only.
 * Isolated: nothing in the game calls this yet. The Avatar Studio (studio.js) uses it for testing.
 *
 * Canvas:      64 × 110 px per avatar frame, transparent (lying frames of the base figure: 96 × 110, see runtime.js).
 * Ground:      the feet stand on FOOT = (32, 104). A standing avatar is 81 px tall (head top at y = 23).
 * Directions:  0 N, 1 NE, 2 E, 3 SE, 4 S, 5 SW, 6 W, 7 NW (same order as the hero sheets' columns).
 * Layers:      shadow, body, legs, shoes, torso, arms, gloves, head, hair, hat, accessory (+ held object).
 *              Arms and gloves are split into the far and the near side automatically, so they can go behind or
 *              in front of the torso depending on the direction and the animation frame.
 * Animations:  idle, walk, pickup, hold, aim, throw, shoot, fall, getup, drink, victory – frame based, never
 *              rotated or stretched. Every frame has its own anchors (skeleton) and its own layer order.
 * Head:        own direction (headDir), at most 1 step (45°) from the body by default, like a real neck.
 * Colours:     skin tones and clothing palettes recolour 4-step "key" ramps in the part art.
 * Objects:     snowball and hoop ball drawn separately at the hand anchor, in front of or behind the body.
 * Cache:       finished frames are cached by their full description (LRU).
 * Heroes:      the existing full-body hero sheets (spr_<hero>_<skin>.png) render through the same canvas,
 *              scaled to the same 81 px height and the same foot point.
 */
(function () {
  'use strict';
  const W = 64, H = 110, FOOT = { x: 32, y: 104 }, STAND_H = 81, HEAD_TOP = FOOT.y - STAND_H;   // 23
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  // facing vector on screen for each direction (x right, y down); y is squashed a little for the lobby's top-down look
  const FACE = DIRS.map((_, i) => { const a = (i * 45 - 90) * Math.PI / 180; return [Math.round(Math.cos(a) * 1000) / 1000, Math.round(Math.sin(a) * 1000) / 1000]; });
  const LAYERS = ['shadow', 'body', 'legs', 'shoes', 'torso', 'arms', 'gloves', 'head', 'hair', 'hat', 'accessory'];
  const OBJECTS = ['snowball', 'hoopball'];

  // ---------------- animations ----------------
  // frames: how many; fps; loop; object: what the hands hold by default
  const ANIMS = {
    idle:    { frames: 4, fps: 3,  loop: true },
    walk:    { frames: 8, fps: 10, loop: true },
    run:     { frames: 8, fps: 12, loop: true },
    pickup:  { frames: 4, fps: 9,  loop: false, object: 'snowball', objectFrom: 2 },
    hold:    { frames: 2, fps: 2,  loop: true,  object: 'snowball' },
    aim:     { frames: 2, fps: 4,  loop: true,  object: 'snowball' },
    throw:   { frames: 4, fps: 12, loop: false, object: 'snowball', objectUntil: 2 },
    shoot:   { frames: 8, fps: 10, loop: false, object: 'hoopball', objectUntil: 6 },
    fall:    { frames: 4, fps: 8,  loop: false },
    getup:   { frames: 3, fps: 5,  loop: false },
    hit:     { frames: 2, fps: 6,  loop: false },
    drink:   { frames: 6, fps: 5,  loop: true,  object: 'cocoa' },
    victory: { frames: 4, fps: 6,  loop: true },
  };

  // ---------------- skeleton: anchors for every anim / dir / frame ----------------
  // Body space: u = to the character's right, v = forward, z = up (px above the feet). Projected to the canvas:
  // the right side vector r = (-fy, fx) is the facing turned 90°; depth (r.y / f.y) > 0 means nearer the viewer.
  function proj(dir, u, v, z, depthY = 0.5) {
    const [fx, fy] = FACE[dir], rx = -fy, ry = fx;
    const x = FOOT.x + u * rx + v * fx, y = FOOT.y - z + (u * ry + v * fy) * depthY;
    return { x: Math.round(x), y: Math.round(y), d: +(u * ry + v * fy).toFixed(2) };
  }
  // pose per anim frame: values are body-space offsets in px
  function pose(anim, f) {
    const n = ANIMS[anim] ? ANIMS[anim].frames : 4;
    if (anim === 'shoot') f = Math.min(3, Math.floor(f * 4 / n));   // skeleton keys were made for 4 frames
    if (anim === 'getup') f = Math.min(1, Math.floor(f * 2 / n));
    if (anim === 'run') { const q = pose('walk', f); q.step *= 1.6; q.bob -= 1; q.lean = 3; q.armL = [q.step, 6, 0]; q.armR = [-q.step, 6, 0]; return q; }
    if (anim === 'hit') { const q = pose('fall', Math.min(1, f)); return q; }
    const p = { bob: 0, lean: 0, hipZ: 36, step: 0, armL: [0, 0, 0], armR: [0, 0, 0], down: 0, headZ: 0 };
    // arm = [forward, up, out] offsets of the hand from its rest point (rest: beside the hip)
    switch (anim) {
      case 'idle': p.bob = [0, 0, -1, 0][f % 4]; break;
      case 'walk': p.step = [3, 2, 0, -2, -3, -2, 0, 2][f % 8]; p.bob = [0, 0, -1, 0, 0, 0, -1, 0][f % 8]; p.armL = [p.step, 0, 0]; p.armR = [-p.step, 0, 0]; break;
      case 'pickup': { const k = [0, 1, 2, 1][f]; p.down = [0, 9, 16, 8][f]; p.lean = [0, 3, 5, 2][f]; p.armR = [k * 4, -k * 7, 0]; p.armL = [k * 3, -k * 6, 0]; break; }
      case 'hold': p.bob = [0, -1][f % 2]; p.armR = [6, 9, 1]; p.armL = [3, 4, 0]; break;
      case 'aim': p.armR = [-4, 22 + f, 3]; p.armL = [8, 14, 0]; p.lean = -1; break;
      case 'throw': p.armR = [[-5, 24, 3], [-2, 27, 2], [10, 20, 0], [12, 8, 0]][f]; p.armL = [[8, 12, 0], [6, 10, 0], [-2, 4, 0], [-3, 2, 0]][f]; p.lean = [-2, -2, 3, 2][f]; break;
      case 'shoot': p.down = [4, 6, 0, 0][f]; p.armR = [[6, 12, 0], [6, 16, 0], [6, 30, 0], [8, 32, 0]][f]; p.armL = [[6, 12, 0], [6, 16, 0], [5, 28, 0], [4, 26, 0]][f]; p.bob = [0, 0, -3, -2][f]; break;
      case 'fall': p.down = [2, 8, 14, 18][f]; p.lean = [-3, -7, -10, -12][f]; p.armR = [-2, 10, 4]; p.armL = [-2, 10, -4]; break;
      case 'getup': p.down = [20, 8][f]; p.lean = [6, 2][f]; p.armR = [8, -6, 0]; p.armL = [8, -6, 0]; break;
      case 'drink': { const k = [0, 1, 2, 2, 2, 1][f]; p.armR = [5 - k, 9 + k * 9, 1]; p.headZ = k === 2 ? 1 : 0; break; }
      case 'victory': { const up = f % 2; p.bob = up ? -4 : 0; p.armR = [1, 34 + up * 2, 4]; p.armL = [1, 34 + up * 2, 4]; break; }
    }
    return p;
  }
  // anchors (integers, canvas px) – the same for every part, so parts line up pixel-perfect
  function anchors(anim, dir, f) {
    const p = pose(anim, f), z0 = -p.bob - p.down;   // whole body moves up/down
    const hipZ = 36 + z0, chestZ = 57 + z0, neckZ = 61 + z0 + p.down * 0.15, headZ = 71 + z0 + p.headZ + p.down * 0.25;   // head centre y 33, radius 9 + outline → head top 23
    const A = {};
    A.foot = proj(dir, 0, 0, 0);
    A.footL = proj(dir, -4, p.step, 0, 0); A.footR = proj(dir, 4, -p.step, 0, 0);   // both feet on the ground line
    A.hip = proj(dir, 0, p.lean * 0.3, hipZ);
    A.chest = proj(dir, 0, p.lean * 0.6, chestZ);
    A.neck = proj(dir, 0, p.lean * 0.8, neckZ);
    A.head = proj(dir, 0, p.lean, headZ);
    A.headTop = { x: A.head.x, y: A.head.y - 10, d: A.head.d };
    A.shoulderL = proj(dir, -8, p.lean * 0.6, chestZ + 2); A.shoulderR = proj(dir, 8, p.lean * 0.6, chestZ + 2);
    A.handL = proj(dir, -9 - p.armL[2], p.armL[0] + p.lean * 0.3, hipZ + 4 + p.armL[1]);
    A.handR = proj(dir, 9 + p.armR[2], p.armR[0] + p.lean * 0.3, hipZ + 4 + p.armR[1]);
    A.hat = A.headTop;
    A.mouth = proj(dir, 0, p.lean + 5, headZ - 3);
    return A;
  }

  // ---------------- layer order (direction- and animation-specific) ----------------
  // far/near arms: which hand is further from the viewer this frame
  function order(anim, dir, f, headDir) {
    const A = anchors(anim, dir, f), back = FACE[dir][1] < -0.1;              // N, NE, NW: we see the back
    const rNear = A.handR.d >= A.handL.d;                                    // right hand nearer the viewer?
    const near = rNear ? 'R' : 'L', far = rNear ? 'L' : 'R';
    const armAboveHead = (anim === 'throw' && f <= 1) || anim === 'aim' || anim === 'victory' || (anim === 'shoot' && f >= 4);
    const handAtFace = anim === 'drink' && f >= 1 && f <= 4;
    let L = ['shadow', 'arms' + far, 'gloves' + far, 'legs', 'shoes', 'body', 'torso', 'head', 'hair', 'hat', 'accessory', 'arms' + near, 'gloves' + near];
    if (back) {   // seen from behind: both arms are in front of the body only when raised; the face side is hidden
      L = ['shadow', 'arms' + far, 'gloves' + far, 'arms' + near, 'gloves' + near, 'legs', 'shoes', 'body', 'torso', 'accessory', 'head', 'hair', 'hat'];
      if (armAboveHead) { L = L.filter(x => !x.startsWith('arms') && !x.startsWith('gloves')); L.push('arms' + far, 'gloves' + far, 'arms' + near, 'gloves' + near); }
    } else if (armAboveHead || handAtFace) {
      L = L.filter(x => x !== 'arms' + near && x !== 'gloves' + near); L.push('arms' + near, 'gloves' + near);
    }
    if (anim === 'fall' && f >= 2) { L = L.filter(x => x !== 'shadow'); L.unshift('shadow'); }
    // the held object: with the near hand in front; behind the body when the back is to us and the hands are low
    const objHand = anim === 'shoot' || anim === 'victory' ? 'both' : 'R';
    const objNear = objHand === 'both' ? !back : (rNear || objHand === 'R' && !back && A.handR.d >= -0.2);
    const oi = objNear ? L.length : (back && !armAboveHead ? 1 : L.indexOf('torso'));
    L.splice(oi, 0, 'object');
    return L;
  }
  function clampHead(dir, headDir, max = 1) {
    if (headDir == null) return dir;
    let d = ((headDir - dir + 12) % 8) - 4; d = Math.max(-max, Math.min(max, d));
    return (dir + d + 8) % 8;
  }

  // ---------------- palettes ----------------
  // part art uses these KEY ramps (light → dark); the renderer swaps them for the chosen palette
  const KEY = {
    skin:  ['#ffe0c4', '#f2c29b', '#d9997a', '#a8674f'],
    cloth: ['#f0f0f0', '#c4c4c4', '#929292', '#5e5e5e'],
    cloth2:['#f0e0f0', '#c4a8c4', '#927092', '#5e3e5e'],   // second clothing colour on the same part (e.g. stripes)
    hair:  ['#e8e0d0', '#bfae94', '#8c7a60', '#5a4a36'],
  };
  const SKIN = {
    base:      ['#ffceac', '#fbb78d', '#f0a274', '#d68a5e'],   // the base figure's own drawn skin (user drawings)
    porcelain: ['#ffe9d8', '#f8d0b6', '#e2aa8c', '#b57a62'],
    light:     ['#ffe0c4', '#f2c29b', '#d9997a', '#a8674f'],
    warm:      ['#f6caa0', '#e3a675', '#c47f52', '#8f5636'],
    tan:       ['#e0a878', '#c98a5a', '#a86a3e', '#74462a'],
    brown:     ['#b07a52', '#93603c', '#734a2c', '#4e301c'],
    deep:      ['#7c5238', '#643f29', '#4b2e1d', '#301c11'],
  };
  const CLOTH = {
    snow:   ['#ffffff', '#dbe7f3', '#a9bfd6', '#6f88a6'],
    ice:    ['#bff2ff', '#7fd8f0', '#3fa8cf', '#1f6c96'],
    teal:   ['#7ff0e8', '#2fc6c4', '#16939a', '#0b5f66'],
    navy:   ['#6f8fd6', '#3f62b4', '#26428a', '#142757'],
    red:    ['#ff9b8a', '#ef5a48', '#c0372d', '#7d1f1c'],
    orange: ['#ffc07a', '#ff8a1f', '#d0640c', '#8f4100'],
    yellow: ['#fff09a', '#ffd23f', '#e0a81c', '#9a6c0c'],
    green:  ['#a8ef8c', '#5fc456', '#38923a', '#1e5e26'],
    purple: ['#d8b0ff', '#a874e8', '#7a4cc0', '#4a2a80'],
    pink:   ['#ffc4e0', '#ff86bd', '#d85496', '#8f2c62'],
    brown:  ['#e0b48a', '#b88458', '#8a5c38', '#5a3a22'],
    black:  ['#7a8496', '#4a5262', '#2e3442', '#181c26'],
  };
  const HAIR = {
    blond: ['#fff0a8', '#f2cf5e', '#c99a2e', '#8a6418'],
    brown: ['#c08a5a', '#94643a', '#6c4424', '#432812'],
    black: ['#5a5e6e', '#3a3d4a', '#24262f', '#121318'],
    red:   ['#ffad7a', '#e8743e', '#b84e24', '#7a2e12'],
    white: ['#ffffff', '#dfe6f0', '#b8c4d4', '#8090a6'],
    blue:  ['#a8e6ff', '#5ab8f0', '#2f80c8', '#1a4f8a'],
  };
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  /** swap key ramps in a canvas for palette ramps (exact colour match, pixel-perfect) */
  function recolor(cv, map) {
    const g = cv.getContext('2d'), im = g.getImageData(0, 0, cv.width, cv.height), d = im.data, m = new Map();
    for (const [key, to] of map) for (let i = 0; i < 4; i++) { const a = hex(key[i]), b = hex(to[i]); m.set((a[0] << 16) | (a[1] << 8) | a[2], b); }
    for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const t = m.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); if (t) { d[i] = t[0]; d[i + 1] = t[1]; d[i + 2] = t[2]; } }
    g.putImageData(im, 0, 0); return cv;
  }

  // ---------------- parts (art) ----------------
  // A part = one item of one layer. Its frames come from images named
  //   avatar/parts/<layer>/<item>/<anim>_<DIR>_<frame>.png   (DIR = N, NE, … ; full 64×110 canvas, already aligned)
  // or are drawn by a function (the Studio's test mannequin). Missing west-side directions are mirrored from the east.
  const PARTS = new Map();   // `${layer}/${item}` -> { layer, item, draw?(g, ctx) , images?: Map, mirror: true }
  function registerPart(layer, item, def) { PARTS.set(layer + '/' + item, Object.assign({ layer, item, mirror: true }, def)); }
  const MIRROR = { 5: 3, 6: 2, 7: 1 };
  registerPart('body', 'base', { base: true });   // the base figure (whole body, all layers drawn in one)   // SW ← SE, W ← E, NW ← NE
  // the base figure: one atlas (avatar/base/base.png + base.json) holding whole-figure frames (W×H cells, already aligned).
  // frames: "<anim>_<DIR>_<f>" -> cell index (N, NE, E, SE, S; the west side is mirrored). bakedObject: frames whose
  // ball is drawn in the art, so the engine draws no separate object.
  const BASE = { json: null, img: null, ready: false, failed: false };
  function loadBase(path = 'avatar/base/base') {
    if (BASE.json || BASE.failed) return BASE;
    BASE.json = {}; const im = new Image(); im.src = path + '.png?v=3';
    fetch(path + '.json?v=3').then(r => r.json()).then(j => { BASE.json = j; BASE.baked = new Set(j.bakedObject || []); im.decode().then(() => { BASE.img = im; BASE.ready = true; CACHE.clear(); if (BASE.onready) BASE.onready(); }); })
      .catch(() => { BASE.failed = true; });
    return BASE;
  }
  function baseCell(anim, dir, f) {
    const fr = BASE.json && BASE.json.frames; if (!fr) return null;
    let k = fr[`${anim}_${DIRS[dir]}_${f}`], mir = false;
    if (k == null && MIRROR[dir] != null) { k = fr[`${anim}_${DIRS[MIRROR[dir]]}_${f}`]; mir = true; }
    return k == null ? null : { k, mir };
  }
  const IMG = new Map();
  function partImage(layer, item, anim, dir, f) {
    const k = `avatar/parts/${layer}/${item}/${anim}_${DIRS[dir]}_${f}.png`;
    let im = IMG.get(k); if (!im) { im = new Image(); im.src = k; im.onerror = () => { im._missing = true; }; IMG.set(k, im); }
    return im;
  }

  // ---------------- objects ----------------
  function drawSnowball(g, x, y, r = 3) {   // the same colours as the match snowballs
    const px = (X, Y, c) => { g.fillStyle = c; g.fillRect(X, Y, 1, 1); };
    for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
      const q = dx * dx + dy * dy;
      if (q <= r * r) px(x + dx, y + dy, (dx + dy > 1) ? '#cfe5f7' : '#ffffff');
      else if (q <= (r + 1) * (r + 1)) px(x + dx, y + dy, '#2a3f63');
    }
  }
  let HOOPBALL = null, HOOPSMALL = null;
  function drawHoopBall(g, x, y) {   // the lobby hoop's ball (ui/hoop_ball.png, first frame) shrunk once to 10×11 px, hard alpha
    if (!HOOPBALL) { HOOPBALL = new Image(); HOOPBALL.src = 'ui/hoop_ball.png'; }
    if (!HOOPSMALL && HOOPBALL.complete && HOOPBALL.naturalWidth) {
      const c = document.createElement('canvas'); c.width = 10; c.height = 11; const q = c.getContext('2d');
      q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.drawImage(HOOPBALL, 117, 0, 106, 120, 0, 0, 10, 11);
      const im = q.getImageData(0, 0, 10, 11); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] >= 128 ? 255 : 0;
      q.putImageData(im, 0, 0); HOOPSMALL = c;
    }
    if (!HOOPSMALL) { drawSnowball(g, x, y, 4); return false; }
    g.drawImage(HOOPSMALL, x - 5, y - 5); return true;
  }
  function drawCocoa(g, x, y) {   // small cup (test drawing only; heroes have their own drawn cups)
    g.fillStyle = '#5a3a22'; g.fillRect(x - 3, y - 3, 6, 6); g.fillStyle = '#ffffff'; g.fillRect(x - 2, y - 2, 4, 4); g.fillStyle = '#8a5c38'; g.fillRect(x - 2, y - 2, 4, 1); g.fillStyle = '#5a3a22'; g.fillRect(x + 3, y - 1, 1, 2);
  }
  function drawObject(g, kind, A, anim) {
    if (!kind) return;
    const both = anim === 'shoot' || anim === 'victory';
    const x = both ? Math.round((A.handL.x + A.handR.x) / 2) : A.handR.x, y = both ? Math.min(A.handL.y, A.handR.y) - 4 : A.handR.y - 2;
    if (kind === 'snowball') drawSnowball(g, x, y, 3);
    else if (kind === 'hoopball') drawHoopBall(g, x, y);
    else if (kind === 'cocoa') drawCocoa(g, anim === 'drink' ? A.handR.x : x, anim === 'drink' ? A.handR.y - 3 : y);
  }

  // ---------------- cache ----------------
  const CACHE = new Map(), STATS = { hits: 0, misses: 0, max: 800 };
  function cacheGet(k) { const v = CACHE.get(k); if (v) { CACHE.delete(k); CACHE.set(k, v); STATS.hits++; } else STATS.misses++; return v; }
  function cachePut(k, v) { CACHE.set(k, v); while (CACHE.size > STATS.max) CACHE.delete(CACHE.keys().next().value); }
  function newCanvas() { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }

  // ---------------- render: modular avatar ----------------
  /**
   * look = { parts: { torso: 'jacket', hat: 'beanie', ... }, colors: { torso: 'red', ... }, skin: 'light', hair: 'brown' }
   * opts = { anim, dir, frame, headDir, object, hidden: Set(layers), headMax }
   */
  /** frames / fps of an animation for this look: the base figure has its own timeline (base.json "anims") */
  function animOf(anim, look) {
    const b = look && look.parts && look.parts.body === 'base' && BASE.json && BASE.json.anims && BASE.json.anims[anim];
    return b ? Object.assign({}, ANIMS[anim], b) : ANIMS[anim];
  }
  function framesOf(anim, look) { return animOf(anim, look).frames; }
  function render(look, opts = {}) {
    const anim = ANIMS[opts.anim] ? opts.anim : 'idle', dir = ((opts.dir ?? 4) + 8) % 8, f = Math.max(0, Math.min(framesOf(anim, look) - 1, opts.frame | 0));
    const headDir = clampHead(dir, opts.headDir, opts.headMax ?? 1);
    const isBase = look.parts && look.parts.body === 'base';
    if (isBase) loadBase();
    const baked = isBase && BASE.baked && BASE.baked.has(anim + '_' + f);
    const object = baked ? null : opts.object === undefined ? defaultObject(anim, f) : opts.object;
    const hidden = opts.hidden ? [...opts.hidden].sort().join(',') : '';
    const key = JSON.stringify([look, anim, dir, f, headDir, object, hidden, isBase && BASE.ready]);
    const hit = opts.noCache ? null : cacheGet(key); if (hit) return hit;
    const cv = newCanvas(), g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    const A = anchors(anim, dir, f), Ah = anchors(anim, headDir, f);
    let L = order(anim, dir, f, headDir);
    if (isBase) L = ['shadow', 'body'].concat(L.filter(x => x !== 'shadow' && x !== 'body'));   // the base figure is the bottom layer; clothing goes on top
    const drawn = [];
    for (const slot of L) {
      if (opts.hidden && opts.hidden.has(slot.replace(/[LR]$/, ''))) continue;
      if (slot === 'object') { if (object) { drawObject(g, object, A, anim); drawn.push('object'); } continue; }
      const layer = slot.replace(/[LR]$/, ''), side = slot.length > layer.length ? slot.slice(-1) : '';
      const item = look.parts && look.parts[layer]; if (!item && layer !== 'shadow') continue;
      const part = PARTS.get(layer + '/' + (item || 'default')); if (!part) continue;
      // head, hair and hat use the head's own direction
      const d = (layer === 'head' || layer === 'hair' || layer === 'hat') ? headDir : dir;
      const pal = paletteFor(look, layer);
      const pc = newCanvas(), pg = pc.getContext('2d'); pg.imageSmoothingEnabled = false;
      if (part.base) {
        if (!BASE.ready) { loadBase(); continue; }
        const c = baseCell(anim, dir, f); if (!c) continue;
        const cols = BASE.json.cols, sx = (c.k % cols) * W, sy = Math.floor(c.k / cols) * H;
        pg.save(); if (c.mir) { pg.translate(W, 0); pg.scale(-1, 1); } pg.drawImage(BASE.img, sx, sy, W, H, 0, 0, W, H); pg.restore();
      } else if (part.draw) part.draw(pg, { anim, dir: d, bodyDir: dir, frame: f, A: d === dir ? A : Object.assign({}, A, { head: Ah.head, headTop: Ah.headTop, hat: Ah.hat, mouth: Ah.mouth }), side, look });
      else {
        let sd = d, mir = false; let im = partImage(layer, item, anim, sd, f);
        if ((im._missing || !im.complete) && part.mirror && MIRROR[d] != null) { sd = MIRROR[d]; mir = true; im = partImage(layer, item, anim, sd, f); }
        if (!im.complete || !im.naturalWidth) continue;
        pg.save(); if (mir) { pg.translate(W, 0); pg.scale(-1, 1); } pg.drawImage(im, 0, 0); pg.restore();
      }
      if (pal.length) recolor(pc, pal);
      g.drawImage(pc, 0, 0); drawn.push(slot);
    }
    cv._info = { anim, dir, frame: f, headDir, order: L, drawn, anchors: A };
    if (isBase && !L.some(x => x !== 'shadow' && x !== 'body' && x !== 'object' && look.parts[x.replace(/[LR]$/, '')])) cv._info.anchors = { foot: A.foot };   // the base art has no skeleton of its own
    if (isBase) { cv._info.pending = !BASE.ready; cv._info.baked = baked; cv._info.note = BASE.json && BASE.json.notes ? BASE.json.notes[anim] || '' : ''; const c = BASE.ready && baseCell(anim, dir, f); if (c) { cv._info.cell = c.k; cv._info.mirrored = c.mir; } }
    if (!opts.noCache) cachePut(key, cv);
    return cv;
  }
  function defaultObject(anim, f) {
    const a = ANIMS[anim]; if (!a.object) return null;
    if (a.objectFrom != null && f < a.objectFrom) return null;
    if (a.objectUntil != null && f > a.objectUntil) return null;
    return a.object;
  }
  function paletteFor(look, layer) {
    const out = [];
    if (layer === 'head' || layer === 'body' || layer === 'arms') out.push([KEY.skin, SKIN[look.skin] || SKIN.light]);
    if (layer === 'hair') out.push([KEY.hair, HAIR[look.hair] || HAIR.brown]);
    const c = look.colors && look.colors[layer]; if (c && CLOTH[c]) out.push([KEY.cloth, CLOTH[c]]);
    const c2 = look.colors2 && look.colors2[layer]; if (c2 && CLOTH[c2]) out.push([KEY.cloth2, CLOTH[c2]]);
    if (layer === 'arms' && look.colors && look.colors.torso && CLOTH[look.colors.torso]) out.push([KEY.cloth, CLOTH[look.colors.torso]]);   // sleeves follow the torso
    return out;
  }

  // ---------------- render: existing full-body heroes (compatibility) ----------------
  // Maps each animation to frames of spr_<hero>_<skin>.png (sprites.json). Rows 0–2 have all 8 directions; rows 3–6
  // are drawn from the side and mirrored for the west side, as in the game.
  const HERO_MAP = {
    idle:    (d, f) => ['1,' + d],
    walk:    (d, f) => [[0, 1, 2, 1][Math.floor(f / 2) % 4] + ',' + d],
    run:     (d, f) => [[0, 1, 2, 1][Math.floor(f / 2) % 4] + ',' + d],
    hit:     (d, f) => [['5,0', '5,1'][Math.min(1, f)], true],
    pickup:  (d, f) => ['3,' + f, true],
    hold:    (d, f) => ['1,' + d],
    aim:     (d, f) => ['4,0', true],
    throw:   (d, f) => ['4,' + f, true],
    shoot:   (d, f) => ['4,' + Math.min(3, Math.floor(f / 2)), true],
    fall:    (d, f) => [['5,1', '5,2', '5,3', '6,0'][f], true],
    getup:   (d, f) => [['6,2', '6,2', '6,3'][f], true],
    drink:   (d, f) => ['1,' + d],
    victory: (d, f) => ['4,1', true, f % 2 ? -6 : 0],
  };
  const HERO_NOTE = {
    pickup: 'side view only (mirrored)', aim: 'uses throw frame 0', throw: 'side view only (mirrored)', shoot: 'no own frames – uses the throw frames',
    fall: 'side view only (mirrored)', getup: 'side view only (mirrored)', hold: 'no own frames – standing frame + object', victory: 'uses throw frame 1 with a hop', run: 'no run frames – walk frames', hit: 'side view only (mirrored)',
  };
  function heroInfo(ch) { return (typeof SPR !== 'undefined' && SPR.chars && SPR.chars[ch]) || null; }
  function heroAtlas(ch, skin) { return typeof atlas === 'function' ? atlas(ch, skin || 'perus') : null; }
  function renderHero(ch, skin, opts = {}) {
    const anim = ANIMS[opts.anim] ? opts.anim : 'idle', dir = ((opts.dir ?? 4) + 8) % 8, f = Math.max(0, Math.min(ANIMS[anim].frames - 1, opts.frame | 0));
    const object = opts.object === undefined ? defaultObject(anim, f) : opts.object;
    const key = JSON.stringify(['hero', ch, skin, anim, dir, f, object]);
    const hit = opts.noCache ? null : cacheGet(key); if (hit) return hit;
    const info = heroInfo(ch), im = heroAtlas(ch, skin);
    const cv = newCanvas(), g = cv.getContext('2d');
    cv._info = { hero: ch, anim, dir, frame: f, note: HERO_NOTE[anim] || '', order: ['shadow', 'hero', 'object'], drawn: [] };
    if (!info || !im || !im.complete || !im.naturalWidth) { cv._info.pending = true; return cv; }
    const west = dir >= 5, sideFlip = west;            // side-view rows face east; the west side is mirrored
    let [k, side, yo] = HERO_MAP[anim](dir, f); yo = yo || 0;
    // drink: the hand-drawn cocoa frames where this hero has them
    let src = im, fr = info.frames[k], flip = side ? sideFlip : false, drinkF = null;
    if (anim === 'drink' && typeof DRINK_META !== 'undefined' && DRINK_META[ch] && typeof drinkImg === 'function') {
      const M = DRINK_META[ch], b = west ? { 5: 3, 6: 2, 7: 1 }[dir] : dir, set = M[b];
      const di = drinkImg(ch);
      if (set && di) { drinkF = set[Math.min(set.length - 1, set.length > 1 ? Math.round(f * (set.length - 1) / 5) : 0)]; src = di; fr = drinkF; flip = west; cv._info.note = set.length > 1 ? 'hand-drawn cocoa frames' : 'only the holding frame is drawn'; }
      else cv._info.note = 'no cocoa frames for this hero – standing frame';
    }
    if (!fr) { cv._info.missing = k; return cv; }
    const [sx, sy, w, h, ax, ay] = fr, res = drinkF ? (typeof DRINK_RES !== 'undefined' ? DRINK_RES : 1) : 1;
    const sc = STAND_H / (info.medianH * res);
    // shadow
    g.fillStyle = 'rgba(30,70,120,.22)'; g.beginPath(); g.ellipse(FOOT.x, FOOT.y - 2, 12, 3, 0, 0, 7); g.fill();
    const A = anchors(anim, dir, f);
    const objBack = FACE[dir][1] < -0.1 && anim !== 'shoot' && anim !== 'victory';
    if (objBack) drawObject(g, object, A, anim);
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.translate(FOOT.x, FOOT.y + yo); if (flip) g.scale(-1, 1);
    g.drawImage(src, sx, sy, w, h, -ax * sc, -ay * sc, w * sc, h * sc); g.restore();
    if (!objBack && anim !== 'drink') drawObject(g, object, A, anim);
    cv._info.drawn = ['shadow', 'hero'].concat(object ? ['object'] : []); cv._info.anchors = { foot: A.foot, handL: A.handL, handR: A.handR };   // hero art has no skeleton: only the ground point and the (estimated) hands
    cv._info.key = k; cv._info.flip = flip;
    if (!opts.noCache) cachePut(key, cv);
    return cv;
  }

  // ---------------- checks (used by the Studio's self-test) ----------------
  function measure(cv) {
    const W = cv.width, H = cv.height, d = cv.getContext('2d').getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1, semi = 0, solid = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = d[(y * W + x) * 4 + 3]; if (!a) continue;
      if (a < 255) semi++; else solid++;
      if (a > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    const corners = [0, W - 1, (H - 1) * W, H * W - 1].every(i => d[i * 4 + 3] === 0);
    return { w: cv.width, h: cv.height, bbox: x1 < 0 ? null : [x0, y0, x1, y1], height: x1 < 0 ? 0 : y1 - y0 + 1, semi, solid, corners, touchesEdge: x1 >= 0 && (x0 === 0 || y0 === 0 || x1 === W - 1 || y1 === H - 1) };
  }

  window.SAE = {
    version: '1.0', W, H, FOOT, STAND_H, HEAD_TOP, DIRS, FACE, LAYERS, OBJECTS, ANIMS, KEY, SKIN, CLOTH, HAIR, HERO_MAP, HERO_NOTE,
    BASE, loadBase, baseCell,
    animOf, framesOf,
    anchors, order, pose, clampHead, recolor, registerPart, PARTS, render, renderHero, heroInfo, measure, drawObject, drawSnowball, drawHoopBall,
    cache: { stats: STATS, clear() { CACHE.clear(); STATS.hits = 0; STATS.misses = 0; }, get size() { return CACHE.size; } },
  };
})();
