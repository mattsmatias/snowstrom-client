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
    X.p = Promise.all(['BodyParts', 'PartLibrary', 'GarmentParts', 'Poses', 'PartPlan', 'GarmentTemplates'].map(get).concat([atl])).then(([b, l, g, p, plan, tpl, at]) => {
      X.atlas = at; X.templates = tpl || { templates: {}, patterns: {}, logos: {} }; X.body = b; X.plan = plan; X.lib = l; X.garments = g; X.poses = p;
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
    // front / back views: arms and hands are symmetrical – the other side, mirrored around its own joint
    const sym = (X.plan && X.plan.symmetricViews) || { s: ['arm', 'hand'], n: ['arm', 'hand'] };
    const kind = { armL: 'arm', armR: 'arm', handL: 'hand', handR: 'hand' }[p];
    if (kind && (sym[v] || []).includes(kind)) { const src = `${swapLR(p)}.${v}.${an.join('.')}`; const sv = X.lib.variants[src]; if (sv && !sv.empty) return Object.assign({}, sv, { mirrorFrom: src, view: v, part: p, symmetric: true }); }
    return null;
  }
  /** a garment piece / body mask for a variant (mirrored with it) */
  function piece(GL, kind, id) {
    const T = GL && GL[kind]; if (!T) return null;
    if (T[id]) return T[id];
    const v = variant(id); if (v && v.mirrorFrom && T[v.mirrorFrom]) return Object.assign({}, T[v.mirrorFrom], { flip: true });
    // a piece that fits several poses of the part (GarmentParts → share): take the group's piece
    const [p, vw, ...an] = id.split('.'), pk = { armL: 'arm', armR: 'arm', handL: 'hand', handR: 'hand', legL: 'leg', legR: 'leg', footL: 'foot', footR: 'foot' }[p] || p;
    const grp = ((GL.share || {})[pk] || []).find(g => g.includes(an.join('.')));
    if (grp) for (const a of grp) { const sid = `${p}.${vw}.${a}`; if (sid !== id && T[sid]) return Object.assign({}, T[sid], { sharedFrom: sid }); }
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
    // 1) base parts – back-fills first (pixels an approved part lacks because another part hid them; behind everything)
    const base = canvas(w, h), bg = base.getContext('2d');
    const backfill = (ctx, it, e, bf) => { const im = pic(bf, it.flip); if (!ok(im)) { info.pending = true; return; } ctx.drawImage(im, it.pos[0], it.pos[1]); info.backfills = (info.backfills || 0) + 1; };
    if (!hidden.has('base')) for (const it of L) { const bf = !it.missing && !it.empty && it.v && it.v.backfill && it.v.backfill[mode]; if (bf && !(only && !only.has(it.part))) backfill(bg, it, it.e, bf); }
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
      const lc = canvas(w, h), lg = lc.getContext('2d'); let any = false, anyRegion = false, decals = null;
      const rc = canvas(w, h), rg = rc.getContext('2d');
      for (const it of L) {        // garment back-fills behind the pieces of this layer
        if (it.missing || (only && !only.has(it.part))) continue;
        const pc = piece(GL, 'pieces', it.id), bf = pc && pc.backfill && pc.backfill[mode]; if (!bf) continue;
        const fl = it.flip || pc.flip, p0 = pc[mode].pivot, px = fl ? pc[mode].size[0] - 1 - p0[0] : p0[0];
        const im = pic(bf, fl); if (!ok(im)) { info.pending = true; continue; }
        lg.drawImage(im, it.joint[0] - px, it.joint[1] - p0[1]); any = true;
        if (bf.regions) { const rim = pic({ file: bf.regions }, fl); if (ok(rim)) { rg.drawImage(rim, it.joint[0] - px, it.joint[1] - p0[1]); anyRegion = true; } else info.pending = true; }
      }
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
        if (mode === 'game' && (part.pattern || part.logo)) {      // template layers: pattern tile and logo, in the piece's own pixel grid
          const dc = decal(pc, (it.v && it.v.mirrorFrom) || it.id, part.pattern, part.logo, it.flip || pc.flip, part.lib); if (dc) { decals = decals || canvas(w, h); decals.getContext('2d').drawImage(dc, it.joint[0] - px, it.joint[1] - p0[1]); }
        }
        const rgn = pc.regions && pc.regions[mode];
        if (rgn) { const rim = pic(rgn, it.flip || pc.flip); if (ok(rim)) { rg.drawImage(rim, it.joint[0] - px, it.joint[1] - p0[1]); anyRegion = true; } else info.pending = true; }
      }
      if (any) {
        const cols = part.colors || [part.color];
        if (part.regions && anyRegion) { if (cols.some(c => c && c.hex) || decals) tintRegions(lc, rc, cols, part.regions, GL.regionRefs || {}, decals); info.regions = true; if (decals) info.templateLayers = (info.templateLayers || []).concat(slot); }
        else if (part.color && part.color.hex && part.region) V().tint(lc, part.region, part.color.hex);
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

  /** template decal for one piece: pattern tile (alpha 255) repeated in the piece's own grid, logo (alpha 254) at its badge anchor */
  const DECAL = new Map();
  function decal(pc, id, patId, logoId, flip, lib) {
    const T = X.templates || {}, pat = patId && (T.patterns || {})[patId], logo = logoId && (T.logos || {})[logoId];
    const key = [lib, id, patId, logoId, flip].join('|');
    if (DECAL.has(key)) return DECAL.get(key);
    const e = pc.game; if (!e) return null; const c = canvas(e.size[0], e.size[1]), g = c.getContext('2d'), im = g.createImageData(c.width, c.height), d = im.data;
    if (pat) for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (pat.tile[y % pat.h][x % pat.w] === 'x') { const i = (y * c.width + (flip ? c.width - 1 - x : x)) * 4; d[i + 3] = 255; }
    const tpl = Object.values(T.templates || {}).find(t => t.lib === lib), an = tpl && tpl.logoLayer && tpl.logoLayer.anchors && tpl.logoLayer.anchors[id];
    if (logo && an) {
      const ox = an[0] + Math.floor((an[2] - logo.w) / 2), oy = an[1] + Math.floor((an[3] - logo.h) / 2);
      for (let y = 0; y < logo.h; y++) for (let x = 0; x < logo.w; x++) { const ch = logo.pixels[y][x], col = logo.colors[ch]; if (!col) continue; const xx = ox + x, yy = oy + y; if (xx < 0 || yy < 0 || xx >= c.width || yy >= c.height) continue; const i = (yy * c.width + (flip ? c.width - 1 - xx : xx)) * 4; d[i] = parseInt(col.slice(1, 3), 16); d[i + 1] = parseInt(col.slice(3, 5), 16); d[i + 2] = parseInt(col.slice(5, 7), 16); d[i + 3] = 254; }
    }
    g.putImageData(im, 0, 0); DECAL.set(key, c); return c;
  }
  /** colour regions: mask R = primary, G = secondary, B = protected (never tinted). Each region keeps its shading relative
   *  to the region's reference brightness, like the single-region tint. */
  function tintRegions(lc, rc, cols, regions, refs, decals) {
    const g = lc.getContext('2d'), id = g.getImageData(0, 0, lc.width, lc.height), d = id.data, m = rc.getContext('2d').getImageData(0, 0, rc.width, rc.height).data;
    const dd = decals ? decals.getContext('2d').getImageData(0, 0, lc.width, lc.height).data : null;
    const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const R = regions.map((r, i) => ({ col: cols[i] && cols[i].hex ? hx(cols[i].hex) : null, ref: r.ref || refs[r.id] || 128 }));
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3] || !m[i + 3]) continue;
      if (dd && dd[i + 3] === 254 && m[i + 2] > 127 && m[i] < 128 && m[i + 1] < 128 && !(d[i] === 27 && d[i + 1] === 34 && d[i + 2] === 53)) { d[i] = dd[i]; d[i + 1] = dd[i + 1]; d[i + 2] = dd[i + 2]; continue; }   // logo: absolute colour, inside the protected badge
      const ri = m[i] > 127 ? 0 : m[i + 1] > 127 ? 1 : -1; if (ri < 0) continue;
      const patt = dd && dd[i + 3] === 255 && ri === 0;            // pattern: primary fabric drawn in the secondary colour, keeping the fabric's shading
      const R0 = R[ri]; if (!R0 || (!R0.col && !patt)) continue;
      const l = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2], k = l / R0.ref, c = patt ? ((R[1] && R[1].col) || [236, 238, 242]) : R0.col;
      d[i] = Math.min(255, Math.round(c[0] * k)); d[i + 1] = Math.min(255, Math.round(c[1] * k)); d[i + 2] = Math.min(255, Math.round(c[2] * k));
    }
    g.putImageData(id, 0, 0);
  }


  // ---------------------------------------------------------------- composition: action + overlay action + expression + head turn + hand item
  const DIR8 = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
  const MOVING = new Set(['walk', 'run']);
  function comp(a) { const A = (V().FIG.actions || {}).actions || {}; return (A[a] && A[a].composition) || null; }
  /** may `b` run on top of `a`? → { ok, why } */
  function combinable(a, b) {
    if (!b || b === 'none') return { ok: true };
    const ca = comp(a), cb = comp(b);
    if (!ca || !cb) return { ok: false, why: 'unknown action' };
    if (cb.layer !== 'overlay') return { ok: false, why: `${b} is a whole-body action, not an overlay` };
    if (!ca.compatible.includes(b) || !cb.compatible.includes(a)) return { ok: false, why: `${a} + ${b} is not allowed (${a} blocks: ${(ca.blocks || []).join(', ') || '–'})` };
    return { ok: true };
  }
  /** the body-part anatomy of one frame, with the overlay's parts on top and the expression's face */
  function frameParts(o) {
    const plan = X.plan, info = { blocked: null, sources: {}, faceLocked: [] };
    const A = plan.actions[o.action] || plan.actions.idle, n = A.length, f = ((o.frame | 0) % n + n) % n;
    const parts = Object.assign({}, A[f]); let item = parts.item || null; delete parts.item; delete parts.joints;
    for (const p in parts) info.sources[p] = o.action;
    const c = combinable(o.action, o.secondary);
    if (o.secondary && o.secondary !== 'none') {
      if (!c.ok) info.blocked = c.why;
      else {
        const cs = comp(o.secondary), S = plan.actions[o.secondary];
        let controls = cs.controls, frames = S.map((_, i) => i);
        if (MOVING.has(o.action) && cs.whileMoving) { controls = cs.whileMoving.controls; frames = cs.whileMoving.frames; }
        const sf = S[frames[((o.frame | 0) % frames.length + frames.length) % frames.length]];
        for (const p of controls) if (sf[p]) { parts[p] = sf[p]; info.sources[p] = o.secondary; }
        if (sf.item) item = sf.item;
        if (cs.faceLock) for (const p of cs.faceLock) if (controls.includes(p)) info.faceLocked.push(p);
      }
    }
    if (o.expression && o.expression !== 'auto') {
      const ex = plan.expressions[o.expression];
      if (ex) for (const p of ['eyes', 'brows', 'mouth']) if (!info.faceLocked.includes(p)) { parts[p] = ex[p]; info.sources[p] = 'expression:' + o.expression; }
    }
    info.frame = f; info.frames = n;
    return { parts, item, info, joints: A[f].joints || null };
  }
  /** the release frame of an item in an action: after it the item has left the hand */
  function released(action, frame, item) {
    const H = (V().FIG.animations || {}).handItems || {}, r = H[item] && H[item].release && H[item].release[action];
    return r != null && frame >= r;
  }
  /**
   * o = { figure | look, dir 0–7, headDir, action, secondary, frame, expression ('auto' = the action's own face), item ('auto' | 'none' | name), mode }
   * → canvas with _info: the pose used, missing variants / garment pieces, blocked combination, head turn, item state
   */
  const CC = new Map(); CC.stats = { hits: 0, misses: 0 };
  function compose(o) {
    const key = JSON.stringify([o, X.rev || 0]);
    if (!o.noCache && CC.has(key)) { CC.stats.hits++; const c = CC.get(key); CC.delete(key); CC.set(key, c); return c; }
    const out = composeNow(o);
    if (!out._info.pending && !o.noCache) { CC.stats.misses++; CC.set(key, out); if (CC.size > 300) CC.delete(CC.keys().next().value); }
    return out;
  }
  function composeNow(o) {
    const dir = ((o.dir ?? 4) % 8 + 8) % 8, view = DIR8[dir], action = o.action || 'idle', mode = o.mode === 'master' ? 'master' : 'game';
    const look = o.look || (o.figure ? { figure: o.figure } : { skin: 'base', items: {} });
    const fp = frameParts({ action, secondary: o.secondary, frame: o.frame, expression: o.expression });
    // head turn: ±1 direction, only where the action allows it
    const cA = comp(action) || {}, cS = (o.secondary && o.secondary !== 'none' && !fp.info.blocked) ? comp(o.secondary) : null;
    let hdir = o.headDir == null ? dir : ((o.headDir % 8) + 8) % 8, headNote = null;
    const dd = Math.min((hdir - dir + 8) % 8, (dir - hdir + 8) % 8);
    if (dd > 1) { headNote = 'the head turns at most ±1 direction'; hdir = dir; }
    else if (dd === 1 && (!cA.headTurn || (cS && !cS.headTurn))) { headNote = `${action} keeps the head straight`; hdir = dir; }
    const hview = DIR8[hdir];
    const base = X.poses.poses[hview !== view ? `idle_${view}_look_${hview}` : `idle_${view}`] || X.poses.poses['idle_' + view];
    const P = { view, canvas: base.canvas, ground: base.ground, joints: Object.assign({}, base.joints), parts: {} };
    // joints the idle drawing does not show (far limbs): the near side's joint
    for (const [a, b] of [['hipL', 'hipR'], ['ankleL', 'ankleR'], ['wristL', 'wristR'], ['shoulderL', 'shoulderR']]) { if (!P.joints[a] && P.joints[b]) P.joints[a] = P.joints[b].slice(); if (!P.joints[b] && P.joints[a]) P.joints[b] = P.joints[a].slice(); }
    // per-frame joint overrides of the action (game px), mirrored for SW/W/NW
    const jo = (fp.joints || {})[view] || (MIRV[view] && ((fp.joints || {})[MIRV[view]]) ? Object.fromEntries(Object.entries(fp.joints[MIRV[view]]).map(([k, v]) => [swapLR(k), [63 - v[0], v[1]]])) : null);
    if (jo) for (const k in jo) P.joints[k] = jo[k].slice();
    const faceViews = new Set(['n', 'ne', 'nw']);
    for (const p of PARTS_ALL) {
      const an = fp.parts[p]; if (!an) continue;
      const pv = (p === 'head' || p === 'eyes' || p === 'brows' || p === 'mouth') ? hview : view;
      if ((p === 'eyes' || p === 'brows' || p === 'mouth') && faceViews.has(pv)) continue;
      let id = `${p}.${pv}.${an}`;
      // the closed mouth of a side view is drawn into the head: no part
      if (p === 'mouth' && an === 'closed' && !variant(id)) { const hv = variant(`head.${pv}.front`); if (hv && hv.face === 'separate') continue; }
      P.parts[p] = id;
    }
    // child joints carried by a drawn limb (arm → wrist, leg → ankle), in its own frame; mirrored with it
    for (const p of PARTS_ALL) {
      const vv = P.parts[p] && variant(P.parts[p]); if (!vv || !vv.joints || !vv.game) continue;
      const J = P.joints[X.body.parts[p].pivot]; if (!J) continue;
      const fl = !!vv.mirrorFrom, e = vv.game, pvx = fl ? e.size[0] - 1 - e.pivot[0] : e.pivot[0];
      for (const [k, q] of Object.entries(vv.joints)) { const lx = fl ? e.size[0] - 1 - q[0] : q[0]; P.joints[fl && vv.part !== p ? swapLR(k) : (fl ? swapLR(k) : k)] = [J[0] + lx - pvx, J[1] + q[1] - e.pivot[1]]; }
    }
    const c = render(P, look, { mode });
    const info = c._info; info.compose = { view, headView: hview, headNote, blocked: fp.info.blocked, sources: fp.info.sources, frame: fp.info.frame, frames: fp.info.frames, parts: fp.parts };
    // hand item
    const itemName = o.item && o.item !== 'auto' ? (o.item === 'none' ? null : o.item) : fp.item;
    info.item = null;
    if (itemName && !released(cS ? o.secondary : action, fp.info.frame, itemName)) {
      const res = drawItem(c, itemName, P, info, mode);
      info.item = res;
    } else if (itemName) info.item = { name: itemName, state: 'released' };
    return c;
  }
  const MIRV = { sw: 'se', w: 'e', nw: 'ne' };
  const PARTS_ALL = ['head', 'eyes', 'brows', 'mouth', 'torso', 'pelvis', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR', 'footL', 'footR'];
  /** hand item on the hand: centre of the holding hand (or between both hands); behind the body when that hand is on the far side */
  function drawItem(c, name, P, info, mode) {
    const H = ((V().FIG.animations || {}).handItems || {})[name];
    if (!H) return { name, state: 'unknown' };
    if ((H.hidden || []).includes(P.view)) return { name, state: 'hidden', why: 'behind the body in this view' };
    const L = info.layout || [], centre = part => {
      const it = L.find(q => q.part === part && !q.missing && !q.empty);
      if (it && it.e) return [it.pos[0] + it.e.size[0] / 2, it.pos[1] + it.e.size[1] / 2];
      const j = P.joints[part === 'handL' ? 'wristL' : 'wristR']; return j ? [j[0], j[1] + 3] : null;
    };
    const anchorOf = part => { const it = L.find(q => q.part === part && !q.missing && !q.empty); const an = it && it.v && it.v.anchors && it.v.anchors[name]; if (!an) return null; const x = it.flip ? it.e.size[0] - 1 - an[0] : an[0]; return [it.pos[0] + x, it.pos[1] + an[1]]; };
    const pts = H.hands.map(h => anchorOf(h) || centre(h)).filter(Boolean); if (!pts.length) return { name, state: 'no hand' };
    const at = [Math.round(pts.reduce((a, p) => a + p[0], 0) / pts.length), Math.round(pts.reduce((a, p) => a + p[1], 0) / pts.length)];
    const depth = X.body.depth[P.view] || [], hand = H.hands[H.hands.length - 1];
    const back = depth.indexOf(hand) >= 0 && depth.indexOf(hand) < depth.indexOf('torso');
    if (!H.sprite) return { name, state: 'missing art', at, z: back ? 'back' : 'front' };
    const src = mode === 'game' ? H.sprite.game : H.sprite.master; if (!src) return { name, state: 'missing art', at };
    const im = (X.atlas && X.atlas.frames[src]) ? img({ file: src }) : itemPic(src, mode);
    if (!im || (im.complete === false) || (im.naturalWidth === 0 && im !== 'none')) { info.pending = true; return { name, state: 'loading' }; }
    if (im === 'none') return { name, state: mode === 'game' ? 'missing art' : 'no original-size sprite', at };
    const scale = mode === 'game' ? 1 : poseScale(P);
    const ax = mode === 'game' ? at : [Math.round(MG[0] + (at[0] - G0[0]) * scale), Math.round(MG[1] + (at[1] - G0[1]) * scale)];
    const x = Math.round(ax[0] - im.width / 2), y = Math.round(ax[1] - im.height / 2);
    const g = c.getContext('2d');
    if (back) { const t = canvas(c.width, c.height), tg = t.getContext('2d'); tg.drawImage(im, x, y); tg.drawImage(c, 0, 0); g.clearRect(0, 0, c.width, c.height); g.drawImage(t, 0, 0); }
    else g.drawImage(im, x, y);
    return { name, state: 'drawn', at, z: back ? 'back' : 'front' };
  }
  /** an item sprite from the runtime's atlases (game: base atlas rect; original: master sheet), cut 1:1 */
  function itemPic(path, mode) {
    const key = 'item:' + path; let c = X.img.get(key); if (c) return c;
    const R = V().R;
    if (mode === 'game') {
      const k = path.split('/').pop().replace('.png', ''), rc = R.meta.atlas.rects[k];
      if (!rc) return 'none'; if (!R.atlasBase) return null;
      c = canvas(rc[2], rc[3]); c.getContext('2d').drawImage(R.atlasBase, rc[0], rc[1], rc[2], rc[3], 0, 0, rc[2], rc[3]);
    } else {
      const fr = R.mat && R.mat.frames[path]; if (!fr) return 'none';
      const sh = rawImg('avatar/' + R.mat.sheets[fr[0]] + (window.SAV_V ? '?v=' + window.SAV_V : '')); if (!ok(sh)) return null;
      c = canvas(fr[3], fr[4]); c.getContext('2d').drawImage(sh, fr[1], fr[2], fr[3], fr[4], 0, 0, fr[3], fr[4]);
    }
    X.img.set(key, c); return c;
  }
  /** PNG of a canvas: whole-pixel scale (nearest neighbour), transparent or on a colour */
  function toPng(c, scale = 1, bg = null) {
    const o = canvas(c.width * scale, c.height * scale), g = o.getContext('2d'); g.imageSmoothingEnabled = false;
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, o.width, o.height); }
    g.drawImage(c, 0, 0, o.width, o.height);
    return o;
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

    // ---------------- V2 ----------------
    const fig0 = 'hd-100-1.hr-101-1.hat-200-1.ch-300-1.lg-400-1.sh-500-1.gl-600-1';
    // 10) S/N symmetry: arms and hands of the far side = the drawn side flipped around the joint
    for (const v of ['s', 'n']) for (const [l, r] of [['armL', 'armR'], ['handL', 'handR']]) {
      const a = variant(`${l}.${v}.hang`) || variant(`${l}.${v}.relaxed`), b = variant(`${r}.${v}.hang`) || variant(`${r}.${v}.relaxed`);
      const pa = a && a.game && pic(a.game, !!a.mirrorFrom), pb = b && b.game && pic(b.game, !!b.mirrorFrom); await new Promise(r => setTimeout(r, 300));
      let same = '?';
      if (pa && pb && pa.width && pb.width) { const f = flipped(pa), w = Math.min(f.width, pb.width), h = Math.min(f.height, pb.height), da = f.getContext('2d').getImageData(0, 0, w, h).data, db = pb.getContext('2d').getImageData(0, 0, w, h).data; let n = 0, m = 0; for (let i = 3; i < da.length; i += 4) if (da[i] || db[i]) { m++; if (da[i] && db[i]) n++; } same = m ? Math.round(n / m * 100) : 0; }
      add('symmetry', `${v} ${l}↔${r} ${T_('muoto', 'shape')}`, same !== '?' && same >= 90, same + ' %' + (a && a.symmetric ? ` (${l} ${T_('peilattu', 'mirrored')})` : '') + (b && b.symmetric ? ` (${r} ${T_('peilattu', 'mirrored')})` : ''));
    }
    const symV = Object.values(X.plan.variants).filter(q => q.status === 'mirror' && /\.(s|n)\./.test(q.id)), symHave = symV.filter(q => X.lib.variants[q.mirrorOf]), symOk = symHave.filter(q => { const r = variant(q.id); return r && r.symmetric; }).length;
    add('symmetry', T_('S/N-peilivariantit ratkeavat (lähde piirretty)', 'S/N mirror variants resolve (source drawn)'), symOk === symHave.length, `${symOk}/${symHave.length}`);
    add('symmetry', T_('S/N-peilit odottavat lähdepiirrosta', 'S/N mirrors waiting for their source drawing'), symV.length - symHave.length ? 'warn' : true, symV.length - symHave.length);
    // 11) garment share (mittens)
    const sh = ((X.garments.libs.mittens_black || {}).share || {}).hand || [];
    add('share', T_('lapasryhmät', 'mitten groups'), sh.length > 0, sh.map(g => g.join('+')).join(' | '));
    const shRows = Object.values(X.plan.variants).flatMap(q => (q.garments || []).filter(g => g.status === 'shared'));
    add('share', T_('jaetut lapaspalat viittaavat olemassa olevaan', 'shared mitten pieces point to an existing one'), shRows.every(g => g.fitsFrom && X.plan.variants[g.fitsFrom]), shRows.length);
    // 12) combination rules
    for (const [a, b, want] of [['walk', 'wave', true], ['walk', 'snow_hold', true], ['walk', 'cocoa_drink', true], ['idle', 'wave', true], ['sit', 'cocoa_drink', true], ['run', 'snow_hold', true], ['run', 'cocoa_drink', false], ['fall', 'wave', false], ['knocked_out', 'snow_hold', false], ['sit', 'wave', true], ['walk', 'run', false]]) {
      const r = combinable(a, b); add('combine', `${a} + ${b}`, r.ok === want, r.ok ? T_('sallittu', 'allowed') : r.why);
    }
    const wv = frameParts({ action: 'walk', secondary: 'wave', frame: 2 }), wsrc = wv.info.sources;
    add('combine', T_('walk+wave: jalat kävelystä, oikea käsi vilkutuksesta', 'walk+wave: legs from walk, right arm from wave'), wsrc.legL === 'walk' && wsrc.armR === 'wave', `legL ${wsrc.legL}, armR ${wsrc.armR}`);
    const hb = composeNow({ dir: 4, headDir: 5, action: 'fall' })._info.compose;
    add('combine', T_('kaatuminen estää pään käännön', 'fall blocks the head turn'), hb && hb.headView === 's', hb ? hb.headNote : '');
    // 13) expressions
    const ne = await settle(() => composeNow({ dir: 4, action: 'idle', expression: 'neutral' })), nb = await settle(() => composeNow({ dir: 4, action: 'idle' }));
    add('expression', T_('neutral = idle (0 eroa)', 'neutral = idle (0 diff)'), diffCount(ne, nb) === 0, diffCount(ne, nb));
    for (const ex of Object.keys(X.plan.expressions)) {
      if (ex === 'neutral') continue;
      const c = await settle(() => composeNow({ dir: 4, action: 'idle', expression: ex })), mv = c._info.missingVariants || [];
      const ok = mv.every(id => /(^|: )(eyes|brows|mouth)\./.test(id));
      add('expression', ex, mv.length ? (ok ? 'warn' : false) : true, mv.length ? `${T_('odottaa piirroksia', 'waits for drawings')}: ${mv.join(', ')}` : T_('valmis', 'ready'));
    }
    const hs = (c) => { const L = c._info.layout || [], h = L.find(q => q.part === 'head' && q.e); return h ? h.e.size.join('×') : '?'; };
    const hsN = hs(nb), hsX = hs(await settle(() => composeNow({ dir: 4, action: 'idle', expression: 'happy' })));
    add('expression', T_('ilme ei muuta pään kokoa', 'expression keeps the head size'), hsN === hsX, `${hsN} / ${hsX}`);
    // 14) hand items
    const sb = await settle(() => composeNow({ dir: 3, action: 'idle', item: 'snowball' }));
    add('item', T_('lumipallo kädessä (SE)', 'snowball in the hand (SE)'), sb._info.item && sb._info.item.state === 'drawn', JSON.stringify(sb._info.item));
    const sbm = await settle(() => composeNow({ dir: 3, action: 'idle', item: 'snowball', mode: 'master' }));
    add('item', T_('lumipallo alkuperäisessä koossa', 'snowball at original size'), sbm._info.item && sbm._info.item.state === 'drawn', sbm._info.item ? sbm._info.item.state : '');
    const sn = await settle(() => composeNow({ dir: 0, action: 'idle', item: 'snowball' }));
    add('item', T_('N: lumipallo vartalon takana', 'N: snowball behind the body'), sn._info.item && (sn._info.item.z === 'back' || sn._info.item.state === 'hidden'), JSON.stringify(sn._info.item));
    const rel = composeNow({ dir: 4, action: 'snow_throw', frame: 5 })._info.item;
    add('item', T_('heitto: pallo lähtee irtoamisruudun jälkeen', 'throw: the ball leaves after the release frame'), !rel || rel.state === 'released', JSON.stringify(rel));
    const cc = composeNow({ dir: 0, action: 'idle', item: 'cocoa' })._info.item, cs = composeNow({ dir: 4, action: 'idle', item: 'cocoa' })._info.item, bb = composeNow({ dir: 4, action: 'idle', item: 'basketball' })._info.item;
    add('item', T_('kaakao: N piilossa, S odottaa piirrosta', 'cocoa: N hidden, S waits for a drawing'), cc.state === 'hidden' && cs.state === 'missing art', `${cc.state} / ${cs.state}`);
    add('item', T_('koripallo: kahden käden keskipiste, odottaa piirrosta', 'basketball: midpoint of both hands, waits for a drawing'), bb.state === 'missing art' && !!bb.at, JSON.stringify(bb));
    const noBake = Object.values(X.lib.parts || {}).every(q => !/snowball|cocoa|basketball/i.test(JSON.stringify(q)));
    add('item', T_('tavaroita ei leivottu vartalo-osiin', 'items not baked into body parts'), noBake, '');
    // 15) colour regions
    const r1 = await settle(() => composeNow({ dir: 4, figure: fig0 })), r0 = await settle(() => composeNow({ dir: 4, look: { items: OUTFIT, skin: 'base' } }));
    const rA = await settle(() => composeNow({ dir: 4, figure: fig0.replace('ch-300-1', 'ch-300-4') })), rB = await settle(() => composeNow({ dir: 4, figure: fig0.replace('ch-300-1', 'ch-300-1-2') }));
    const dA = diffCount(r1, rA), dB = diffCount(r1, rB);
    add('regions', T_('oletusvärit = hyväksytty piirros', 'default colours = approved drawing'), diffCount(r1, r0) === 0, diffCount(r1, r0));
    add('regions', T_('pääväri muuttaa vain kangasta', 'primary changes the fabric only'), dA > 0, dA);
    add('regions', T_('toissijainen muuttaa vain kaulusta/yksityiskohtia', 'secondary changes collar/details only'), dB > 0 && dB < dA, dB);
    const rP = (() => { const a = pix(rA), b = pix(rB), x = pix(r1); let both = 0; for (let i = 0; i < a.length; i += 4) if (x[i + 3] && (a[i] !== x[i] || a[i + 1] !== x[i + 1] || a[i + 2] !== x[i + 2]) && (b[i] !== x[i] || b[i + 1] !== x[i + 1] || b[i + 2] !== x[i + 2])) both++; return both; })();
    add('regions', T_('alueet eivät mene päällekkäin', 'regions do not overlap'), rP === 0, rP);
    const outl = (() => { const a = pix(rA), b = pix(rB), x = pix(r1); let n = 0; for (let i = 0; i < x.length; i += 4) { if (!x[i + 3]) continue; const lum = 0.299 * x[i] + 0.587 * x[i + 1] + 0.114 * x[i + 2]; if (lum < 40 && ((a[i] !== x[i]) || (b[i] !== x[i]))) n++; } return n; })();
    add('regions', T_('ääriviivat ja suojatut pikselit koskemattomat', 'outlines and protected pixels untouched'), outl === 0, outl);
    // 16) PNG export
    const pe = toPng(r1, 4), pt = pix(pe);
    let nn = true; const src = pix(r1);
    for (let y = 0; y < r1.height && nn; y += 7) for (let x = 0; x < r1.width; x += 5) { const i = (y * r1.width + x) * 4, j = ((y * 4 + 3) * pe.width + x * 4 + 3) * 4; if (src[i + 3] !== pt[j + 3] || (src[i + 3] && src[i] !== pt[j])) { nn = false; break; } }
    add('export', T_('4× lähin naapuri, läpinäkyvä', '4× nearest neighbour, transparent'), pe.width === r1.width * 4 && nn && pt[3] === 0 && semi(pe) === 0, `${pe.width}×${pe.height}`);
    for (const k of [1, 2, 8]) { const q = toPng(r1, k); add('export', `${k}×`, q.width === r1.width * k && semi(q) === 0, `${q.width}×${q.height}`); }
    const pb2 = pix(toPng(r1, 2, '#e8f1fb')); add('export', T_('taustaväri', 'background colour'), pb2[3] === 255 && pb2[0] === 0xe8, '');
    // 17) cache
    CC.clear(); CC.stats.hits = CC.stats.misses = 0;
    const k1 = await settle(() => compose({ dir: 2, action: 'idle', figure: fig0 })), k2 = compose({ dir: 2, action: 'idle', figure: fig0 });
    add('cache', T_('sama pyyntö → välimuistista', 'same request → from the cache'), k1 === k2 && CC.stats.hits >= 1, `${CC.stats.hits}/${CC.stats.misses}`);
    const k3 = compose({ dir: 2, action: 'idle', figure: fig0.replace('ch-300-1', 'ch-300-4') });
    add('cache', T_('eri väri → uusi kuva', 'other colour → new picture'), k3 !== k1, '');
    // 18) old figure strings
    const F = window.SAVFIG, fd = V().FIG.data;
    for (const [s0, want] of [['hd-100-1.hr-101-1.hat-200-1.ch-300-1.lg-400-1.sh-500-1.gl-600-1', 'hd-100-1.hr-101-1.hat-200-1.ch-300-1.lg-400-1.sh-500-1.gl-600-1'], ['hd-100-1.ch-300-1', 'hd-100-1.ch-300-1'], ['hd-100-1.ch-300-1-1', 'hd-100-1.ch-300-1'], ['hd-100-1.ch-300-4-2', 'hd-100-1.ch-300-4-2'], ['hd-100-3.hat-200-3', 'hd-100-3.hat-200-3']]) {
      const r = F.validate(s0, fd, { isAdmin: true }); add('figure', s0, r.ok && r.normalized.split('.').sort().join('.') === want.split('.').sort().join('.'), r.ok ? r.normalized : r.errors.join('; '));
    }
    const bad = F.validate('hd-100-1.ch-300-1-2-3', fd, { isAdmin: true }); add('figure', 'hd-100-1.ch-300-1-2-3 ' + T_('hylätään', 'rejected'), !bad.ok, bad.errors.join('; '));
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
      'head turn': T_('pään kääntö ±1 suunta (16)', 'head turn ±1 direction (16)'), mirror: T_('peilaussääntö SW/W/NW ← SE/E/NE', 'mirror rule SW/W/NW ← SE/E/NE'), depth: T_('syvyysjärjestys', 'depth order'),
      symmetry: T_('S/N-symmetria (kädet ja kämmenet)', 'S/N symmetry (arms and hands)'), share: T_('jaetut lapaspalat', 'shared mitten pieces'), combine: T_('toimintojen yhdistäminen', 'action combinations'),
      expression: T_('ilmeet', 'expressions'), item: T_('käsitavarat', 'hand items'), regions: T_('värialueet', 'colour regions'), export: T_('PNG-vienti', 'PNG export'), cache: T_('välimuisti', 'cache'), figure: T_('vanhat figure stringit', 'old figure strings') };
    for (const [g, s] of Object.entries(groups)) {
      chk(s.bad === 0, `${NAMES[g] || g}: ${s.ok + s.warn}/${s.ok + s.warn + s.bad}` + (s.bad ? ' – ' + s.fails.slice(0, 3).join('; ') : ''));
      if (s.warn) lines.push(['warn', `! ${NAMES[g] || g}: ${s.warn} ${T_('tarkistettavaa', 'to review')} (${rows.filter(r => r.group === g && r.ok === 'warn').map(r => r.name).join(', ')})`]);
    }
    const sm = X.plan.summary;
    lines.push(['note', `${T_('Osasuunnitelma', 'Part plan')}: ${sm.variants} ${T_('varianttia', 'variants')} – ${T_('valmis', 'ready')} ${sm.byStatus.ready}, ${T_('puuttuu', 'missing')} ${sm.byStatus.missing}, ${T_('korjattava', 'needs fixing')} ${sm.byStatus.fix}, ${T_('peilattu', 'mirrored')} ${sm.byStatus.mirror}; ${T_('toimitettavia PNG-tiedostoja', 'PNG files to deliver')} ${sm.deliveryFiles}`]);
    return { pass, fail, lines };
  }
  window.SAVPARTS = { compose, combinable, frameParts, toPng, cache: CC, selfTest, qa, holes, components, piece, pic, X, load, render, layout, compare, usage, childJoints, estimate, saveDraft, discardDraft, exportFiles, poseOf, variant, jointAt, poseScale, img };
})();
