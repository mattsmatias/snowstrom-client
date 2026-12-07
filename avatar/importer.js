/* Avatar Studio – Sprite Import and the missing-sprite table.
 * Imported sprites are kept in this browser (IndexedDB) and shown at once in the Studio. "Export import package" downloads
 * them as one JSON file; tools/merge_imports.py writes them into avatar/ (files, metadata, atlases) for the build.
 */
(function () {
  'use strict';
  const S = window.SAE, V = () => window.SAV;
  const fi = () => typeof LANG !== 'undefined' && LANG === 'fi';
  const T = (f, e) => fi() ? f : e;
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const LAYERS = ['base', 'legs', 'shoes', 'torso', 'gloves', 'hair', 'hat', 'effect'];
  const LAYER_FI = { base: 'hahmopohja', legs: 'housut', shoes: 'kengät', torso: 'takki', gloves: 'hanskat', hair: 'hiukset', hat: 'päähine', effect: 'efekti' };
  const FOLDER = { legs: 'pants', shoes: 'shoes', torso: 'jackets', gloves: 'gloves', hair: 'hair', hat: 'hats' };
  const ANCHORS = ['root', 'ground', 'head', 'hair', 'hat', 'neck', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'handL', 'handR',
    'hip', 'kneeL', 'kneeR', 'footL', 'footR', 'snowball', 'basketball', 'cocoa', 'back', 'effect'];
  const FX = ['snowball', 'trail', 'impact', 'steam', 'sparkle', 'basketball', 'dust', 'other'];
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function el(h) { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; }
  const css = `.sae-modal{position:absolute;inset:44px 0 0 0;background:#0d1626f2;z-index:5;overflow:auto;padding:14px}
.sae-modal h3{margin:0 0 8px;font:400 20px 'Ubuntu Condensed',Ubuntu,sans-serif;color:#7fd8f0}
.sae-modal .sae-ibar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}
.sae-modal button{background:#1d2f52;border:2px solid #2e4b7c;color:#e8f0fb;border-radius:7px;padding:4px 9px;cursor:pointer;font:inherit}
.sae-modal button.on,.sae-modal button.pri{background:#168aa3;border-color:#5aeeff}.sae-modal button.del{background:#5a2026;border-color:#c0372d}
.sae-modal select,.sae-modal input{background:#0d1626;color:#e8f0fb;border:1px solid #2e4b7c;border-radius:6px;padding:3px;font:inherit}
.sae-tab{border-collapse:collapse;font:12px ui-monospace,Menlo,Consolas,monospace}
.sae-tab th,.sae-tab td{border:1px solid #22355a;padding:3px 4px;vertical-align:middle}.sae-tab th{background:#16223a;color:#8fa6c8;font-weight:400}
.sae-tab td.an{white-space:nowrap;color:#e8f0fb}.sae-tab td.an small{color:#8fa6c8}
.sae-cells{display:flex;flex-wrap:wrap;gap:2px;max-width:150px}.sae-c{width:11px;height:11px;border-radius:2px;cursor:pointer;border:1px solid #0006}
.sae-c.ok{background:#2fbf5b}.sae-c.missing{background:#d63a3a}.sae-c.fix{background:#f2c230}.sae-c.mirror{background:#3a84e0}.sae-c:hover{outline:2px solid #fff}
.sae-leg span{display:inline-flex;align-items:center;gap:4px;margin-right:12px}.sae-leg i{width:12px;height:12px;border-radius:2px;display:inline-block}
.sae-form{display:grid;grid-template-columns:minmax(260px,380px) 1fr;gap:16px}
.sae-form label{display:flex;gap:6px;align-items:center;margin:3px 0}.sae-form label>span{min-width:120px;color:#8fa6c8}
.sae-anc{display:grid;grid-template-columns:repeat(2,1fr);gap:2px 10px;font:12px ui-monospace,monospace}.sae-anc input[type=number]{width:46px}
.sae-msg{font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap;background:#111c30;border:2px solid #22355a;border-radius:8px;padding:6px 8px;margin-top:8px}
.sae-msg .bad{color:#ff9b8a}.sae-msg .ok{color:#7ff0a8}.sae-msg .warn{color:#ffd23f}
.sae-prev{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start}.sae-prev canvas{image-rendering:pixelated;border:2px solid #2e4b7c;border-radius:4px;cursor:crosshair}
@media (max-width:760px){.sae-form{grid-template-columns:1fr}}`;
  function host() {
    const ov = document.getElementById('saeOv'); if (!ov) return null;
    if (!document.getElementById('saeImpCss')) { const s = document.createElement('style'); s.id = 'saeImpCss'; s.textContent = css; document.head.appendChild(s); }
    let m = ov.querySelector('.sae-modal'); if (m) m.remove();
    m = el('<div class="sae-modal"></div>'); ov.appendChild(m); return m;
  }
  function closeModal() { const m = document.querySelector('#saeOv .sae-modal'); if (m) m.remove(); if (window.SAESTUDIO && SAESTUDIO.refresh) SAESTUDIO.refresh(); }
  function allAnims() { const v = V(); const a = Object.keys(v.REQUIRED); for (const x of v.anims()) if (!a.includes(x)) a.push(x); return a; }
  function animLabel(a) { const N = window.SAESTUDIO && SAESTUDIO.ANIM_FI; return a + (fi() && N && N[a] ? ' – ' + N[a] : ''); }

  // ======================= missing-sprite table =======================
  let tableTarget = 'base';
  function openTable(target) {
    if (target) tableTarget = target;
    const v = V(), m = host(); if (!m || !v || !v.R.ready) return;
    const items = v.items();
    const targets = ['base'].concat(Object.keys(items));
    const counts = { ok: 0, missing: 0, fix: 0, mirror: 0 };
    let rows = '';
    for (const a of allAnims()) {
      const req = v.REQUIRED[a] || 0, have = v.animInfo(a) ? v.framesOf(a) : 0, n = Math.max(1, req, have);
      let tds = '';
      for (let d = 0; d < 8; d++) {
        let cells = '';
        for (let i = 0; i < n; i++) {
          const st = v.frameStatus(tableTarget, a, d, i); counts[st.state]++;
          cells += `<span class="sae-c ${st.state}" data-a="${a}" data-d="${d}" data-f="${i}" title="${esc(`${a} ${DIRS[d]} #${i + 1}: ${{ ok: T('valmis', 'ready'), missing: T('puuttuu', 'missing'), fix: T('vaatii korjausta', 'needs fixing'), mirror: T('peilattu', 'mirrored') }[st.state]}${st.why ? ' – ' + st.why : ''}`)}"></span>`;
        }
        tds += `<td><div class="sae-cells">${cells}</div></td>`;
      }
      rows += `<tr><td class="an">${esc(animLabel(a))}<br><small>${T('vaaditaan', 'required')} ${req || '–'} · ${T('piirretty', 'drawn')} ${have}</small></td>${tds}</tr>`;
    }
    m.innerHTML = `<h3>${T('Puuttuvat spritet', 'Missing sprites')}</h3>
      <div class="sae-ibar"><label>${T('Kohde', 'Target')} <select data-k="target">${targets.map(t => `<option value="${t}"${t === tableTarget ? ' selected' : ''}>${t === 'base' ? T('Hahmopohja', 'Base figure') : esc(items[t].name + ' (' + (fi() ? LAYER_FI[items[t].slot] : items[t].slot) + ')')}</option>`).join('')}</select></label>
      <button data-x="import">${T('Tuo sprite…', 'Import sprite…')}</button><button data-x="list">${T('Tuodut spritet', 'Imported sprites')} (${v.IMP.rows.size})</button><button data-x="close">${T('Sulje', 'Close')}</button></div>
      <div class="sae-ibar sae-leg"><span><i style="background:#2fbf5b"></i>${T('valmis', 'ready')} ${counts.ok}</span><span><i style="background:#d63a3a"></i>${T('puuttuu', 'missing')} ${counts.missing}</span><span><i style="background:#f2c230"></i>${T('vaatii korjausta', 'needs fixing')} ${counts.fix}</span><span><i style="background:#3a84e0"></i>${T('peilattu', 'mirrored')} ${counts.mirror}</span>
      <small style="color:#8fa6c8">${T('Klikkaa ruutua lisätäksesi spriten juuri siihen kohtaan. Vie hiiri ruudun päälle nähdäksesi syyn.', 'Click a square to add a sprite to exactly that slot. Hover for the reason.')}</small></div>
      <table class="sae-tab"><tr><th>${T('Animaatio', 'Animation')}</th>${DIRS.map(d => `<th>${d}</th>`).join('')}</tr>${rows}</table>`;
    m.onclick = e => {
      const c = e.target.closest('.sae-c'); if (c) return openImport({ kind: tableTarget === 'base' ? 'base' : 'clothing', item: tableTarget === 'base' ? '' : tableTarget, slot: tableTarget === 'base' ? 'base' : items[tableTarget].slot, anim: c.dataset.a, dir: +c.dataset.d, frame: +c.dataset.f });
      const x = e.target.dataset.x; if (x === 'close') closeModal(); if (x === 'import') openImport({}); if (x === 'list') openList();
    };
    m.onchange = e => { if (e.target.dataset.k === 'target') openTable(e.target.value); };
  }

  // ======================= import form =======================
  const F = { layer: 'base', item: '', newItem: '', itemName: '', fxType: 'snowball', anim: 'idle', newAnim: '', dir: 4, frame: 0, ms: 0,
    game: null, master: null, hide: null, gameName: '', masterName: '', makeGame: true, scale: 0, dx: 0, dy: 0, clean: true, anchors: {}, pick: 'head', msgs: [] };
  function openImport(pre) {
    const v = V(); if (!v || !v.R.ready) return;
    if (pre.anim) F.anim = pre.anim; if (pre.dir != null) F.dir = pre.dir; if (pre.frame != null) F.frame = pre.frame;
    if (pre.kind === 'clothing') { F.layer = pre.slot; F.item = pre.item; } else if (pre.kind === 'base') F.layer = 'base';
    const A = v.animInfo(F.anim); if (!F.ms) F.ms = A ? A.frameMs : 120;
    F.game = F.master = F.hide = null; F.gameName = F.masterName = ''; F.anchors = {}; F.msgs = [];
    formUI();
  }
  function anim() { return F.anim === '__new' ? (F.newAnim || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_') : F.anim; }
  function item() { return F.item === '__new' ? (F.newItem || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_') : F.item; }
  function canvasSize() { return [V().LYING.has(anim()) ? 96 : 64, 110]; }
  function formUI() {
    const v = V(), m = host(); if (!m) return;
    const its = v.items(), slotItems = Object.keys(its).filter(id => its[id].slot === F.layer);
    const sel = (k, list, cur, lab) => `<label><span>${lab}</span><select data-k="${k}">${list.map(([val, t]) => `<option value="${esc(val)}"${String(val) === String(cur) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    const [cw, ch] = canvasSize();
    m.innerHTML = `<h3>${T('Tuo sprite', 'Import sprite')}</h3>
      <div class="sae-ibar"><button data-x="table">${T('Puuttuvat spritet', 'Missing sprites')}</button><button data-x="list">${T('Tuodut spritet', 'Imported sprites')} (${v.IMP.rows.size})</button><button data-x="close">${T('Sulje', 'Close')}</button></div>
      <div class="sae-form"><div>
        ${sel('layer', LAYERS.map(l => [l, fi() ? LAYER_FI[l] : l]), F.layer, T('Grafiikkakerros', 'Layer'))}
        ${F.layer !== 'base' && F.layer !== 'effect' ? sel('item', slotItems.map(id => [id, its[id].name]).concat([['__new', T('+ uusi vaatekappale…', '+ new garment…')]]), F.item || (slotItems[0] || '__new'), T('Vaatekappale', 'Garment')) : ''}
        ${F.item === '__new' && F.layer !== 'base' && F.layer !== 'effect' ? `<label><span>${T('Tunniste', 'Id')}</span><input data-k="newItem" value="${esc(F.newItem)}" placeholder="beanie_red"></label><label><span>${T('Nimi', 'Name')}</span><input data-k="itemName" value="${esc(F.itemName)}" placeholder="Red beanie"></label>` : ''}
        ${F.layer === 'effect' ? sel('fxType', FX.map(x => [x, x]), F.fxType, T('Efektin tyyppi', 'Effect type')) : ''}
        ${sel('anim', allAnims().map(a => [a, animLabel(a)]).concat([['__new', T('+ uusi animaatio…', '+ new animation…')]]), F.anim, T('Animaatio', 'Animation'))}
        ${F.anim === '__new' ? `<label><span>${T('Tunniste', 'Id')}</span><input data-k="newAnim" value="${esc(F.newAnim)}" placeholder="wave"></label>` : ''}
        ${sel('dir', DIRS.map((d, i) => [i, d]), F.dir, T('Kuvakulma', 'Direction'))}
        <label><span>${T('Ruutu (0 = ensimmäinen)', 'Frame (0 = first)')}</span><input type="number" min="0" max="63" data-k="frame" value="${F.frame}" style="width:70px"></label>
        <label><span>${T('Ruudun kesto', 'Frame duration')}</span><input type="number" min="16" max="5000" data-k="ms" value="${F.ms}" style="width:80px"> ms</label>
        <label><span>${T('Peliversio', 'Game version')} (${cw}×${ch})</span><input type="file" accept="image/png" data-k="gameFile"></label>
        <label><span>${T('Alkuperäinen kuva', 'Original image')}</span><input type="file" accept="image/png" data-k="masterFile"></label>
        ${F.layer !== 'base' && F.layer !== 'effect' ? `<label><span>${T('Peittomaski (valinn.)', 'Body mask (optional)')}</span><input type="file" accept="image/png" data-k="hideFile"></label>` : ''}
        <label><input type="checkbox" data-k="makeGame"${F.makeGame ? ' checked' : ''}> ${T('Tee peliversio alkuperäisestä, jos peliversiota ei ole', 'Make the game version from the original when none is given')}</label>
        <label><span>${T('Mittakaava (alk. → peli)', 'Scale (original → game)')}</span><input type="number" step="0.001" data-k="scale" value="${F.scale || defaultScale().toFixed(4)}" style="width:90px"></label>
        <label><span>${T('Siirto peliversiossa', 'Offset in the game version')}</span>x <input type="number" data-k="dx" value="${F.dx}" style="width:52px"> y <input type="number" data-k="dy" value="${F.dy}" style="width:52px"></label>
        <label><input type="checkbox" data-k="clean"${F.clean ? ' checked' : ''}> ${T('Puhdista läpinäkyvyys (alpha 0 tai 255)', 'Clean transparency (alpha 0 or 255)')}</label>
        <h4 style="margin:10px 0 4px;color:#7fd8f0">${T('Ankkuripisteet (pelikoko)', 'Anchor points (game size)')}</h4>
        <div class="sae-ibar"><button data-x="auto">${T('Tunnista automaattisesti', 'Detect automatically')}</button><small style="color:#8fa6c8">${T('tai valitse piste ja klikkaa esikatselua', 'or pick a point and click the preview')}</small></div>
        <div class="sae-anc">${ANCHORS.map(a => { const p = F.anchors[a]; return `<label><input type="radio" name="pick" data-k="pick" value="${a}"${F.pick === a ? ' checked' : ''}>${a}<input type="number" data-an="${a}" data-i="0" value="${p ? p[0] : ''}"><input type="number" data-an="${a}" data-i="1" value="${p ? p[1] : ''}"></label>`; }).join('')}</div>
      </div><div>
        <div class="sae-prev" id="saeImpPrev"></div>
        <div class="sae-msg" id="saeImpMsg"></div>
        <div class="sae-ibar" style="margin-top:10px"><button class="pri" data-x="save">${T('Tallenna järjestelmään', 'Save into the system')}</button></div>
      </div></div>`;
    m.onclick = onClick; m.onchange = onChange; m.oninput = e => { if (e.target.dataset.an) onChange(e); };
    preview();
  }
  function defaultScale() {   // the idle drawing of this direction decides the master → game scale
    const v = V(), D = v.R.meta.animations.idle.directions[v.DIRN[F.dir]], r = D && D.frames && D.frames[0];
    return r && r.masterScale ? 1 / r.masterScale : 0.0667;
  }
  function readFile(file) { return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); res(c); }; im.onerror = rej; im.src = fr.result; }; fr.onerror = rej; fr.readAsDataURL(file); }); }
  function cleanAlpha(c) { const g = c.getContext('2d'), id = g.getImageData(0, 0, c.width, c.height), d = id.data; let n = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] && d[i] < 255) n++; d[i] = d[i] >= 128 ? 255 : 0; if (!d[i]) { d[i - 1] = d[i - 2] = d[i - 3] = 0; } } g.putImageData(id, 0, 0); return n; }
  const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  /** original → game size: majority colour per cell, the outline wins at ~30 %, skin snapped to the key ramp (base only) */
  function toGame(src, s, kind) {
    const W = src.width, H = src.height, d = src.getContext('2d').getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] >= 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const ow = Math.max(1, Math.round((x1 - x0 + 1) * s)), oh = Math.max(1, Math.round((y1 - y0 + 1) * s));
    const out = document.createElement('canvas'); out.width = ow; out.height = oh; const og = out.getContext('2d'), oid = og.createImageData(ow, oh), od = oid.data;
    const skin = (S.SKIN.base || []).map(hex2), keys = S.KEY.skin.map(hex2), OUTL = [0x1b, 0x22, 0x35];
    for (let cy = 0; cy < oh; cy++) for (let cx = 0; cx < ow; cx++) {
      const sx0 = x0 + Math.floor(cx / s), sx1 = Math.max(sx0 + 1, x0 + Math.floor((cx + 1) / s)), sy0 = y0 + Math.floor(cy / s), sy1 = Math.max(sy0 + 1, y0 + Math.floor((cy + 1) / s));
      let tot = 0, op = 0, dark = 0; const buck = new Map();
      for (let y = sy0; y < Math.min(sy1, H); y++) for (let x = sx0; x < Math.min(sx1, W); x++) {
        const p = (y * W + x) * 4; tot++; if (d[p + 3] < 128) continue; op++;
        const r = d[p], g = d[p + 1], b = d[p + 2], lum = .299 * r + .587 * g + .114 * b;
        if (lum < (kind === 'base' ? 95 : 28)) { dark++; continue; }
        const k = (r >> 4) << 8 | (g >> 4) << 4 | (b >> 4); const e = buck.get(k) || [0, 0, 0, 0]; e[0]++; e[1] += r; e[2] += g; e[3] += b; buck.set(k, e);
      }
      const q = (cy * ow + cx) * 4; if (op * 2 < tot) continue;
      let col;
      if (dark * 2.6 >= Math.max(0, ...[...buck.values()].map(e => e[0])) && dark) col = kind === 'base' ? OUTL : [10, 10, 14];
      else { let best = null; for (const e of buck.values()) if (!best || e[0] > best[0]) best = e; col = [best[1] / best[0], best[2] / best[0], best[3] / best[0]].map(Math.round); }
      if (kind === 'base') { let bi = -1, bd = 1e9; skin.forEach((c, i) => { const dd = Math.abs(c[0] - col[0]) + Math.abs(c[1] - col[1]) + Math.abs(c[2] - col[2]); if (dd < bd) { bd = dd; bi = i; } }); if (bd < 45) col = keys[bi]; }
      od[q] = col[0]; od[q + 1] = col[1]; od[q + 2] = col[2]; od[q + 3] = 255;
    }
    og.putImageData(oid, 0, 0);
    return { piece: out, x0, y0, W, H };
  }
  function hipX(c) {   // centre of the white shorts, else of the figure
    const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data; let sx = 0, n = 0, ax = 0, an = 0, ymin = H, ymax = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = (y * W + x) * 4; if (d[p + 3] < 128) continue; ax += x; an++; if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
    for (let y = Math.round(ymin + (ymax - ymin) * .45); y <= ymax; y++) for (let x = 0; x < W; x++) { const p = (y * W + x) * 4; if (d[p + 3] >= 128 && d[p] > 205 && d[p + 1] > 205 && d[p + 2] > 205) { sx += x; n++; } }
    return n > 20 ? sx / n : an ? ax / an : W / 2;
  }
  /** build the game-size canvas from the original, placed on the ground anchor */
  function gameFromMaster() {
    if (!F.master) return null;
    const v = V(), [cw, ch] = canvasSize(), s = +F.scale || defaultScale(), kind = F.layer === 'base' ? 'base' : 'other';
    const r = toGame(F.master, s, kind); if (!r) return null;
    const G = document.createElement('canvas'); G.width = cw; G.height = ch; const g = G.getContext('2d');
    const [MW, MH] = v.R.meta.masterCanvas, [MFX, MFY] = v.R.meta.masterGround, GFX = cw / 2, GFY = 104;
    let ox, oy;
    if (F.master.width === MW && F.master.height === MH) { ox = Math.round(GFX + (r.x0 - MFX) * s); oy = Math.round((GFY - 1) + (r.y0 - (MFY - 1)) * s); }   // already on the master canvas
    else if (kind === 'base') { ox = Math.round(GFX - (hipX(F.master) - r.x0) * s); oy = (GFY - 1) - (r.piece.height - 1); }                                // a loose drawing: shorts on the centre line, feet on the ground
    else { ox = Math.round((cw - r.piece.width) / 2); oy = (GFY - 1) - (r.piece.height - 1); }
    g.drawImage(r.piece, ox + (+F.dx || 0), oy + (+F.dy || 0));
    return G;
  }
  function currentGame() { return F.game || (F.makeGame ? gameFromMaster() : null); }
  function autoAnchors(G) {
    const W = G.width, H = G.height, d = G.getContext('2d').getImageData(0, 0, W, H).data, on = (x, y) => d[(y * W + x) * 4 + 3] > 0;
    const A = { root: [W / 2, 104], ground: [W / 2, 104] };
    let y0 = -1, y1 = -1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y)) { if (y0 < 0) y0 = y; y1 = y; }
    if (y0 < 0) return A;
    const wrow = y => { let a = -1, b = -1; for (let x = 0; x < W; x++) if (on(x, y)) { if (a < 0) a = x; b = x; } return a < 0 ? [0, -1, -1] : [b - a + 1, a, b]; };
    const Hh = y1 - y0; let mx = y0, mw = 0; for (let y = y0; y < y0 + Hh * .45; y++) { const w = wrow(y)[0]; if (w > mw) { mw = w; mx = y; } }
    let nk = mx, nw = 1e9; for (let y = mx; y < y0 + Hh * .55; y++) { const w = wrow(y)[0]; if (w && w < nw) { nw = w; nk = y; } }
    const hr = wrow(mx), cx = Math.round((hr[1] + hr[2]) / 2);
    A.head = [cx, Math.round((y0 + nk) / 2)]; A.hair = A.head.slice(); A.hat = [cx, y0];
    const nr = wrow(nk); A.neck = [Math.round((nr[1] + nr[2]) / 2), nk];
    let hipY = -1, hx = 0, hn = 0; for (let y = nk; y <= y1; y++) for (let x = 0; x < W; x++) { const p = (y * W + x) * 4; if (d[p + 3] && d[p] > 215 && d[p + 1] > 215 && d[p + 2] > 215) { if (hipY < 0) hipY = y; hx += x; hn++; } }
    if (hipY >= 0) A.hip = [Math.round(hx / hn), hipY];
    const xs = []; for (let x = 0; x < W; x++) if (on(x, y1) || on(x, y1 - 1)) xs.push(x);
    if (xs.length) { let gap = xs.findIndex((x, i) => i && x - xs[i - 1] > 1); if (gap > 0) { A.footL = [Math.round((xs[0] + xs[gap - 1]) / 2), y1]; A.footR = [Math.round((xs[gap] + xs[xs.length - 1]) / 2), y1]; } else A.footL = A.footR = [Math.round((xs[0] + xs[xs.length - 1]) / 2), y1]; }
    if (A.hip) { let L = [W, 0], Rr = [-1, 0]; for (let y = nk + 3; y < Math.min(y1, A.hip[1] + 8); y++) { const r = wrow(y); if (r[1] >= 0 && r[1] < L[0]) L = [r[1], y]; if (r[2] > Rr[0]) Rr = [r[2], y]; } A.handL = [L[0] + 2, L[1]]; A.handR = [Rr[0] - 2, Rr[1]]; A.snowball = A.handR.slice(); A.cocoa = A.handR.slice(); }
    A.back = A.neck.slice(); A.effect = A.head.slice(); A.basketball = [A.head[0], A.head[1] + 16];
    for (const k in A) A[k] = [Math.round(A[k][0]), Math.round(A[k][1])];
    return A;
  }
  function validate(G) {
    const v = V(), msgs = [], ok = t => msgs.push(['ok', '✓ ' + t]), bad = t => msgs.push(['bad', '✗ ' + t]), warn = t => msgs.push(['warn', '! ' + t]);
    const a = anim(), [cw, ch] = canvasSize();
    if (!a) bad(T('animaation tunniste puuttuu', 'animation id missing'));
    if (F.layer !== 'base' && F.layer !== 'effect' && !item()) bad(T('vaatekappaleen tunniste puuttuu', 'garment id missing'));
    if (!G) { bad(T('ei peliversiota (lisää peliversio tai alkuperäinen kuva)', 'no game version (add a game version or an original)')); return msgs; }
    if (G.width !== cw || G.height !== ch) bad(`${T('koko', 'size')} ${G.width}×${G.height} ≠ ${cw}×${ch}`); else ok(`${T('koko', 'size')} ${cw}×${ch}`);
    const an = v.analyse(G.getContext('2d').getImageData(0, 0, G.width, G.height));
    if (an.empty) { bad(T('tyhjä kuva', 'empty image')); return msgs; }
    an.semi ? bad(`${an.semi} ${T('puoliläpinäkyvää pikseliä', 'semi-transparent pixels')}`) : ok(T('ei puoliläpinäkyviä pikseleitä', 'no semi-transparent pixels'));
    (an.x0 === 0 || an.y0 === 0 || an.x1 === an.W - 1 || an.y1 === an.H - 1) ? bad(T('pikseleitä kanvaasin reunassa', 'pixels on the canvas edge')) : ok(T('ei reunakosketusta', 'clear of the edges'));
    an.loose ? bad(`${an.loose} ${T('irrallista pikseliä', 'loose pixels')}`) : ok(T('ei irrallisia pikseleitä', 'no loose pixels'));
    if (F.layer === 'base') {
      if (['idle', 'walk', 'run', 'snow_hold', 'snow_aim', 'snow_throw', 'basketball_hold', 'basketball_shoot', 'cocoa_drink', 'wave', 'basketball_dribble'].includes(a)) (an.y1 === 103 ? ok(T('jalat maaviivalla (y 103)', 'feet on the ground line (y 103)')) : bad(`${T('jalat y', 'feet at y')} ${an.y1}, ${T('maaviiva y 103', 'ground line y 103')}`));
      if (a === 'idle') (an.height === 81 ? ok(T('paljaan hahmon korkeus 81 px', 'bare figure 81 px tall')) : bad(`${T('paljaan hahmon korkeus', 'bare figure height')} ${an.height} px ≠ 81`));
      const ref = (() => { try { const D = v.R.meta.animations.idle.directions[v.DIRN[F.dir]]; const own = D.source === 'own' ? D : v.R.meta.animations.idle.directions[{ sw: 'se', w: 'e', nw: 'ne' }[v.DIRN[F.dir]] || 'e']; const r = own.frames[0], [x, y, w, h] = v.R.meta.atlas.rects[r.atlas], c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(v.R.atlasBase, x, y, w, h, 0, 0, w, h); return v.analyse(c.getContext('2d').getImageData(0, 0, w, h)).headW; } catch (e) { return 0; } })();
      if (ref && ['idle', 'walk', 'run', 'snow_pickup', 'snow_hold', 'basketball_hold', 'cocoa_drink'].includes(a)) (Math.abs(an.headW - ref) <= 3 ? ok(`${T('pään koko vastaa pohjaa', 'head size matches the base')} (${an.headW}/${ref} px)`) : bad(`${T('pään leveys', 'head width')} ${an.headW} px, ${T('pohjassa', 'base')} ${ref} px`));
    }
    if (an.colours > 40) warn(`${an.colours} ${T('väriä', 'colours')}`);
    if (!F.master) warn(T('alkuperäistä kuvaa ei annettu – vain peliversio tallennetaan', 'no original given – only the game version is stored'));
    const miss = ['root', 'ground'].filter(k => !F.anchors[k]); if (miss.length && F.layer === 'base') warn(T('ankkurit puuttuvat: ', 'anchors missing: ') + miss.join(', '));
    const ex = F.layer === 'base' ? v.frameStatus('base', a, F.dir, F.frame) : null;
    if (ex && ex.state === 'ok' || ex && ex.state === 'fix') warn(T('korvaa nykyisen ruudun tässä kohdassa', 'replaces the current frame in this slot'));
    return msgs;
  }
  function preview() {
    const box = document.getElementById('saeImpPrev'), mb = document.getElementById('saeImpMsg'); if (!box) return;
    const v = V(), G = currentGame(), z = 4;
    box.innerHTML = '';
    const make = (label, draw, w, h, plain) => { const c = document.createElement('canvas'); c.width = w * z; c.height = h * z; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      for (let y = 0; y < c.height; y += 8) for (let x = 0; x < c.width; x += 8) { g.fillStyle = ((x + y) / 8) % 2 ? '#d7e2ef' : '#f4f8fc'; g.fillRect(x, y, 8, 8); }
      draw(g); g.strokeStyle = '#ff2fd0'; g.strokeRect(.5, .5, c.width - 1, c.height - 1);
      if (!plain) { g.fillStyle = 'rgba(255,80,80,.8)'; g.fillRect(0, 104 * z, c.width, 2); }
      if (!plain) for (const k in F.anchors) { const p = F.anchors[k]; g.fillStyle = k === F.pick ? '#ff2d55' : '#007aff'; g.fillRect(p[0] * z, p[1] * z, z, z); }
      const f = el(`<figure style="margin:0;text-align:center;color:#8fa6c8;font-size:11px"></figure>`); f.appendChild(c); f.appendChild(el(`<figcaption>${label}</figcaption>`)); box.appendChild(f); return c; };
    const [cw, ch] = canvasSize();
    if (G) {
      const c1 = make(T('Peliversio', 'Game version'), g => g.drawImage(G, 0, 0, G.width * z, G.height * z), cw, ch);
      c1.onclick = e => { const r = c1.getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) / (r.width / cw)), y = Math.floor((e.clientY - r.top) / (r.height / ch)); F.anchors[F.pick] = [x, y]; const ins = document.querySelectorAll(`[data-an="${F.pick}"]`); if (ins[0]) { ins[0].value = x; ins[1].value = y; } preview(); };
      // in context: the base figure of this slot with the new piece (or the new frame with the current outfit)
      const st = window.SAESTUDIO && SAESTUDIO.state;
      if (F.layer !== 'base') {
        const b = v.render({ skin: 'base', items: {} }, { anim: anim(), dir: F.dir, frame: F.frame, mode: 'game', hidden: new Set(['effects']) });
        make(T('Hahmon päällä', 'On the figure'), g => { g.drawImage(b, 0, 0, b.width * z, b.height * z); g.drawImage(G, 0, 0, G.width * z, G.height * z); }, Math.max(cw, b.width), ch);
      }
    }
    if (F.master) { const sc = Math.min(1, 440 / F.master.height), w = F.master.width * sc / z, h = F.master.height * sc / z; make(T('Alkuperäinen', 'Original') + ` ${F.master.width}×${F.master.height}`, g => g.drawImage(F.master, 0, 0, w * z, h * z), w, h, true); }
    const msgs = validate(G); F.msgs = msgs;
    mb.innerHTML = msgs.map(([c, t]) => `<span class="${c}">${esc(t)}</span>`).join('\n') || T('Valitse kuva.', 'Choose an image.');
  }
  async function onChange(e) {
    const t = e.target, k = t.dataset.k;
    if (t.dataset.an) { const a = t.dataset.an, i = +t.dataset.i, p = F.anchors[a] || [0, 0]; if (t.value === '') { delete F.anchors[a]; } else { p[i] = Math.round(+t.value); F.anchors[a] = p; } preview(); return; }
    if (!k) return;
    if (k === 'gameFile' || k === 'masterFile' || k === 'hideFile') {
      const file = t.files && t.files[0]; if (!file) return;
      const c = await readFile(file); let semi = 0; if (F.clean) semi = cleanAlpha(c);
      if (k === 'gameFile') { F.game = c; F.gameName = file.name; } else if (k === 'masterFile') { F.master = c; F.masterName = file.name; } else F.hide = c;
      if (semi) F.cleaned = (F.cleaned || 0) + semi;
      const G = currentGame(); if (G && !Object.keys(F.anchors).length) F.anchors = autoAnchors(G);
      formUI(); return;
    }
    if (t.type === 'checkbox') F[k] = t.checked; else if (k === 'pick') F.pick = t.value; else if (['dir', 'frame', 'ms', 'dx', 'dy', 'scale'].includes(k)) F[k] = +t.value; else F[k] = t.value;
    if (k === 'layer') { F.item = ''; if (F.layer !== 'base' && F.layer !== 'effect') { const its = V().items(); F.item = Object.keys(its).find(id => its[id].slot === F.layer) || '__new'; } }
    if (k === 'anim' && F.anim !== '__new') { const A = V().animInfo(F.anim); F.ms = A ? A.frameMs : F.ms; }
    if (['layer', 'item', 'anim', 'dir'].includes(k)) formUI(); else preview();
  }
  async function onClick(e) {
    const x = e.target.dataset.x; if (!x) return;
    if (x === 'close') return closeModal();
    if (x === 'table') return openTable();
    if (x === 'list') return openList();
    if (x === 'auto') { const G = currentGame(); if (G) { F.anchors = autoAnchors(G); formUI(); } return; }
    if (x === 'save') {
      const G = currentGame(), msgs = validate(G);
      if (msgs.some(m => m[0] === 'bad')) { preview(); document.getElementById('saeImpMsg').insertAdjacentHTML('afterbegin', `<span class="bad">${T('Korjaa virheet ennen tallennusta.', 'Fix the errors before saving.')}</span>\n`); return; }
      const v = V(), [cw] = canvasSize();
      const kind = F.layer === 'base' ? 'base' : F.layer === 'effect' ? 'effect' : 'clothing';
      const e2 = { kind, anim: anim(), dir: v.DIRN[F.dir], frame: F.frame | 0, ms: F.ms | 0, anchors: F.anchors, ground: [cw / 2, 104],
        slot: kind === 'clothing' ? F.layer : kind, item: kind === 'clothing' ? item() : '', itemName: F.itemName || '', fxType: F.fxType,
        gamePng: G.toDataURL('image/png'), masterPng: F.master ? F.master.toDataURL('image/png') : null, hidePng: F.hide ? F.hide.toDataURL('image/png') : null,
        masterScale: F.master ? +(1 / (+F.scale || defaultScale())).toFixed(4) : null, name: F.gameName || F.masterName || '', folder: FOLDER[F.layer] || '' };
      try { await v.IMP.add(e2); } catch (err) { document.getElementById('saeImpMsg').insertAdjacentHTML('afterbegin', `<span class="bad">${esc(String(err))}</span>\n`); return; }
      if (window.SAESTUDIO) { const st = SAESTUDIO.state; st.anim = e2.anim; st.dir = F.dir; st.frame = e2.frame; st.play = false; if (kind === 'clothing' && st.outfit.items) st.outfit.items[F.layer] = e2.item; }
      openTable(kind === 'clothing' ? e2.item : 'base');
    }
  }

  // ======================= imported list + package =======================
  function openList() {
    const v = V(), m = host(); if (!m) return;
    const L = v.IMP.list();
    m.innerHTML = `<h3>${T('Tuodut spritet', 'Imported sprites')} (${L.length})</h3>
      <div class="sae-ibar"><button data-x="export" class="pri">${T('Vie tuontipaketti (JSON)', 'Export import package (JSON)')}</button><label>${T('Tuo paketti', 'Load package')} <input type="file" accept="application/json,.json" data-k="pkg"></label><button data-x="table">${T('Puuttuvat spritet', 'Missing sprites')}</button><button data-x="import">${T('Tuo sprite…', 'Import sprite…')}</button><button data-x="close">${T('Sulje', 'Close')}</button></div>
      <small style="color:#8fa6c8">${T('Tuodut spritet ovat tallessa tässä selaimessa ja näkyvät studiossa heti. Viemällä paketin ne saadaan pysyvästi pelin tiedostoihin (tools/merge_imports.py).', 'Imported sprites are kept in this browser and show in the Studio at once. Export the package to merge them into the game files for good (tools/merge_imports.py).')}</small>
      <table class="sae-tab" style="margin-top:8px"><tr><th>${T('Tyyppi', 'Kind')}</th><th>${T('Kohde', 'Target')}</th><th>${T('Animaatio', 'Animation')}</th><th>${T('Suunta', 'Dir')}</th><th>#</th><th>ms</th><th>${T('Alkuperäinen', 'Original')}</th><th>${T('Tiedosto', 'File')}</th><th></th></tr>
      ${L.map(e => `<tr><td>${esc(e.kind)}</td><td>${esc(e.item || e.fxType || '')}</td><td>${esc(e.anim)}</td><td>${esc(e.dir.toUpperCase())}</td><td>${e.frame}</td><td>${e.ms || ''}</td><td>${e.masterPng ? '✓' : '–'}</td><td>${esc(e.name || '')}</td><td><button class="del" data-del="${esc(e.key)}">${T('Poista', 'Remove')}</button></td></tr>`).join('')}</table>`;
    m.onclick = async e => {
      const x = e.target.dataset.x, del = e.target.dataset.del;
      if (del) { await v.IMP.remove(del); return openList(); }
      if (x === 'close') closeModal(); if (x === 'table') openTable(); if (x === 'import') openImport({});
      if (x === 'export') { const blob = new Blob([JSON.stringify(v.IMP.exportPackage())], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `snowstorm_avatar_import_${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove(); }
    };
    m.onchange = async e => {
      if (e.target.dataset.k !== 'pkg') return; const f = e.target.files[0]; if (!f) return;
      try { const j = JSON.parse(await f.text()); for (const s of j.sprites || []) { delete s.key; await v.IMP.add(s); } } catch (err) { alert(String(err)); }
      openList();
    };
  }

  window.SAEIMPORT = { openTable, openImport, openList, toGame, autoAnchors, validate, F };
})();
