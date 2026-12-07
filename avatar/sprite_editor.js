/* Snowstorm – Pixel Sprite Editor + Batch Production (Avatar Studio, admin/moderator only).
 * Draws game-size parts pixel by pixel on the existing engine: the edited body part / garment piece / body mask is put into
 * PartLibrary / GarmentParts as a draft at once, so the whole figure and its animations render with it live.
 * Game-size PNG is the production asset. Zoomed previews are nearest-neighbour and never stored as originals. */
(function () {
  'use strict';
  const XP = () => window.SAVPARTS, V = () => window.SAV, X = () => XP().X;
  const fi = () => typeof LANG !== 'undefined' && LANG === 'fi', T = (f, e) => fi() ? f : e;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const DIR8 = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'], MIR = { sw: 'se', w: 'e', nw: 'ne' };
  const OUTFIT = { legs: 'cargo_black', shoes: 'sneakers_white', torso: 'parka_white', gloves: 'mittens_black', hair: 'hair_messy_black', hat: 'beanie_navy' };
  const OUT = '#1b2235';
  const PRODUCTION = ['walk', 'run', 'snow_pickup', 'snow_hold', 'snow_aim', 'snow_throw', 'hit', 'fall', 'knocked_out', 'getup', 'basketball_pickup', 'basketball_hold', 'basketball_dribble', 'basketball_shoot', 'cocoa_drink', 'sit', 'wave', 'victory', 'idle'];
  const swap = p => /^(arm|hand|leg|foot)[LR]$/.test(p) ? p.slice(0, -1) + (p.endsWith('L') ? 'R' : 'L') : p;
  const S = {
    tab: 'batch', id: null, lib: null, layer: 'body', tool: 'pencil', color: OUT, zoom: 0, grid: true, onion: true, showFit: true,
    L: {}, base: {}, undo: [], redo: [], clip: null, hover: null, src: '', srcSel: null, srcDrag: null, drag: false,
    prev: { dressed: true, action: null, frame: 0, play: false, timer: null, scale: 3 },
    batch: { prio: 'all', cat: 'all', status: 'open', q: '' }, msg: '', after: null, pal: null, regions: null,
  };

  // ------------------------------------------------------------------ data helpers
  const plan = () => X().plan;
  const entry = id => plan().variants[id];
  const libVar = id => X().lib.variants[id];
  const gpiece = (lib, id) => ((X().garments.libs[lib] || {}).pieces || {})[id];
  function status(id, lib) {                                 // live status: approved / drawn (waiting) / missing / mirror
    const e = entry(id); if (!e) return 'missing';
    const v = lib ? gpiece(lib, id) : libVar(id);
    if (v) return v.drawn ? (v.drawn.approved ? 'approved' : 'drawn') : (e.status === 'fix' && !lib ? 'fix' : 'approved');
    if (lib) { const g = (e.garments || []).find(q => q.garment === lib); return g ? (g.status === 'ready' ? 'approved' : g.status) : 'n/a'; }
    return e.status === 'ready' ? 'approved' : e.status;
  }
  function jobs() {                                         // every deliverable in production order
    const out = [], P = plan(), ord = a => { const i = Math.min(...a.map(x => { const k = PRODUCTION.indexOf(x.replace(/^expression:/, '')); return k < 0 ? 99 : k; })); return i; };
    for (const e of Object.values(P.variants)) {
      const face = ['eyes', 'brows', 'mouth'].includes(e.part);
      const st = status(e.id);
      if (e.status !== 'mirror') out.push({ id: e.id, lib: null, cat: face ? 'face' : 'body', prio: e.status === 'fix' ? 0 : e.priority, st, e, order: ord(e.actions) });
      for (const g of e.garments || []) if (g.status === 'missing' || gpiece(g.garment, e.id)) out.push({ id: e.id, lib: g.garment, cat: 'garment', prio: e.priority, st: status(e.id, g.garment), e, order: ord(e.actions) });
    }
    const cr = { body: 0, garment: 1, face: 2 };
    return out.sort((a, b) => a.prio - b.prio || a.order - b.order || cr[a.cat] - cr[b.cat] || DIR8.indexOf(a.e.view) - DIR8.indexOf(b.e.view) || a.id.localeCompare(b.id) || String(a.lib).localeCompare(String(b.lib)));
  }

  // ------------------------------------------------------------------ bitmaps (one per layer, the size of the frame)
  const newBmp = (w, h) => ({ w, h, d: new Uint8ClampedArray(w * h * 4) });
  const cloneBmp = b => ({ w: b.w, h: b.h, d: new Uint8ClampedArray(b.d) });
  function bmpFromImage(im, w, h, dx, dy, flip) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    if (flip) { g.translate(w, 0); g.scale(-1, 1); dx = w - dx - im.width; }
    g.drawImage(im, dx, dy); const b = newBmp(w, h); b.d.set(g.getImageData(0, 0, w, h).data);
    for (let i = 3; i < b.d.length; i += 4) b.d[i] = b.d[i] > 127 ? 255 : 0;
    return b;
  }
  function bmpCanvas(b) { const c = document.createElement('canvas'); c.width = b.w; c.height = b.h; const id = new ImageData(new Uint8ClampedArray(b.d), b.w, b.h); c.getContext('2d').putImageData(id, 0, 0); return c; }
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const px = (b, x, y) => { const i = (y * b.w + x) * 4; return [b.d[i], b.d[i + 1], b.d[i + 2], b.d[i + 3]]; };
  function setPx(b, x, y, c) { if (x < 0 || y < 0 || x >= b.w || y >= b.h) return; const i = (y * b.w + x) * 4; if (!c) { b.d[i + 3] = 0; return; } const [r, g, bl] = hex(c); b.d[i] = r; b.d[i + 1] = g; b.d[i + 2] = bl; b.d[i + 3] = 255; }
  const empty = b => { for (let i = 3; i < b.d.length; i += 4) if (b.d[i]) return false; return true; };

  /** picture of an approved part / piece (or a drawn draft), placed in a frame of size w×h so that its pivot sits on (px,py) */
  function partBmp(ref, w, h, pvx, pvy, flip) {
    if (!ref || !ref.game) return null;
    const im = XP().pic(ref.game, false); if (!im || !(im.width || im.naturalWidth)) return 'pending';
    const e = ref.game, p0 = flip ? [e.size[0] - 1 - e.pivot[0], e.pivot[1]] : e.pivot;
    return bmpFromImage(im, w, h, pvx - p0[0], pvy - p0[1], flip);
  }
  /** resolved approved variant (mirrors and S/N symmetry included) */
  function resolved(id, lib) {
    if (lib) { const pc = XP().piece(X().garments.libs[lib], 'pieces', id); if (!pc) return null; const v = XP().variant(id); return { ref: pc, flip: !!(v && v.mirrorFrom && !gpiece(lib, id)) || !!pc.flip }; }
    const v = XP().variant(id); return v ? { ref: v, flip: !!v.mirrorFrom } : null;
  }

  // ------------------------------------------------------------------ open a job
  function openJob(id, lib) {
    const e = entry(id); if (!e) { S.msg = T('Tuntematon osa ', 'Unknown part ') + id; return ui(); }
    S.id = id; S.lib = lib || null; S.layer = lib ? 'garment' : 'body'; S.undo = []; S.redo = []; S.after = null; S.tab = 'editor';
    const [w, h] = e.frame, [pvx, pvy] = e.pivot;
    S.zoom = Math.max(6, Math.min(16, Math.floor(520 / Math.max(w, h))));
    const load = () => {
      let pending = false; const pick = (ref, flip) => { const b = partBmp(ref, w, h, pvx, pvy, flip); if (b === 'pending') { pending = true; return null; } return b; };
      const rb = resolved(id, null), body = rb ? pick(rb.ref, rb.flip) : null;
      const rg = lib ? resolved(id, lib) : null, gar = rg ? pick(rg.ref, rg.flip) : null;
      let mask = null;
      if (lib) { const hd = XP().piece(X().garments.libs[lib], 'hides', id); if (hd && hd.game && rb) { const im = XP().pic(hd.game, rb.flip); if (!im || !(im.width || im.naturalWidth)) pending = true; else { const pe = rb.ref.game; const o = [hd.game.origin[0] - pe.origin[0], hd.game.origin[1] - pe.origin[1]]; mask = bmpFromImage(im, w, h, pvx - pe.pivot[0] + o[0], pvy - pe.pivot[1] + o[1], false); } } }
      if (pending) return setTimeout(load, 60);
      S.L = { body: body || newBmp(w, h), garment: lib ? (gar || newBmp(w, h)) : null, mask: lib ? (mask || newBmp(w, h)) : null };
      S.base = { body: cloneBmp(S.L.body), garment: S.L.garment && cloneBmp(S.L.garment), mask: S.L.mask && cloneBmp(S.L.mask) };
      S.locked = { body: !!(lib && rb && !(rb.ref.drawn)) || !!(rb && !rb.ref.drawn && e.status !== 'fix' && e.status !== 'missing') };
      const ex = e.usedBy && e.usedBy[0]; S.prev.action = ex ? ex.split('#')[0] : 'idle'; S.prev.frame = ex ? +ex.split('#')[1] : 0;
      S.src = ''; S.srcSel = null; S.msg = '';
      ui();
    };
    load();
  }
  const W = () => entry(S.id).frame[0], H = () => entry(S.id).frame[1];

  // ------------------------------------------------------------------ edit operations
  function push() { S.undo.push({ body: cloneBmp(S.L.body), garment: S.L.garment && cloneBmp(S.L.garment), mask: S.L.mask && cloneBmp(S.L.mask) }); if (S.undo.length > 80) S.undo.shift(); S.redo = []; }
  function undo() { if (!S.undo.length) return; S.redo.push(S.L); S.L = S.undo.pop(); live(); draw(); }
  function redo() { if (!S.redo.length) return; S.undo.push(S.L); S.L = S.redo.pop(); live(); draw(); }
  const cur = () => S.L[S.layer];
  function fill(b, x, y, c) {
    const t = px(b, x, y), same = q => q[3] === t[3] && (!t[3] || (q[0] === t[0] && q[1] === t[1] && q[2] === t[2]));
    if (c && t[3] && '#' + t.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('') === c) return;
    const st = [[x, y]], seen = new Uint8Array(b.w * b.h);
    while (st.length) { const [a, bb] = st.pop(); if (a < 0 || bb < 0 || a >= b.w || bb >= b.h || seen[bb * b.w + a]) continue; seen[bb * b.w + a] = 1; if (!same(px(b, a, bb))) continue; setPx(b, a, bb, c); st.push([a + 1, bb], [a - 1, bb], [a, bb + 1], [a, bb - 1]); }
  }
  function flipLayer(noPush) {                            // mirror the layer around the joint column (lossless)
    if (!noPush) push(); const b = cur(), o = cloneBmp(b), pv = entry(S.id).pivot[0];
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const sx = 2 * pv - x; const i = (y * b.w + x) * 4; if (sx < 0 || sx >= b.w) { b.d[i + 3] = 0; continue; } const j = (y * b.w + sx) * 4; for (let k = 0; k < 4; k++) b.d[i + k] = o.d[j + k]; }
    live(); draw();
  }
  /** start from the mirrored counterpart (other side of the same view, or the source view of a mirrored view) */
  function mirrorFrom() {
    const e = entry(S.id), [p, v, ...an] = S.id.split('.');
    const cands = [`${swap(p)}.${v}.${an.join('.')}`]; if (MIR[v]) cands.unshift(`${swap(p)}.${MIR[v]}.${an.join('.')}`);
    for (const cid of cands) {
      const r = S.layer === 'garment' ? resolved(cid, S.lib) : resolved(cid, null); if (!r) continue;
      const b = partBmp(r.ref, e.frame[0], e.frame[1], e.pivot[0], e.pivot[1], r.flip); if (!b || b === 'pending') continue;
      if (S.layer === 'body' && S.locked.body) return;
      push(); S.L[S.layer] = b; flipLayer(true);
      S.msg = T(`Peilattu osasta ${cid} nivelen ympäri (häviötön). Tarkista varjostus: valo tulee edestä.`, `Mirrored from ${cid} around the joint (lossless). Check the shading: the light comes from the front.`); return draw();
    }
    S.msg = T('Peilattavaa hyväksyttyä vastinparia ei löytynyt.', 'No approved counterpart to mirror.'); draw();
  }


  // ------------------------------------------------------------------ Auto Fit Garment
  const maskOf = b => { const m = new Uint8Array(b.w * b.h); for (let i = 0; i < m.length; i++) m[i] = b.d[i * 4 + 3] ? 1 : 0; return m; };
  function grow(m, w, h, t) {                              // whole-pixel growth, 4-neighbour steps
    let cur = m.slice();
    for (let k = 0; k < t; k++) { const n = cur.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!cur[y * w + x] && ((x > 0 && cur[y * w + x - 1]) || (x < w - 1 && cur[y * w + x + 1]) || (y > 0 && cur[(y - 1) * w + x]) || (y < h - 1 && cur[(y + 1) * w + x]))) n[y * w + x] = 1; cur = n; }
    return cur;
  }
  function dist4(m, w, h) {                               // 4-distance of every pixel to the nearest set pixel of m
    const D = new Int32Array(w * h).fill(1e6), q = [];
    for (let i = 0; i < w * h; i++) if (m[i]) { D[i] = 0; q.push(i); }
    for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w, y = (i / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= w || b >= h) continue; const j = b * w + a; if (D[j] > D[i] + 1) { D[j] = D[i] + 1; q.push(j); } } }
    return D;
  }
  /** relative position of every pixel of a mask: p across the limb (0..1 along the shorter run), q from the joint (0..1) */
  function pq(m, w, h, pv) {
    const P = new Float32Array(w * h), Q = new Float32Array(w * h); let qmax = 1;
    for (let i = 0; i < w * h; i++) if (m[i]) { const x = i % w, y = (i / w) | 0; qmax = Math.max(qmax, Math.hypot(x - pv[0], y - pv[1])); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!m[i]) continue;
      let l = x, r = x, u = y, d = y; while (l > 0 && m[y * w + l - 1]) l--; while (r < w - 1 && m[y * w + r + 1]) r++; while (u > 0 && m[(u - 1) * w + x]) u--; while (d < h - 1 && m[(d + 1) * w + x]) d++;
      P[i] = (r - l) <= (d - u) ? (r > l ? (x - l) / (r - l) : .5) : (d > u ? (y - u) / (d - u) : .5);
      Q[i] = Math.hypot(x - pv[0], y - pv[1]) / qmax;
    }
    return { P, Q };
  }
  const NP = 5, NQ = 6, hexOf = (b, i) => '#' + [b.d[i * 4], b.d[i * 4 + 1], b.d[i * 4 + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
  function fitProfile(lib, part) {
    const F = S.fit || { profiles: {}, garments: {} }, g = F.garments[lib] || {}, pr = F.profiles[g.profile] || { thickness: 1, cover: 'part' };
    return Object.assign({ name: g.profile || 'regular' }, pr, (g.parts || {})[part] || {});
  }
  /** the approved reference pair for a garment piece: same part, same view first, then the nearest drawn view; never the piece itself */
  function referencePair(lib, id, exclude) {
    const [p, v] = id.split('.'), L = X().garments.libs[lib]; if (!L) return null;
    const order = [v, ...['e', 'se', 'ne', 's', 'n', 'sw', 'w', 'nw'].filter(q => q !== v)];
    for (const vv of order) for (const [pid, pc] of Object.entries(L.pieces)) {
      if (pid === exclude || pc.drawn || !pc.game) continue; const [pp, pv2] = pid.split('.'); if (pp !== p || pv2 !== vv) continue;
      const e = entry(pid), bv = XP().variant(pid); if (!e || !bv || bv.drawn) continue;
      const w = e.frame[0], h = e.frame[1], B = partBmp(bv, w, h, e.pivot[0], e.pivot[1], !!bv.mirrorFrom), G = partBmp(pc, w, h, e.pivot[0], e.pivot[1], !!pc.flip);
      if (!B || !G || B === 'pending' || G === 'pending') continue;
      let R = null; const rg = pc.regions && pc.regions.game; if (rg) { const im = XP().pic(rg, false); if (im && (im.width || im.naturalWidth)) { const pe = pc.game; R = bmpFromImage(im, w, h, e.pivot[0] - pe.pivot[0] + (rg.origin[0] - pe.origin[0]), e.pivot[1] - pe.pivot[1] + (rg.origin[1] - pe.origin[1]), false); } }
      return { id: pid, e, B, G, R };
    }
    return null;
  }
  /** build a draft garment piece around a body bitmap. → { bmp, mask, info } */
  function autoFitBmp(body, lib, id, exclude) {
    const e = entry(id), w = body.w, h = body.h, pv = e.pivot, part = e.part, prof = fitProfile(lib, part);
    const ref = referencePair(lib, id, exclude); if (!ref) return { error: T('Ei hyväksyttyä vertailukappaletta tälle osalle.', 'No approved reference piece for this part.') };
    const Mb = maskOf(body); let t = prof.thickness;
    const Rb = maskOf(ref.B), Rg = maskOf(ref.G), rw = ref.B.w, rh = ref.B.h;
    if (prof.learn) {                                         // thickness measured from the approved pair: median distance of the garment's outside pixels to the body
      const D = dist4(Rb, rw, rh), ds = []; for (let i = 0; i < Rg.length; i++) if (Rg[i] && !Rb[i] && D[i] < 1e6) ds.push(D[i]);
      if (ds.length) { ds.sort((a, b) => a - b); t = Math.min(prof.thickness, ds[Math.floor(ds.length * .5)]); }   // the approved pieces are cut, so the measure is capped by the profile
    }
    let cover = Mb;
    if (prof.cover === 'top') {                               // headwear: the share of the head height the approved piece covers
      let ty0 = 1e9, ty1 = -1, gy1 = -1; for (let i = 0; i < Rb.length; i++) { const y = (i / rw) | 0; if (Rb[i]) { ty0 = Math.min(ty0, y); ty1 = Math.max(ty1, y); } if (Rg[i] && Rb[i]) gy1 = Math.max(gy1, y); }
      const frac = ty1 > ty0 ? (gy1 - ty0 + 1) / (ty1 - ty0 + 1) : .5;
      let y0 = 1e9, y1 = -1; for (let i = 0; i < Mb.length; i++) if (Mb[i]) { const y = (i / w) | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const cut = y0 + Math.round(frac * (y1 - y0 + 1)); cover = Mb.map((v, i) => v && ((i / w) | 0) < cut ? 1 : 0);
    }
    const G = grow(cover, w, h, t);
    // colour model from the approved piece: majority colour per (p, q) bin; protected details (badges, logos) are not carried over
    const rp = pq(Rg, rw, rh, ref.e.pivot), bins = {}, all = {};
    for (let i = 0; i < Rg.length; i++) {
      if (!Rg[i]) continue; const c = hexOf(ref.G, i); if (c === OUT) continue;
      if (ref.R && ref.R.d[i * 4 + 2] > 127 && ref.R.d[i * 4] < 128 && ref.R.d[i * 4 + 1] < 128) continue;
      const k = Math.min(NP - 1, Math.floor(rp.P[i] * NP)) + ',' + Math.min(NQ - 1, Math.floor(rp.Q[i] * NQ));
      (bins[k] = bins[k] || {})[c] = (bins[k][c] || 0) + 1; all[c] = (all[c] || 0) + 1;
    }
    const best = o => Object.entries(o || {}).sort((a, b) => b[1] - a[1])[0];
    const fallback = (best(all) || [OUT])[0], np = pq(G, w, h, pv), out = newBmp(w, h);
    for (let i = 0; i < G.length; i++) {
      if (!G[i]) continue; const x = i % w, y = (i / w) | 0;
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || !G[i - 1] || !G[i + 1] || !G[i - w] || !G[i + w];
      let c = OUT;
      if (!edge) { const pi = Math.min(NP - 1, Math.floor(np.P[i] * NP)), qi = Math.min(NQ - 1, Math.floor(np.Q[i] * NQ)); const bb = best(bins[pi + ',' + qi]) || best(bins[pi + ',' + Math.max(0, qi - 1)]) || best(bins[pi + ',' + Math.min(NQ - 1, qi + 1)]); c = bb ? bb[0] : fallback; }
      setPx(out, x, y, c);
    }
    // body mask: body pixels of this part outside the garment (only for parts the garment covers fully)
    const mask = newBmp(w, h); let hidden = 0;
    if (prof.cover === 'part') for (let i = 0; i < Mb.length; i++) if (Mb[i] && !G[i]) { setPx(mask, i % w, (i / w) | 0, OUT); hidden++; }
    return { bmp: out, mask, info: { profile: prof.name, thickness: t, reference: ref.id, hidden, learned: !!prof.learn } };
  }
  function autoFit() {
    if (!S.lib) { S.msg = T('Valitse vaatekappale (esim. parka_white) – Auto Fit tarvitsee vaatteen.', 'Pick a garment piece – Auto Fit needs a garment.'); return draw(); }
    if (empty(S.L.body)) { S.msg = T('Vartalo-osa puuttuu: piirrä tai hyväksy vartalo-osa ensin. Sovitus tehdään sen muodon ympärille.', 'The body part is missing: draw or approve it first. The fit is built around its shape.'); return draw(); }
    const r = autoFitBmp(S.L.body, S.lib, S.id, S.id); if (r.error) { S.msg = r.error; return draw(); }
    push(); S.L.garment = r.bmp; S.L.mask = r.mask; S.fitInfo = r.info; live();
    S.msg = T(`Automaattinen luonnos (${r.info.profile}, paksuus ${r.info.thickness} px${r.info.learned ? ' mitattu' : ''}, värit: ${r.info.reference}). Viimeistele käsin – luonnosta ei hyväksytä automaattisesti.`,
      `Automatic draft (${r.info.profile}, thickness ${r.info.thickness} px${r.info.learned ? ' measured' : ''}, colours: ${r.info.reference}). Finish it by hand – a draft is never approved automatically.`);
    if (libVar(S.id) && !S.locked.body) { /* body drafts stay as they are */ }
    const pc = gpiece(S.lib, S.id); if (pc && pc.drawn) pc.drawn.autoFit = r.info;
    draw();
  }
  /** leave-one-out quality check on the approved pieces: fit each around its approved body part with a reference from another view */
  function evalFits(lib) {
    const out = [];
    for (const [id, pc] of Object.entries((X().garments.libs[lib] || {}).pieces || {})) {
      if (pc.drawn) continue; const e = entry(id), bv = XP().variant(id); if (!e || !bv || !bv.game) continue;
      const w = e.frame[0], h = e.frame[1], B = partBmp(bv, w, h, e.pivot[0], e.pivot[1], !!bv.mirrorFrom), G = partBmp(pc, w, h, e.pivot[0], e.pivot[1], !!pc.flip);
      if (!B || !G || B === 'pending' || G === 'pending' || empty(G)) continue;
      const r = autoFitBmp(B, lib, id, id); if (r.error) { out.push({ id, error: r.error }); continue; }
      const A = maskOf(r.bmp), T0 = maskOf(G); let inter = 0, uni = 0, same = 0, skin = 0;
      for (let i = 0; i < A.length; i++) { if (A[i] || T0[i]) uni++; if (A[i] && T0[i]) { inter++; if (hexOf(r.bmp, i) === hexOf(G, i)) same++; } }
      const Bm = maskOf(B); for (let y = 0; y < h; y++) { let a = -1, z = -1; for (let x = 0; x < w; x++) if (A[y * w + x]) { if (a < 0) a = x; z = x; } for (let x = a; x >= 0 && x <= z; x++) if (!A[y * w + x] && Bm[y * w + x] && !r.mask.d[(y * w + x) * 4 + 3]) skin++; }
      out.push({ id, ref: r.info.reference, t: r.info.thickness, iou: uni ? +(inter / uni).toFixed(3) : 0, colour: inter ? +(same / inter).toFixed(3) : 0, skin });
    }
    return out;
  }

  // ------------------------------------------------------------------ live: put the layers into the engine as drafts
  function regionsOf(b, lib) {                             // colour regions for a drawn garment piece: R primary, G secondary, B protected
    const R = (S.regions || {})[lib]; if (!R) return null;
    const o = newBmp(b.w, b.h);
    for (let i = 0; i < b.d.length; i += 4) {
      if (!b.d[i + 3]) continue; const l = .299 * b.d[i] + .587 * b.d[i + 1] + .114 * b.d[i + 2];
      const prot = l < ((R.protect || {}).darkBelow || 0), inP = R.primary && l >= R.primary.lum[0] && l <= R.primary.lum[1], inS = R.secondary && l >= R.secondary.lum[0] && l <= R.secondary.lum[1];
      const c = prot ? [0, 0, 255] : inP ? [255, 0, 0] : inS ? [0, 255, 0] : [0, 0, 255]; o.d[i] = c[0]; o.d[i + 1] = c[1]; o.d[i + 2] = c[2]; o.d[i + 3] = 255;
    }
    return o;
  }
  function originFor(e) { const po = X().poses.poses['idle_' + e.view], j = po && po.joints[e.pivotJoint]; return j ? [j[0] - e.pivot[0], j[1] - e.pivot[1]] : [0, 0]; }
  function live() {
    const e = entry(S.id), w = e.frame[0], h = e.frame[1], at = new Date().toISOString(), og = originFor(e);
    const g = (b) => ({ src: bmpCanvas(b).toDataURL('image/png'), origin: og, size: [w, h], pivot: e.pivot.slice() });
    if (!S.locked.body && !empty(S.L.body)) {
      const old = libVar(S.id); X().lib.variants[S.id] = { part: e.part, view: e.view, anatomy: e.anatomy, source: { drawn: 'pixel editor' }, mirrorOk: false, draft: true,
        drawn: { at, approved: false, by: 'pixel-editor', masterNote: 'game size only – no original-size drawing' }, game: g(S.L.body), backfill: old && old.backfill };
    }
    if (S.lib && S.L.garment && !empty(S.L.garment)) {
      const L = X().garments.libs[S.lib]; const rg = regionsOf(S.L.garment, S.lib);
      L.pieces[S.id] = { draft: true, drawn: { at, approved: false }, game: g(S.L.garment), regions: rg ? { game: { src: bmpCanvas(rg).toDataURL('image/png'), origin: og, size: [w, h] } } : undefined };
      if (S.L.mask && !empty(S.L.mask)) {          // the mask is placed relative to the body part it hides (its own origin)
        const rb = resolved(S.id, null), be = rb && rb.ref.game, ho = be && !rb.flip ? [be.origin[0] - (e.pivot[0] - be.pivot[0]), be.origin[1] - (e.pivot[1] - be.pivot[1])] : og;
        L.hides[S.id] = { draft: true, game: { src: bmpCanvas(S.L.mask).toDataURL('image/png'), origin: ho, size: [w, h] } };
      }
      else delete L.hides[S.id];
    }
    X().rev = (X().rev || 0) + 1;
  }

  // ------------------------------------------------------------------ checks before a part can be approved
  function check() {
    const e = entry(S.id), out = [], P = new Set(allColours());
    const lay = [['body', S.L.body]].concat(S.lib ? [['garment', S.L.garment]] : []);
    for (const [nm, b] of lay) {
      if (nm === 'body' && S.locked.body) continue;
      let semi = 0, off = 0, n = 0;
      for (let i = 0; i < b.d.length; i += 4) { if (b.d[i + 3] && b.d[i + 3] < 255) semi++; if (b.d[i + 3] === 255) { n++; const h = '#' + [b.d[i], b.d[i + 1], b.d[i + 2]].map(v => v.toString(16).padStart(2, '0')).join(''); if (!P.has(h)) off++; } }
      out.push([n > 0, `${nm}: ${n} ${T('pikseliä', 'pixels')}`]);
      out.push([b.w === e.frame[0] && b.h === e.frame[1], `${nm}: ${T('koko', 'size')} ${b.w}×${b.h} = ${e.frame.join('×')}`]);
      out.push([semi === 0, `${nm}: ${T('alfa vain 0/255', 'alpha 0/255 only')} (${semi})`]);
      out.push([off === 0, `${nm}: ${T('vain hyväksytyn paletin värejä', 'approved palette colours only')} (${off} ${T('muuta', 'other')})`]);
      let near = false; const [x0, y0] = e.pivot; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = x0 + dx, y = y0 + dy; if (x >= 0 && y >= 0 && x < b.w && y < b.h && b.d[(y * b.w + x) * 4 + 3]) near = true; }
      out.push([near, `${nm}: ${T('osa ulottuu nivelpisteeseen', 'the part reaches its joint')} (x${x0} y${y0})`]);
    }
    if (S.lib) {
      const cov = ((X().body.garments[(X().garments.libs[S.lib] || {}).slot] || {}).covers || []).includes(e.part);
      if (cov) { const f = fitHoles(); out.push([f === 0, `${T('istuvuus: vartaloa näkyy vaatteen läpi', 'fit: body showing through the garment')} ${f} px`]); }
    }
    return out;
  }
  /** body pixels the garment should cover but does not (inside the garment's own outline, row-wise), minus masked ones */
  function fitHoles() {
    const b = S.L.body, g = S.L.garment, m = S.L.mask; if (!g) return 0; let n = 0;
    for (let y = 0; y < g.h; y++) { let a = -1, z = -1; for (let x = 0; x < g.w; x++) if (g.d[(y * g.w + x) * 4 + 3]) { if (a < 0) a = x; z = x; } for (let x = a; x >= 0 && x <= z; x++) { const i = (y * g.w + x) * 4; if (!g.d[i + 3] && b.d[i + 3] && !(m && m.d[i + 3])) n++; } }
    return n;
  }
  function allColours() { const p = S.pal; if (!p) return [OUT]; return [...new Set([p.outline].concat(...Object.values(p.groups)))]; }

  function approve() {
    const c = check(); if (c.some(q => !q[0])) { S.msg = T('Ei hyväksytty: korjaa ensin punaiset kohdat.', 'Not approved: fix the red items first.'); return draw(); }
    live(); const at = new Date().toISOString();
    if (!S.locked.body && libVar(S.id) && libVar(S.id).drawn) libVar(S.id).drawn.approved = at;
    if (S.lib && gpiece(S.lib, S.id) && gpiece(S.lib, S.id).drawn) gpiece(S.lib, S.id).drawn.approved = at;
    try { XP().saveDraft(); } catch (e) { S.msg = String(e); return draw(); }
    const e = entry(S.id);
    S.after = { garments: (e.garments || []).map(g => [g.garment, status(S.id, g.garment)]), anims: [...new Set(e.usedBy.map(u => u.split('#')[0]))] };
    S.msg = T('Hyväksytty ja tallennettu luonnokseen. Alla vastaavat vaatekappaleet ja animaatiot.', 'Approved and saved to the draft. Matching garment pieces and animations below.');
    ui();
  }
  function saveDraftOnly() { live(); try { XP().saveDraft(); S.msg = T('Tallennettu luonnokseen (odottaa hyväksyntää).', 'Saved to the draft (waiting for approval).'); } catch (e) { S.msg = String(e); } draw(); }
  function restore() {
    push(); S.L = { body: cloneBmp(S.base.body), garment: S.base.garment && cloneBmp(S.base.garment), mask: S.base.mask && cloneBmp(S.base.mask) };
    const pub = X().pub;
    if (pub.lib.variants[S.id]) X().lib.variants[S.id] = JSON.parse(JSON.stringify(pub.lib.variants[S.id])); else if (libVar(S.id) && libVar(S.id).drawn) delete X().lib.variants[S.id];
    if (S.lib) { const L = X().garments.libs[S.lib], PL = (pub.garments.libs[S.lib] || {}); for (const k of ['pieces', 'hides']) { if (PL[k] && PL[k][S.id]) L[k][S.id] = JSON.parse(JSON.stringify(PL[k][S.id])); else delete L[k][S.id]; } }
    X().rev = (X().rev || 0) + 1; S.msg = T('Alkuperäinen palautettu.', 'Original restored.'); draw();
  }

  // ------------------------------------------------------------------ export (ZIP, stored) → tools/import_drawn.py
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
    const u16 = v => [v & 255, (v >> 8) & 255], u32 = v => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
    for (const [name, data] of files) {
      const nb = enc.encode(name), c = crc32(data);
      const h = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0)]);
      parts.push(h, nb, data);
      cd.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
      off += h.length + nb.length + data.length;
    }
    const cds = cd.reduce((a, b) => a + b.length, 0);
    const end = new Uint8Array([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cds), ...u32(off), ...u16(0)]);
    return new Blob([...parts, ...cd, end], { type: 'application/zip' });
  }
  const dataBytes = src => { const b = atob(src.split(',')[1]); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  function exportZip() {
    const files = [], man = { format: 'snowstorm-drawn-parts', version: 1, exported: new Date().toISOString(), note: 'Game-size PNGs drawn in the Pixel Sprite Editor. No original-size versions.', entries: [] };
    for (const [id, v] of Object.entries(X().lib.variants)) if (v.drawn && v.game && v.game.src) { const f = `drawn/game/base.${id}.png`; files.push([f, dataBytes(v.game.src)]); man.entries.push({ owner: 'base', id, file: f, size: v.game.size, pivot: v.game.pivot, origin: v.game.origin, approved: v.drawn.approved || false, at: v.drawn.at }); }
    for (const [lib, L] of Object.entries(X().garments.libs)) for (const [id, pc] of Object.entries(L.pieces)) if (pc.drawn && pc.game && pc.game.src) {
      const f = `drawn/game/${lib}.${id}.png`; files.push([f, dataBytes(pc.game.src)]);
      const en = { owner: lib, id, file: f, size: pc.game.size, pivot: pc.game.pivot, origin: pc.game.origin, approved: pc.drawn.approved || false, at: pc.drawn.at };
      const hd = L.hides[id]; if (hd && hd.game && hd.game.src) { en.hide = `drawn/game/${lib}.${id}_hide.png`; en.hideOrigin = hd.game.origin; files.push([en.hide, dataBytes(hd.game.src)]); }
      man.entries.push(en);
    }
    if (!man.entries.length) { S.msg = T('Ei piirrettyjä osia vietäväksi.', 'Nothing drawn to export.'); return draw(); }
    files.push(['drawn/manifest.json', new TextEncoder().encode(JSON.stringify(man, null, 1))]);
    const a = document.createElement('a'); a.href = URL.createObjectURL(zip(files)); a.download = `snowstorm_drawn_parts_${new Date().toISOString().slice(0, 10)}.zip`; document.body.appendChild(a); a.click(); a.remove();
    S.msg = T(`Viety ${man.entries.length} osaa. Projektissa: python3 tools/import_drawn.py <zip> → part_split → part_plan.`, `Exported ${man.entries.length} parts. In the project: python3 tools/import_drawn.py <zip> → part_split → part_plan.`); draw();
  }

  // ------------------------------------------------------------------ UI
  function host() { const ov = document.getElementById('saeOv'); if (!ov) return null; let m = ov.querySelector('.sae-modal'); if (m) m.remove(); m = document.createElement('div'); m.className = 'sae-modal spe'; m.tabIndex = 0; ov.appendChild(m); if (!document.getElementById('speCss')) { const s = document.createElement('style'); s.id = 'speCss'; s.textContent = CSS; document.head.appendChild(s); } return m; }
  const CSS = `.sae-modal.spe{position:absolute;inset:44px 0 0 0;background:#0d1626f6;z-index:6;overflow:auto;padding:14px;color:#e8f0fb;font:13px Ubuntu,sans-serif}
.spe h3{margin:0 0 8px;font:400 20px 'Ubuntu Condensed',Ubuntu,sans-serif;color:#7fd8f0}.spe h4{margin:8px 0 4px;color:#7fd8f0;font:400 14px 'Ubuntu Condensed',Ubuntu,sans-serif;text-transform:uppercase}
.spe button{background:#1d2f52;border:2px solid #2e4b7c;color:#e8f0fb;border-radius:7px;padding:3px 8px;cursor:pointer;font:inherit}.spe button.on,.spe button.pri{background:#168aa3;border-color:#5aeeff}.spe button:disabled{opacity:.4}
.spe select,.spe input{background:#0d1626;color:#e8f0fb;border:1px solid #2e4b7c;border-radius:6px;padding:3px;font:inherit}.spe label{display:inline-flex;gap:4px;align-items:center;margin:0 6px 0 0}
.spe .sae-row{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.spe .msg{font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap;margin:4px 0}.spe .ok{color:#7ff0a8}.spe .bad{color:#ff9b8a}.spe .warn{color:#ffd23f}.spe .note{color:#8fa6c8;font-size:12px}
.spe .grid3{display:grid;grid-template-columns:minmax(500px,1fr) 440px 300px;gap:10px;align-items:start}.spe .col{background:#111c30;border:2px solid #22355a;border-radius:8px;padding:8px;min-width:0;overflow:auto}
.spe canvas{image-rendering:pixelated;max-width:100%}.spe #speFig,.spe #speRef{max-width:49%}.spe .tools button.on{background:#168aa3}
.spe .sw{width:18px;height:18px;border:1px solid #0008;display:inline-block;cursor:pointer;margin:1px}.spe .sw.on{outline:2px solid #5aeeff}.spe table{border-collapse:collapse;font-size:12px;width:100%}.spe td,.spe th{padding:2px 5px;border-bottom:1px solid #2e4b7c;text-align:left}
.spe tr.j{cursor:pointer}.spe tr.j:hover{background:#1d2f52}.spe .st-missing{color:#ff8a8a}.spe .st-drawn{color:#ffd36b}.spe .st-approved{color:#7dffa8}.spe .st-fix{color:#ffb36b}.spe .bar{height:10px;background:#1d2f52;border-radius:5px;overflow:hidden;margin:4px 0}.spe .bar i{display:block;height:100%;background:#168aa3}
@media (max-width:1300px){.spe .grid3{grid-template-columns:1fr}}`;
  function open(tab) {
    if (!XP() || !V() || !V().R.ready) return;
    if (tab) S.tab = tab;
    Promise.all([XP().load(), S.pal ? null : fetch('avatar/data/Palette.json').then(r => r.json()).then(p => { S.pal = p; }).catch(() => { S.pal = { outline: OUT, groups: {} }; }),
      S.fit ? null : fetch('avatar/data/GarmentFitProfiles.json').then(r => r.json()).then(f => { S.fit = f; }).catch(() => { S.fit = null; }),
      S.regions ? null : fetch('avatar/tools/garment_regions.json').then(r => r.json()).then(r => { S.regions = r.garments || r.libs || r; }).catch(() => { S.regions = {}; })]).then(() => { X().onchange = () => { if (document.querySelector('.spe')) draw(); }; ui(); });
  }
  function tabs() {
    return `<div class="sae-row tabs"><button data-st="batch" class="${S.tab === 'batch' ? 'on' : ''}">Batch Production</button><button data-st="editor" class="${S.tab === 'editor' ? 'on' : ''}"${S.id ? '' : ' disabled'}>Pixel Sprite Editor</button>
      <button data-sx="export">${T('Vie piirretyt osat (ZIP)', 'Export drawn parts (ZIP)')}</button><button data-sx="bp">Body Part / Pose</button><button data-sx="close">${T('Sulje', 'Close')}</button></div>`;
  }
  function ui() {
    const m = host(); if (!m) return;
    if (!X().ready) { m.innerHTML = `<h3>Pixel Sprite Editor</h3><div class="msg">${T('Ladataan…', 'Loading…')}</div>`; return; }
    m.innerHTML = `<h3>Pixel Sprite Editor</h3>${tabs()}${S.tab === 'batch' ? batchUI() : editorUI()}<div class="msg" id="speMsg">${esc(S.msg)}</div>`;
    m.onclick = onClick; m.onchange = onChange; m.oninput = onChange; m.onkeydown = onKey;
    bindCanvas(); draw(); m.focus();
  }
  function batchUI() {
    const J = jobs(), B = S.batch;
    const tot = J.length, done = J.filter(j => j.st === 'approved').length, drawn = J.filter(j => j.st === 'drawn').length;
    const list = J.filter(j => (B.prio === 'all' || String(j.prio) === B.prio) && (B.cat === 'all' || j.cat === B.cat) && (B.status === 'all' || (B.status === 'open' ? j.st !== 'approved' : j.st === B.status))
      && (!B.q || (j.id + ' ' + (j.lib || '') + ' ' + j.e.fi).toLowerCase().includes(B.q.toLowerCase())));
    const sel = (k, opts) => `<select data-sb="${k}">${opts.map(([v, l]) => `<option value="${v}"${B[k] === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    const rows = list.slice(0, 400).map(j => `<tr class="j" data-job="${esc(j.id)}" data-lib="${esc(j.lib || '')}"><td>P${j.prio}</td><td>${esc(j.cat)}</td><td>${esc(j.lib ? j.lib + ' · ' : '')}${esc(j.id)}</td><td>${esc(j.e.view.toUpperCase())}</td><td>${j.e.frame.join('×')}</td><td>${esc(j.e.fi.split(' · ')[0])}</td><td class="st-${j.st}">${esc(stName(j.st))}</td></tr>`).join('');
    return `<div class="msg">${T('Tuotantojärjestys', 'Production order')}: P0 ${T('korjaukset', 'fixes')} → P1 (${T('kävely, juoksu, poiminta, kanto, tähtäys, heitto', 'walk, run, pickup, carry, aim, throw')}) → P2 → P3; ${T('vartalo-osa ennen vaatekappaletta', 'body part before its garment piece')}.
${T('Hyväksytty', 'Approved')} ${done}/${tot} (${(100 * done / tot).toFixed(1)} %) · ${T('piirretty, odottaa hyväksyntää', 'drawn, waiting for approval')} ${drawn} · ${T('jäljellä', 'left')} ${tot - done}</div>
      <div class="bar"><i style="width:${(100 * done / tot).toFixed(1)}%"></i></div>
      <div class="sae-row" style="margin:6px 0">${sel('prio', [['all', T('kaikki prioriteetit', 'all priorities')], ['0', 'P0'], ['1', 'P1'], ['2', 'P2'], ['3', 'P3']])}${sel('cat', [['all', T('kaikki', 'all')], ['body', T('vartalo-osat', 'body parts')], ['garment', T('vaatekappaleet', 'garment pieces')], ['face', T('ilmeet', 'faces')]])}
      ${sel('status', [['open', T('avoimet', 'open')], ['missing', T('puuttuu', 'missing')], ['drawn', T('odottaa hyväksyntää', 'waiting')], ['approved', T('hyväksytty', 'approved')], ['all', T('kaikki', 'all')]])}<input data-sb="q" placeholder="${T('haku', 'search')}" value="${esc(B.q)}"> <span class="note">${list.length} ${T('riviä', 'rows')}${list.length > 400 ? T(' (400 ensimmäistä)', ' (first 400)') : ''}</span></div>
      <div style="max-height:62vh;overflow:auto"><table><tr><th>P</th><th>${T('tyyppi', 'type')}</th><th>ID</th><th>${T('kulma', 'view')}</th><th>px</th><th>${T('asento', 'pose')}</th><th>${T('tila', 'status')}</th></tr>${rows}</table></div>
      <div class="note">${T('Käsitavarat (koripallo, kaakaomuki) eivät ole vartalon osia: ne tuodaan Sprite Importilla.', 'Hand items (basketball, cocoa mug) are not body parts: bring them in with Sprite Import.')}</div>`;
  }
  const stName = s => ({ missing: T('puuttuu', 'missing'), drawn: T('odottaa hyväksyntää', 'waiting for approval'), approved: T('hyväksytty', 'approved'), fix: T('korjattava', 'needs fixing'), shared: T('jaettu', 'shared'), mirror: T('peilattu', 'mirrored') })[s] || s;
  function editorUI() {
    if (!S.id || !S.L.body) return `<div class="msg">${T('Valitse osa Batch Production -listasta.', 'Pick a part from the Batch Production list.')}</div>`;
    const e = entry(S.id), cols = palFor();
    const lay = ['body'].concat(S.lib ? ['garment', 'mask'] : []).map(l => `<button data-sl="${l}" class="${S.layer === l ? 'on' : ''}"${l === 'body' && S.locked.body ? ' title="locked"' : ''}>${{ body: T('Vartalo-osa', 'Body part'), garment: S.lib, mask: T('Peittomaski', 'Body mask') }[l]}${l === 'body' && S.locked.body ? ' 🔒' : ''}</button>`).join('');
    const tool = [['pencil', T('Kynä (P)', 'Pencil (P)')], ['erase', T('Pyyhin (E)', 'Eraser (E)')], ['fill', T('Täyttö (F)', 'Fill (F)')], ['pick', T('Pipetti (I)', 'Picker (I)')], ['paste', T('Liitä (V)', 'Paste (V)')]].map(([k, l]) => `<button data-tool="${k}" class="${S.tool === k ? 'on' : ''}">${l}</button>`).join('');
    const srcOpts = sources().map(([v, l]) => `<option value="${esc(v)}"${S.src === v ? ' selected' : ''}>${esc(l)}</option>`).join('');
    const acts = [...new Set(e.usedBy.map(u => u.split('#')[0]))];
    return `<div class="msg"><b>${esc(S.lib ? `clothing/${S.lib}/${S.id}.png` : `parts/${S.id}.png`)}</b> · ${e.frame.join('×')} px · ${T('nivelpiste', 'joint')} x${e.pivot[0]} y${e.pivot[1]} (${esc(e.pivotJoint)}) · ${e.view.toUpperCase()} · ${esc(e.fi)} · P${e.priority} · <span class="st-${status(S.id, S.lib)}">${esc(stName(status(S.id, S.lib)))}</span></div>
    <div class="grid3"><div class="col">
      <div class="sae-row tools">${lay}<span style="width:10px"></span>${tool}</div>
      <div class="sae-row tools" style="margin-top:4px"><button data-sx="undo">${T('Peru', 'Undo')}</button><button data-sx="redo">${T('Tee uudelleen', 'Redo')}</button><button data-sx="flip">${T('Peilaa nivelen ympäri', 'Mirror around joint')}</button><button data-sx="mirror">${T('Aloita peilatusta vastinparista', 'Start from mirrored counterpart')}</button><button data-sx="clear">${T('Tyhjennä taso', 'Clear layer')}</button><button data-sx="restore">${T('Palauta alkuperäinen', 'Restore original')}</button>${S.lib ? `<button data-sx="autofit" class="pri">Auto Fit Garment</button>` : ''}
        <label><input type="checkbox" data-so="grid"${S.grid ? ' checked' : ''}>${T('ruudukko', 'grid')}</label><label><input type="checkbox" data-so="onion"${S.onion ? ' checked' : ''}>${T('muut tasot himmeinä', 'other layers faint')}</label><label><input type="checkbox" data-so="showFit"${S.showFit ? ' checked' : ''}>${T('istuvuus', 'fit')}</label> <label>zoom <input type="range" min="4" max="24" data-so="zoom" value="${S.zoom}"></label></div>
      <canvas id="speCv" style="margin-top:6px;cursor:crosshair;background:#fff"></canvas>
      <div>${cols.map(c => `<span class="sw${S.color === c ? ' on' : ''}" data-col="${c}" title="${c}" style="background:${c}"></span>`).join('')} <span class="note">${T('Väri', 'Colour')} ${esc(S.color)}${S.color === OUT ? ' = ' + T('ääriviiva', 'outline') : ''}</span></div>
    </div><div class="col">
      <h4>${T('Koko hahmo (reaaliaikainen)', 'Whole figure (live)')}</h4>
      <div class="sae-row"><label><input type="checkbox" data-so="dressed"${S.prev.dressed ? ' checked' : ''}>${T('puettu', 'dressed')}</label>
        <select data-so="action">${acts.map(a => `<option${a === S.prev.action ? ' selected' : ''}>${a}</option>`).join('')}</select>
        <button data-sx="play" class="${S.prev.play ? 'on' : ''}">${S.prev.play ? '❚❚' : '▶'}</button><button data-sx="fr-">◀</button><button data-sx="fr+">▶|</button>${[1, 2, 3, 4, 8].map(k => `<button data-scale="${k}" class="${S.prev.scale === k ? 'on' : ''}">${k}×</button>`).join('')}</div>
      <div style="display:flex;gap:6px;align-items:flex-start"><canvas id="speFig"></canvas><canvas id="speRef"></canvas></div>
      <div class="msg" id="speInfo"></div>
    </div><div class="col">
      <h4>${T('Kopioi hyväksytystä spritestä', 'Copy from an approved sprite')}</h4>
      <select data-so="src" style="width:100%"><option value="">–</option>${srcOpts}</select>
      <canvas id="speSrc" style="margin-top:4px;cursor:crosshair"></canvas>
      <div class="note">${T('Vedä alue → Liitä-työkalu → napsauta kohdetta. Liitetään vain läpinäkymättömät pikselit.', 'Drag an area → Paste tool → click the target. Only opaque pixels are pasted.')}</div>
      <h4>${T('Tarkistus', 'Checks')}</h4><div class="msg" id="speChk"></div>
      <div class="sae-row"><button data-sx="save">${T('Tallenna luonnokseen', 'Save to draft')}</button><button data-sx="approve" class="pri">${T('Hyväksy', 'Approve')}</button></div>
      ${S.after ? afterUI() : ''}
    </div></div>`;
  }
  function afterUI() {
    return `<h4>${T('Seuraavaksi', 'Next')}</h4><div class="msg">${T('Vaatekappaleet', 'Garment pieces')}:\n${S.after.garments.map(([g, st]) => `<button data-job="${esc(S.id)}" data-lib="${esc(g)}">${esc(g)}</button> <span class="st-${st}">${esc(stName(st))}</span>`).join('\n') || '–'}
${T('Animaatiot', 'Animations')}: ${S.after.anims.map(a => `<button data-anim="${a}">${a}</button>`).join(' ')}</div>`;
  }
  function palFor() {
    const p = S.pal || { outline: OUT, groups: {} }, G = p.groups || {};
    const g = S.layer === 'garment' ? (G[S.lib] || []) : S.layer === 'mask' ? [OUT] : (G.base || []);
    return [...new Set([p.outline || OUT].concat(g))];
  }
  function sources() {
    const e = entry(S.id), v = e.view, out = [];
    for (const [id, q] of Object.entries(X().lib.variants)) if (q.view === v && q.game && !q.empty) out.push(['lib:' + id, T('osa ', 'part ') + id]);
    for (const [lib, L] of Object.entries(X().garments.libs)) for (const [id, pc] of Object.entries(L.pieces)) if (id.split('.')[1] === v && pc.game) out.push([`gar:${lib}:${id}`, `${lib} · ${id}`]);
    out.push(['idle:' + v, T('koko idle-hahmo ', 'whole idle figure ') + v.toUpperCase()]);
    if (e.reference) out.push(['ref:' + e.reference, T('asentoreferenssi ', 'pose reference ') + e.reference.split('/').pop()]);
    return out;
  }
  let srcImgCache = {};
  function srcImage() {
    if (!S.src) return null; const [k, a, b] = S.src.split(':');
    if (k === 'lib') { const q = libVar(a); return q && XP().pic(q.game, false); }
    if (k === 'gar') { const pc = gpiece(a, b); return pc && XP().pic(pc.game, false); }
    if (k === 'idle') return XP().render('idle_' + a, { skin: 'base', items: {} });
    if (k === 'ref') { if (!srcImgCache[a]) { const im = new Image(); im.onload = draw; im.src = 'avatar/' + a; srcImgCache[a] = im; } return srcImgCache[a]; }
    return null;
  }

  // ------------------------------------------------------------------ drawing
  function draw() {
    if (S.tab !== 'editor' || !S.id || !S.L.body) { const mm = document.getElementById('speMsg'); if (mm) mm.textContent = S.msg; return; }
    const cv = document.getElementById('speCv'); if (!cv) return;
    const e = entry(S.id), w = e.frame[0], h = e.frame[1], z = S.zoom;
    cv.width = w * z; cv.height = h * z; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { g.fillStyle = ((x + y) / 4) % 2 ? '#eef2f8' : '#ffffff'; g.fillRect(x * z, y * z, 4 * z, 4 * z); }
    if (S.onion) {                                   // context: the approved idle figure of this view, placed on the same joint (faint)
      const po = X().poses.poses['idle_' + e.view], j = po && (po.joints[e.pivotJoint] || (XP().render('idle_' + e.view, { skin: 'base', items: {} })._info.joints || {})[e.pivotJoint]);
      if (j) { const c = XP().render('idle_' + e.view, S.lib ? { items: OUTFIT, skin: 'base' } : { skin: 'base', items: {} }); g.globalAlpha = .2; g.drawImage(c, (e.pivot[0] - j[0]) * z, (e.pivot[1] - j[1]) * z, c.width * z, c.height * z); g.globalAlpha = 1; }
    }
    const draws = [['body', 1], ['garment', 1], ['mask', .5]];
    for (const [k, a] of draws) {
      const b = S.L[k]; if (!b) continue;
      const isCur = k === S.layer; if (!isCur && !S.onion && k !== 'body') continue;
      g.globalAlpha = isCur ? a : (S.onion ? .35 : (k === 'body' ? 1 : 0));
      if (k === 'mask') { const t = cloneBmp(b); for (let i = 0; i < t.d.length; i += 4) if (t.d[i + 3]) { t.d[i] = 255; t.d[i + 1] = 0; t.d[i + 2] = 90; } g.drawImage(bmpCanvas(t), 0, 0, w * z, h * z); }
      else g.drawImage(bmpCanvas(b), 0, 0, w * z, h * z);
    }
    g.globalAlpha = 1;
    if (S.lib && S.showFit && S.L.garment) {           // body pixels showing through inside the garment's outline
      const G2 = S.L.garment, B2 = S.L.body, M = S.L.mask; g.fillStyle = 'rgba(255,0,200,.85)';
      for (let y = 0; y < h; y++) { let a0 = -1, z0 = -1; for (let x = 0; x < w; x++) if (G2.d[(y * w + x) * 4 + 3]) { if (a0 < 0) a0 = x; z0 = x; } for (let x = a0; x >= 0 && x <= z0; x++) { const i = (y * w + x) * 4; if (!G2.d[i + 3] && B2.d[i + 3] && !(M && M.d[i + 3])) g.fillRect(x * z, y * z, z, z); } }
    }
    if (S.grid && z >= 6) { g.strokeStyle = 'rgba(60,80,120,.18)'; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= w; x++) { g.moveTo(x * z + .5, 0); g.lineTo(x * z + .5, h * z); } for (let y = 0; y <= h; y++) { g.moveTo(0, y * z + .5); g.lineTo(w * z, y * z + .5); } g.stroke(); g.strokeStyle = 'rgba(60,80,160,.45)'; g.beginPath(); for (let x = 0; x <= w; x += 5) { g.moveTo(x * z + .5, 0); g.lineTo(x * z + .5, h * z); } for (let y = 0; y <= h; y += 5) { g.moveTo(0, y * z + .5); g.lineTo(w * z, y * z + .5); } g.stroke(); }
    const [jx, jy] = e.pivot; g.strokeStyle = '#ff2846'; g.lineWidth = 2; g.strokeRect(jx * z + 1, jy * z + 1, z - 2, z - 2);
    if (S.tool === 'paste' && S.clip && S.hover) { g.globalAlpha = .6; g.drawImage(bmpCanvas(S.clip), S.hover[0] * z, S.hover[1] * z, S.clip.w * z, S.clip.h * z); g.globalAlpha = 1; }
    else if (S.hover) { g.strokeStyle = '#168aa3'; g.lineWidth = 1; g.strokeRect(S.hover[0] * z + .5, S.hover[1] * z + .5, z - 1, z - 1); }
    drawFigure(); drawSource();
    const chk = document.getElementById('speChk'); if (chk) chk.innerHTML = check().map(([ok, t]) => `<span class="${ok ? 'ok' : 'bad'}">${ok ? '✓' : '✗'} ${esc(t)}</span>`).join('\n');
    const mm = document.getElementById('speMsg'); if (mm) mm.textContent = S.msg;
  }
  function drawFigure() {
    const e = entry(S.id), dir = DIR8.indexOf(e.view), P = S.prev, n = (plan().actions[P.action] || [1]).length;
    const look = P.dressed ? { items: OUTFIT, skin: 'base' } : { skin: 'base', items: {} };
    const c = XP().compose({ dir, headDir: dir, action: P.action, frame: P.frame % n, look, noCache: true });
    const fc = document.getElementById('speFig'); if (!fc) return;
    const k = P.scale; fc.width = c.width * k; fc.height = c.height * k; const g = fc.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = '#eef2f8'; g.fillRect(0, 0, fc.width, fc.height); g.drawImage(c, 0, 0, fc.width, fc.height);
    const rc = document.getElementById('speRef'); if (rc && e.reference) { const im = srcImgCache['R' + e.reference] || (() => { const i = new Image(); i.onload = draw; i.src = 'avatar/' + e.reference; srcImgCache['R' + e.reference] = i; return i; })(); if (im.complete && im.naturalWidth) { rc.width = im.width * k; rc.height = im.height * k; const rg = rc.getContext('2d'); rg.imageSmoothingEnabled = false; rg.fillStyle = '#fff'; rg.fillRect(0, 0, rc.width, rc.height); rg.drawImage(im, 0, 0, rc.width, rc.height); } }
    const I = c._info, mv = I.missingVariants || [];
    const inf = document.getElementById('speInfo');
    if (inf) inf.innerHTML = `${esc(P.action)} ${(P.frame % n) + 1}/${n} · ${e.view.toUpperCase()} · ${k}× nearest-neighbour (${T('esikatselu, ei alkuperäinen', 'preview, not an original')})\n` +
      (mv.length ? `<span class="bad">${T('Puuttuvat osat tässä ruudussa', 'Missing parts in this frame')} (${mv.length}) – ${T('ei korvikkeita', 'no stand-ins')}:\n${esc(mv.join('\n'))}</span>` : `<span class="ok">✓ ${T('kaikki osat olemassa', 'all parts exist')}</span>`) +
      ((I.missing || []).filter(q => q.variant !== '*').length ? `\n<span class="warn">${T('Puuttuvat vaatekappaleet', 'Missing garment pieces')}: ${esc((I.missing || []).filter(q => q.variant !== '*').map(q => q.lib + ' ' + q.variant).slice(0, 6).join(', '))}</span>` : '') +
      `\n<span class="note">${T('Referenssi: hyväksytty animaatiopiirros (vain asennon malli)', 'Reference: approved animation drawing (pose model only)')}</span>`;
  }
  function drawSource() {
    const sc = document.getElementById('speSrc'); if (!sc) return; const im = srcImage();
    if (!im || !(im.width || im.naturalWidth) || (im._info && im._info.pending)) { sc.width = 1; sc.height = 1; return; }
    const w = im.width || im.naturalWidth, h = im.height || im.naturalHeight, z = Math.max(2, Math.min(8, Math.floor(280 / Math.max(w, h))));
    sc.width = w * z; sc.height = h * z; sc._z = z; sc._img = im; const g = sc.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#fff'; g.fillRect(0, 0, sc.width, sc.height); g.drawImage(im, 0, 0, sc.width, sc.height);
    if (S.srcSel) { const [x0, y0, x1, y1] = S.srcSel; g.strokeStyle = '#ff2846'; g.lineWidth = 2; g.strokeRect(Math.min(x0, x1) * z, Math.min(y0, y1) * z, (Math.abs(x1 - x0) + 1) * z, (Math.abs(y1 - y0) + 1) * z); }
  }
  function copySel() {
    const sc = document.getElementById('speSrc'), im = sc && sc._img; if (!im || !S.srcSel) return;
    const [x0, y0, x1, y1] = S.srcSel, x = Math.min(x0, x1), y = Math.min(y0, y1), w = Math.abs(x1 - x0) + 1, h = Math.abs(y1 - y0) + 1;
    S.clip = bmpFromImage(im, w, h, -x, -y, false); S.tool = 'paste';
    S.msg = T(`Kopioitu ${w}×${h} px. Napsauta kohdetta liittääksesi (vain läpinäkymättömät pikselit).`, `Copied ${w}×${h} px. Click the target to paste (opaque pixels only).`);
  }

  // ------------------------------------------------------------------ input
  function cell(ev, cv, z) { const r = cv.getBoundingClientRect(); return [Math.floor((ev.clientX - r.left) * (cv.width / r.width) / z), Math.floor((ev.clientY - r.top) * (cv.height / r.height) / z)]; }
  function paint(x, y) {
    if (S.layer === 'body' && S.locked.body) { S.msg = T('Hyväksytty vartalo-osa on lukittu. Muokkaa vaatekappaletta tai maskia.', 'The approved body part is locked. Edit the garment piece or the mask.'); return; }
    const b = cur(); if (x < 0 || y < 0 || x >= b.w || y >= b.h) return;
    if (S.tool === 'pencil') setPx(b, x, y, S.layer === 'mask' ? OUT : S.color);
    else if (S.tool === 'erase') setPx(b, x, y, null);
  }
  function bindCanvas() {
    const cv = document.getElementById('speCv'); if (cv) {
      cv.onmousedown = ev => {
        const [x, y] = cell(ev, cv, S.zoom), b = cur(); if (!b) return;
        if (S.tool === 'pick') { const p = px(b, x, y); if (p[3]) S.color = '#' + p.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''); S.tool = 'pencil'; return ui(); }
        if (S.layer === 'body' && S.locked.body) { paint(x, y); return draw(); }
        push();
        if (S.tool === 'fill') { fill(b, x, y, S.layer === 'mask' ? OUT : S.color); live(); return draw(); }
        if (S.tool === 'paste' && S.clip) { for (let yy = 0; yy < S.clip.h; yy++) for (let xx = 0; xx < S.clip.w; xx++) { const p = px(S.clip, xx, yy); if (p[3]) setPx(b, x + xx, y + yy, '#' + p.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('')); } live(); return draw(); }
        S.drag = true; paint(x, y); draw();
      };
      cv.onmousemove = ev => { const c = cell(ev, cv, S.zoom); S.hover = c; if (S.drag) paint(c[0], c[1]); draw(); };
      cv.onmouseleave = () => { S.hover = null; draw(); };
      window.onmouseup = () => { if (S.drag) { S.drag = false; live(); draw(); } if (S.srcDrag) { S.srcDrag = false; copySel(); draw(); } };
    }
    const sc = document.getElementById('speSrc'); if (sc) {
      sc.onmousedown = ev => { const z = sc._z || 1, [x, y] = cell(ev, sc, z); S.srcSel = [x, y, x, y]; S.srcDrag = true; draw(); };
      sc.onmousemove = ev => { if (!S.srcDrag) return; const z = sc._z || 1, [x, y] = cell(ev, sc, z); S.srcSel[2] = x; S.srcSel[3] = y; draw(); };
    }
  }
  function play() {
    clearTimeout(S.prev.timer); if (!S.prev.play || S.tab !== 'editor') return;
    const A = (V().FIG.animations.animations[S.prev.action] || {}), ms = A.frameMs || 160;
    S.prev.timer = setTimeout(() => { S.prev.frame++; draw(); play(); }, ms);
  }
  function onClick(ev) {
    const t = ev.target.closest('[data-st],[data-sx],[data-sl],[data-tool],[data-col],[data-job],[data-scale],[data-anim]'); if (!t) return;
    if (t.dataset.st) { S.tab = t.dataset.st; return ui(); }
    if (t.dataset.job) return openJob(t.dataset.job, t.dataset.lib || null);
    if (t.dataset.sl) { S.layer = t.dataset.sl; if (S.layer === 'mask') S.tool = S.tool === 'pick' ? 'pencil' : S.tool; return ui(); }
    if (t.dataset.tool) { S.tool = t.dataset.tool; return ui(); }
    if (t.dataset.col) { S.color = t.dataset.col; if (S.tool === 'erase' || S.tool === 'pick') S.tool = 'pencil'; return ui(); }
    if (t.dataset.scale) { S.prev.scale = +t.dataset.scale; return ui(); }
    if (t.dataset.anim) { S.prev.action = t.dataset.anim; S.prev.frame = 0; S.prev.play = true; ui(); return play(); }
    const x = t.dataset.sx;
    if (x === 'close') { clearTimeout(S.prev.timer); const ov = document.getElementById('saeOv'); const m = ov && ov.querySelector('.sae-modal'); if (m) m.remove(); return; }
    if (x === 'bp') return window.SAEPARTS && SAEPARTS.open('library');
    if (x === 'export') return exportZip();
    if (x === 'undo') return undo(); if (x === 'redo') return redo();
    if (x === 'flip') return S.layer === 'body' && S.locked.body ? null : flipLayer(); if (x === 'mirror') return mirrorFrom();
    if (x === 'clear') { if (S.layer === 'body' && S.locked.body) return; push(); S.L[S.layer] = newBmp(W(), H()); live(); return draw(); }
    if (x === 'restore') return restore();
    if (x === 'autofit') return autoFit();
    if (x === 'save') return saveDraftOnly();
    if (x === 'approve') return approve();
    if (x === 'play') { S.prev.play = !S.prev.play; ui(); return play(); }
    if (x === 'fr-') { S.prev.frame = Math.max(0, S.prev.frame - 1); return draw(); }
    if (x === 'fr+') { S.prev.frame++; return draw(); }
  }
  function onChange(ev) {
    const t = ev.target;
    if (t.dataset.sb) { S.batch[t.dataset.sb] = t.value; if (ev.type === 'change' || t.tagName === 'SELECT') return ui(); return; }
    if (t.dataset.so) {
      const k = t.dataset.so;
      if (['grid', 'onion', 'showFit'].includes(k)) S[k] = t.checked;
      else if (k === 'zoom') S.zoom = +t.value;
      else if (k === 'dressed') S.prev.dressed = t.checked;
      else if (k === 'action') { S.prev.action = t.value; S.prev.frame = 0; }
      else if (k === 'src') { S.src = t.value; S.srcSel = null; }
      return k === 'src' || k === 'action' ? ui() : draw();
    }
  }
  function onKey(ev) {
    if (ev.target.tagName === 'INPUT') { if (ev.key === 'Enter' && ev.target.dataset.sb) ui(); return; }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); return ev.shiftKey ? redo() : undo(); }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') { ev.preventDefault(); return redo(); }
    const k = { p: 'pencil', e: 'erase', f: 'fill', i: 'pick', v: 'paste' }[ev.key.toLowerCase()]; if (k && S.tab === 'editor') { S.tool = k; ui(); }
  }
  window.SAESPRITE = { open, openJob, state: S, jobs, check, live, exportZip, fitHoles, autoFit, autoFitBmp, evalFits, partBmp, maskOf };
})();
