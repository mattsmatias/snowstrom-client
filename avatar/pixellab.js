/* Snowstorm – PixelLab avatar runtime (SAPL) v2.
 * Draws a layered PixelLab figure: base (corrected frames), held item, garments, hair (fitted under headwear), headwear.
 * Pixel rules: integer scale only, imageSmoothing off (nearest neighbour), no rotation, no filtering.
 * Isolated: the game's heroes are not replaced. Used by the Avatar Studio, the Locker and the lobby test view.
 *
 *   await SAPL.load('avatar/');                          // manifest + FigureData + FigureMap + base atlases
 *   await SAPL.ensure(fig);                              // lazy-loads only the garment atlases this figure wears
 *   SAPL.draw(ctx, fig, { action, dir, frame, x, y, scale });   // x, y = ground point on screen
 *   SAPL.frameAt(action, elapsedMs, fps?, dir?) -> { frame, done, next }  // deterministic: same elapsed time = same frame everywhere
 *                                                     // dir: loops with an intro (loopFrom) play the intro once
 *   SAPL.release(action, dir) -> { frame, anchor }               // spawn the flying ball as a game object at this frame
 *   SAPL.rootMotion(action, dir) -> [dx, dy]                     // move the avatar's ground point when the action ends
 * fig: { skin, hd, hr, hat, ch, lg, sh, gl, colors: { hr: 3, ch: 2, ... } }  or a figure string "hd-pl_base-1.ch-pl_jacket-3"
 */
