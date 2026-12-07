/* Snowstorm Avatar Runtime (SAV) – renders the base figure + clothing layers + effects from the built assets:
 *   avatar/metadata/base.json      animations × 8 directions × frames, canvas, ground anchor, attachment points, events
 *   avatar/metadata/clothing.json  clothing items per slot, per animation and direction, with body masks ("hide")
 *   avatar/atlas/base.png, avatar/atlas/clothing.png   game-size atlases (one request each)
 *   avatar/atlas/master/*.png + metadata/master_atlas.json   original-size frames (loaded only when asked for)
 * plus sprites imported in the Avatar Studio (kept in this browser's IndexedDB until they are merged into the build
 * with tools/merge_imports.py).
 * Isolated: the game does not use it yet. Needs engine.js (SAE) for palettes and recolouring.
 */
(function () {
  'use strict';
  const S = window.SAE; if (!S) return;
  const DIRN = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
  const SLOTS = ['legs', 'shoes', 'torso', 'gloves', 'hair', 'hat'];
  // what the Snowstorm avatar spec asks for (minimum frames) – used by the quality check and the missing-sprite table
  const REQUIRED = {
    idle: 1, walk: 6, run: 6, snow_pickup: 10, snow_hold: 1, snow_aim: 2, snow_throw: 9, hit: 3, fall: 4, knocked_out: 1, getup: 7,
    basketball_pickup: 5, basketball_hold: 1, basketball_dribble: 5, basketball_shoot: 13, cocoa_drink: 6, sit: 3, wave: 4, victory: 5,
  };
  const STANDING = new Set(['idle', 'walk', 'run', 'snow_hold', 'snow_aim', 'snow_throw', 'basketball_hold', 'basketball_shoot', 'cocoa_drink']);
  const UPRIGHT = new Set(['idle', 'walk', 'run', 'snow_pickup', 'snow_hold', 'basketball_hold', 'cocoa_drink']);   // head size comparable
  const LYING = new Set(['fall', 'knocked_out', 'getup', 'hit']);
  const R = { meta: null, cloth: null, atlasBase: null, atlasCloth: null, ready: false, failed: false, img: new Map(), onchange: null, v: '?v=' + (window.SAV_V || Date.now().toString(36).slice(0, 6)) };
  const changed = () => { CACHE.clear(); ISSUES.clear(); if (R.onchange) R.onchange(); };

  function decode(src) { const im = new Image(); im.src = src; return im.decode().then(() => im); }
  function load() {
    if (R.p) return R.p;
    R.p = Promise.all([fetch('avatar/metadata/base.json' + R.v).then(r => r.json()), fetch('avatar/metadata/clothing.json' + R.v).then(r => r.json()),
      fetch('avatar/metadata/master_atlas.json' + R.v).then(r => r.json()).catch(() => null)])
      .then(([m, c, ma]) => { R.meta = m; R.cloth = c; R.mat = ma; return Promise.all([decode('avatar/' + m.atlas.file + R.v), decode('avatar/' + c.atlas.file + R.v)]); })
      .then(([a, b]) => { R.atlasBase = a; R.atlasCloth = b; return loadFigureFiles(); })
      .then(() => { R.ready = true; return IMP.restore(); })
      .then(changed)
      .catch(e => { R.failed = true; R.error = String(e); if (R.onchange) R.onchange(); });
    return R.p;
  }
  /** draw an original-size frame: from its master sheet when packed, else from its own file. false while loading */
  function drawMaster(ctx, path) {
    if (R.mat) {
      const fr = R.mat.frames[path];
      if (!fr) return true;
      const sh = img(R.mat.sheets[fr[0]]);
      if (!(sh.complete && sh.naturalWidth)) return false;
      ctx.drawImage(sh, fr[1], fr[2], fr[3], fr[4], fr[5], fr[6], fr[3], fr[4]); return true;
    }
    const im = img(path); if (im.complete && im.naturalWidth) { ctx.drawImage(im, 0, 0); return true; } return false;
  }
  function img(path) {
    let im = R.img.get(path);
    if (!im) { im = new Image(); im.onload = changed; im.onerror = () => { im._bad = true; }; im.src = 'avatar/' + path + R.v; R.img.set(path, im); }
    return im;
  }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // ---------------- figure data (FigureData / FigureMap / AvatarGeometry / AvatarActions / AvatarAnimations) ----------------
  const FIG = { data: null, map: null, geometry: null, actions: null, animations: null };
  function loadFigureFiles() {
    const get = n => fetch('avatar/data/' + n + '.json' + R.v).then(r => r.ok ? r.json() : null).catch(() => null);
    return Promise.all(['FigureData', 'FigureMap', 'AvatarGeometry', 'AvatarActions', 'AvatarAnimations'].map(get))
      .then(([d, m, g, a, an]) => {
        FIG.data = d; FIG.map = m; FIG.geometry = g; FIG.actions = a; FIG.animations = an;
        try { const draft = localStorage.getItem('sae.figuredata.draft'); if (draft) { FIG.data = JSON.parse(draft); FIG.draft = true; } } catch (e) { /* no storage */ }
        try { const dm = localStorage.getItem('sae.figuremap.libs'); if (dm && FIG.map) { Object.assign(FIG.map.libraries, JSON.parse(dm)); FIG.mapDraft = true; } } catch (e) { /* no storage */ }
      });
  }
  /** a library frame from FigureMap (game atlas key / original file / body mask), else from an import */
  function mapRec(lib, anim, dn, f) {
    const ir = IMP.cloth.get(`${lib}|${anim}|${dn}|${f}`); if (ir) return ir;
    const L = FIG.map && FIG.map.libraries[lib];
    const A = L && L.assets[anim] && L.assets[anim][dn];
    if (A && A.frames && A.frames.length) {
      const r = A.frames[Math.min(f, A.frames.length - 1)]; if (!r) return null;
      return { atlas: r.key, file: r.file, master: r.master, hide: r.hide ? { atlas: r.hide.key, file: r.hide.file, master: r.hide.master } : null, mode: L.mode, anchor: L.anchor, offset: L.offset };
    }
    return null;
  }
  const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  /** recolour the colourable region of a garment layer: pixels inside the luminance band (not the outline) take the
   *  palette colour, keeping their shading relative to the region's reference luminance */
  function tint(cv, region, hex) {
    if (!region || !hex) return;
    const g = cv.getContext('2d'), id = g.getImageData(0, 0, cv.width, cv.height), d = id.data, [tr, tg, tb] = hexRGB(hex);
    const [lo, hi] = region.lum, ref = region.ref || (lo + hi) / 2;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      if (region.excludeOutline && r === 0x1b && gg === 0x22 && b === 0x35) continue;
      const l = .299 * r + .587 * gg + .114 * b; if (l < lo || l > hi) continue;
      const k = l / ref; d[i] = Math.min(255, Math.round(tr * k)); d[i + 1] = Math.min(255, Math.round(tg * k)); d[i + 2] = Math.min(255, Math.round(tb * k));
    }
    g.putImageData(id, 0, 0);
  }
  /** look → render parts. look.figure (figure string) or the older look.items {slot: lib} */
  function partsOf(look) {
    if (look && look.figure && window.SAVFIG && FIG.data) {
      const r = SAVFIG.resolve(look.figure, FIG.data);
      return { skin: r.skin, parts: r.parts, hides: r.hides, unknown: r.unknown };
    }
    const its = (look && look.items) || {};
    return { skin: (look && look.skin) || 'base', parts: SLOTS.filter(sl => its[sl]).map(sl => ({ slot: sl, lib: its[sl] })), hides: [], unknown: [] };
  }
  function depthOf(dn, anim, f) {
    const base = (FIG.geometry && FIG.geometry.depth && FIG.geometry.depth[dn]) || ['base'].concat(SLOTS, ['effects']);
    let order = base.slice();
    const A = FIG.animations && FIG.animations.animations[anim];
    for (const o of (A && A.layerOverrides) || []) {
      if (o.dirs && !o.dirs.includes(dn)) continue;
      if (o.frames !== 'all' && Array.isArray(o.frames) && !o.frames.includes(f)) continue;
      const i = order.indexOf(o.layer); if (i < 0) continue; order.splice(i, 1);
      const j = order.indexOf(o.above || o.below); if (j < 0) { order.push(o.layer); continue; }
      order.splice(o.above ? j + 1 : j, 0, o.layer);
    }
    return order;
  }

  // ---------------- imported sprites (Avatar Studio → IndexedDB → export package → tools/merge_imports.py) ----------------
  const IMP = {
    base: new Map(), cloth: new Map(), fx: new Map(), items: {}, anims: {}, rows: new Map(),
    key(e) { return e.kind === 'clothing' ? `clothing|${e.item}|${e.anim}|${e.dir}|${e.frame}` : `${e.kind}|${e.anim}|${e.dir}|${e.frame}${e.kind === 'effect' ? '|' + (e.fxType || 'fx') : ''}`; },
    db() {
      if (this._db) return this._db;
      this._db = new Promise((res, rej) => {
        if (!window.indexedDB) return rej(new Error('no IndexedDB'));
        const q = indexedDB.open('snowstorm-avatar-imports', 1);
        q.onupgradeneeded = () => q.result.createObjectStore('sprites', { keyPath: 'key' });
        q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
      });
      return this._db;
    },
    async tx(mode, fn) { const db = await this.db(); return new Promise((res, rej) => { const t = db.transaction('sprites', mode), st = t.objectStore('sprites'); const r = fn(st); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); },
    async restore() { try { const all = await this.tx('readonly', st => st.getAll()); for (const e of all || []) await this.mount(e); } catch (e) { R.importError = String(e); } },
    async mount(e) {
      const toCanvas = async (url) => { if (!url) return null; const im = await decode(url); const c = canvas(im.naturalWidth, im.naturalHeight); c.getContext('2d').drawImage(im, 0, 0); return c; };
      const game = await toCanvas(e.gamePng), master = await toCanvas(e.masterPng), hide = await toCanvas(e.hidePng);
      const rec = { imported: true, key: e.key, game, masterCanvas: master, hideCanvas: hide, canvas: [game.width, game.height], ground: e.ground || [game.width / 2, 104],
        anchors: e.anchors || {}, ms: e.ms, effects: [], source: 'import: ' + (e.name || e.key), atlas: e.key, file: e.name || e.key, masterScale: e.masterScale || null, created: e.created };
      this.rows.set(e.key, e);
      if (e.kind === 'base') { this.base.set(`${e.anim}|${e.dir}|${e.frame}`, rec); if (!R.meta.animations[e.anim]) this.anims[e.anim] = { frameMs: e.ms || 120 }; }
      else if (e.kind === 'clothing') { this.cloth.set(`${e.item}|${e.anim}|${e.dir}|${e.frame}`, rec); if (!R.cloth.items[e.item] && !this.items[e.item]) this.items[e.item] = { slot: e.slot, name: e.itemName || e.item, imported: true }; }
      else if (e.kind === 'effect') { const k = `${e.anim}|${e.dir}|${e.frame}`; const l = this.fx.get(k) || []; l.push(Object.assign(rec, { type: e.fxType || 'fx' })); this.fx.set(k, l); }
      if (e.ms && e.kind === 'base') { (this.anims[e.anim] = this.anims[e.anim] || {}).frameMs = e.ms; }
    },
    async add(e) {
      e.key = this.key(e); e.created = e.created || new Date().toISOString();
      // replace an earlier import of the same slot
      if (this.rows.has(e.key)) await this.remove(e.key, true);
      await this.tx('readwrite', st => st.put(e));
      await this.mount(e); changed(); return e.key;
    },
    async remove(key, quiet) {
      const e = this.rows.get(key); if (!e) return;
      try { await this.tx('readwrite', st => st.delete(key)); } catch (x) { /* in-memory only */ }
      this.rows.delete(key);
      if (e.kind === 'base') this.base.delete(`${e.anim}|${e.dir}|${e.frame}`);
      else if (e.kind === 'clothing') this.cloth.delete(`${e.item}|${e.anim}|${e.dir}|${e.frame}`);
      else { const k = `${e.anim}|${e.dir}|${e.frame}`; this.fx.set(k, (this.fx.get(k) || []).filter(r => r.key !== key)); }
      if (!quiet) changed();
    },
    list() { return [...this.rows.values()].sort((a, b) => a.key.localeCompare(b.key)); },
    exportPackage() { return { format: 'snowstorm-avatar-import', version: 1, exported: new Date().toISOString(), sprites: this.list() }; },
  };

  // ---------------- animation / direction resolution ----------------
  function anims() { if (!R.meta) return []; const a = Object.keys(R.meta.animations); for (const k in IMP.anims) if (!a.includes(k)) a.push(k); return a; }
  function animInfo(a) {
    if (!R.meta) return null;
    const m = R.meta.animations[a];
    if (m) return IMP.anims[a] && IMP.anims[a].frameMs ? Object.assign({}, m, { frameMs: IMP.anims[a].frameMs }) : m;
    if (IMP.anims[a]) return { frameMs: IMP.anims[a].frameMs || 120, loop: true, events: [], frames: 0, canvas: [LYING.has(a) ? 96 : 64, 110], ground: [LYING.has(a) ? 48 : 32, 104], directions: {}, imported: true };
    return null;
  }
  function importedFrames(anim, dn) { const out = []; for (const [k, r] of IMP.base) { const [a, d, f] = k.split('|'); if (a === anim && d === dn) out[+f] = r; } return out; }
  /** which frames serve (anim, dir): own drawing, imported, a copy of another direction, a mirror, the idle fallback, or nothing */
  function resolve(anim, d) {
    const A = animInfo(anim); if (!A) return { source: 'missing', frames: [] };
    const dn = DIRN[d], imp = importedFrames(anim, dn);
    const D = A.directions[dn] || { source: 'missing' }; let src = D.source || 'missing', frames = [], flip = false;
    if (src === 'own' || src.startsWith('copy:')) frames = D.frames || [];
    else if (src.startsWith('mirror:')) { frames = (A.directions[src.slice(7)] || {}).frames || []; flip = true; }
    else if (src === 'fallback:idle') frames = R.meta.animations.idle.directions[dn].frames;
    if (imp.length) {   // imported frames take their slot; the rest of an own direction stays
      const base = src === 'own' ? frames.slice() : [];
      for (let i = 0; i < imp.length; i++) if (imp[i]) base[i] = imp[i];
      for (let i = 0; i < base.length; i++) if (!base[i]) base[i] = null;
      return { source: src === 'own' ? 'own+import' : 'import', frames: base, flip: false };
    }
    // a mirrored direction follows imported frames of its source too
    if (src.startsWith('mirror:')) { const mi = importedFrames(anim, src.slice(7)); if (mi.length) { const b = frames.slice(); mi.forEach((r, i) => { if (r) b[i] = r; }); frames = b; } }
    return { source: src, frames, flip };
  }
  function framesOf(anim) { let n = 0; for (let d = 0; d < 8; d++) n = Math.max(n, resolve(anim, d).frames.length); const A = animInfo(anim); return Math.max(n, A ? A.frames || 0 : 0); }
  function msOf(anim) { const X = FIG.animations && FIG.animations.animations[anim]; if (X && X.frameMs) return X.frameMs; const A = animInfo(anim); return A ? A.frameMs : 200; }

  // ---------------- render ----------------
  const CACHE = new Map(), STATS = { hits: 0, misses: 0, max: 600 };
  function cget(k) { const v = CACHE.get(k); if (v) { CACHE.delete(k); CACHE.set(k, v); STATS.hits++; } else STATS.misses++; return v; }
  function cput(k, v) { CACHE.set(k, v); while (CACHE.size > STATS.max) CACHE.delete(CACHE.keys().next().value); }
  function flipAnchors(A, w) {
    const o = {};
    for (const k in A) { const p = A[k]; let n = k; if (/L$/.test(k)) n = k.slice(0, -1) + 'R'; else if (/R$/.test(k)) n = k.slice(0, -1) + 'L'; o[n] = [w - 1 - p[0], p[1]]; }
    return o;
  }
  function clothRec(id, anim, dn, f) {
    const ir = IMP.cloth.get(`${id}|${anim}|${dn}|${f}`); if (ir) return ir;
    const it = R.cloth.items[id]; if (!it) return null;
    const vr = it.anims[anim] && it.anims[anim][dn];
    return vr ? vr[Math.min(f, vr.length - 1)] : null;
  }
  function items() {
    const o = {}; for (const id in R.cloth.items) o[id] = R.cloth.items[id];
    if (FIG.map) for (const id in FIG.map.libraries) { const L = FIG.map.libraries[id]; if (L.kind === 'garment' && !o[id]) o[id] = { slot: L.slot, name: id, anims: {}, fromMap: true }; }
    for (const id in IMP.items) if (!o[id]) o[id] = IMP.items[id]; return o;
  }
  /**
   * look = { skin: 'base', items: { hat: 'beanie_navy', hair: …, torso: …, gloves: …, legs: …, shoes: … } }
   * opts = { anim, dir (0–7, N…NW), frame, mode: 'game' | 'master', hidden: Set(['base','legs',…,'effects']), noCache }
   */
  function render(look, opts = {}) {
    if (!R.ready) { load(); const c = canvas(64, 110); c._info = { pending: true }; return c; }
    const anim = animInfo(opts.anim) ? opts.anim : 'idle', d = ((opts.dir ?? 4) + 8) % 8, mode = opts.mode === 'master' ? 'master' : 'game';
    const res = resolve(anim, d), n = res.frames.length, dn = DIRN[d];
    const f = n ? ((opts.frame | 0) % n + n) % n : 0;
    const hidden = opts.hidden || new Set();
    const key = JSON.stringify([look, anim, d, f, mode, [...hidden].sort()]);
    const hit = opts.noCache ? null : cget(key); if (hit) return hit;
    const A0 = animInfo(anim);
    const info = { anim, dir: d, frame: f, frames: n, source: res.source, flip: !!res.flip, mode, missingClothing: [], drawn: [], order: [], pending: false };
    const rec = res.frames[f];
    if (!rec) { const c = canvas(A0.canvas[0], A0.canvas[1]); info.missing = true; info.ground = A0.ground; c._info = info; return c; }
    const [w, h] = mode === 'game' ? rec.canvas : R.meta.masterCanvas;
    const cv = canvas(w, h), g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    const drawRec = (ctx, r, atlasRects, atlas, flip, which = 'body') => {
      ctx.save(); if (flip) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      if (r.imported) {
        const c = which === 'hide' ? r.hideCanvas : mode === 'game' ? r.game : r.masterCanvas;
        if (c) ctx.drawImage(c, 0, 0); else if (mode === 'master') info.noMaster = true;
      } else if (mode === 'game') { const [x, y, rw, rh] = atlasRects[r.atlas]; ctx.drawImage(atlas, x, y, rw, rh, 0, 0, rw, rh); }
      else if (!drawMaster(ctx, r.master)) info.pending = true;
      ctx.restore();
    };
    // 1) base figure
    const base = canvas(w, h), bg = base.getContext('2d'); bg.imageSmoothingEnabled = false;
    if (!hidden.has('base')) drawRec(bg, rec, R.meta.atlas.rects, R.atlasBase, res.flip);
    // 2) clothing for this exact pose (never a standing drawing on another pose)
    const P = partsOf(look), layers = [], hides = [];
    info.figure = look && look.figure || null; info.hides = P.hides; info.unknownSets = P.unknown;
    const cloAnim = res.source === 'fallback:idle' ? 'idle' : anim;
    for (const part of P.parts) {
      const slot = part.slot;
      const cr = mapRec(part.lib, cloAnim, dn, f) || clothRec(part.lib, cloAnim, dn, f);
      if (!cr) { info.missingClothing.push(slot); continue; }
      if (hidden.has(slot)) continue;
      layers.push([slot, cr, part]);
      if (cr.imported ? cr.hideCanvas : cr.hide) hides.push(cr);
    }
    const order = depthOf(dn, anim, f);
    layers.sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
    if (hides.length && !hidden.has('base')) {   // body masks: the garment hides the body parts it covers
      bg.save(); bg.globalCompositeOperation = 'destination-out';
      for (const cr of hides) {
        if (cr.imported) drawRec(bg, cr, null, null, false, 'hide');
        else if (mode === 'game') { const [x, y, rw, rh] = R.cloth.atlas.rects[cr.hide.atlas]; bg.drawImage(R.atlasCloth, x, y, rw, rh, 0, 0, rw, rh); }
        else if (!drawMaster(bg, cr.hide.master)) info.pending = true;
      }
      bg.restore();
    }
    const pal = [[S.KEY.skin, S.SKIN[P.skin || 'base'] || S.SKIN.base]];
    if (mode === 'game') S.recolor(base, pal);
    if (!hidden.has('base')) { g.drawImage(base, 0, 0); info.drawn.push('base'); }
    info.order.push('base');
    for (const [slot, cr, part] of layers) {
      const lc = canvas(w, h), lg = lc.getContext('2d'); lg.imageSmoothingEnabled = false;
      if (cr.mode === 'anchor' && !cr.imported) {   // a small sprite on an attachment point
        const ap = (rec.anchors || {})[cr.anchor || 'head'] || [w / 2, h / 2], off = cr.offset || [0, 0], [x, y, rw, rh] = R.cloth.atlas.rects[cr.atlas];
        if (mode === 'game') lg.drawImage(R.atlasCloth, x, y, rw, rh, ap[0] + off[0], ap[1] + off[1], rw, rh);
      } else drawRec(lg, cr, R.cloth.atlas.rects, R.atlasCloth, false);
      if (part && part.color && part.color.hex && part.region) tint(lc, part.region, part.color.hex);
      if (mode === 'game') S.recolor(lc, pal);     // garments may show skin (bare hands at the sleeve ends)
      g.drawImage(lc, 0, 0); info.drawn.push(slot); info.order.push(slot);
    }
    // 3) effects – separate layers, never part of the body art
    const fx = (rec.effects || []).concat(IMP.fx.get(`${anim}|${dn}|${f}`) || []);
    info.effects = fx.map(e => e.type);
    if (fx.length && !hidden.has('effects')) { for (const e of fx) drawRec(g, e, R.meta.atlas.rects, R.atlasBase, res.flip && !e.imported); info.drawn.push('effects'); }
    info.order.push('effects');
    let A = rec.anchors || {}; if (res.flip) A = flipAnchors(A, rec.canvas[0]);
    if (mode === 'master') {
      if (rec.masterScale) { const k = rec.masterScale, [gx, gy] = rec.ground, [mx, my] = R.meta.masterGround, o = {}; for (const q in A) o[q] = [Math.round(mx + (A[q][0] - gx) * k), Math.round(my + (A[q][1] - gy) * k)]; A = o; }
      else A = {};
    }
    info.anchors = A; info.rec = rec; info.baked = rec.bakedItem || null; info.imported = !!rec.imported;
    info.ground = mode === 'game' ? rec.ground : R.meta.masterGround;
    info.review = R.meta.review && R.meta.review[rec.atlas];
    cv._info = info;
    if (!opts.noCache && !info.pending) cput(key, cv);
    return cv;
  }

  // ---------------- pixel analysis ----------------
  function pixelsOf(rec, rects, atlas) {
    if (rec.imported) { const c = rec.game; return c.getContext('2d').getImageData(0, 0, c.width, c.height); }
    const [x, y, w, h] = rects[rec.atlas], c = canvas(w, h), g = c.getContext('2d'); g.drawImage(atlas, x, y, w, h, 0, 0, w, h);
    return g.getImageData(0, 0, w, h);
  }
  /** facts about one game frame: bbox, semi-transparency, palette, loose pixels, head width, hash */
  function analyse(id) {
    const { width: W, height: H, data: px } = id, op = new Uint8Array(W * H);
    let semi = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, hsh = 0; const pal = new Set();
    for (let p = 0, k = 0; p < px.length; p += 4, k++) {
      const al = px[p + 3]; if (al && al < 255) semi++;
      if (!al) continue; op[k] = 1; const x = k % W, y = (k / W) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      pal.add((px[p] << 16) | (px[p + 1] << 8) | px[p + 2]); hsh = (hsh * 31 + k * 7 + px[p] + px[p + 1] * 3 + px[p + 2] * 5) | 0;
    }
    // connected parts (8-neighbour): the figure + anything loose
    const lab = new Int32Array(W * H); let nlab = 0; const sizes = [];
    for (let k = 0; k < W * H; k++) {
      if (!op[k] || lab[k]) continue; nlab++; let sz = 0; const st = [k]; lab[k] = nlab;
      while (st.length) { const q = st.pop(); sz++; const qx = q % W, qy = (q / W) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const nk = ny * W + nx; if (op[nk] && !lab[nk]) { lab[nk] = nlab; st.push(nk); } } }
      sizes.push(sz);
    }
    const bi = sizes.indexOf(Math.max(0, ...sizes)), loose = sizes.reduce((acc, s, i) => acc + (i !== bi && s < 6 ? s : 0), 0);
    let headW = 0; if (y1 >= 0) for (let y = y0; y < Math.min(H, y0 + 18); y++) { let a = -1, b = -1; for (let x = 0; x < W; x++) if (op[y * W + x]) { if (a < 0) a = x; b = x; } if (a >= 0) headW = Math.max(headW, b - a + 1); }
    return { W, H, semi, empty: x1 < 0, x0, x1, y0, y1, height: y1 - y0 + 1, colours: pal.size, parts: sizes.length, loose, headW, hsh };
  }
  // reference head width per direction (from the idle drawings) – used for the proportion check
  function headRef(dn) {
    const D = R.meta.animations.idle.directions; const own = (D[dn] && D[dn].source === 'own') ? D[dn] : D[{ sw: 'se', w: 'e', nw: 'ne' }[dn] || 'e'];
    return analyse(pixelsOf(own.frames[0], R.meta.atlas.rects, R.atlasBase)).headW;
  }
  const ISSUES = new Map();
  /** problems of one own frame → [{level:'error'|'warn', text}] (cached) */
  function frameIssues(anim, dn, i, rec) {
    const k = `${anim}|${dn}|${i}|${rec.atlas}`; if (ISSUES.has(k)) return ISSUES.get(k);
    const A = animInfo(anim), out = [], E = t => out.push({ level: 'error', text: t }), Wn = t => out.push({ level: 'warn', text: t });
    const [cw, ch] = A.canvas, fileRe = /^base\/game\/([a-z_]+)\/(n|ne|e|se|s|sw|w|nw)\/\1_\2_(\d\d)\.png$/;
    if (!rec.imported && !fileRe.test(rec.file)) E(`file name "${rec.file}" does not follow <anim>_<dir>_<nn>.png`);
    const a = analyse(pixelsOf(rec, R.meta.atlas.rects, R.atlasBase));
    if (a.W !== cw || a.H !== ch) E(`size ${a.W}×${a.H} ≠ canvas ${cw}×${ch}`);
    if (a.semi) E(`${a.semi} semi-transparent pixels (anti-aliasing)`);
    if (a.empty) { E('empty frame'); ISSUES.set(k, out); return out; }
    if (a.x0 === 0 || a.y0 === 0 || a.x1 === a.W - 1 || a.y1 === a.H - 1) E('pixels touch the canvas edge');
    if (a.loose) E(`${a.loose} loose pixels not joined to the figure`);
    if (a.colours > 40) Wn(`${a.colours} colours (palette drift)`);
    if (STANDING.has(anim) && a.y1 !== A.ground[1] - 1) E(`feet at y ${a.y1}, ground line is y ${A.ground[1] - 1}`);
    if (anim === 'idle' && a.height !== R.meta.standHeight) E(`bare figure standing height ${a.height} px ≠ ${R.meta.standHeight}`);
    if (UPRIGHT.has(anim)) { const ref = headRef(dn); if (Math.abs(a.headW - ref) > 3) E(`head ${a.headW} px wide, the idle drawing in this direction has ${ref} px – proportions differ`); }
    for (const q in rec.anchors || {}) { const p = rec.anchors[q]; if (!Number.isInteger(p[0]) || !Number.isInteger(p[1]) || p[0] < 0 || p[1] < 0 || p[0] >= cw || p[1] >= ch) E(`anchor ${q} ${p} outside the canvas`); }
    ['root', 'ground', 'head', 'hat', 'neck'].forEach(q => { if (!(rec.anchors || {})[q]) Wn(`anchor "${q}" missing`); });
    if (rec.bakedItem) E(`the ${rec.bakedItem} is drawn into the body art – must be a separate layer (needs a redraw of the hands)`);
    const rv = R.meta.review && R.meta.review[rec.atlas]; if (rv) Wn('visual review: ' + rv);
    out.hsh = a.hsh; out.a = a;
    ISSUES.set(k, out); return out;
  }
  /** colour status of one cell of the missing-sprite table. target: 'base' or a clothing item id */
  function frameStatus(target, anim, d, i) {
    if (!R.ready) return { state: 'missing' };
    const dn = DIRN[d], A = animInfo(anim);
    if (target === 'base') {
      if (!A) return { state: 'missing', why: 'animation not drawn' };
      const r = resolve(anim, d);
      if (r.source === 'fallback:idle' || r.source.startsWith('copy:')) return { state: 'missing', why: r.source === 'fallback:idle' ? 'not drawn – shows the standing frame' : 'not drawn – uses ' + r.source.slice(5).toUpperCase() };
      const rec = r.frames[i];
      if (!rec) return { state: 'missing', why: 'frame not drawn' };
      if (r.flip) return { state: 'mirror', why: 'mirrored from ' + r.source.slice(7).toUpperCase() };
      const iss = frameIssues(anim, dn, i, rec);
      return iss.length ? { state: 'fix', why: iss.map(x => x.text).join('; ') } : { state: 'ok', why: rec.imported ? 'imported' : '' };
    }
    const ir = IMP.cloth.get(`${target}|${anim}|${dn}|${i}`); if (ir) return { state: 'ok', why: 'imported' };
    const it = R.cloth.items[target]; const vr = it && it.anims[anim] && it.anims[anim][dn];
    if (vr && vr[i]) return { state: 'ok', why: '' };
    return { state: 'missing', why: 'garment not drawn for this pose' };
  }

  // ---------------- automatic quality check ----------------
  function qa() {
    const out = { errors: [], warnings: [], notes: [], stats: { animations: 0, ownFrames: 0, imported: IMP.rows.size, directionsOwn: 0, directionsTotal: 0 } };
    if (!R.ready) { out.errors.push('assets not loaded'); return out; }
    const E = m => out.errors.push(m), Wn = m => out.warnings.push(m), N = m => out.notes.push(m);
    for (const a in REQUIRED) if (!animInfo(a)) E(`missing animation: ${a} (needs ≥ ${REQUIRED[a]} frames × 8 directions)`);
    for (const a of anims()) {
      const A = animInfo(a); out.stats.animations++;
      const nf = framesOf(a);
      if (!A.frameMs || A.frameMs < 16) E(`${a}: bad frame duration ${A.frameMs}`);
      if (A.releaseFrame != null && A.releaseFrame >= nf) E(`${a}: release frame ${A.releaseFrame} ≥ frames ${nf}`);
      for (const ev of A.events || []) if (ev.frame >= nf) E(`${a}: event "${ev.event}" at frame ${ev.frame} out of range`);
      if (REQUIRED[a] && nf < REQUIRED[a]) Wn(`${a}: ${nf} frames drawn, the spec needs ≥ ${REQUIRED[a]}`);
      for (let d = 0; d < 8; d++) {
        const dn = DIRN[d], r = resolve(a, d); out.stats.directionsTotal++;
        if (r.source === 'missing' || !r.frames.length) { E(`${a} ${dn}: no frames`); continue; }
        if (r.source === 'fallback:idle') { Wn(`${a} ${dn}: not drawn – shows the standing frame`); continue; }
        if (r.source.startsWith('copy:')) { Wn(`${a} ${dn}: no own drawing – uses ${r.source.slice(5).toUpperCase()}`); continue; }
        if (r.flip) { N(`${a} ${dn}: mirrored from ${r.source.slice(7).toUpperCase()}`); continue; }
        out.stats.directionsOwn++;
        const seen = new Map();
        r.frames.forEach((rec, i) => {
          if (!rec) { E(`${a} ${dn} #${i}: frame missing`); return; }
          out.stats.ownFrames++;
          const iss = frameIssues(a, dn, i, rec);
          for (const x of iss) (x.level === 'error' ? E : Wn)(`${a} ${dn} #${i}: ${x.text}`);
          if (iss.hsh != null) { if (seen.has(iss.hsh)) Wn(`${a} ${dn} #${i}: identical to frame #${seen.get(iss.hsh)}`); else seen.set(iss.hsh, i); }
        });
      }
    }
    const its = items();
    for (const id in its) {
      for (const a of anims()) {
        let have = 0; for (let d = 0; d < 8; d++) if (clothRec(id, a, DIRN[d], 0)) have++;
        if (have < 8) (a === 'idle' ? E : Wn)(`clothing ${id}: ${a} – ${have}/8 directions drawn`);
      }
    }
    return out;
  }
  /** heights at game size: the bare base figure (spec: 81 px) and the dressed figure (hats add height) */
  function heights(look, anim = 'idle', d = 4, f = 0) {
    const bare = render({ skin: (look && look.skin) || 'base', items: {} }, { anim, dir: d, frame: f, mode: 'game', hidden: new Set(['effects']) });
    const dressed = render(look, { anim, dir: d, frame: f, mode: 'game', hidden: new Set(['effects']) });
    return { bare: S.measure(bare).height, dressed: S.measure(dressed).height };
  }

  window.SAV = { load, render, resolve, anims, animInfo, framesOf, msOf, qa, heights, frameStatus, frameIssues, analyse, items, clothRec, IMP, FIG, mapRec, tint, partsOf, depthOf, changed,
    REQUIRED, SLOTS, DIRN, LYING, R, cache: { stats: STATS, clear() { CACHE.clear(); STATS.hits = 0; STATS.misses = 0; }, get size() { return CACHE.size; } } };
})();
