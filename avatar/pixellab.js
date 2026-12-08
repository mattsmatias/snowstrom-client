/* Snowstorm – PixelLab avatar runtime (SAPL), phase 1.
 * Draws a layered PixelLab figure from the atlases built by tools/pixellab_build.py.
 * Pixel rules: integer scale only, imageSmoothing off (nearest neighbour), no rotation, no filtering.
 * Isolated: nothing in the game calls this yet. The Avatar Studio → PixelLab panel uses it.
 *
 *   await SAPL.load('avatar/');
 *   SAPL.draw(ctx, fig, { action: 'walk', dir: 's', frame: 2, x, y, scale: 2 });   // x, y = ground point on screen
 *   SAPL.frameAt('snow_throw', elapsedMs)  -> { frame, done }   (deterministic: same elapsed time = same frame on every client)
 *   SAPL.release('snow_throw', 'e')        -> { frame, anchor:[x,y] } for spawning the flying snowball as a game object
 */
(function () {
  'use strict';
  const SKIN = {   // same tones as engine.js (FigureData palette "skin"); 'base' = as drawn by PixelLab
    base: null,
    porcelain: ['#ffe9d8', '#f8d0b6', '#e2aa8c', '#b57a62'],
    light: ['#ffe0c4', '#f2c29b', '#d9997a', '#a8674f'],
    warm: ['#f6caa0', '#e3a675', '#c47f52', '#8f5636'],
    tan: ['#e0a878', '#c98a5a', '#a86a3e', '#74462a'],
    brown: ['#b07a52', '#93603c', '#734a2c', '#4e301c'],
    deep: ['#7c5238', '#643f29', '#4b2e1d', '#301c11'],
  };
  const SKIN_IDS = ['base', 'porcelain', 'light', 'warm', 'tan', 'brown', 'deep'];   // FigureData skin colour ids 1..7
  const ENGINE_DIRS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
  const SLOTS = ['hd', 'lg', 'sh', 'ch', 'gl', 'hr', 'hat'];
  const R = { ready: false, M: null, img: {}, skinCv: {}, itemImg: {}, base: 'avatar/' };

  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('load ' + src)); i.src = src; });

  async function load(base) {
    if (R.ready) return R;
    if (base) R.base = base;
    const M = await fetch(R.base + 'pixellab/pixellab.json').then(r => r.json());
    R.M = M;
    const ids = Object.keys(M.atlas);
    const imgs = await Promise.all(ids.map(l => loadImg(R.base + M.atlas[l].file)));
    ids.forEach((l, i) => { R.img[l] = imgs[i]; });
    for (const k of Object.keys(M.items || {})) { try { R.itemImg[k] = await loadImg(R.base + 'pixellab/items/' + k + '.png'); } catch (e) { /* optional */ } }
    R.ready = true;
    return R;
  }

  // ---- skin: exact swap of the PixelLab skin colours (build skinMap) onto a 4-step tone, one cached atlas per tone ----
  function skinAtlas(tone) {
    if (!tone || tone === 'base' || !SKIN[tone]) return R.img.hd;
    if (R.skinCv[tone]) return R.skinCv[tone];
    const src = R.img.hd, cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
    const g = cv.getContext('2d'); g.drawImage(src, 0, 0);
    const d = g.getImageData(0, 0, cv.width, cv.height), p = d.data, ramp = SKIN[tone].map(hex), map = new Map();
    for (const [h, t] of R.M.skinMap) {
      const x = t * 3, i = Math.min(2, Math.floor(x)), f = x - i, a = ramp[i], b = ramp[i + 1];
      const c = [0, 1, 2].map(k => Math.round(a[k] + (b[k] - a[k]) * f));
      const s = hex(h); map.set((s[0] << 16) | (s[1] << 8) | s[2], c);
    }
    for (let i = 0; i < p.length; i += 4) {
      if (!p[i + 3]) continue;
      const c = map.get((p[i] << 16) | (p[i + 1] << 8) | p[i + 2]);
      if (c) { p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; }
    }
    g.putImageData(d, 0, 0);
    return (R.skinCv[tone] = cv);
  }

  // ---- figure: { skin, hd, lg, sh, ch, gl, hr, hat } or a figure string "hd-pl_base-3.hr-pl_hair.hat-pl_beanie" ----
  function parseFigure(s) {
    const f = { skin: 'base' };
    for (const part of String(s || '').split('.')) {
      const [cat, set, col] = part.split('-'); if (!cat || !SLOTS.includes(cat)) continue;
      f[cat] = set || null;
      if (cat === 'hd' && col) f.skin = SKIN_IDS[(parseInt(col, 10) || 1) - 1] || 'base';
    }
    return f;
  }
  function figureString(f) {
    return SLOTS.filter(c => f[c]).map(c => c === 'hd' ? `hd-${f.hd}-${SKIN_IDS.indexOf(f.skin || 'base') + 1}` : `${c}-${f[c]}`).join('.');
  }
  const DEFAULT = { skin: 'base', hd: 'pl_base', lg: 'pl_pants', sh: 'pl_shoes', ch: 'pl_jacket', hr: 'pl_hair', hat: 'pl_beanie' };

  const dirCode = d => typeof d === 'number' ? ENGINE_DIRS[((d % 8) + 8) % 8] : d;
  function frameData(action, dir, frame) {
    const A = R.M.actions[action]; if (!A) return null;
    const list = A.dirs[dirCode(dir)]; if (!list || !list.length) return null;
    return list[Math.max(0, Math.min(list.length - 1, frame | 0))];
  }

  // which atlas layer each worn slot uses; hair switches to the fitted version under headwear
  function layerPlan(fig, dir, hidden, hairMode) {
    const out = [];
    const hatOn = !!fig.hat && !(hidden && hidden.has('hat'));
    for (const slot of R.M.depth[dirCode(dir)]) {
      if (!fig[slot] || (hidden && hidden.has(slot))) continue;
      let l = slot;
      if (slot === 'hr') l = hairMode === 'raw' ? 'hr' : hairMode === 'fitted' ? 'hrf' : (hatOn ? 'hrf' : 'hr');
      if (!R.img[l]) continue;             // slot without art (e.g. gloves) is skipped, the studio reports it
      out.push([slot, l]);
    }
    return out;
  }

  function draw(ctx, fig, o) {
    if (!R.ready) return false;
    const e = frameData(o.action || 'idle', o.dir == null ? 's' : o.dir, o.frame || 0); if (!e) return false;
    const sc = Math.max(1, Math.round(o.scale || 1)), G = R.M.ground;
    const ox = Math.round(o.x - G.x * sc), oy = Math.round(o.y - G.y * sc);
    ctx.imageSmoothingEnabled = false;
    for (const [slot, l] of layerPlan(fig, o.dir == null ? 's' : o.dir, o.hidden, o.hairMode)) {
      const r = e.L[l]; if (!r) continue;
      const img = l === 'hd' ? skinAtlas(fig.skin) : R.img[l];
      ctx.drawImage(img, r[0], r[1], r[2], r[3], ox + r[4] * sc, oy + r[5] * sc, r[2] * sc, r[3] * sc);
    }
    // unified item sprite: only where the frame has a hand anchor and no item baked into the base art (no double snowballs)
    if (o.items !== false && e.item && !e.item.baked && R.itemImg[e.item.kind]) {
      const im = R.itemImg[e.item.kind], [ax, ay] = e.item.anchor;
      ctx.drawImage(im, ox + (ax - (im.width >> 1)) * sc, oy + (ay - (im.height >> 1)) * sc, im.width * sc, im.height * sc);
    }
    return true;
  }

  // ---- timing: deterministic from elapsed time (multiplayer: server sends action + start tick) ----
  function frameAt(action, ms, fps) {
    const A = R.M.actions[action]; if (!A) return { frame: 0, done: true };
    const n = A.frames, f = Math.floor(Math.max(0, ms) * (fps || A.fps) / 1000);
    if (A.loop) return { frame: f % n, done: false };
    return { frame: Math.min(f, n - 1), done: f >= n, next: A.next };
  }
  function release(action, dir) {
    const A = R.M.actions[action]; if (!A || !A.release) return null;
    const d = dirCode(dir), f = A.release[d]; if (f == null) return null;
    const prev = A.dirs[d][Math.max(0, f - 1)];
    return { frame: f, anchor: prev && prev.item ? prev.item.anchor : null };
  }

  window.SAPL = { load, draw, frameAt, release, frameData, layerPlan, parseFigure, figureString, skinAtlas, R, SKIN, SKIN_IDS, SLOTS, ENGINE_DIRS, DEFAULT };
})();