(function () {
  'use strict';
  const SKIN = {
    base: null,
    porcelain: ['#ffe9d8', '#f8d0b6', '#e2aa8c', '#b57a62'],
    light: ['#ffe0c4', '#f2c29b', '#d9997a', '#a8674f'],
    warm: ['#f6caa0', '#e3a675', '#c47f52', '#8f5636'],
    tan: ['#e0a878', '#c98a5a', '#a86a3e', '#74462a'],
    brown: ['#b07a52', '#93603c', '#734a2c', '#4e301c'],
    deep: ['#7c5238', '#643f29', '#4b2e1d', '#301c11'],
  };
  const SKIN_IDS = ['base', 'porcelain', 'light', 'warm', 'tan', 'brown', 'deep'];
  const ENGINE_DIRS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
  const SLOTS = ['hd', 'lg', 'sh', 'ch', 'gl', 'hr', 'hat'];
  const R = { ready: false, M: null, FD: null, FM: null, img: {}, pending: {}, tint: {}, itemImg: {}, base: 'avatar/', setById: {}, stats: { atlasLoads: 0, loadMs: {} } };

  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('load ' + src)); i.src = src; });
  async function loadAtlas(name, file) {
    if (R.img[name]) return R.img[name];
    if (!R.pending[name]) {
      const t0 = performance.now();
      R.pending[name] = loadImg(R.base + file).then(i => { R.img[name] = i; R.stats.atlasLoads++; R.stats.loadMs[name] = Math.round(performance.now() - t0); return i; });
    }
    return R.pending[name];
  }

  async function load(base) {
    if (R.ready) return R;
    if (base != null) R.base = base;
    const j = f => fetch(R.base + 'pixellab/' + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); });
    [R.M, R.FD, R.FM] = await Promise.all([j('pixellab.json'), j('FigureData.json'), j('FigureMap.json')]);
    R.setById = {}; for (const s of R.FD.sets) R.setById[s.id] = s;
    await Promise.all(['hd', 'hdx'].map(l => loadAtlas(l, R.M.atlas[l].file)));
    for (const k of Object.keys(R.M.items || {})) { try { R.itemImg[k] = await loadImg(R.base + 'pixellab/items/' + k + '.png'); } catch (e) { /* missing model is reported by the build */ } }
    R.ready = true;
    return R;
  }
  function libFor(setId) { return R.FM && R.FM.libraries[setId]; }
  async function ensure(fig) {
    const libs = [];
    for (const c of SLOTS) if (c !== 'hd' && fig[c]) { libs.push(fig[c]); const s = R.setById[fig[c]]; if (s && s.fitted) libs.push(...Object.values(s.fitted)); }
    await Promise.all(libs.map(id => { const L = libFor(id); return L ? loadAtlas(L.atlas, R.FM.atlas[L.atlas].file) : null; }));
  }

  // ---------- colour ----------
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    return [h, s, l];
  }
  function hsl2rgb(h, s, l) {
    if (!s) { const v = Math.round(l * 255); return [v, v, v]; }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => Math.round(v * 255));
  }
  // exact colour → colour swap, per drawn frame rect (not per atlas): only the small images that are actually on screen
  // are copied, so 7 skin tones × N garment colours stay cheap in memory. LRU-capped.
  const RECT_CAP = 3000;
  const rectCache = new Map();
  let rectBytes = 0;
  function swappedRect(srcImg, r, map, key) {
    const k = key + '|' + r[0] + ',' + r[1];
    let cv = rectCache.get(k);
    if (cv) { rectCache.delete(k); rectCache.set(k, cv); return cv; }
    cv = document.createElement('canvas'); cv.width = r[2]; cv.height = r[3];
    const g = cv.getContext('2d'); g.drawImage(srcImg, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
    const d = g.getImageData(0, 0, r[2], r[3]), p = d.data;
    for (let i = 0; i < p.length; i += 4) { if (!p[i + 3]) continue; const c = map.get((p[i] << 16) | (p[i + 1] << 8) | p[i + 2]); if (c) { p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; } }
    g.putImageData(d, 0, 0);
    rectCache.set(k, cv); rectBytes += r[2] * r[3] * 4;
    while (rectCache.size > RECT_CAP) { const [ok, oc] = rectCache.entries().next().value; rectCache.delete(ok); rectBytes -= oc.width * oc.height * 4; }
    return cv;
  }
  const maps = {};
  function skinMap(tone) {
    if (maps['skin:' + tone]) return maps['skin:' + tone];
    const ramp = SKIN[tone].map(hex), map = new Map();
    for (const [h, t] of R.M.skinMap) { const x = t * 3, i = Math.min(2, Math.floor(x)), f = x - i, a = ramp[i], b = ramp[i + 1]; const s = hex(h); map.set((s[0] << 16) | (s[1] << 8) | s[2], [0, 1, 2].map(k => Math.round(a[k] + (b[k] - a[k]) * f))); }
    return (maps['skin:' + tone] = map);
  }
  function paletteOf(cat) { const pal = R.FD.categories[cat] && R.FD.categories[cat].palette; return pal && R.FD.palettes[pal]; }
  function colourHex(cat, id) { const P = paletteOf(cat); const c = P && P.colors.find(x => x.id === +id); return c && c.hex; }
  function garmentMap(setId, colorId) {
    const key = 'g:' + setId + ':' + colorId; if (key in maps) return maps[key];
    const s = R.setById[setId], hx = colourHex(s ? s.cat : '', colorId);
    if (!s || !hx || !s.recolor || !s.recolor.length) return (maps[key] = null);
    const [th, ts, tl] = rgb2hsl(...hex(hx));
    const Ls = s.recolor.map(([h]) => rgb2hsl(...hex(h))[2]), ref = Ls.reduce((a, b) => a + b, 0) / Ls.length, map = new Map();
    s.recolor.forEach(([h], i) => { const L = Math.max(0.04, Math.min(0.96, tl + (Ls[i] - ref) * 0.9)); const c = hex(h); map.set((c[0] << 16) | (c[1] << 8) | c[2], hsl2rgb(th, ts, L)); });
    return (maps[key] = map);
  }
  // source image + rect for one layer piece: the atlas itself, or a recoloured copy of just that rect
  function source(atlasName, r, map, key) {
    const src = R.img[atlasName]; if (!src) return null;
    if (!map) return { img: src, r };
    return { img: swappedRect(src, r, map, key), r: [0, 0, r[2], r[3], r[4], r[5]] };
  }

  // ---------- figures ----------
  const DEFAULT = { skin: 'base', hd: 'pl_base', lg: 'pl_pants', sh: 'pl_shoes', ch: 'pl_jacket', hr: 'pl_hair', hat: 'pl_beanie', colors: {} };
  function parseFigure(s) {
    const f = { skin: 'base', colors: {} };
    for (const part of String(s || '').split('.')) {
      const [cat, set, col] = part.split('-'); if (!cat || !SLOTS.includes(cat)) continue;
      f[cat] = set || null;
      if (cat === 'hd') f.skin = SKIN_IDS[(parseInt(col, 10) || 1) - 1] || 'base';
      else if (col) f.colors[cat] = parseInt(col, 10) || 1;
    }
    return f;
  }
  function figureString(f) {
    return SLOTS.filter(c => f[c]).map(c => c === 'hd' ? `hd-${f.hd}-${SKIN_IDS.indexOf(f.skin || 'base') + 1}` : `${c}-${f[c]}-${(f.colors && f.colors[c]) || 1}`).join('.');
  }
  function validate(f, owned) {
    const errs = [];
    for (const c of SLOTS) {
      if (!f[c] || c === 'hd') continue;
      const s = R.setById[f[c]]; if (!s) { errs.push(`${c}: unknown set ${f[c]}`); continue; }
      if (s.cat !== c) errs.push(`${f[c]} is not ${c}`);
      if (s.status !== 'approved') errs.push(`${f[c]} not approved`);
      const col = (f.colors && f.colors[c]) || 1; if (!s.colors.includes(col)) errs.push(`${f[c]}: colour ${col} not offered`);
      if (owned && !owned(f[c], col)) errs.push(`${f[c]} colour ${col} not owned`);
    }
    return errs;
  }

  const dirCode = d => typeof d === 'number' ? ENGINE_DIRS[((d % 8) + 8) % 8] : d;
  function frameData(action, dir, frame) {
    const A = R.M.actions[action]; if (!A) return null;
    const list = A.dirs[dirCode(dir)]; if (!list || !list.length) return null;
    return list[Math.max(0, Math.min(list.length - 1, frame | 0))];
  }
  function hairLib(fig, hidden, hairMode) {
    const s = R.setById[fig.hr]; if (!s) return fig.hr;
    const hatOn = !!fig.hat && !(hidden && hidden.has('hat'));
    if (hairMode === 'raw') return fig.hr;
    const fitted = s.fitted && fig.hat && s.fitted[fig.hat];
    if (hairMode === 'fitted') return fitted || fig.hr;
    return hatOn && fitted ? fitted : fig.hr;
  }
  function compat(hr, hat) { const s = R.setById[hr]; return !hat || !hr ? 'n/a' : (s && s.fitted && s.fitted[hat]) ? 'fitted' : 'raw'; }

  // draw list for one frame: [{ img, sx, sy, w, h, dx, dy, layer }] in depth order (used by draw and by the studio)
  function plan(fig, o) {
    const action = o.action || 'idle', dir = dirCode(o.dir == null ? 's' : o.dir), e = frameData(action, dir, o.frame || 0);
    if (!e) return null;
    const orig = o.mode === 'original', hidden = o.hidden, out = [];
    const off = orig ? [0, 0] : [e.off[0] + ((o.offset && o.offset[0]) || 0), e.off[1] + ((o.offset && o.offset[1]) || 0)];
    const A = R.M.actions[action], k = Math.max(0, Math.min(A.frames - 1, o.frame | 0));
    // item depth: 'front' (after the hat), 'mid' (after the body), 'back' (before the body: fingers wrap over the ball)
    const item = layer => {
      if (orig || o.items === false || (hidden && hidden.has('items')) || !e.item || e.item.baked) return;   // baked = drawn in the art already
      const want = layer === 'item_front' ? 'front' : layer === 'item_back' ? 'back' : 'mid'; if ((e.item.depth || 'front') !== want) return;
      const im = R.itemImg[e.item.kind]; if (!im) return;
      out.push({ layer, img: im, r: [0, 0, im.width, im.height, e.item.anchor[0] - (im.width >> 1), e.item.anchor[1] - (im.height >> 1)], off });
    };
    item('item_back');
    for (const layer of R.M.depth[dir]) {
      if (layer === 'hd') {
        if (hidden && hidden.has('hd')) continue;
        const useX = !orig && e.L.hdx !== undefined, r = useX ? e.L.hdx : e.L.hd;
        if (!r) continue;                                            // hdx = 0: the corrected frame is empty
        const tone = fig.skin && fig.skin !== 'base' && SKIN[fig.skin] ? fig.skin : null;
        const sr = source(useX ? 'hdx' : 'hd', r, tone ? skinMap(tone) : null, (useX ? 'hdx' : 'hd') + ':' + tone);
        if (sr) out.push({ layer, img: sr.img, r: sr.r, off });
        continue;
      }
      if (layer === 'item_mid' || layer === 'item_front') { item(layer); continue; }
      if (!fig[layer] || (hidden && hidden.has(layer))) continue;
      const lib = libFor(layer === 'hr' ? hairLib(fig, hidden, o.hairMode) : fig[layer]); if (!lib) continue;
      const fr = lib.frames[action] && lib.frames[action][dir]; const r = fr && fr[k]; if (!r) continue;
      const setId = layer === 'hr' ? fig.hr : fig[layer], col = (fig.colors && fig.colors[layer]) || 1;
      const sr = source(lib.atlas, r, garmentMap(setId, col), lib.atlas + ':' + setId + ':' + col);
      if (!sr) continue;                                             // atlas still loading (ensure())
      out.push({ layer, img: sr.img, r: sr.r, off });
    }
    return out;
  }

  function draw(ctx, fig, o) {
    if (!R.ready) return false;
    const P = plan(fig, o); if (!P) return false;
    const sc = Math.max(1, Math.round(o.scale || 1)), G = R.M.ground;
    const ox = Math.round(o.x - G.x * sc), oy = Math.round(o.y - G.y * sc);
    ctx.imageSmoothingEnabled = false;
    for (const p of P) { const r = p.r; ctx.drawImage(p.img, r[0], r[1], r[2], r[3], ox + (r[4] + p.off[0]) * sc, oy + (r[5] + p.off[1]) * sc, r[2] * sc, r[3] * sc); }
    return true;
  }

  // dir (optional): a looping action can play its first frames once (a raise into the pose) and then loop only the rest:
  // A.loopFrom[dir] = first frame of the loop (e.g. snow_aim SW: frames 1–3 raise the arm once, 4–8 loop)
  function frameAt(action, ms, fps, dir) {
    const A = R.M.actions[action]; if (!A) return { frame: 0, done: true };
    const n = A.frames, f = Math.floor(Math.max(0, ms) * (fps || A.fps) / 1000);
    if (A.loop) {
      const l = dir != null && A.loopFrom ? (A.loopFrom[dirCode(dir)] || 0) : 0;
      return { frame: f < n || !l ? f % n : l + (f - l) % (n - l), done: false, intro: l && f < l };
    }
    return { frame: Math.min(f, n - 1), done: f >= n, next: A.next };
  }
  // Release point of a throw, read live from the frame data (so Avatar Studio edits apply at once):
  // the hand anchor of the frame BEFORE the release frame plus that same frame's X/Y offset, in canvas pixels.
  // anchor is null when the throw releases at frame 0 or the frame before has no hand anchor.
  function release(action, dir) {
    const A = R.M.actions[action]; if (!A || !A.release) return null;
    const d = dirCode(dir), f = A.release[d]; if (f == null) return null;
    const list = A.dirs[d] || [], prev = f > 0 ? list[f - 1] : null, it = prev && prev.item;
    const off = (prev && prev.off) || [0, 0];
    const anchor = it && it.anchor ? [it.anchor[0] + off[0], it.anchor[1] + off[1]] : null;
    return { frame: f, anchor, source: A.releaseSrc && A.releaseSrc[d] };
  }
  function rootMotion(action, dir) { const A = R.M.actions[action]; return (A && A.rootMotion && A.rootMotion[dirCode(dir)]) || [0, 0]; }
  function textureBytes() {             // decoded atlases + recoloured frame copies
    let n = 0; for (const k in R.img) n += R.img[k].width * R.img[k].height * 4; return n + rectBytes;
  }

  window.SAPL = { load, ensure, draw, plan, frameAt, release, rootMotion, frameData, parseFigure, figureString, validate, compat, textureBytes,
    colourHex, paletteOf, R, SKIN, SKIN_IDS, SLOTS, ENGINE_DIRS, DEFAULT };
})();
