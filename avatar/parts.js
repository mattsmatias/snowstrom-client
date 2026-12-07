/* Snowstorm Avatar Engine – Body Part & Pose System runtime (SAVPARTS).
 *   data/BodyParts.json     parts, skeleton (joints), depth per view, garment coverage + fold rules
 *   data/PartLibrary.json   body-part variants (<part>.<view>.<anatomy>) with pivot, origin, game + master files
 *   data/GarmentParts.json  garment pieces per body-part variant (+ body masks per base variant)
 *   data/Poses.json         poses: view + joint positions + a variant for every part; frameMap animation → pose
 * Draws a pose from parts at whole-pixel positions (no scaling, no rotation, no smoothing), with any look
 * (figure string or items) – same skin recolouring, tinting and depth order as the whole-sprite renderer (SAV),
 * so a pose cut from a whole sprite gives exactly the same picture. Studio-only: the game is not using it yet.
 */
(function () {
  'use strict';
  const V = () => window.SAV, S = () => window.SAE;
  const G0 = [32, 104], MG = [512, 1640];
  const X = { body: null, lib: null, garments: null, poses: null, ready: false, img: new Map(), onchange: null, draft: false };
  const DRAFT = 'sae.parts.draft';
  const clone = o => JSON.parse(JSON.stringify(o));

  function load() {
    if (X.p) return X.p;
    const v = (window.SAV_V ? '?v=' + window.SAV_V : '?v=' + Date.now().toString(36));
    const get = n => fetch('avatar/data/' + n + '.json' + v).then(r => r.ok ? r.json() : null);
    const atl = fetch('avatar/metadata/parts_atlas.json' + v).then(r => r.ok ? r.json() : null).catch(() => null);
    X.p = Promise.all(['BodyParts', 'PartLibrary', 'GarmentParts', 'Poses', 'PartPlan'].map(get).concat([atl])).then(([b, l, g, p, plan, at]) => {
      X.atlas = at; X.body = b; X.plan = plan; X.lib = l; X.garments = g; X.poses = p;
      X.pub = clone({ lib: l, garments: g, poses: p });
      try {
        const d = JSON.parse(localStorage.getItem(DRAFT) || 'null');
        if (d) {
          Object.assign(X.lib.variants, d.variants || {});
          for (const k in d.garments || {}) { const L = X.garments.libs[k] = X.garments.libs[k] || { slot: d.garments[k].slot, pieces: {}, hides: {} }; Object.assign(L.pieces, d.garments[k].pieces || {}); Object.assign(L.hides, d.garments[k].hides || {}); }
          if (d.poses) Object.assign(X.poses.poses, d.poses);
          for (const k of d.deletedPoses || []) delete X.poses.poses[k];
          X.draft = true;
        }
      } catch (e) { /* no storage */ }
      X.ready = true; changed();
    }).catch(e => { X.error = String(e); });
    return X.p;
  }
  function changed() { if (X.onchange) X.onchange(); }
  function saveDraft() {
    const d = { variants: {}, garments: {}, poses: {}, deletedPoses: [] };
    for (const k in X.lib.variants) if (X.lib.variants[k].draft) d.variants[k] = X.lib.variants[k];
    for (const k in X.garments.libs) {
      const L = X.garments.libs[k], o = { slot: L.slot, pieces: {}, hides: {} };
      for (const q in L.pieces) if (L.pieces[q].draft) o.pieces[q] = L.pieces[q];
      for (const q in L.hides) if (L.hides[q].draft) o.hides[q] = L.hides[q];
      if (Object.keys(o.pieces).length || Object.keys(o.hides).length) d.garments[k] = o;
    }
    for (const k in X.poses.poses) if (JSON.stringify(X.poses.poses[k]) !== JSON.stringify(X.pub.poses.poses[k])) d.poses[k] = X.poses.poses[k];
    for (const k in X.pub.poses.poses) if (!X.poses.poses[k]) d.deletedPoses.push(k);
    localStorage.setItem(DRAFT, JSON.stringify(d)); X.draft = true; changed();
  }
  function discardDraft() {
    try { localStorage.removeItem(DRAFT); } catch (e) { /* ignore */ }
    const p = clone(X.pub); X.lib = p.lib; X.garments = p.garments; X.poses = p.poses; X.draft = false; changed();
  }
  /** files for export: imported pictures stay as data: URLs until merged into the build (same idea as Sprite Import) */
  function exportFiles() { return { 'PartLibrary.json': X.lib, 'GarmentParts.json': X.garments, 'Poses.json': X.poses }; }

  function rawImg(src) {
    let im = X.img.get(src);
    if (!im) { im = new Image(); im.onload = changed; im.src = src; X.img.set(src, im); }
    return im;
  }
  /** picture of a part / piece: imported data URL, else the parts atlas (1:1 copy), else its own file.
   *  Returns something drawImage takes; check it with ok() */
  function img(ref) {
    if (ref.src) return rawImg(ref.src);
    const fr = X.atlas && X.atlas.frames[ref.file];
    if (fr) {
      const key = 'atlas:' + ref.file; let c = X.img.get(key);
      if (c) return c;
      const sh = rawImg('avatar/' + X.atlas.sheets[fr[0]] + (window.SAV_V ? '?v=' + window.SAV_V : ''));
      if (!ok(sh)) return sh;
      c = canvas(fr[3], fr[4]); c.getContext('2d').drawImage(sh, fr[1], fr[2], fr[3], fr[4], 0, 0, fr[3], fr[4]); c.complete = true; c.naturalWidth = fr[3];
      X.img.set(key, c); return c;
    }
    return rawImg('avatar/' + ref.file + (window.SAV_V ? '?v=' + window.SAV_V : ''));
  }
  const ok = im => !!(im && im.complete && im.naturalWidth > 0);
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return c; }

  function poseOf(p) { return typeof p === 'string' ? X.poses.poses[p] : p; }
  const MIR = { sw: 'se', w: 'e', nw: 'ne' };
  const swapLR = p => /[LR]$/.test(p) ? p.slice(0, -1) + (p.endsWith('L') ? 'R' : 'L') : p;
  /** a variant: from the library, else the mirror of the drawn view (SW←SE, W←E, NW←NE, left↔right swapped) */
  function variant(id) {
    if (!id) return null;
    if (X.lib.variants[id]) return X.lib.variants[id];
    if (id.startsWith('mirror:')) { const src = id.slice(7), sv = X.lib.variants[src]; return sv ? Object.assign({}, sv, { mirrorFrom: src }) : null; }
    const [p, v, ...an] = id.split('.');
    if (MIR[v]) { const src = `${swapLR(p)}.${MIR[v]}.${an.join('.')}`; const sv = X.lib.variants[src]; if (sv) return Object.assign({}, sv, { mirrorFrom: src, view: v, part: p }); }
    return null;
  }
  /** a garment piece / body mask for a variant (mirrored with it) */
  function piece(GL, kind, id) {
    const T = GL && GL[kind]; if (!T) return null;
    if (T[id]) return T[id];
    const v = variant(id); if (v && v.mirrorFrom && T[v.mirrorFrom]) return Object.assign({}, T[v.mirrorFrom], { flip: true });
    return null;
  }
  /** master scale of a pose: the torso's (all body parts of one view come from one drawing) */
  function poseScale(P) {
    for (const k of ['torso', 'pelvis', 'head']) { const vv = variant(P.parts[k]); if (vv && vv.masterScale) return vv.masterScale; }
    return 15;
  }
  function jointAt(P, name, mode) {
    const j = P.joints[name]; if (!j) return null;
    if (mode !== 'master') return j;
    const k = poseScale(P); return [Math.round(MG[0] + (j[0] - G0[0]) * k), Math.round(MG[1] + (j[1] - G0[1]) * k)];
  }
  /** picture, flipped when asked (a lossless mirror) */
  function pic(ref, flip) {
    const im = img(ref); if (!flip) return im; if (!ok(im)) return im;
    const key = 'flip:' + (ref.src || ref.file); let c = X.img.get(key); if (c) return c;
    c = canvas(im.width, im.height); const g = c.getContext('2d'); g.translate(im.width, 0); g.scale(-1, 1); g.drawImage(im, 0, 0);
    c.complete = true; c.naturalWidth = im.width; X.img.set(key, c); return c;
  }
  /** the parts a pose draws, back to front, with where each goes */
  function layout(P, mode) {
    const view = P.view, order = (X.body.depth[view] || Object.keys(X.body.parts)).slice();
    const head = variant(P.parts.head), out = [];
    for (const part of order) {
      const id = P.parts[part]; if (!id) continue;
      if (X.body.parts[part].group === 'face' && head && head.face !== 'separate') continue;
      const vv = variant(id), def = X.body.parts[part];
      const J = jointAt(P, def.pivot, mode) || jointAt(P, def.pivot === 'head' ? 'neck' : 'neck', mode) || [0, 0];
      if (!vv) { out.push({ part, id, missing: true, joint: J }); continue; }
      if (vv.empty || !vv[mode]) { out.push({ part, id, v: vv, empty: true, joint: J }); continue; }
      const e = vv[mode], flip = !!vv.mirrorFrom, px = flip ? e.size[0] - 1 - e.pivot[0] : e.pivot[0];
      out.push({ part, id, v: vv, e, flip, pos: [J[0] - px, J[1] - e.pivot[1]], joint: J });
    }
    return out;
  }
  function placeHide(it, h) {            // body mask of a variant, placed with it (and mirrored with it)
    const e = it.e, rx = h.origin[0] - e.origin[0], ry = h.origin[1] - e.origin[1];
    return [it.pos[0] + (it.flip ? e.size[0] - rx - h.size[0] : rx), it.pos[1] + ry];
  }
  /**
   * render a pose. look = { figure } or { items: {slot: lib}, skin }, opts = { mode: 'game'|'master', hidden: Set(['base', slot…]), only: Set(parts) }
   * Order: base parts (with the garments' body masks) → skin colour → garment layers in slot order; after a slot, the base
   * parts that BodyParts.depthRules lift above it are drawn again (hands in front of the trousers).
   */
  function render(pose, look, opts = {}) {
    const P = poseOf(pose), mode = opts.mode === 'master' ? 'master' : 'game';
    const info = { pending: false, missing: [], missingVariants: [], drawn: [], used: [], order: [], mirrored: [] };
    if (!X.ready || !P || !V() || !V().R.ready) { load(); const c = canvas(64, 110); info.pending = true; c._info = info; return c; }
    const [w, h] = mode === 'game' ? P.canvas : V().R.meta.masterCanvas;
    const cv = canvas(w, h), g = cv.getContext('2d');
    const hidden = opts.hidden || new Set(), only = opts.only;
    const L = layout(P, mode);
    const PT = V().partsOf(look || {});
    const pal = [[S().KEY.skin, S().SKIN[PT.skin || 'base'] || S().SKIN.base]];
    const depth = ((V().FIG.geometry || {}).depth || {})[P.view] || ['base', 'legs', 'shoes', 'torso', 'scarf', 'gloves', 'hair', 'hat'];
    const layers = [];
    for (const part of PT.parts) {
      const GL = X.garments.libs[part.lib];
      if (!GL) { info.missing.push({ lib: part.lib, variant: '*', note: 'no pieces' }); continue; }
      if (!hidden.has(part.slot)) layers.push([part.slot, GL, part]);
    }
    layers.sort((a, b) => depth.indexOf(a[0]) - depth.indexOf(b[0]));
    const drawPart = (ctx, it) => { const im = pic(it.e, it.flip); if (!ok(im)) { info.pending = true; return false; } ctx.drawImage(im, it.pos[0], it.pos[1]); return true; };
    const mask = (ctx, it) => {
      ctx.save(); ctx.globalCompositeOperation = 'destination-out';
      for (const [, GL] of layers) {
        const hd = piece(GL, 'hides', it.id); if (!hd || !hd[mode]) continue;
        const im = pic(hd[mode], it.flip); if (!ok(im)) { info.pending = true; continue; }
        const [x, y] = placeHide(it, hd[mode]); ctx.drawImage(im, x, y);
      }
      ctx.restore();
    };
    // 1) base parts
    const base = canvas(w, h), bg = base.getContext('2d');
    for (const it of L) {
      if (it.missing) { info.missingVariants.push(it.part + ': ' + it.id); continue; }
      info.used.push(it.id); info.order.push(it.part); if (it.flip) info.mirrored.push(it.id);
      if (it.empty || hidden.has('base') || (only && !only.has(it.part))) continue;
      drawPart(bg, it);
    }
    for (const it of L) if (!it.missing && !it.empty && !hidden.has('base')) mask(bg, it);
    if (mode === 'game') S().recolor(base, pal);
    g.drawImage(base, 0, 0); info.drawn.push('base');
    // 2) garments: one layer per slot, pieces placed on the body-part variants they belong to
    const cover = slot => ((X.body.garments[slot] || {}).covers) || [];
    const rules = X.body.depthRules || [];
    for (const [slot, GL, part] of layers) {
      const lc = canvas(w, h), lg = lc.getContext('2d'); let any = false;
      for (const it of L) {
        if (it.missing) continue;
        const pc = piece(GL, 'pieces', it.id);
        if (!pc || !pc[mode]) {
          if (cover(slot).includes(it.part) && !it.empty && !(it.v && it.v.source && it.v.source.cut)) info.missing.push({ lib: part.lib, slot, variant: it.id, part: it.part });
          continue;
        }
        if (only && !only.has(it.part)) continue;
        const im = pic(pc[mode], it.flip || pc.flip); if (!ok(im)) { info.pending = true; continue; }
        const p0 = pc[mode].pivot, px = (it.flip || pc.flip) ? pc[mode].size[0] - 1 - p0[0] : p0[0];
        lg.drawImage(im, it.joint[0] - px, it.joint[1] - p0[1]); any = true;
      }
      if (any) {
        if (part.color && part.color.hex && part.region) V().tint(lc, part.region, part.color.hex);
        if (mode === 'game') S().recolor(lc, pal);
        g.drawImage(lc, 0, 0); info.drawn.push(slot);
      }
      // depth rules: base parts lifted above this slot
      for (const r of rules) {
        if (r.above !== slot || hidden.has('base')) continue;
        const it = L.find(q => q.part === r.part && !q.missing && !q.empty); if (!it) continue;
        const pc2 = canvas(w, h), p2 = pc2.getContext('2d');
        if (!drawPart(p2, it)) continue;
        mask(p2, it); if (mode === 'game') S().recolor(pc2, pal);
        g.drawImage(pc2, 0, 0); info.drawn.push(r.part + '↑' + slot);
      }
    }
    info.ground = mode === 'game' ? P.ground : MG;
    info.joints = {}; for (const j in P.joints) info.joints[j] = jointAt(P, j, mode);
    info.layout = L; info.view = P.view; info.mode = mode;
    cv._info = info;
    return cv;
  }

  /** count pixels that differ between a pose and the whole sprite it was cut from (same look) */
  function compare(pose, look, mode = 'game') {
    const P = poseOf(pose); if (!P || !P.compare) return Promise.resolve(null);
    return new Promise(res => {
      let n = 0;
      const tick = () => {
        const a = render(P, look, { mode }); let b = V().render(look, { anim: P.compare.anim, dir: P.compare.dir, frame: P.compare.frame, mode, noCache: true });
        if (P.compare.flip && !b._info.pending) { const f = canvas(b.width, b.height), fg = f.getContext('2d'); fg.translate(b.width, 0); fg.scale(-1, 1); fg.drawImage(b, 0, 0); f._info = b._info; b = f; }
        if ((a._info.pending || b._info.pending) && n++ < 120) return setTimeout(tick, 50);
        const w = a.width, h = a.height;
        if (b.width !== w || b.height !== h) return res({ diff: -1, a, b });
        const da = a.getContext('2d').getImageData(0, 0, w, h).data, db = b.getContext('2d').getImageData(0, 0, w, h).data;
        let d = 0; for (let i = 0; i < da.length; i += 4) if (da[i + 3] !== db[i + 3] || (da[i + 3] && (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]))) d++;
        res({ diff: d, a, b, pixels: w * h });
      };
      tick();
    });
  }
  /** where each variant is used: poses (and animation frames via frameMap) */
  function usage() {
    const u = {};
    for (const pid in X.poses.poses) for (const part in X.poses.poses[pid].parts) { const id = X.poses.poses[pid].parts[part]; if (id) (u[id] = u[id] || []).push(pid); }
    return u;
  }
  /** joints below a joint in the skeleton (for 'move with children') */
  function childJoints(name) {
    const J = X.body.joints, out = [];
    const walk = n => { for (const k in J) if (J[k] === n) { out.push(k); walk(k); } };
    walk(name); return out;
  }
  /** pieces a garment needs: whole-sprite system vs modular plan (Poses.json → plan) */
  function estimate() {
    const plan = (X.poses && X.poses.plan) || null, req = V().REQUIRED;
    const frames = Object.values(req).reduce((a, b) => a + b, 0);
    const views = plan ? plan.drawnViews.length : 5;
    const res = { frames, actions: Object.keys(req).length, viewsAll: 8, viewsDrawn: views, whole: {}, modular: {}, plan };
    res.whole.perView = frames; res.whole.noMirror = frames * 8; res.whole.mirror = frames * views;
    if (plan) {
      const per = sl => (X.body.garments[sl].covers).reduce((a, p) => a + (plan.variantsPerView[p] || []).length, 0);
      for (const sl of ['torso', 'legs', 'shoes', 'gloves', 'hat', 'hair']) res.modular[sl] = { perView: per(sl), total: per(sl) * views };
      res.modular.body = { perView: Object.values(plan.variantsPerView).reduce((a, b) => a + b.length, 0) };
      res.modular.body.total = res.modular.body.perView * views;
    }
    return res;
  }
  // ---------------------------------------------------------------- quality matrix
  const VIEWS8 = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
  const OUTFIT = { legs: 'cargo_black', shoes: 'sneakers_white', torso: 'parka_white', gloves: 'mittens_black', hair: 'hair_messy_black', hat: 'beanie_navy' };
  function settle(fn) { return new Promise(res => { let n = 0; const t = () => { const c = fn(); if (c && c._info && c._info.pending && n++ < 160) return setTimeout(t, 40); res(c); }; t(); }); }
  const pix = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  /** transparent pixels sitting between two visible ones (≤ 2 px up and down, or left and right): holes / gaps */
  function holes(c) {
    const W = c.width, H = c.height, d = pix(c), op = new Uint8Array(W * H), out = new Set();
    for (let i = 0; i < W * H; i++) op[i] = d[i * 4 + 3] ? 1 : 0;
    const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && op[y * W + x];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (op[y * W + x]) continue;
      const up = at(x, y - 1) || at(x, y - 2), dn = at(x, y + 1) || at(x, y + 2), lf = at(x - 1, y) || at(x - 2, y), rt = at(x + 1, y) || at(x + 2, y);
      if ((up && dn) || (lf && rt)) out.add(y * W + x);
    }
    // a notch on the outline (a pixel next to open air) is not a hole: keep pixels whose 4 neighbours are all visible or holes
    const inner = new Set();
    for (const k of out) { const x = k % W, y = (k / W) | 0; let enclosed = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) { enclosed = false; break; } const nk = ny * W + nx; if (!op[nk] && !out.has(nk)) { enclosed = false; break; } }
      if (enclosed) inner.add(k); }
    return inner;
  }
  function components(c) {
    const W = c.width, H = c.height, d = pix(c), lab = new Int32Array(W * H); let n = 0;
    for (let k = 0; k < W * H; k++) {
      if (!d[k * 4 + 3] || lab[k]) continue; n++; const st = [k]; lab[k] = n;
      while (st.length) { const q = st.pop(), qx = q % W, qy = (q / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const nk = ny * W + nx; if (d[nk * 4 + 3] && !lab[nk]) { lab[nk] = n; st.push(nk); } } }
    }
    return n;
  }
  function semi(c) { const d = pix(c); let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] && d[i] < 255) n++; return n; }
  function flipped(c) { const f = canvas(c.width, c.height), g = f.getContext('2d'); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); return f; }
  function diffCount(a, b) { const da = pix(a), db = pix(b); let n = 0; for (let i = 0; i < da.length; i += 4) if (da[i + 3] !== db[i + 3] || (da[i + 3] && (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]))) n++; return n; }
  /** every combination: rows [{group, name, ok: true|false|'warn', value}] */
  async function qa(progress) {
    await load(); const rows = [], add = (group, name, ok, value) => { rows.push({ group, name, ok, value }); if (progress) progress(rows.length); };
    const bare = { skin: 'base', items: {} };
    for (const v of VIEWS8) {
      const P = 'idle_' + v;
      // 1) bare = approved sprite (game + original)
      for (const mode of ['game', 'master']) { const r = await compare(P, bare, mode); add('bare', `${v} ${mode}`, r && r.diff === 0, r ? r.diff : '?'); }
      // 2) dressed: no holes, no semi-transparency, the fixes touch body pixels only
      const dc = await settle(() => render(P, { items: OUTFIT, skin: 'base' })), whole = await settle(() => V().render({ items: OUTFIT, skin: 'base' }, { anim: 'idle', dir: VIEWS8.indexOf(v), frame: 0, noCache: true }));
      const bc = await settle(() => V().render(bare, { anim: 'idle', dir: VIEWS8.indexOf(v), frame: 0, noCache: true }));
      const bodyOp = pix(bc), lost = i => bodyOp[i * 4 + 3] > 0;     // a defect = a body pixel lost without a garment over it, between two visible pixels
      const base0 = holes(bc), hd = [...holes(dc)].filter(i => !base0.has(i) && lost(i)).length;
      const da = pix(dc), dw = pix(whole), db = pix(bc); let changed = 0, garmentChanged = 0;
      for (let i = 0; i < da.length; i += 4) {
        if (da[i + 3] === dw[i + 3] && (!da[i + 3] || (da[i] === dw[i] && da[i + 1] === dw[i + 1] && da[i + 2] === dw[i + 2]))) continue;
        changed++;
        const isBody = da[i + 3] && db[i + 3] && da[i] === db[i] && da[i + 1] === db[i + 1] && da[i + 2] === db[i + 2];
        if (da[i + 3] && !isBody) garmentChanged++;
      }
      add('dressed', `${v} ${T_('aukkoja', 'holes')}`, hd === 0, hd);
      add('dressed', `${v} ${T_('korjatut pikselit (vain vartalo)', 'fixed pixels (body only)')}`, garmentChanged === 0, `${changed} / ${T_('vaatteen pikseleitä muutettu', 'garment pixels changed')} ${garmentChanged}`);
      add('dressed', `${v} ${T_('läpinäkyvyys 0/255', 'alpha 0/255')}`, semi(dc) === 0, semi(dc));
      // 3) every garment alone
      for (const [slot, lib] of Object.entries(OUTFIT)) {
        const c = await settle(() => render(P, { items: { [slot]: lib }, skin: 'base' }));
        const hh = [...holes(c)].filter(i => !base0.has(i) && lost(i)).length, miss = c._info.missing.filter(q => q.variant !== '*').length;
        add('garment', `${v} ${lib}`, hh === 0 && miss === 0 && c._info.drawn.includes(slot), `${T_('aukkoja', 'holes')} ${hh}, ${T_('puuttuu', 'missing')} ${miss}`);
      }
      // 4) skin colours: nothing of the key ramp left
      for (const tone of [1, 4, 7]) {
        const c = await settle(() => render(P, { figure: `hd-100-${tone}.ch-300-1.lg-400-1` })), d = pix(c); let key = 0;
        const ks = new Set(S().KEY.skin.map(h => h.toLowerCase()));
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] && ks.has('#' + [d[i], d[i + 1], d[i + 2]].map(q => q.toString(16).padStart(2, '0')).join(''))) key++;
        add('skin', `${v} hd-100-${tone}`, key === 0, key);
      }
      // 5) hair / hat swaps
      for (const fig of ['hd-100-1.hr-101-3', 'hd-100-1.hat-200-2', 'hd-100-1.hr-101-5.hat-200-7']) {
        const c = await settle(() => render(P, { figure: fig })), miss = c._info.missing.filter(q => q.variant !== '*').length;
        const want = fig.split('.').slice(1).map(t => t.startsWith('hr') ? 'hair' : 'hat');
        add('hair/hat', `${v} ${fig}`, miss === 0 && want.every(w => c._info.drawn.includes(w)), `${T_('puuttuu', 'missing')} ${miss}`);
      }
      // 6) seams: the bare figure is one piece
      const one = await settle(() => render(P, bare)); add('seams', `${v} idle`, components(one) === 1, components(one));
    }
    // 7) head turns
    for (const [k, P] of Object.entries(X.poses.poses)) {
      if (!P.headView) continue;
      const c = await settle(() => render(P, bare)), cd = await settle(() => render(P, { items: OUTFIT, skin: 'base' }));
      const miss = cd._info.missing.filter(q => q.variant !== '*').length + cd._info.missingVariants.length;
      const ok = components(c) === 1 && miss === 0 && semi(cd) === 0;
      add('head turn', k.replace('idle_', ''), ok ? (P.status === 'review' ? 'warn' : true) : false, `${T_('palat', 'pieces')} ${components(c)}, ${T_('puuttuu', 'missing')} ${miss}${P.status === 'review' ? ' · ' + P.seatNote : ''}`);
    }
    // 8) mirror rule
    for (const [k, P] of Object.entries(X.poses.poses)) {
      if (!k.startsWith('mirror_')) continue;
      const src = 'idle_' + k.split('_from_')[1];
      for (const [nm, lk] of [['bare', bare], ['dressed', { items: OUTFIT, skin: 'base' }]]) {
        const a = await settle(() => render(P, lk)), b = flipped(await settle(() => render(src, lk)));
        const d = diffCount(a, b); add('mirror', `${k} ${nm}`, d === 0, d);
      }
      const r = await compare(P, bare, 'game'); add('mirror', `${k} = ${T_('peilattu kokonainen sprite', 'flipped whole sprite')}`, r && r.diff === 0, r ? r.diff : '?');
    }
    // 9) depth order
    const ld = await settle(() => render('idle_s', { items: { legs: 'cargo_black' }, skin: 'base' }));
    add('depth', T_('kädet housujen edessä (S)', 'hands in front of the trousers (S)'), ld._info.drawn.includes('handL↑legs') && ld._info.drawn.includes('handR↑legs'), ld._info.drawn.join(' '));
    const oe = X.body.depth.e, ow = X.body.depth.w;
    add('depth', T_('E: kaukainen käsi torson takana, lähempi edessä', 'E: far arm behind the torso, near arm in front'), oe.indexOf('armL') < oe.indexOf('torso') && oe.indexOf('armR') > oe.indexOf('torso'), oe.join(' '));
    add('depth', T_('W = E peilattuna (L↔R)', 'W = E mirrored (L↔R)'), JSON.stringify(ow) === JSON.stringify(oe.map(p => swapLR(p))), '');
    return rows;
  }
  const T_ = (f, e) => (typeof LANG !== 'undefined' && LANG === 'fi') ? f : e;

  /** body part + pose checks for the studio self-test (summary of the quality matrix) */
  async function selfTest() {
    const lines = []; let pass = 0, fail = 0;
    await load();
    const chk = (c, m) => { lines.push([c ? 'ok' : 'bad', (c ? '✓ ' : '✗ ') + m]); c ? pass++ : fail++; };
    chk(!!(X.body && X.lib && X.garments && X.poses && X.plan), T_('BodyParts, PartLibrary, GarmentParts, Poses ja PartPlan ladattu', 'BodyParts, PartLibrary, GarmentParts, Poses and PartPlan loaded'));
    if (!X.ready) return { pass, fail, lines };
    const rows = await qa(); X.lastQa = rows;
    const groups = {};
    for (const r of rows) { const g = groups[r.group] = groups[r.group] || { ok: 0, bad: 0, warn: 0, fails: [] }; if (r.ok === 'warn') g.warn++; else if (r.ok) g.ok++; else { g.bad++; g.fails.push(r.name + ' (' + r.value + ')'); } }
    const NAMES = { bare: T_('paljas hahmo 8 kulmaa = hyväksytty sprite (peli + alkuperäinen)', 'bare figure 8 views = approved sprite (game + original)'),
      dressed: T_('täysin puettu 8 kulmaa: ei aukkoja, korjaukset vain vartalon pikseleihin', 'fully dressed 8 views: no holes, fixes on body pixels only'),
      garment: T_('jokainen vaate yksin 8 kulmaa (6 × 8)', 'every garment alone, 8 views (6 × 8)'), skin: T_('ihonvärin vaihto (3 sävyä × 8)', 'skin colour swap (3 tones × 8)'),
      'hair/hat': T_('hius- ja päähinevaihdot (3 × 8)', 'hair and headwear swaps (3 × 8)'), seams: T_('saumat: paljas hahmo yhtenä kappaleena', 'seams: the bare figure in one piece'),
      'head turn': T_('pään kääntö ±1 suunta (16)', 'head turn ±1 direction (16)'), mirror: T_('peilaussääntö SW/W/NW ← SE/E/NE', 'mirror rule SW/W/NW ← SE/E/NE'), depth: T_('syvyysjärjestys', 'depth order') };
    for (const [g, s] of Object.entries(groups)) {
      chk(s.bad === 0, `${NAMES[g] || g}: ${s.ok + s.warn}/${s.ok + s.warn + s.bad}` + (s.bad ? ' – ' + s.fails.slice(0, 3).join('; ') : ''));
      if (s.warn) lines.push(['warn', `! ${NAMES[g] || g}: ${s.warn} ${T_('tarkistettavaa', 'to review')} (${rows.filter(r => r.group === g && r.ok === 'warn').map(r => r.name).join(', ')})`]);
    }
    const sm = X.plan.summary;
    lines.push(['note', `${T_('Osasuunnitelma', 'Part plan')}: ${sm.variants} ${T_('varianttia', 'variants')} – ${T_('valmis', 'ready')} ${sm.byStatus.ready}, ${T_('puuttuu', 'missing')} ${sm.byStatus.missing}, ${T_('korjattava', 'needs fixing')} ${sm.byStatus.fix}, ${T_('peilattu', 'mirrored')} ${sm.byStatus.mirror}; ${T_('toimitettavia PNG-tiedostoja', 'PNG files to deliver')} ${sm.deliveryFiles}`]);
    return { pass, fail, lines };
  }
  window.SAVPARTS = { selfTest, qa, holes, components, piece, pic, X, load, render, layout, compare, usage, childJoints, estimate, saveDraft, discardDraft, exportFiles, poseOf, variant, jointAt, poseScale, img };
})();
