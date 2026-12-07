/* Avatar Studio – FigureData / FigureMap editor.
 * Edits the garment catalogue (sets, parts, palettes, colourable regions, hidden body parts, compatibility, rarity,
 * unlock rules) and the graphics libraries, previews any figure string in 8 directions and every animation, lists missing
 * graphics, keeps a draft in this browser and exports FigureData.json / FigureMap.json.
 * Adding a garment needs no change to the render code: data + imported sprites are enough.
 */
(function () {
  'use strict';
  const V = () => window.SAV, FG = () => window.SAVFIG;
  const fi = () => typeof LANG !== 'undefined' && LANG === 'fi';
  const T = (f, e) => fi() ? f : e;
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function el(h) { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; }
  const css = `.sae-fe{display:grid;grid-template-columns:230px minmax(320px,460px) 1fr;gap:14px}
.sae-fe .col{background:#111c30;border:2px solid #22355a;border-radius:8px;padding:8px;min-width:0}
.sae-fe h4{margin:8px 0 4px;color:#7fd8f0;font:400 14px 'Ubuntu Condensed',Ubuntu,sans-serif;text-transform:uppercase;letter-spacing:.04em}
.sae-fe .set{display:block;width:100%;text-align:left;margin:2px 0}.sae-fe .set small{color:#8fa6c8}
.sae-fe label{display:flex;gap:6px;align-items:center;margin:3px 0;flex-wrap:wrap}.sae-fe label>span{min-width:110px;color:#8fa6c8}
.sae-fe input[type=number]{width:64px}.sae-fe .part{border:1px solid #2e4b7c;border-radius:6px;padding:6px;margin:6px 0}
.sae-fe .chips{display:flex;flex-wrap:wrap;gap:4px}.sae-fe .chips label{background:#0d1626;border:1px solid #2e4b7c;border-radius:6px;padding:1px 5px;margin:0}
.sae-fe .sw{width:20px;height:20px;border-radius:4px;border:2px solid #0d1626;display:inline-block;vertical-align:middle;cursor:pointer}.sae-fe .sw.on{outline:2px solid #5aeeff}
.sae-fe .prev{display:flex;flex-wrap:wrap;gap:6px}.sae-fe .prev figure{margin:0;text-align:center;color:#8fa6c8;font-size:11px}.sae-fe .prev canvas{image-rendering:pixelated;border:1px solid #2e4b7c;background:#e8f1fb}
.sae-fe .msg{font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap}.sae-fe .ok{color:#7ff0a8}.sae-fe .bad{color:#ff9b8a}.sae-fe .warn{color:#ffd23f}
@media (max-width:1100px){.sae-fe{grid-template-columns:1fr}}`;
  const E = { sel: 'ch-300', figure: '', anim: 'idle', dir: 4, pal: 'fabric', msg: '' };

  function host() {
    const ov = document.getElementById('saeOv'); if (!ov) return null;
    if (!document.getElementById('saeFeCss')) { const s = document.createElement('style'); s.id = 'saeFeCss'; s.textContent = css; document.head.appendChild(s); }
    let m = ov.querySelector('.sae-modal'); if (m) m.remove();
    m = el('<div class="sae-modal"></div>'); ov.appendChild(m); return m;
  }
  const FD = () => V().FIG.data, FM = () => V().FIG.map;
  function saveDraft() {
    try { localStorage.setItem('sae.figuredata.draft', JSON.stringify(FD())); } catch (e) { E.msg = String(e); }
    const libs = {}; for (const k in FM().libraries) if (FM().libraries[k].draft) libs[k] = FM().libraries[k];
    try { localStorage.setItem('sae.figuremap.libs', JSON.stringify(libs)); } catch (e) { /* ignore */ }
    V().FIG.draft = true; V().changed();
  }
  function download(name, obj) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  function libList() { const s = new Set(Object.keys(FM().libraries)); for (const k of V().IMP.rows.values()) if (k.kind === 'clothing') s.add(k.item); return [...s].filter(l => l !== 'base_figure').sort(); }
  function wornFigure() {
    if (E.figure) return E.figure;
    const s = FD().sets[E.sel]; const base = 'hd-100-1';
    if (!s || s.category === 'hd') return base;
    return base + '.' + [s.category, s.id].join('-');
  }
  /** how complete each library is: frames present per action × direction (frame 0) */
  function coverage(lib) {
    const v = V(), out = { have: 0, total: 0, byAnim: {} };
    for (const a of Object.keys(v.REQUIRED)) {
      let n = 0; for (let d = 0; d < 8; d++) if (v.mapRec(lib, a, v.DIRN[d], 0) || v.clothRec(lib, a, v.DIRN[d], 0)) n++;
      out.byAnim[a] = n; out.have += n; out.total += 8;
    }
    return out;
  }
  function regionRef(lib, lo, hi) {   // median luminance of the region in the library's game frames
    const v = V(), vals = [];
    const L = FM().libraries[lib]; if (!L) return null;
    for (const a in L.assets) for (const d in L.assets[a]) for (const r of L.assets[a][d].frames || []) {
      if (!r) continue; const rc = v.R.cloth.atlas.rects[r.key]; if (!rc) continue;
      const c = document.createElement('canvas'); c.width = rc[2]; c.height = rc[3]; const g = c.getContext('2d'); g.drawImage(v.R.atlasCloth, rc[0], rc[1], rc[2], rc[3], 0, 0, rc[2], rc[3]);
      const d = g.getImageData(0, 0, rc[2], rc[3]).data;
      for (let i = 0; i < d.length; i += 4) { if (!d[i + 3] || (d[i] === 0x1b && d[i + 1] === 0x22 && d[i + 2] === 0x35)) continue; const l = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; if (l >= lo && l <= hi) vals.push(l); }
    }
    if (!vals.length) return null; vals.sort((a, b) => a - b); return Math.round(vals[vals.length >> 1] * 10) / 10;
  }

  function open() { const v = V(); if (!v || !v.R.ready || !FD()) return; ui(); }
  function ui() {
    const m = host(), fd = FD(), v = V(); if (!m) return;
    const cats = fd.categories, set = fd.sets[E.sel];
    const L = (k) => fi() ? (cats[k].nameFi || cats[k].name) : cats[k].name;
    // ---- left: catalogue
    let left = `<h4>${T('Vaatteet', 'Garments')}</h4>`;
    for (const c in cats) {
      const ids = Object.keys(fd.sets).filter(id => fd.sets[id].category === c);
      left += `<div style="margin-top:6px;color:#8fa6c8">${esc(c)} · ${esc(L(c))}</div>` + ids.map(id => `<button class="set${id === E.sel ? ' on' : ''}" data-set="${esc(id)}">${esc(id)} <small>${esc(fi() ? fd.sets[id].nameFi || fd.sets[id].name : fd.sets[id].name)} · ${esc(fd.sets[id].rarity || 'common')}</small></button>`).join('');
    }
    left += `<h4>${T('Uusi vaate', 'New garment')}</h4><label><select data-k="newcat">${Object.keys(cats).filter(c => c !== 'hd').map(c => `<option value="${c}">${c} – ${esc(L(c))}</option>`).join('')}</select><button data-x="new">${T('Luo', 'Create')}</button></label>
      <h4>${T('Tiedostot', 'Files')}</h4>
      <div class="sae-ibar" style="flex-direction:column;align-items:stretch">
        <button data-x="save" class="pri">${T('Tallenna luonnos', 'Save draft')}</button>
        <button data-x="expfd">${T('Vie FigureData.json', 'Export FigureData.json')}</button>
        <button data-x="expfm">${T('Vie FigureMap.json', 'Export FigureMap.json')}</button>
        <label>${T('Tuo JSON', 'Load JSON')} <input type="file" accept=".json" data-k="load"></label>
        <button data-x="reset" class="del">${T('Hylkää luonnos', 'Discard draft')}</button>
        <button data-x="close">${T('Sulje', 'Close')}</button></div>
      <small style="color:#8fa6c8">${v.FIG.draft ? T('Luonnos käytössä tässä selaimessa.', 'A draft is active in this browser.') : T('Käytössä julkaistu versio.', 'Using the published version.')}</small>`;
    // ---- middle: set editor
    let mid = '';
    if (set) {
      const U = set.unlock || { type: 'free' };
      mid = `<h4>${esc(E.sel)} – ${T('perustiedot', 'basics')}</h4>
        <label><span>ID</span><input type="number" data-f="id" value="${set.id}"> <small style="color:#8fa6c8">${T('tunniste', 'key')} ${esc(set.category)}-${set.id}</small></label>
        <label><span>${T('Kategoria', 'Category')}</span><b>${esc(set.category)}</b> ${esc(L(set.category))}</label>
        <label><span>${T('Nimi (en)', 'Name (en)')}</span><input data-f="name" value="${esc(set.name)}"></label>
        <label><span>${T('Nimi (fi)', 'Name (fi)')}</span><input data-f="nameFi" value="${esc(set.nameFi)}"></label>
        <label><span>${T('Harvinaisuus', 'Rarity')}</span><select data-f="rarity">${Object.keys(fd.rarities).map(r => `<option${r === set.rarity ? ' selected' : ''}>${r}</option>`).join('')}</select>
          ${set.rarity === 'ltd' ? `${T('määrä', 'limit')} <input type="number" data-f="ltd.limit" value="${(set.ltd || {}).limit || 100}"> ${T('sarja', 'series')} <input data-f="ltd.series" value="${esc((set.ltd || {}).series)}" style="width:110px">` : ''}</label>
        <label><span>${T('Avaaminen', 'Unlock')}</span><select data-f="unlock.type">${Object.keys(fd.unlockTypes).map(u => `<option${u === U.type ? ' selected' : ''}>${u}</option>`).join('')}</select>
          ${U.type === 'shop' ? `${T('hinta', 'price')} <input type="number" data-f="unlock.price" value="${U.price || 0}"> ${T('kruunua', 'crowns')}` : ''}${U.type === 'event' || U.type === 'achievement' ? `<input data-f="unlock.${U.type}" value="${esc(U[U.type])}" placeholder="id" style="width:120px">` : ''}</label>
        <label><input type="checkbox" data-f="selectable"${set.selectable !== false ? ' checked' : ''}> ${T('Pelaajan valittavissa', 'Selectable by players')}</label>
        <label><span>${T('Oletusväri', 'Default colour')}</span><input type="number" data-f="defaultColor" value="${set.defaultColor || 1}"></label>
        <h4>${T('Peittää vartalon osat', 'Hides body parts')}</h4>
        <div class="chips">${fd.bodyRegions.map(r => `<label><input type="checkbox" data-hide="${r}"${(set.hides || []).includes(r) ? ' checked' : ''}>${r}</label>`).join('')}</div>
        <small style="color:#8fa6c8">${T('Toteutus: osien peittomaskit (FigureMap → hide). Tuo maski PNG:nä vaatteen kanssa.', 'Realised by the parts\' body masks (FigureMap → hide). Import the mask PNG with the garment.')}</small>
        <h4>${T('Yhteensopivuus', 'Compatibility')}</h4>
        <label><span>${T('Ei yhdessä', 'Excludes')}</span><input data-f="compat.excludes" value="${esc((set.compat || {}).excludes || [])}" placeholder="sc, hat-201"></label>
        <label><span>${T('Vaatii', 'Requires')}</span><input data-f="compat.requires" value="${esc((set.compat || {}).requires || [])}" placeholder="hr"></label>
        <h4>${T('Grafiikkaosat', 'Graphic parts')}</h4>
        ${(set.parts || []).map((p, i) => partUI(p, i, set)).join('')}
        ${set.category !== 'hd' ? `<button data-x="addpart">${T('+ lisää osa', '+ add part')}</button>` : ''}
        ${set.category !== 'hd' ? `<button data-x="delset" class="del" style="margin-left:8px">${T('Poista vaate', 'Delete garment')}</button>` : ''}`;
    }
    // ---- right: palettes + preview
    const pal = fd.palettes[E.pal];
    const fig = wornFigure(), val = FG().validate(fig, fd, { isAdmin: true });
    let right = `<h4>${T('Esikatselu', 'Preview')}</h4>
      <label><span>Figure string</span><input data-k="figure" value="${esc(E.figure || fig)}" style="flex:1;min-width:260px;font:12px ui-monospace,monospace"></label>
      <div class="msg">${val.ok ? `<span class="ok">✓ ${T('kelvollinen', 'valid')} · ${esc(val.normalized)}</span>` : val.errors.map(e => `<span class="bad">✗ ${esc(e)}</span>`).join('\n')}</div>
      <label><span>${T('Animaatio', 'Animation')}</span><select data-k="anim">${Object.keys(v.REQUIRED).map(a => `<option${a === E.anim ? ' selected' : ''}${v.animInfo(a) ? '' : ' disabled'}>${a}</option>`).join('')}</select></label>
      <div class="prev" id="saeFePrev8"></div>
      <div style="color:#8fa6c8;font-size:11px;margin:6px 0 2px">${T('Kaikki animaatiot', 'All animations')} – ${DIRS[E.dir]}</div>
      <div class="prev" id="saeFePrevA"></div>
      <h4>${T('Puuttuvat grafiikat', 'Missing graphics')}</h4><div class="msg" id="saeFeCov"></div>
      <h4>${T('Väripaletit', 'Palettes')}</h4>
      <label><select data-k="pal">${Object.keys(fd.palettes).map(p => `<option${p === E.pal ? ' selected' : ''}>${p}</option>`).join('')}</select> <small style="color:#8fa6c8">${esc(pal.mode)}</small></label>
      ${pal.colors.map((c, i) => `<label><b style="width:26px">${c.id}</b><input data-pc="${i}" data-pf="name" value="${esc(c.name)}" style="width:90px"><input data-pc="${i}" data-pf="nameFi" value="${esc(c.nameFi)}" style="width:90px">${pal.mode === 'tint' ? `<input type="color" data-pc="${i}" data-pf="hex" value="${c.hex || '#000000'}"${c.hex ? '' : ' disabled'}>` : `<span>${esc(c.value)}</span>`}<select data-pc="${i}" data-pf="rarity"><option${!c.rarity || c.rarity === 'common' ? ' selected' : ''}>common</option><option${c.rarity === 'rare' ? ' selected' : ''}>rare</option></select></label>`).join('')}
      ${pal.mode === 'tint' ? `<button data-x="addcolor">${T('+ lisää väri', '+ add colour')}</button>` : ''}
      <div class="msg">${esc(E.msg)}</div>`;
    m.innerHTML = `<h3>FigureData / FigureMap</h3><div class="sae-fe"><div class="col">${left}</div><div class="col">${mid}</div><div class="col">${right}</div></div>`;
    m.onclick = onClick; m.onchange = onChange;
    previews();
  }
  function partUI(p, i, set) {
    const fd = FD(), libs = libList(), cat = fd.categories[set.category], R = p.region || { lum: [0, 255] };
    const isNew = p.lib && !FM().libraries[p.lib] && !libs.includes(p.lib);
    return `<div class="part"><b>${T('Osa', 'Part')} ${i + 1}</b>
      <label><span>${T('Osan tyyppi', 'Part type')}</span><input data-p="${i}" data-pk="type" value="${esc(p.type)}" style="width:60px"></label>
      ${set.category === 'hd' ? `<label><span>${T('Grafiikka', 'Graphics')}</span>base_figure</label>` : `
      <label><span>${T('Grafiikkakirjasto', 'Graphics library')}</span><select data-p="${i}" data-pk="lib">${libs.map(l => `<option${l === p.lib ? ' selected' : ''}>${esc(l)}</option>`).join('')}<option value="__new">${T('+ uusi kirjasto…', '+ new library…')}</option></select>${isNew ? `<b>${esc(p.lib)}</b>` : ''}</label>
      <label><span>${T('Sijoitus', 'Placement')}</span><select data-p="${i}" data-pk="mode"><option value="canvas"${(libMode(p.lib) === 'canvas') ? ' selected' : ''}>${T('koko kanvaasi (asentokohtainen piirros)', 'full canvas (pose drawing)')}</option><option value="anchor"${libMode(p.lib) === 'anchor' ? ' selected' : ''}>${T('kiinnityspisteeseen', 'on an attachment point')}</option></select></label>
      ${libMode(p.lib) === 'anchor' ? `<label><span>${T('Kiinnityspiste', 'Attachment point')}</span><select data-p="${i}" data-pk="anchor">${V().FIG.geometry.attachmentPoints.map(a => `<option${a === (FM().libraries[p.lib] || {}).anchor ? ' selected' : ''}>${a}</option>`).join('')}</select> x <input type="number" data-p="${i}" data-pk="offx" value="${((FM().libraries[p.lib] || {}).offset || [0, 0])[0]}"> y <input type="number" data-p="${i}" data-pk="offy" value="${((FM().libraries[p.lib] || {}).offset || [0, 0])[1]}"></label>` : ''}
      <div class="sae-ibar"><button data-imp="${i}">${T('Tuo PNG…', 'Import PNG…')}</button><button data-miss="${i}">${T('Puuttuvat grafiikat', 'Missing graphics')}</button></div>`}
      <label><input type="checkbox" data-p="${i}" data-pk="colorable"${p.colorable ? ' checked' : ''}> ${T('Värjättävä', 'Colourable')}</label>
      ${p.colorable ? `<label><span>${T('Paletti', 'Palette')}</span><select data-p="${i}" data-pk="palette">${Object.keys(fd.palettes).map(x => `<option${x === (p.palette || cat.palette) ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
      ${set.category !== 'hd' ? `<label><span>${T('Värjättävä alue', 'Colour region')}</span>${T('kirkkaus', 'luminance')} <input type="number" data-p="${i}" data-pk="lo" value="${R.lum[0]}">–<input type="number" data-p="${i}" data-pk="hi" value="${R.lum[1]}"> ref <input type="number" step="0.1" data-p="${i}" data-pk="ref" value="${R.ref || ''}"><button data-ref="${i}">${T('Laske', 'Measure')}</button></label>
      <div>${paletteSwatches(p.palette || cat.palette, set)}</div>` : ''}` : ''}
      ${set.category !== 'hd' ? `<button data-delpart="${i}" class="del">${T('Poista osa', 'Remove part')}</button>` : ''}</div>`;
  }
  function libMode(lib) { const L = FM().libraries[lib]; return L ? L.mode || 'canvas' : 'canvas'; }
  function paletteSwatches(palId, set) {
    const pal = FD().palettes[palId]; if (!pal) return '';
    const cur = (E.figure || '').match(new RegExp(`${set.category}-${set.id}-(\\d+)`)); const cid = cur ? +cur[1] : set.defaultColor || 1;
    return pal.colors.map(c => `<span class="sw${c.id === cid ? ' on' : ''}" data-color="${c.id}" title="${esc(c.id + ' ' + (fi() ? c.nameFi || c.name : c.name))}" style="background:${c.hex || (c.value ? (window.SAE.SKIN[c.value] || ['#ccc'])[1] : 'repeating-linear-gradient(45deg,#ddd 0 4px,#999 4px 8px)')}"></span>`).join(' ');
  }
  function previews() {
    const v = V(), box = document.getElementById('saeFePrev8'), boxA = document.getElementById('saeFePrevA'), cov = document.getElementById('saeFeCov'); if (!box) return;
    const look = { figure: E.figure || wornFigure() };
    const fig = (c, z, cap, bad) => { const x = document.createElement('canvas'); x.width = c.width * z; x.height = c.height * z; const g = x.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, x.width, x.height); const f = el(`<figure></figure>`); f.appendChild(x); f.appendChild(el(`<figcaption class="${bad ? 'bad' : ''}">${cap}</figcaption>`)); return f; };
    for (let d = 0; d < 8; d++) { const c = v.render(look, { anim: E.anim, dir: d, frame: 0, mode: 'game' }); const f = fig(c, 2, DIRS[d] + (c._info.missingClothing && c._info.missingClothing.length ? ' ✗' : ''), c._info.missingClothing && c._info.missingClothing.length); f.onclick = () => { E.dir = d; ui(); }; box.appendChild(f); }
    for (const a of v.anims()) { const c = v.render(look, { anim: a, dir: E.dir, frame: 0, mode: 'game' }), mc = c._info.missingClothing || []; boxA.appendChild(fig(c, 1, a + (mc.length ? ' ✗' : ''), mc.length)); }
    const set = FD().sets[E.sel]; let txt = '';
    if (set) for (const p of set.parts || []) {
      if (set.category === 'hd') { const n = Object.keys(v.REQUIRED).filter(a => v.animInfo(a)).length; txt += `base_figure: ${n}/${Object.keys(v.REQUIRED).length} ${T('animaatiota piirretty (katso Puuttuvat spritet)', 'animations drawn (see Missing sprites)')}\n`; continue; }
      const c = coverage(p.lib);
      txt += `${p.lib}: ${c.have}/${c.total} ${T('animaatio × suunta', 'action × direction')}\n` + Object.entries(c.byAnim).map(([a, n]) => `  ${n === 8 ? '✓' : n ? '!' : '✗'} ${a} ${n}/8`).join('\n') + '\n';
    }
    cov.textContent = txt;
  }
  function setFig(sid, colorId) {   // put a set (and colour) into the preview figure
    const fg = FG(), cur = fg.parse(E.figure || wornFigure()).parts.filter(p => p.category !== sid.split('-')[0]);
    const s = FD().sets[sid]; cur.push({ category: s.category, id: s.id, colors: colorId ? [colorId] : [] });
    E.figure = fg.stringify(cur);
  }
  function onClick(e) {
    const t = e.target.closest('[data-set],[data-color],[data-imp],[data-miss],[data-ref],[data-delpart],[data-x]') || e.target, fd = FD();
    if (t.dataset.set) { E.sel = t.dataset.set; setFig(E.sel); return ui(); }
    if (t.dataset.color) { setFig(E.sel, +t.dataset.color); return ui(); }
    if (t.dataset.imp != null) { const p = fd.sets[E.sel].parts[+t.dataset.imp]; return window.SAEIMPORT.openImport({ kind: 'clothing', item: p.lib, slot: fd.categories[fd.sets[E.sel].category].slot, anim: E.anim, dir: E.dir, frame: 0 }); }
    if (t.dataset.miss != null) { const p = fd.sets[E.sel].parts[+t.dataset.miss]; return window.SAEIMPORT.openTable(p.lib); }
    if (t.dataset.ref != null) { const p = fd.sets[E.sel].parts[+t.dataset.ref]; p.region = p.region || { lum: [0, 255], excludeOutline: true }; p.region.ref = regionRef(p.lib, p.region.lum[0], p.region.lum[1]); E.msg = `ref = ${p.region.ref}`; return ui(); }
    if (t.dataset.delpart != null) { fd.sets[E.sel].parts.splice(+t.dataset.delpart, 1); return ui(); }
    const x = t.dataset.x; if (!x) return;
    if (x === 'close') { const mm = document.querySelector('#saeOv .sae-modal'); if (mm) mm.remove(); if (window.SAESTUDIO) SAESTUDIO.refresh(); return; }
    if (x === 'new') {
      const cat = document.querySelector('[data-k="newcat"]').value, id = FG().nextId(fd, cat), sid = `${cat}-${id}`, lib = `${cat}_${id}`;
      fd.sets[sid] = { id, category: cat, name: 'New ' + fd.categories[cat].name.toLowerCase(), nameFi: 'Uusi', parts: [{ type: cat, lib, colorable: true, palette: fd.categories[cat].palette, region: { lum: [30, 235], ref: null, excludeOutline: true } }],
        hides: [], rarity: 'common', unlock: { type: 'shop', price: 100, currency: 'crowns' }, selectable: true, defaultColor: 1, compat: { excludes: [], requires: [] } };
      FM().libraries[lib] = { version: 1, kind: 'garment', slot: fd.categories[cat].slot, mode: 'canvas', assets: {}, draft: true };
      E.sel = sid; setFig(sid); E.msg = T(`Luotu ${sid}. Tuo sen grafiikat (Tuo PNG… tai Puuttuvat grafiikat).`, `Created ${sid}. Import its graphics (Import PNG… or Missing graphics).`); return ui();
    }
    if (x === 'addpart') { const s = fd.sets[E.sel]; s.parts.push({ type: s.category, lib: libList()[0], colorable: false }); return ui(); }
    if (x === 'delset') { delete fd.sets[E.sel]; E.sel = Object.keys(fd.sets)[0]; E.figure = ''; return ui(); }
    if (x === 'addcolor') { const pal = fd.palettes[E.pal]; const id = Math.max(0, ...pal.colors.map(c => c.id)) + 1; pal.colors.push({ id, name: 'Colour ' + id, nameFi: 'Väri ' + id, hex: '#888888' }); return ui(); }
    if (x === 'save') { saveDraft(); E.msg = T('Luonnos tallennettu tähän selaimeen.', 'Draft saved in this browser.'); return ui(); }
    if (x === 'expfd') { const c = JSON.parse(JSON.stringify(fd)); return download('FigureData.json', c); }
    if (x === 'expfm') {   // the map with any imported frames referenced as imports (tools/merge_imports.py turns them into atlas keys)
      const c = JSON.parse(JSON.stringify(FM()));
      for (const r of V().IMP.rows.values()) if (r.kind === 'clothing') {
        const L = c.libraries[r.item] = c.libraries[r.item] || { version: 1, kind: 'garment', slot: r.slot, mode: 'canvas', assets: {} };
        const A = (L.assets[r.anim] = L.assets[r.anim] || {}); const D = (A[r.dir] = A[r.dir] || { source: 'own', frames: [] });
        D.frames[r.frame] = { import: r.key };
      }
      for (const k in c.libraries) delete c.libraries[k].draft;
      return download('FigureMap.json', c);
    }
    if (x === 'reset') { try { localStorage.removeItem('sae.figuredata.draft'); localStorage.removeItem('sae.figuremap.libs'); } catch (er) { /* */ } E.msg = T('Luonnos hylätty – lataa studio uudelleen.', 'Draft discarded – reopen the Studio.'); return ui(); }
  }
  function setPath(o, path, val) { const k = path.split('.'); let x = o; for (let i = 0; i < k.length - 1; i++) x = x[k[i]] = x[k[i]] || {}; x[k[k.length - 1]] = val; }
  async function onChange(e) {
    const t = e.target, fd = FD(), set = fd.sets[E.sel];
    if (t.dataset.k === 'figure') { E.figure = t.value.trim(); return ui(); }
    if (t.dataset.k === 'anim') { E.anim = t.value; return ui(); }
    if (t.dataset.k === 'pal') { E.pal = t.value; return ui(); }
    if (t.dataset.k === 'load') {
      const f = t.files[0]; if (!f) return; const j = JSON.parse(await f.text());
      if (j.format === 'snowstorm-figuredata') { V().FIG.data = j; E.msg = 'FigureData loaded'; } else if (j.format === 'snowstorm-figuremap') { Object.assign(FM().libraries, j.libraries); E.msg = 'FigureMap loaded'; } else E.msg = 'unknown file';
      V().changed(); return ui();
    }
    if (t.dataset.hide) { set.hides = set.hides || []; if (t.checked) set.hides.push(t.dataset.hide); else set.hides = set.hides.filter(h => h !== t.dataset.hide); return ui(); }
    if (t.dataset.pc != null) { const c = fd.palettes[E.pal].colors[+t.dataset.pc]; c[t.dataset.pf] = t.value; V().changed(); return ui(); }
    if (t.dataset.f) {
      const f = t.dataset.f; let val = t.type === 'checkbox' ? t.checked : t.type === 'number' ? +t.value : t.value;
      if (f === 'id') {
        const nid = `${set.category}-${val}`;
        if (fd.sets[nid] || Object.values(fd.sets).some(s => s !== set && s.id === val)) { E.msg = T(`ID ${val} on jo käytössä`, `id ${val} is already used`); return ui(); }
        set.id = val; fd.sets[nid] = set; delete fd.sets[E.sel]; E.sel = nid; E.figure = ''; return ui();
      }
      if (f.startsWith('compat.')) val = String(val).split(',').map(x => x.trim()).filter(Boolean);
      setPath(set, f, val); V().changed(); return ui();
    }
    if (t.dataset.p != null) {
      const p = set.parts[+t.dataset.p], k = t.dataset.pk;
      if (k === 'lib') { if (t.value === '__new') { const id = prompt(T('Uuden grafiikkakirjaston tunniste', 'New graphics library id'), `${set.category}_${set.id}_${set.parts.length}`); if (!id) return ui(); FM().libraries[id] = { version: 1, kind: 'garment', slot: fd.categories[set.category].slot, mode: 'canvas', assets: {}, draft: true }; p.lib = id; } else p.lib = t.value; }
      else if (k === 'mode' || k === 'anchor') { const L = FM().libraries[p.lib] = FM().libraries[p.lib] || { version: 1, kind: 'garment', slot: fd.categories[set.category].slot, assets: {} }; L[k] = t.value; L.draft = true; }
      else if (k === 'offx' || k === 'offy') { const L = FM().libraries[p.lib]; L.offset = L.offset || [0, 0]; L.offset[k === 'offx' ? 0 : 1] = +t.value; L.draft = true; }
      else if (k === 'colorable') p.colorable = t.checked;
      else if (k === 'lo' || k === 'hi' || k === 'ref') { p.region = p.region || { lum: [0, 255], excludeOutline: true }; if (k === 'ref') p.region.ref = +t.value; else p.region.lum[k === 'lo' ? 0 : 1] = +t.value; }
      else p[k] = t.value;
      V().changed(); return ui();
    }
  }
  window.SAEFIGURE = { open, state: E };
})();
