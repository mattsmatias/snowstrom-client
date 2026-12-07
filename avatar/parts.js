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
    X.p = Promise.all(['BodyParts', 'PartLibrary', 'GarmentParts', 'Poses'].map(get).concat([atl])).then(([b, l, g, p, at]) => {
      X.atlas = at; X.body = b; X.lib = l; X.garments = g; X.poses = p;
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
  function variant(id) { return id && X.lib.variants[id]; }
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
  /** the parts a pose draws, back to front, with where each goes */
  function layout(P, mode) {
    const view = P.view, order = (X.body.depth[view] || Object.keys(X.body.parts)).slice();
    const head = variant(P.parts.head), out = [];
    for (const part of order) {
      const id = P.parts[part]; if (!id) continue;
      if (X.body.parts[part].group === 'face' && head && head.face === 'baked') continue;
      const vv = variant(id), def = X.body.parts[part];
      if (!vv || !vv[mode]) { out.push({ part, id, missing: true }); continue; }
      const J = jointAt(P, def.pivot, mode) || jointAt(P, 'neck', mode) || [0, 0];
      const pos = [J[0] - vv[mode].pivot[0], J[1] - vv[mode].pivot[1]];
      out.push({ part, id, v: vv, pos, joint: J });
    }
    return out;
  }
  /**
   * render a pose. look = { figure } or { items: {slot: lib}, skin }, opts = { mode: 'game'|'master', joints: bool,
   * hidden: Set(['base', slot…]), only: Set(parts) }
   */
  function render(pose, look, opts = {}) {
    const P = poseOf(pose), mode = opts.mode === 'master' ? 'master' : 'game';
    const info = { pending: false, missing: [], missingVariants: [], drawn: [], used: [], order: [] };
    if (!X.ready || !P || !V() || !V().R.ready) { load(); const c = canvas(64, 110); info.pending = true; c._info = info; return c; }
    const [w, h] = mode === 'game' ? P.canvas : V().R.meta.masterCanvas;
    const cv = canvas(w, h), g = cv.getContext('2d');
    const hidden = opts.hidden || new Set(), only = opts.only;
    const L = layout(P, mode);
    const PT = V().partsOf(look || {});
    const pal = [[S().KEY.skin, S().SKIN[PT.skin || 'base'] || S().SKIN.base]];
    // 1) base parts
    const base = canvas(w, h), bg = base.getContext('2d');
    for (const it of L) {
      if (it.missing) { info.missingVariants.push(it.part + ': ' + it.id); continue; }
      info.used.push(it.id); info.order.push(it.part);
      if (hidden.has('base') || (only && !only.has(it.part))) continue;
      const im = img(it.v[mode]); if (!ok(im)) { info.pending = true; continue; }
      bg.drawImage(im, it.pos[0], it.pos[1]);
    }
    // 2) garments: one layer per slot, its pieces placed on the body-part variants they belong to
    const depth = ((V().FIG.geometry || {}).depth || {})[P.view] || ['base', 'legs', 'shoes', 'torso', 'scarf', 'gloves', 'hair', 'hat'];
    const layers = [];
    for (const part of PT.parts) {
      const GL = X.garments.libs[part.lib];
      if (!GL) { info.missing.push({ lib: part.lib, variant: '*', note: 'no pieces' }); continue; }
      layers.push([part.slot, GL, part]);
    }
    layers.sort((a, b) => depth.indexOf(a[0]) - depth.indexOf(b[0]));
    // body masks
    bg.save(); bg.globalCompositeOperation = 'destination-out';
    for (const [, GL] of layers) for (const it of L) {
      if (it.missing) continue; const hd = GL.hides && GL.hides[it.id]; if (!hd || !hd[mode]) continue;
      const im = img(hd[mode]); if (!ok(im)) { info.pending = true; continue; }
      bg.drawImage(im, it.pos[0] + hd[mode].origin[0] - it.v[mode].origin[0], it.pos[1] + hd[mode].origin[1] - it.v[mode].origin[1]);
    }
    bg.restore();
    if (mode === 'game') S().recolor(base, pal);
    g.drawImage(base, 0, 0); info.drawn.push('base');
    const cover = slot => ((X.body.garments[slot] || {}).covers) || [];
    for (const [slot, GL, part] of layers) {
      if (hidden.has(slot)) continue;
      const lc = canvas(w, h), lg = lc.getContext('2d'); let any = false;
      for (const it of L) {
        if (it.missing) continue;
        const pc = GL.pieces[it.id];
        if (!pc || !pc[mode]) {
          if (cover(slot).includes(it.part)) info.missing.push({ lib: part.lib, slot, variant: it.id, part: it.part });
          continue;
        }
        if (only && !only.has(it.part)) continue;
        const im = img(pc[mode]); if (!ok(im)) { info.pending = true; continue; }
        lg.drawImage(im, it.joint[0] - pc[mode].pivot[0], it.joint[1] - pc[mode].pivot[1]); any = true;
      }
      if (!any) continue;
      if (part.color && part.color.hex && part.region) V().tint(lc, part.region, part.color.hex);
      if (mode === 'game') S().recolor(lc, pal);
      g.drawImage(lc, 0, 0); info.drawn.push(slot);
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
        const a = render(P, look, { mode }), b = V().render(look, { anim: P.compare.anim, dir: P.compare.dir, frame: P.compare.frame, mode, noCache: true });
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
  /** body part + pose checks for the studio self-test */
  async function selfTest() {
    const fi = typeof LANG !== 'undefined' && LANG === 'fi', T = (f, e) => fi ? f : e;
    const lines = []; let pass = 0, fail = 0;
    const chk = (c, m) => { lines.push([c ? 'ok' : 'bad', (c ? '✓ ' : '✗ ') + m]); c ? pass++ : fail++; };
    await load();
    chk(!!(X.body && X.lib && X.garments && X.poses), T('BodyParts, PartLibrary, GarmentParts ja Poses ladattu', 'BodyParts, PartLibrary, GarmentParts and Poses loaded'));
    if (!X.ready) return { pass, fail, lines };
    const B = X.body;
    chk(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].every(v => B.depth[v] && B.depth[v].length === Object.keys(B.parts).length), T('syvyysjärjestys kaikille 8 kuvakulmalle, kaikki 14 osaa', 'depth order for all 8 views, all 14 parts'));
    chk(['armL', 'armR', 'handL', 'handR', 'legL', 'legR', 'footL', 'footR', 'eyes', 'brows', 'mouth'].every(p => B.parts[p]), T('vasen/oikea käsi, kämmen, jalka ja jalkaterä sekä silmät, kulmat ja suu erillisinä osina', 'left/right arm, hand, leg and foot, and eyes, brows and mouth as separate parts'));
    const outfit = { figure: 'hd-100-1.hr-101-1.hat-200-1.ch-300-1.lg-400-1.sh-500-1.gl-600-1' }, bare = { skin: 'base', items: {} };
    for (const [nm, lk] of [[T('paljas', 'bare'), bare], [T('puettu (6 vaatetta)', 'dressed (6 garments)'), outfit]]) {
      const g = await compare('idle_s', lk, 'game'), m = await compare('idle_s', lk, 'master');
      chk(g && m && g.diff === 0 && m.diff === 0, `${T('idle S osista (14 osaa) = kokonainen sprite pikselilleen', 'idle S from parts (14 parts) = whole sprite pixel for pixel')}, ${nm}: ${T('pelikoko', 'game')} ${g ? g.diff : '?'}, ${T('alkuperäinen', 'original')} ${m ? m.diff : '?'} ${T('eroa', 'diff')}`);
    }
    // test pose: S body + SE head, dressed
    const tp = await new Promise(res => { let n = 0; const t = () => { const c = render('idle_s_look_se', outfit); if (c._info.pending && n++ < 120) return setTimeout(t, 50); res(c); }; t(); });
    const I = tp._info, miss = I.missing.filter(q => q.variant !== '*');
    chk(!I.missingVariants.length && !miss.length && I.used.includes('head.se.front') && I.drawn.length === 7, `${T('testiasento idle_s_look_se (vartalo S, pää SE) puettuna: kaikki osat ja vaatekappaleet löytyvät', 'test pose idle_s_look_se (body S, head SE) dressed: every part and garment piece found')} (${I.used.length} ${T('osaa', 'parts')})`);
    const d = tp.getContext('2d').getImageData(0, 0, tp.width, tp.height).data; let semi = 0; for (let i = 3; i < d.length; i += 4) if (d[i] && d[i] < 255) semi++;
    chk(semi === 0 && I.layout.every(it => it.missing || (Number.isInteger(it.pos[0]) && Number.isInteger(it.pos[1]))), T('osat kokonaisissa pikseleissä, ei skaalausta eikä puoliläpinäkyviä pikseleitä', 'parts at whole pixels, no scaling, no semi-transparent pixels'));
    // moving every joint 1 px moves the picture exactly 1 px (no resampling)
    const P0 = poseOf('idle_s'), P1 = JSON.parse(JSON.stringify(P0)); for (const j in P1.joints) P1.joints[j] = [P1.joints[j][0] + 1, P1.joints[j][1]];
    const a = render(P0, bare), b = render(P1, bare), da = a.getContext('2d').getImageData(0, 0, 64, 110).data, db = b.getContext('2d').getImageData(0, 0, 64, 110).data; let sh = 0;
    for (let y = 0; y < 110; y++) for (let x = 0; x < 63; x++) { const i = (y * 64 + x) * 4, k = (y * 64 + x + 1) * 4; if (da[i + 3] !== db[k + 3] || da[i] !== db[k]) sh++; }
    chk(sh === 0, T('nivelten siirto 1 px siirtää kuvaa tasan 1 px (ei uudelleennäytteistystä)', 'moving the joints 1 px moves the picture exactly 1 px (no resampling)'));
    const U = usage();
    chk(['torso.s.upright', 'armR.s.hang', 'armL.s.hang'].every(v => (U[v] || []).length >= 2) && X.garments.libs.parka_white.pieces['torso.s.upright'], T('samat vartalo- ja takkikappaleet käytössä kahdessa asennossa (uudelleenkäyttö)', 'the same body and jacket pieces are used by two poses (reuse)'));
    const e = estimate();
    lines.push(['note', `${T('Takki: kokonaisina', 'Jacket: whole')} ${e.whole.mirror} ${T('kerrosta', 'layers')} → ${T('modulaarisesti', 'modular')} ${e.modular.torso.total} ${T('kappaletta (suunnitelma)', 'pieces (plan)')}`]);
    return { pass, fail, lines };
  }
  window.SAVPARTS = { selfTest, X, load, render, layout, compare, usage, childJoints, estimate, saveDraft, discardDraft, exportFiles, poseOf, variant, jointAt, poseScale, img };
})();
