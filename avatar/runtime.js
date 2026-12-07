/* Snowstorm Avatar Runtime (SAV) – renders the base figure + clothing layers + effects from the built assets:
 *   avatar/metadata/base.json      animations × 8 directions × frames, canvas, ground anchor, attachment points, events
 *   avatar/metadata/clothing.json  clothing items per slot, per animation and direction, with body masks ("hide")
 *   avatar/atlas/base.png, avatar/atlas/clothing.png   game-size atlases (one request each)
 *   avatar/base/master/…, avatar/clothing/…/master/…   original-size frames (loaded only when asked for)
 * Isolated: the game does not use it yet. Needs engine.js (SAE) for palettes and recolouring.
 */
(function () {
  'use strict';
  const S = window.SAE; if (!S) return;
  const DIRN = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
  const SLOTS = ['legs', 'shoes', 'torso', 'gloves', 'hair', 'hat'];
  // what the Snowstorm avatar spec asks for (minimum frames) – used by the quality check
  const REQUIRED = {
    idle: 1, walk: 6, run: 6, snow_pickup: 10, snow_hold: 1, snow_aim: 2, snow_throw: 9, hit: 3, fall: 4, knocked_out: 1, getup: 7,
    basketball_pickup: 5, basketball_hold: 1, basketball_dribble: 5, basketball_shoot: 13, cocoa_drink: 6, sit: 3, wave: 4, victory: 5,
  };
  const STANDING = new Set(['idle', 'walk', 'run', 'snow_hold', 'snow_aim', 'snow_throw', 'basketball_hold', 'basketball_shoot', 'cocoa_drink']);
  const R = { meta: null, cloth: null, atlasBase: null, atlasCloth: null, ready: false, failed: false, img: new Map(), onchange: null, v: '?v=' + (window.SAV_V || Date.now().toString(36).slice(0, 6)) };

  function decode(src) { const im = new Image(); im.src = src; return im.decode().then(() => im); }
  function load() {
    if (R.p) return R.p;
    R.p = Promise.all([fetch('avatar/metadata/base.json' + R.v).then(r => r.json()), fetch('avatar/metadata/clothing.json' + R.v).then(r => r.json()),
      fetch('avatar/metadata/master_atlas.json' + R.v).then(r => r.json()).catch(() => null)])
      .then(([m, c, ma]) => { R.meta = m; R.cloth = c; R.mat = ma; return Promise.all([decode('avatar/' + m.atlas.file + R.v), decode('avatar/' + c.atlas.file + R.v)]); })
      .then(([a, b]) => { R.atlasBase = a; R.atlasCloth = b; R.ready = true; CACHE.clear(); if (R.onchange) R.onchange(); })
      .catch(e => { R.failed = true; R.error = String(e); if (R.onchange) R.onchange(); });
    return R.p;
  }
  /** draw an original-size frame: from its master sheet (atlas/master/*.png) when packed, else from its own file.
   *  returns false while the image is still loading */
  function drawMaster(ctx, path) {
    if (R.mat) {
      const fr = R.mat.frames[path];
      if (!fr) return true;                          // nothing drawn in that layer
      const sh = img(R.mat.sheets[fr[0]], true);
      if (!(sh.complete && sh.naturalWidth)) return false;
      ctx.drawImage(sh, fr[1], fr[2], fr[3], fr[4], fr[5], fr[6], fr[3], fr[4]); return true;
    }
    const im = img(path); if (im.complete && im.naturalWidth) { ctx.drawImage(im, 0, 0); return true; } return false;
  }
  function img(path) {   // master-size frames, loaded lazily
    let im = R.img.get(path);
    if (!im) { im = new Image(); im.onload = () => { CACHE.clear(); if (R.onchange) R.onchange(); }; im.onerror = () => { im._bad = true; }; im.src = 'avatar/' + path + R.v; R.img.set(path, im); }
    return im;
  }

  // ---------------- animation / direction resolution ----------------
  function anims() { return R.meta ? Object.keys(R.meta.animations) : []; }
  function animInfo(a) { return R.meta && R.meta.animations[a]; }
  /** which frames serve (anim, dir): own drawing, a copy of another direction, a mirror, the idle fallback, or nothing */
  function resolve(anim, d) {
    const A = animInfo(anim); if (!A) return { source: 'missing', frames: [] };
    const D = A.directions[DIRN[d]] || { source: 'missing' }, src = D.source || 'missing';
    if (src === 'own' || src.startsWith('copy:')) return { source: src, frames: D.frames || [], flip: false };
    if (src.startsWith('mirror:')) { const from = src.slice(7); return { source: src, frames: (A.directions[from] || {}).frames || [], flip: true }; }
    if (src === 'fallback:idle') return { source: src, frames: R.meta.animations.idle.directions[DIRN[d]].frames, flip: false };
    return { source: 'missing', frames: [] };
  }
  function framesOf(anim) { const A = animInfo(anim); return A ? A.frames : 0; }
  function msOf(anim) { const A = animInfo(anim); return A ? A.frameMs : 200; }

  // ---------------- render ----------------
  const CACHE = new Map(), STATS = { hits: 0, misses: 0, max: 600 };
  function cget(k) { const v = CACHE.get(k); if (v) { CACHE.delete(k); CACHE.set(k, v); STATS.hits++; } else STATS.misses++; return v; }
  function cput(k, v) { CACHE.set(k, v); while (CACHE.size > STATS.max) CACHE.delete(CACHE.keys().next().value); }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function flipAnchors(A, w) {
    const o = {};
    for (const k in A) {
      const p = A[k]; let n = k;
      if (/L$/.test(k)) n = k.slice(0, -1) + 'R'; else if (/R$/.test(k) && k !== 'R') n = k.slice(0, -1) + 'L';
      o[n] = [w - 1 - p[0], p[1]];
    }
    return o;
  }
  /**
   * look = { skin: 'base', items: { hat: 'beanie_navy', hair: …, torso: …, gloves: …, legs: …, shoes: … } }
   * opts = { anim, dir (0–7, N…NW), frame, mode: 'game' | 'master', hidden: Set(['base','legs',…,'effects']), noCache }
   */
  function render(look, opts = {}) {
    if (!R.ready) { load(); const c = canvas(64, 110); c._info = { pending: true }; return c; }
    const anim = animInfo(opts.anim) ? opts.anim : 'idle', d = ((opts.dir ?? 4) + 8) % 8, mode = opts.mode === 'master' ? 'master' : 'game';
    const res = resolve(anim, d), n = res.frames.length;
    const f = n ? ((opts.frame | 0) % n + n) % n : 0;
    const hidden = opts.hidden || new Set();
    const key = JSON.stringify([look, anim, d, f, mode, [...hidden].sort()]);
    const hit = opts.noCache ? null : cget(key); if (hit) return hit;
    const info = { anim, dir: d, frame: f, frames: n, source: res.source, flip: !!res.flip, mode, missingClothing: [], drawn: [], order: [], pending: false };
    if (!n) { const c = canvas(64, 110); info.missing = true; c._info = info; return c; }
    const rec = res.frames[f];
    const [w, h] = mode === 'game' ? rec.canvas : R.meta.masterCanvas;
    const cv = canvas(w, h), g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    const drawSrc = (ctx, path, rect, atlas, flip) => {
      ctx.save(); if (flip) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      if (mode === 'game') { const [x, y, rw, rh] = rect; ctx.drawImage(atlas, x, y, rw, rh, 0, 0, rw, rh); }
      else if (!drawMaster(ctx, path)) info.pending = true;
      ctx.restore();
    };
    // 1) base figure
    const base = canvas(w, h), bg = base.getContext('2d'); bg.imageSmoothingEnabled = false;
    if (!hidden.has('base')) drawSrc(bg, rec.master, R.meta.atlas.rects[rec.atlas], R.atlasBase, res.flip);
    // 2) clothing for this exact pose (never a standing drawing on another pose)
    const items = (look && look.items) || {}, layers = [], hides = [];
    const cloAnim = res.source === 'fallback:idle' ? 'idle' : anim;
    for (const slot of SLOTS) {
      const id = items[slot]; if (!id) continue;
      const it = R.cloth.items[id]; if (!it) continue;
      const vr = it.anims[cloAnim] && it.anims[cloAnim][DIRN[d]];
      const cr = vr && vr[Math.min(f, vr.length - 1)];
      if (!cr) { info.missingClothing.push(slot); continue; }
      if (hidden.has(slot)) continue;
      layers.push([slot, cr]); if (cr.hide) hides.push(cr.hide);
    }
    // body masks: the garment hides the body parts it covers (no arm or leg poking through)
    if (hides.length && !hidden.has('base')) {
      bg.save(); bg.globalCompositeOperation = 'destination-out';
      for (const hd of hides) {
        if (mode === 'game') { const [x, y, rw, rh] = R.cloth.atlas.rects[hd.atlas]; bg.drawImage(R.atlasCloth, x, y, rw, rh, 0, 0, rw, rh); }
        else if (!drawMaster(bg, hd.master)) info.pending = true;
      }
      bg.restore();
    }
    const pal = [[S.KEY.skin, S.SKIN[(look && look.skin) || 'base'] || S.SKIN.base]];
    if (mode === 'game') S.recolor(base, pal);
    if (!hidden.has('base')) { g.drawImage(base, 0, 0); info.drawn.push('base'); }
    info.order.push('base');
    for (const [slot, cr] of layers) {
      const lc = canvas(w, h), lg = lc.getContext('2d'); lg.imageSmoothingEnabled = false;
      drawSrc(lg, cr.master, R.cloth.atlas.rects[cr.atlas], R.atlasCloth, false);
      if (mode === 'game' && slot === 'torso') S.recolor(lc, pal);   // the parka's bare hands use the skin keys
      g.drawImage(lc, 0, 0); info.drawn.push(slot); info.order.push(slot);
    }
    // 3) effects (snowball in flight, trail, impact, steam, sparkles) – separate layers, never part of the body art
    info.effects = (rec.effects || []).map(e => e.type);
    if (rec.effects && rec.effects.length && !hidden.has('effects')) {
      for (const e of rec.effects) drawSrc(g, e.master, R.meta.atlas.rects[e.atlas], R.atlasBase, res.flip);
      info.drawn.push('effects');
    }
    info.order.push('effects');
    // anchors (game px; master px = ground + offset × masterScale)
    let A = rec.anchors || {}; if (res.flip) A = flipAnchors(A, rec.canvas[0]);
    if (mode === 'master') {
      if (rec.masterScale) {
        const k = rec.masterScale, [gx, gy] = rec.ground, [mx, my] = R.meta.masterGround, o = {};
        for (const q in A) o[q] = [Math.round(mx + (A[q][0] - gx) * k), Math.round(my + (A[q][1] - gy) * k)];
        A = o;
      } else A = {};
    }
    info.anchors = A; info.rec = rec; info.baked = rec.bakedItem || null;
    info.ground = mode === 'game' ? rec.ground : R.meta.masterGround;
    cv._info = info;
    if (!opts.noCache && !info.pending) cput(key, cv);
    return cv;
  }

  // ---------------- automatic quality check ----------------
  function pixels(atlas, rect) {
    const [x, y, w, h] = rect, c = canvas(w, h), g = c.getContext('2d'); g.drawImage(atlas, x, y, w, h, 0, 0, w, h);
    return g.getImageData(0, 0, w, h);
  }
  function qa() {
    const out = { errors: [], warnings: [], notes: [], stats: { animations: 0, ownFrames: 0, directionsOwn: 0, directionsTotal: 0 } };
    if (!R.ready) { out.errors.push('assets not loaded'); return out; }
    const E = (m) => out.errors.push(m), Wn = (m) => out.warnings.push(m), N = (m) => out.notes.push(m);
    const M = R.meta, fileRe = /^base\/game\/([a-z_]+)\/(n|ne|e|se|s|sw|w|nw)\/\1_\2_(\d\d)\.png$/;
    for (const a in REQUIRED) if (!M.animations[a]) E(`missing animation: ${a} (needs ≥ ${REQUIRED[a]} frames × 8 directions)`);
    for (const a in M.animations) {
      const A = M.animations[a]; out.stats.animations++;
      const [cw, ch] = A.canvas;
      if (!A.frameMs || A.frameMs < 16) E(`${a}: bad frame duration ${A.frameMs}`);
      if (A.releaseFrame != null && A.releaseFrame >= A.frames) E(`${a}: release frame ${A.releaseFrame} ≥ frames ${A.frames}`);
      for (const ev of A.events || []) if (ev.frame >= A.frames) E(`${a}: event "${ev.event}" at frame ${ev.frame} out of range`);
      if (REQUIRED[a] && A.frames < REQUIRED[a]) Wn(`${a}: ${A.frames} frames drawn, the spec needs ≥ ${REQUIRED[a]}`);
      for (const dn of DIRN) {
        const D = A.directions[dn]; out.stats.directionsTotal++;
        if (!D || D.source === 'missing') { E(`${a} ${dn}: no frames`); continue; }
        if (D.source === 'fallback:idle') Wn(`${a} ${dn}: not drawn – shows the standing frame`);
        else if (D.source.startsWith('copy:')) Wn(`${a} ${dn}: no own drawing – uses ${D.source.slice(5).toUpperCase()}`);
        else if (D.source.startsWith('mirror:')) N(`${a} ${dn}: mirrored from ${D.source.slice(7).toUpperCase()}`);
        if (D.source !== 'own') continue;
        out.stats.directionsOwn++;
        const seen = new Map();
        D.frames.forEach((r, i) => {
          out.stats.ownFrames++;
          const tag = `${a} ${dn} #${i}`;
          if (!fileRe.test(r.file)) E(`${tag}: file name "${r.file}" does not follow <anim>_<dir>_<nn>.png`);
          const rect = M.atlas.rects[r.atlas]; if (!rect) { E(`${tag}: not in the atlas`); return; }
          if (rect[2] !== cw || rect[3] !== ch || r.canvas[0] !== cw || r.canvas[1] !== ch) E(`${tag}: size ${rect[2]}×${rect[3]} ≠ canvas ${cw}×${ch}`);
          const id = pixels(R.atlasBase, rect), px = id.data; let semi = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; const pal = new Set(); let hsh = 0;
          for (let p = 0, k = 0; p < px.length; p += 4, k++) {
            const al = px[p + 3]; if (al && al < 255) semi++;
            if (!al) continue; const x = k % rect[2], y = (k / rect[2]) | 0;
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            pal.add((px[p] << 16) | (px[p + 1] << 8) | px[p + 2]); hsh = (hsh * 31 + k * 7 + px[p] + px[p + 1] * 3 + px[p + 2] * 5) | 0;
          }
          if (semi) E(`${tag}: ${semi} semi-transparent pixels (anti-aliasing)`);
          if (x1 < 0) { E(`${tag}: empty frame`); return; }
          if (x0 === 0 || y0 === 0 || x1 === rect[2] - 1 || y1 === rect[3] - 1) E(`${tag}: pixels touch the canvas edge`);
          if (pal.size > 40) Wn(`${tag}: ${pal.size} colours (palette drift)`);
          if (STANDING.has(a) && y1 !== A.ground[1] - 1) E(`${tag}: feet at y ${y1}, ground line is y ${A.ground[1] - 1}`);
          if (a === 'idle' && y1 - y0 + 1 !== M.standHeight) E(`${tag}: standing height ${y1 - y0 + 1} px ≠ ${M.standHeight}`);
          if (seen.has(hsh)) Wn(`${tag}: identical to frame #${seen.get(hsh)}`); else seen.set(hsh, i);
          for (const q in r.anchors || {}) { const p = r.anchors[q]; if (!Number.isInteger(p[0]) || !Number.isInteger(p[1]) || p[0] < 0 || p[1] < 0 || p[0] >= cw || p[1] >= ch) E(`${tag}: anchor ${q} ${p} outside the canvas`); }
          ['root', 'ground', 'head', 'hat', 'neck'].forEach(q => { if (!(r.anchors || {})[q]) Wn(`${tag}: anchor "${q}" missing`); });
          if (r.bakedItem) E(`${tag}: the ${r.bakedItem} is drawn into the body art – must be a separate layer (needs a redraw of the hands)`);
        });
      }
    }
    // clothing: every item needs a variant for every animation and direction
    const C = R.cloth;
    for (const id in C.items) {
      const it = C.items[id];
      for (const a in M.animations) {
        const have = it.anims[a] ? Object.keys(it.anims[a]).length : 0;
        if (have < 8) (a === 'idle' ? E : Wn)(`clothing ${id}: ${a} – ${have}/8 directions drawn`);
      }
      for (const dn in (it.anims.idle || {})) {
        const r = it.anims.idle[dn][0], rect = C.atlas.rects[r.atlas];
        if (!rect || rect[2] !== 64 || rect[3] !== 110) E(`clothing ${id} idle ${dn}: size ≠ 64×110`);
      }
    }
    return out;
  }

  window.SAV = { load, render, resolve, anims, animInfo, framesOf, msOf, qa, REQUIRED, SLOTS, DIRN, R, cache: { stats: STATS, clear() { CACHE.clear(); STATS.hits = 0; STATS.misses = 0; }, get size() { return CACHE.size; } } };
})();
