/* Avatar Studio – Body Part Editor + Pose Editor (+ piece-count comparison).
 * Body Part Editor: every body-part variant (part · view · anatomy), its pivot (joint point), where it is used,
 *   the garment pieces drawn for it, PNG import of new variants and garment pieces (no scaling: pixels are kept as
 *   they are; only whole-pixel placement), quality check of imports.
 * Pose Editor: build a pose from parts – pick a variant per part, move joints 1 px at a time (with or without the
 *   joints below), see it bare or dressed (figure string), game or original size, compare it with the whole sprite
 *   pixel for pixel, map it to animation frames, save the draft / export Poses.json.
 */
(function () {
  'use strict';
  const V = () => window.SAV, XP = () => window.SAVPARTS;
  const fi = () => typeof LANG !== 'undefined' && LANG === 'fi';
  const T = (f, e) => fi() ? f : e;
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function el(h) { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; }
  const VIEWS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
  const OUTFIT = 'hd-100-1.hr-101-1.hat-200-1.ch-300-1.lg-400-1.sh-500-1.gl-600-1';
  const css = `.sae-bp{display:grid;grid-template-columns:240px minmax(340px,1fr) 340px;gap:12px}
.sae-bp .col{background:#111c30;border:2px solid #22355a;border-radius:8px;padding:8px;min-width:0}
.sae-bp h4{margin:8px 0 4px;color:#7fd8f0;font:400 14px 'Ubuntu Condensed',Ubuntu,sans-serif;text-transform:uppercase;letter-spacing:.04em}
.sae-bp .it{display:block;width:100%;text-align:left;margin:2px 0}.sae-bp .it small{color:#8fa6c8}
.sae-bp label{display:flex;gap:6px;align-items:center;margin:3px 0;flex-wrap:wrap}.sae-bp label>span{min-width:96px;color:#8fa6c8}
.sae-bp canvas{image-rendering:pixelated}.sae-bp .stage{background:#e8f1fb;border:1px solid #2e4b7c;border-radius:4px;cursor:crosshair}
.sae-bp .msg{font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap}.sae-bp .ok{color:#7ff0a8}.sae-bp .bad{color:#ff9b8a}.sae-bp .warn{color:#ffd23f}.sae-bp .note{color:#8fa6c8}
.sae-bp .gp{display:flex;flex-wrap:wrap;gap:6px}.sae-bp .gp figure{margin:0;text-align:center;font-size:11px;color:#8fa6c8;border:1px solid #2e4b7c;border-radius:6px;padding:4px}
.sae-bp .gp figure.miss{border-color:#a04030}
.sae-bp table{border-collapse:collapse;font:12px ui-monospace,monospace}.sae-bp td,.sae-bp th{border:1px solid #2e4b7c;padding:3px 6px;text-align:right}.sae-bp th{color:#7fd8f0;font-weight:400}.sae-bp td:first-child,.sae-bp th:first-child{text-align:left}
.sae-bp .tabs{display:flex;gap:6px;margin-bottom:8px}.sae-bp .pad{display:grid;grid-template-columns:repeat(3,36px);gap:3px;margin:4px 0}
.sae-bp .row{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start}.sae-bp figure{margin:0}.sae-bp figcaption{font-size:11px;color:#8fa6c8;text-align:center}
@media (max-width:1150px){.sae-bp{grid-template-columns:1fr}}`;
  const E = { tab: 'pose', sel: 'head.s.front', pose: 'idle_s_look_se', joint: 'neck', kids: true, dressed: true, figure: OUTFIT, mode: 'game', joints: true, cmp: null, msg: '', pick: false, imp: null, mapAnim: 'idle', mapDir: 's', mapFrame: 0 };

  function host() {
    const ov = document.getElementById('saeOv'); if (!ov) return null;
    if (!document.getElementById('saeBpCss')) { const s = document.createElement('style'); s.id = 'saeBpCss'; s.textContent = css; document.head.appendChild(s); }
    let m = ov.querySelector('.sae-modal'); if (m) m.remove();
    m = el('<div class="sae-modal" tabindex="0"></div>'); ov.appendChild(m); return m;
  }
  function download(name, obj) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  const X = () => XP().X;
  const look = () => E.dressed ? { figure: E.figure } : { skin: 'base', items: {} };

  function open(tab) {
    if (!V() || !V().R.ready || !XP()) return;
    if (tab) E.tab = tab;
    XP().X.onchange = () => { if (document.querySelector('.sae-bp')) draw(); };
    XP().load().then(ui);
  }
  function ui() {
    const m = host(); if (!m) return;
    if (!X().ready) { m.innerHTML = `<h3>Body Part / Pose</h3><div class="msg">${esc(X().error || T('Ladataan…', 'Loading…'))}</div>`; return; }
    const tabs = `<div class="tabs sae-row"><button data-t="parts" class="${E.tab === 'parts' ? 'on' : ''}">Body Part Editor</button><button data-t="pose" class="${E.tab === 'pose' ? 'on' : ''}">Pose Editor</button><button data-t="count" class="${E.tab === 'count' ? 'on' : ''}">${T('Kappalemäärät: kokonainen vs. modulaarinen', 'Piece counts: whole vs modular')}</button>
      <button data-x="save">${T('Tallenna luonnos', 'Save draft')}</button><button data-x="export">${T('Vie JSON-tiedostot', 'Export JSON files')}</button><button data-x="discard">${T('Hylkää luonnos', 'Discard draft')}</button><button data-x="close">${T('Sulje', 'Close')}</button>
      <small style="color:#8fa6c8;align-self:center">${X().draft ? T('Luonnos käytössä tässä selaimessa', 'Draft active in this browser') : T('Julkaistu versio', 'Published version')}</small></div>`;
    const body = E.tab === 'parts' ? partsUI() : E.tab === 'pose' ? poseUI() : countUI();
    m.innerHTML = `<h3>Body Part &amp; Pose System</h3>${tabs}${body}<div class="msg">${esc(E.msg)}</div>`;
    m.onclick = onClick; m.onchange = onChange; m.onkeydown = onKey;
    draw();
  }

  // ---------------------------------------------------------------- Body Part Editor
  function partsUI() {
    const B = X().body, L = X().lib.variants, U = XP().usage();
    let left = `<h4>${T('Vartalon osat', 'Body parts')}</h4>`;
    for (const p in B.parts) {
      const vs = Object.keys(L).filter(k => L[k].part === p);
      left += `<div style="margin-top:6px;color:#8fa6c8">${p} <small>· ${T('nivel', 'joint')} ${B.parts[p].pivot}${B.parts[p].side ? ' · ' + (B.parts[p].side === 'L' ? T('vasen', 'left') : T('oikea', 'right')) : ''}</small></div>`
        + (vs.length ? vs.map(k => `<button class="it${k === E.sel ? ' on' : ''}" data-v="${esc(k)}">${esc(k)} <small>${(U[k] || []).length} ${T('asentoa', 'poses')}${L[k].draft ? ' · ' + T('luonnos', 'draft') : ''}</small></button>`).join('') : `<small class="note">${T('ei variantteja', 'no variants')}</small>`);
    }
    const v = L[E.sel];
    let mid = '';
    if (v) {
      const g = v.game || {}, ms = v.master;
      mid = `<h4>${esc(E.sel)}</h4>
        <div class="row"><figure><canvas id="bpPiece" class="stage"></canvas><figcaption>${T('pelikoko', 'game size')} ${g.size ? g.size.join('×') : '–'} · ${T('nivel', 'pivot')} ${g.pivot ? g.pivot.join(',') : '–'}</figcaption></figure>
        <figure><canvas id="bpMaster" class="stage" style="max-width:220px"></canvas><figcaption>${T('alkuperäinen', 'original')} ${ms ? ms.size.join('×') + ' · ' + T('nivel', 'pivot') + ' ' + ms.pivot.join(',') : T('ei alkuperäistä', 'no original')}</figcaption></figure></div>
        <label><input type="checkbox" data-k="pick"${E.pick ? ' checked' : ''}> ${T('Aseta nivelpiste klikkaamalla pelikoon kuvaa', 'Set the pivot by clicking the game-size picture')}</label>
        <label><span>${T('Osa', 'Part')}</span><b>${esc(v.part)}</b> <span>${T('Kuvakulma', 'View')}</span><b>${esc(v.view)}</b></label>
        <label><span>${T('Anatomia', 'Anatomy')}</span><input data-vf="anatomy" value="${esc(v.anatomy)}"></label>
        <label><span>${T('Kasvot', 'Face')}</span><select data-vf="face"><option value="">–</option><option${v.face === 'separate' ? ' selected' : ''} value="separate">${T('erilliset osat', 'separate parts')}</option><option${v.face === 'baked' ? ' selected' : ''} value="baked">${T('piirretty päähän', 'drawn into the head')}</option></select></label>
        <label><input type="checkbox" data-vf="mirrorOk"${v.mirrorOk ? ' checked' : ''}> ${T('Saa peilata toiselle puolelle (symmetrinen varjostus)', 'May be mirrored to the other side (symmetric shading)')}</label>
        <div class="msg note">${T('Lähde', 'Source')}: ${v.source && v.source.cut ? esc(v.source.cut) + ' – ' + T('leikattu kokonaisesta spritestä häviöttömästi', 'cut losslessly from a whole sprite') : T('tuotu PNG', 'imported PNG')}${v.underpaint ? '\n' + T('Päässä on alusmaalaus kasvo-osien alla (ei näy normaalissa asennossa).', 'The head has underpaint under the face parts (never shows in a normal pose).') : ''}
${T('Käytössä', 'Used in')}: ${(U[E.sel] || []).join(', ') || T('ei yhdessäkään asennossa', 'no pose')}</div>
        <h4>${T('Vaatekappaleet tälle variantille', 'Garment pieces for this variant')}</h4><div class="gp" id="bpGp"></div>
        <small class="note">${T('Tuo vaatekappale PNG:nä joko variantin kokoisena (sama rajaus) tai koko kanvaasin kokoisena (64×110, samassa kohdassa kuin lähderuutu). Pikseleitä ei skaalata.', 'Import a garment piece as a PNG the size of the variant (same crop) or the whole canvas (64×110, placed as on the source frame). Pixels are never scaled.')}</small>`;
    }
    const I = E.imp || {};
    const right = `<h4>${T('Uusi variantti (PNG)', 'New variant (PNG)')}</h4>
      <label><span>${T('Osa', 'Part')}</span><select data-i="part">${Object.keys(B.parts).map(p => `<option${p === (I.part || 'armR') ? ' selected' : ''}>${p}</option>`).join('')}</select></label>
      <label><span>${T('Kuvakulma', 'View')}</span><select data-i="view">${VIEWS.map(d => `<option${d === (I.view || 's') ? ' selected' : ''}>${d}</option>`).join('')}</select></label>
      <label><span>${T('Anatomia', 'Anatomy')}</span><input data-i="anatomy" value="${esc(I.anatomy || '')}" placeholder="bent_90"></label>
      <label><span>${T('Pelikoko PNG', 'Game PNG')}</span><input type="file" accept="image/png" data-i="game"></label>
      <label><span>${T('Alkuperäinen PNG', 'Original PNG')}</span><input type="file" accept="image/png" data-i="master"></label>
      <div class="row"><figure><canvas id="bpImpG" class="stage"></canvas><figcaption>${T('klikkaa nivelpiste', 'click the pivot')}${I.pivot ? ': ' + I.pivot.join(',') : ''}</figcaption></figure>
      <figure><canvas id="bpImpM" class="stage" style="max-width:160px"></canvas><figcaption>${T('alkuperäisen nivelpiste', 'original pivot')}${I.mpivot ? ': ' + I.mpivot.join(',') : ''}</figcaption></figure></div>
      <div class="msg">${(I.qa || []).map(q => `<span class="${q[0]}">${q[0] === 'ok' ? '✓' : q[0] === 'bad' ? '✗' : '!'} ${esc(q[1])}</span>`).join('\n')}</div>
      <button data-x="addvar" class="pri">${T('Lisää variantti', 'Add variant')}</button>
      <h4>${T('Säännöt', 'Rules')}</h4><div class="msg note">${esc(Object.values((fi() && B.rulesFi) || B.rules).join('\n\n'))}</div>`;
    return `<div class="sae-bp"><div class="col">${left}</div><div class="col">${mid}</div><div class="col">${right}</div></div>`;
  }

  // ---------------------------------------------------------------- Pose Editor
  function poseUI() {
    const PS = X().poses.poses, P = PS[E.pose] || PS[Object.keys(PS)[0]]; if (!PS[E.pose]) E.pose = Object.keys(PS)[0];
    const B = X().body, L = X().lib.variants;
    const left = `<h4>${T('Asennot', 'Poses')}</h4>${Object.keys(PS).map(k => `<button class="it${k === E.pose ? ' on' : ''}" data-p="${esc(k)}">${esc(k)} <small>${PS[k].view}${PS[k].headView ? ' · ' + T('pää', 'head') + ' ' + PS[k].headView : ''}</small></button>`).join('')}
      <div class="sae-row" style="margin-top:6px"><button data-x="newpose">${T('+ kopioi uudeksi', '+ copy as new')}</button><button data-x="delpose" class="del">${T('Poista', 'Delete')}</button></div>
      <h4>${T('Animaatioruudut', 'Animation frames')}</h4>
      <div class="msg">${esc(Object.entries(X().poses.frameMap || {}).map(([a, d]) => Object.entries(d).map(([dn, fr]) => `${a} ${dn}: ${fr.map((p, i) => i + '→' + (p || '–')).join(' ')}`).join('\n')).join('\n') || '–')}</div>
      <label><select data-k="mapAnim">${Object.keys(V().REQUIRED).map(a => `<option${a === E.mapAnim ? ' selected' : ''}>${a}</option>`).join('')}</select><select data-k="mapDir">${VIEWS.map(d => `<option${d === E.mapDir ? ' selected' : ''}>${d}</option>`).join('')}</select><input type="number" min="0" data-k="mapFrame" value="${E.mapFrame}" style="width:48px"></label>
      <button data-x="map">${T('Liitä tämä asento ruutuun', 'Map this pose to the frame')}</button>
      <div class="msg note">${esc((fi() && X().poses.frameMapNoteFi) || X().poses.frameMapNote || '')}</div>`;
    const partRows = Object.keys(B.parts).map(p => {
      const opts = Object.keys(L).filter(k => L[k].part === p);
      return `<label><span>${p}</span><select data-part="${p}"><option value="">– ${T('ei', 'none')}</option>${opts.map(k => `<option${P.parts[p] === k ? ' selected' : ''} value="${esc(k)}">${esc(k)}</option>`).join('')}</select></label>`;
    }).join('');
    const J = P.joints[E.joint] || [0, 0];
    const mid = `<div class="sae-row"><button data-x="cmp">${T('Vertaa kokonaiseen spriteen', 'Compare with the whole sprite')}</button>
      <button data-k2="dressed" class="${E.dressed ? 'on' : ''}">${T('Puettu', 'Dressed')}</button><button data-k2="joints" class="${E.joints ? 'on' : ''}">${T('Nivelet', 'Joints')}</button>
      <button data-k2="mode" class="${E.mode === 'master' ? 'on' : ''}">${T('Alkuperäinen koko', 'Original size')}</button></div>
      <label><span>Figure string</span><input data-k="figure" value="${esc(E.figure)}" style="flex:1;min-width:240px;font:12px ui-monospace,monospace"></label>
      <div class="msg" id="psCmp">${E.cmp ? esc(E.cmp) : ''}</div>
      <div class="row"><figure><canvas id="psCv" class="stage"></canvas><figcaption>${T('asento osista', 'pose from parts')} · ${E.mode === 'game' ? T('pelikoko', 'game size') : T('alkuperäinen (näyttö pienennetty)', 'original (shown smaller)')}</figcaption></figure>
      <figure><canvas id="psRef" class="stage"></canvas><figcaption id="psRefCap">${T('kokonainen sprite', 'whole sprite')}</figcaption></figure></div>`;
    const right = `<h4>${T('Nivel', 'Joint')}</h4>
      <label><select data-k="joint">${Object.keys(P.joints).map(j => `<option${j === E.joint ? ' selected' : ''}>${j}</option>`).join('')}</select> <b>${J.join(', ')}</b></label>
      <div class="pad"><span></span><button data-mv="0,-1">↑</button><span></span><button data-mv="-1,0">←</button><span></span><button data-mv="1,0">→</button><span></span><button data-mv="0,1">↓</button><span></span></div>
      <label><input type="checkbox" data-k="kids"${E.kids ? ' checked' : ''}> ${T('Siirrä alemmat nivelet mukana', 'Move the joints below too')} <small class="note">(${esc(XP().childJoints(E.joint).join(', ') || '–')})</small></label>
      <small class="note">${T('1 px kerrallaan, myös nuolinäppäimillä. Klikkaa kuvaa valitaksesi lähimmän nivelen.', '1 px at a time, arrow keys work too. Click the picture to pick the nearest joint.')}</small>
      <h4>${T('Osat ja variantit', 'Parts and variants')}</h4>${partRows}
      <h4>${T('Syvyysjärjestys', 'Depth order')} (${esc(P.view)})</h4><div class="msg note">${esc((B.depth[P.view] || []).join(' → '))}</div>
      <h4>${T('Tila', 'Status')}</h4><div class="msg" id="psInfo"></div>
      <div class="msg note">${esc((fi() && P.noteFi) || P.note || '')}</div>`;
    return `<div class="sae-bp"><div class="col">${left}</div><div class="col">${mid}</div><div class="col">${right}</div></div>`;
  }

  // ---------------------------------------------------------------- counts
  function countUI() {
    const r = XP().estimate(), M = r.modular, pl = r.plan || { variantsPerView: {} };
    const GP = X().garments.libs.parka_white || { pieces: {} }, sp = GP.pieces['armR.s.hang'], sleeve = sp && sp.game ? sp.game.size.join('×') + ' px' : '–';
    const row = (name, sl) => `<tr><td>${name}</td><td>${r.whole.noMirror}</td><td>${r.whole.mirror}</td><td>${M[sl] ? M[sl].perView : '–'}</td><td><b>${M[sl] ? M[sl].total : '–'}</b></td><td>${M[sl] ? Math.round(100 - M[sl].total / r.whole.mirror * 100) + ' %' : ''}</td></tr>`;
    const vp = Object.entries(pl.variantsPerView).map(([p, a]) => `${p.padEnd(7)} ${String(a.length).padStart(2)}  ${a.join(', ')}`).join('\n');
    return `<div class="sae-bp" style="grid-template-columns:1fr 1fr"><div class="col">
      <h4>${T('Yksi uusi vaate – montako grafiikkaosaa', 'One new garment – how many graphic pieces')}</h4>
      <div class="msg note">${T(`Toiminnot: ${r.actions}, vaaditut ruudut yhteensä: ${r.frames} / kuvakulma. Piirretyt kuvakulmat: ${r.viewsDrawn} (${(pl.drawnViews || []).join(', ')}), loput peilataan.`, `Actions: ${r.actions}, required frames: ${r.frames} per view. Drawn views: ${r.viewsDrawn} (${(pl.drawnViews || []).join(', ')}), the rest mirrored.`)}</div>
      <table><tr><th>${T('Vaate', 'Garment')}</th><th>${T('Kokonaiset, 8 kulmaa', 'Whole, 8 views')}</th><th>${T('Kokonaiset, peilaus', 'Whole, mirrored')}</th><th>${T('Modul. / kulma', 'Modular / view')}</th><th>${T('Modulaarinen', 'Modular')}</th><th>${T('Säästö', 'Saving')}</th></tr>
      ${row(T('Takki (torso + hihat)', 'Jacket (torso + sleeves)'), 'torso')}${row(T('Housut', 'Trousers'), 'legs')}${row(T('Kengät', 'Shoes'), 'shoes')}${row(T('Hanskat', 'Gloves'), 'gloves')}${row(T('Pipo', 'Hat'), 'hat')}${row(T('Hiukset', 'Hair'), 'hair')}</table>
      <div class="msg note">${T(`Kokonaisissa spriteissä jokainen ruutu tarvitsee lisäksi oman peittomaskin (${r.whole.mirror} kpl takille). Modulaarisessa maski kuuluu vartalo-osan varianttiin.\nTakki modulaarisesti: ${M.torso ? M.torso.perView : '?'} kappaletta / kuvakulma = torso ${(pl.variantsPerView.torso || []).length} + vasen hiha ${(pl.variantsPerView.armL || []).length} + oikea hiha ${(pl.variantsPerView.armR || []).length}.\nTakkikappaleet ovat lisäksi pieniä (esim. hiha ${sleeve}) verrattuna kokonaiseen 64×110-kerrokseen.\nNyt valmiina: parka_white ${Object.keys(GP.pieces).length} kappaletta (S-kuvakulman seisonta-asento: torso + 2 hihaa, leikattu nykyisestä kerroksesta).`, `With whole sprites every frame also needs its own body mask (${r.whole.mirror} for a jacket). In the modular system the mask belongs to the body-part variant.\nJacket, modular: ${M.torso ? M.torso.perView : '?'} pieces per view = torso ${(pl.variantsPerView.torso || []).length} + left sleeve ${(pl.variantsPerView.armL || []).length} + right sleeve ${(pl.variantsPerView.armR || []).length}.\nThe pieces are also small (e.g. a sleeve ${sleeve}) compared with a whole 64×110 layer.\nDone now: parka_white ${Object.keys(GP.pieces).length} pieces (S view standing: torso + 2 sleeves, cut from the existing layer).`)}</div>
      <h4>${T('Hahmopohja', 'Base figure')}</h4>
      <div class="msg note">${T(`Kokonaiset ruudut: ${r.whole.mirror} (peilaus). Modulaarinen suunnitelma: ${M.body ? M.body.total : '?'} osavarianttia (${M.body ? M.body.perView : '?'} / kulma).\nHahmopohjassa kappalemäärä ei juuri pienene – hyöty on yhdistelmissä: ilmeet (4 silmät × 3 kulmat × 4 suut = 48 ilmettä ilman uusia ruutuja), pään kääntö (8 päätä × 8 vartaloa) ja kädessä pidettävät tavarat, jotka ovat omia kerroksiaan.`, `Whole frames: ${r.whole.mirror} (mirrored). Modular plan: ${M.body ? M.body.total : '?'} part variants (${M.body ? M.body.perView : '?'} per view).\nFor the base figure the count barely drops – the gain is in combinations: expressions (4 eyes × 3 brows × 4 mouths = 48 faces with no new frames), head turns (8 heads × 8 bodies) and hand-held items on their own layers.`)}</div>
      </div><div class="col"><h4>${T('Suunnitellut variantit / kuvakulma', 'Planned variants per view')}</h4><div class="msg">${esc(vp)}</div>
      <h4>${T('Uudelleenkäyttö (esimerkit)', 'Reuse (examples)')}</h4><div class="msg">${esc(Object.entries(pl.reuseExamples || {}).map(([k, a]) => k + '\n   ' + a.join(', ')).join('\n'))}</div>
      <div class="msg note">${esc((fi() && pl.noteFi) || pl.note || '')}</div></div></div>`;
  }

  // ---------------------------------------------------------------- drawing
  function zoomTo(cv, src, z, bg = '#e8f1fb') {
    cv.width = src.width * z; cv.height = src.height * z; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(src, 0, 0, cv.width, cv.height); return g;
  }
  function mark(g, x, y, z, col = '#ff2e4d', r = 3) { g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(x * z + z / 2 - r, y * z + z / 2 - r, r * 2, r * 2); }
  function draw() {
    const $ = id => document.getElementById(id);
    if (E.tab === 'parts') {
      const v = X().lib.variants[E.sel];
      if (v && $('bpPiece') && v.game) {
        const im = XP().img(v.game);
        if (im.complete && im.naturalWidth) { const z = Math.max(4, Math.floor(260 / Math.max(im.width, im.height))); const g = zoomTo($('bpPiece'), im, z); mark(g, v.game.pivot[0], v.game.pivot[1], z); $('bpPiece').dataset.z = z; }
      }
      if (v && $('bpMaster') && v.master) {
        const im = XP().img(v.master);
        if (im.complete && im.naturalWidth) { const c = $('bpMaster'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.fillStyle = '#e8f1fb'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0); g.strokeStyle = '#ff2e4d'; g.lineWidth = 6; g.strokeRect(v.master.pivot[0] - 12, v.master.pivot[1] - 12, 24, 24); }
      }
      if ($('bpGp') && v) gpList($('bpGp'), v);
      const I = E.imp;
      if (I && I.gameImg && $('bpImpG')) { const z = Math.max(3, Math.floor(220 / Math.max(I.gameImg.width, I.gameImg.height))); const g = zoomTo($('bpImpG'), I.gameImg, z); $('bpImpG').dataset.z = z; if (I.pivot) mark(g, I.pivot[0], I.pivot[1], z); }
      if (I && I.masterImg && $('bpImpM')) { const c = $('bpImpM'); c.width = I.masterImg.width; c.height = I.masterImg.height; const g = c.getContext('2d'); g.drawImage(I.masterImg, 0, 0); if (I.mpivot) { g.strokeStyle = '#ff2e4d'; g.lineWidth = 6; g.strokeRect(I.mpivot[0] - 12, I.mpivot[1] - 12, 24, 24); } }
    }
    if (E.tab === 'pose' && $('psCv')) {
      const P = X().poses.poses[E.pose]; if (!P) return;
      const out = XP().render(P, look(), { mode: E.mode });
      const z = E.mode === 'game' ? 4 : 0.22;
      const cv = $('psCv'); let g;
      if (E.mode === 'game') g = zoomTo(cv, out, z);
      else { cv.width = out.width * z; cv.height = out.height * z; g = cv.getContext('2d'); g.fillStyle = '#e8f1fb'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = true; g.drawImage(out, 0, 0, cv.width, cv.height); }
      cv.dataset.z = z;
      if (E.joints && out._info.joints) {
        for (const [n, p] of Object.entries(out._info.joints)) {
          if (!p) continue; const sel = n === E.joint;
          g.fillStyle = sel ? '#ff2e4d' : '#168aa3'; const r = sel ? 4 : 3;
          g.fillRect(p[0] * z + (E.mode === 'game' ? z / 2 : 0) - r, p[1] * z + (E.mode === 'game' ? z / 2 : 0) - r, r * 2, r * 2);
        }
      }
      const ref = $('psRef');
      if (P.compare) {
        const b = V().render(look(), { anim: P.compare.anim, dir: P.compare.dir, frame: P.compare.frame, mode: E.mode });
        if (E.mode === 'game') zoomTo(ref, b, z); else { ref.width = b.width * z; ref.height = b.height * z; const rg = ref.getContext('2d'); rg.fillStyle = '#e8f1fb'; rg.fillRect(0, 0, ref.width, ref.height); rg.drawImage(b, 0, 0, ref.width, ref.height); }
        $('psRefCap').textContent = T('kokonainen sprite', 'whole sprite') + ` ${P.compare.anim} ${VIEWS[P.compare.dir]} #${P.compare.frame}`;
      } else {
        // reference: the whole sprites the parts came from (body view + head view), side by side
        const a = V().render(look(), { anim: 'idle', dir: VIEWS.indexOf(P.view), frame: 0, mode: 'game' });
        const hv = P.headView ? V().render(look(), { anim: 'idle', dir: VIEWS.indexOf(P.headView), frame: 0, mode: 'game' }) : null;
        const c = document.createElement('canvas'); c.width = a.width * (hv ? 2 : 1); c.height = a.height; const cg = c.getContext('2d'); cg.drawImage(a, 0, 0); if (hv) cg.drawImage(hv, a.width, 0);
        zoomTo(ref, c, E.mode === 'game' ? 3 : 3);
        $('psRefCap').textContent = T('lähteet: vartalo ', 'sources: body ') + P.view + (hv ? T(', pää ', ', head ') + P.headView : '') + T(' (kokonaiset spritet, ei muutettu)', ' (whole sprites, unchanged)');
      }
      const I = out._info, miss = I.missing.filter(q => q.variant !== '*');
      $('psInfo').innerHTML = [
        I.pending ? `<span class="warn">${T('ladataan kuvia…', 'loading pictures…')}</span>` : '',
        `<span class="ok">${T('Osia piirretty', 'Parts drawn')}: ${I.used.length}</span>`,
        I.missingVariants.length ? `<span class="bad">${T('Puuttuvat variantit', 'Missing variants')}: ${esc(I.missingVariants.join(', '))}</span>` : '',
        miss.length ? `<span class="bad">${T('Puuttuvat vaatekappaleet', 'Missing garment pieces')} (${miss.length}):\n${esc(miss.map(q => `  ${q.lib} → ${q.variant}`).join('\n'))}</span>` : (E.dressed ? `<span class="ok">${T('Kaikki vaatekappaleet löytyvät', 'All garment pieces found')}</span>` : ''),
        `<span class="note">${T('Kerrokset', 'Layers')}: ${esc(I.drawn.join(' → '))}</span>`,
      ].filter(Boolean).join('\n');
    }
  }
  function gpList(box, v) {
    const libs = new Set(Object.keys(X().garments.libs)); for (const k in V().FIG.map.libraries) if (V().FIG.map.libraries[k].kind === 'garment') libs.add(k);
    const html = [];
    for (const lib of [...libs].sort()) {
      const slot = (X().garments.libs[lib] || V().FIG.map.libraries[lib] || {}).slot, cov = (X().body.garments[slot] || {}).covers || [];
      if (!cov.includes(v.part)) continue;
      const pc = (X().garments.libs[lib] || { pieces: {} }).pieces[E.sel];
      html.push(`<figure class="${pc ? '' : 'miss'}"><canvas data-gpc="${esc(lib)}" width="1" height="1"></canvas><figcaption>${esc(lib)}<br>${pc ? (pc.game ? pc.game.size.join('×') : '') + (pc.draft ? ' · ' + T('luonnos', 'draft') : '') : `<span class="bad">${T('puuttuu', 'missing')}</span>`}</figcaption>
        <label style="font-size:11px">${T('tuo', 'import')} <input type="file" accept="image/png" data-gimp="${esc(lib)}" style="width:150px"></label></figure>`);
    }
    box.innerHTML = html.join('') || `<small class="note">${T('Mikään vaatekategoria ei peitä tätä osaa.', 'No garment category covers this part.')}</small>`;
    box.querySelectorAll('canvas[data-gpc]').forEach(c => {
      const pc = (X().garments.libs[c.dataset.gpc] || { pieces: {} }).pieces[E.sel]; if (!pc || !pc.game) return;
      const im = XP().img(pc.game); if (!(im.complete && im.naturalWidth)) return;
      zoomTo(c, im, 3);
    });
  }

  // ---------------------------------------------------------------- import helpers
  function readPng(file) {
    return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = fr.result; }; fr.readAsDataURL(file); });
  }
  /** quality check of an imported piece: no semi-transparency, sane size, colour count */
  function qa(im, maxW, maxH) {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let semi = 0, op = 0; const pal = new Set();
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] && d[i + 3] < 255) semi++; if (d[i + 3]) { op++; pal.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); } }
    const out = [];
    out.push(semi ? ['bad', T(`${semi} puoliläpinäkyvää pikseliä – vain 0 tai 255 sallittu`, `${semi} semi-transparent pixels – only 0 or 255 allowed`)] : ['ok', T('läpinäkyvyys 0/255', 'alpha 0/255')]);
    if (!op) out.push(['bad', T('kuva on tyhjä', 'the picture is empty')]);
    if (maxW && (im.width > maxW || im.height > maxH)) out.push(['bad', T(`liian suuri (${im.width}×${im.height}, enintään ${maxW}×${maxH})`, `too big (${im.width}×${im.height}, at most ${maxW}×${maxH})`)]);
    else out.push(['ok', `${im.width}×${im.height}`]);
    out.push(pal.size > 48 && maxW ? ['warn', T(`${pal.size} väriä – pelikoossa yleensä alle 30`, `${pal.size} colours – game size is usually under 30`)] : ['ok', T(`${pal.size} väriä`, `${pal.size} colours`)]);
    return out;
  }
  function crop(im) {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0);
    return { src: o.toDataURL('image/png'), origin: [x0, y0], size: [o.width, o.height] };
  }

  // ---------------------------------------------------------------- events
  function onKey(ev) {
    if (E.tab !== 'pose' || !/^Arrow/.test(ev.key) || /INPUT|SELECT/.test(ev.target.tagName)) return;
    ev.preventDefault(); const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; move(d[0], d[1]);
  }
  function move(dx, dy) {
    const P = X().poses.poses[E.pose]; if (!P || !P.joints[E.joint]) return;
    const list = [E.joint].concat(E.kids ? XP().childJoints(E.joint) : []);
    for (const j of list) if (P.joints[j]) P.joints[j] = [P.joints[j][0] + dx, P.joints[j][1] + dy];
    E.cmp = null; ui();
  }
  async function onClick(ev) {
    const t = ev.target.closest('[data-t],[data-x],[data-v],[data-p],[data-mv],[data-k2]') || ev.target;
    if (t.dataset.t) { E.tab = t.dataset.t; E.msg = ''; return ui(); }
    if (t.dataset.v) { E.sel = t.dataset.v; return ui(); }
    if (t.dataset.p) { E.pose = t.dataset.p; E.cmp = null; return ui(); }
    if (t.dataset.mv) { const [dx, dy] = t.dataset.mv.split(',').map(Number); return move(dx, dy); }
    if (t.dataset.k2) { const k = t.dataset.k2; if (k === 'mode') E.mode = E.mode === 'game' ? 'master' : 'game'; else E[k] = !E[k]; E.cmp = null; return ui(); }
    if (t.id === 'psCv') {   // pick the nearest joint
      const z = +t.dataset.z, r = t.getBoundingClientRect(), sx = t.width / r.width;
      const x = (ev.clientX - r.left) * sx / z, y = (ev.clientY - r.top) * sx / z;
      const P = X().poses.poses[E.pose]; let best = null, bd = 1e9;
      for (const [n] of Object.entries(P.joints)) { const p = XP().jointAt(P, n, E.mode); const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; best = n; } }
      if (best) { E.joint = best; return ui(); }
    }
    if (t.id === 'bpPiece' && E.pick) {
      const v = X().lib.variants[E.sel], z = +t.dataset.z, r = t.getBoundingClientRect(), sx = t.width / r.width;
      v.game.pivot = [Math.floor((ev.clientX - r.left) * sx / z), Math.floor((ev.clientY - r.top) * sx / z)]; v.draft = true; return ui();
    }
    if (t.id === 'bpImpG' && E.imp) { const z = +t.dataset.z, r = t.getBoundingClientRect(), sx = t.width / r.width; E.imp.pivot = [Math.floor((ev.clientX - r.left) * sx / z), Math.floor((ev.clientY - r.top) * sx / z)]; return ui(); }
    if (t.id === 'bpImpM' && E.imp) { const r = t.getBoundingClientRect(), sx = t.width / r.width; E.imp.mpivot = [Math.round((ev.clientX - r.left) * sx), Math.round((ev.clientY - r.top) * sx)]; return ui(); }
    const x = t.dataset.x; if (!x) return;
    if (x === 'close') { const mm = document.querySelector('#saeOv .sae-modal'); if (mm) mm.remove(); return; }
    if (x === 'save') { try { XP().saveDraft(); E.msg = T('Luonnos tallennettu tähän selaimeen.', 'Draft saved in this browser.'); } catch (e) { E.msg = String(e); } return ui(); }
    if (x === 'discard') { if (!confirm(T('Hylätäänkö luonnos?', 'Discard the draft?'))) return; XP().discardDraft(); E.msg = T('Luonnos hylätty.', 'Draft discarded.'); return ui(); }
    if (x === 'export') { const f = XP().exportFiles(); for (const n in f) download(n, f[n]); E.msg = T('Viety: PartLibrary.json, GarmentParts.json, Poses.json. Tuodut kuvat ovat tiedostoissa data-URL-muodossa, kunnes ne yhdistetään buildiin.', 'Exported PartLibrary.json, GarmentParts.json, Poses.json. Imported pictures stay as data URLs in the files until merged into the build.'); return ui(); }
    if (x === 'newpose') {
      const id = prompt(T('Uuden asennon tunniste', 'New pose id'), E.pose + '_copy'); if (!id || X().poses.poses[id]) return;
      const P = JSON.parse(JSON.stringify(X().poses.poses[E.pose])); delete P.compare; P.note = ''; X().poses.poses[id] = P; E.pose = id; return ui();
    }
    if (x === 'delpose') { if (Object.keys(X().poses.poses).length < 2 || !confirm(T(`Poistetaanko asento ${E.pose}?`, `Delete pose ${E.pose}?`))) return; delete X().poses.poses[E.pose]; E.pose = Object.keys(X().poses.poses)[0]; return ui(); }
    if (x === 'map') {
      const fm = X().poses.frameMap = X().poses.frameMap || {}; const a = fm[E.mapAnim] = fm[E.mapAnim] || {}; const d = a[E.mapDir] = a[E.mapDir] || [];
      while (d.length <= E.mapFrame) d.push(null); d[E.mapFrame] = E.pose; E.msg = `${E.mapAnim} ${E.mapDir} #${E.mapFrame} → ${E.pose}`; return ui();
    }
    if (x === 'cmp') {
      const P = X().poses.poses[E.pose]; E.cmp = T('Verrataan…', 'Comparing…'); draw();
      if (!P.compare) { E.cmp = T('Tällä asennolla ei ole kokonaista vastinetta (uusi asento). Lähteet näkyvät oikealla.', 'This pose has no whole-sprite counterpart (a new pose). Its sources are shown on the right.'); return ui(); }
      const [r1, r2] = await Promise.all([XP().compare(P, look(), 'game'), XP().compare(P, look(), 'master')]);
      E.cmp = `${T('Pelikoko', 'Game size')}: ${r1.diff} ${T('eroavaa pikseliä', 'different pixels')} / ${r1.pixels}\n${T('Alkuperäinen', 'Original')}: ${r2.diff} ${T('eroavaa pikseliä', 'different pixels')} / ${r2.pixels}` + (r1.diff === 0 && r2.diff === 0 ? '\n✓ ' + T('identtinen kokonaisen spriten kanssa', 'identical to the whole sprite') : '');
      return ui();
    }
    if (x === 'addvar') {
      const I = E.imp || {}; I.part = I.part || 'armR'; I.view = I.view || 's';
      if (!I.game || !I.pivot || !I.anatomy) { E.msg = T('Tarvitaan osa, kuvakulma, anatomia, pelikoon PNG ja nivelpiste.', 'Part, view, anatomy, game PNG and pivot are needed.'); return ui(); }
      if ((I.qa || []).some(q => q[0] === 'bad')) { E.msg = T('Korjaa laatuvirheet ennen lisäämistä.', 'Fix the quality errors first.'); return ui(); }
      if (I.master && !I.mpivot) { E.msg = T('Klikkaa myös alkuperäisen kuvan nivelpiste.', 'Click the pivot on the original too.'); return ui(); }
      const id = `${I.part}.${I.view}.${I.anatomy.replace(/[^a-z0-9_]/gi, '_').toLowerCase()}`;
      if (X().lib.variants[id] && !confirm(T(`${id} on jo olemassa. Korvataanko?`, `${id} exists. Replace?`))) return;
      X().lib.variants[id] = {
        part: I.part, view: I.view, anatomy: id.split('.')[2], source: { import: true }, face: I.part === 'head' ? 'baked' : null, mirrorOk: false, draft: true,
        game: { src: I.game, origin: [0, 0], size: [I.gameImg.width, I.gameImg.height], pivot: I.pivot },
        master: I.master ? { src: I.master, origin: [0, 0], size: [I.masterImg.width, I.masterImg.height], pivot: I.mpivot } : undefined,
      };
      E.sel = id; E.imp = null; E.tab = 'parts'; E.msg = T(`Lisätty ${id}. Tallenna luonnos, niin se säilyy.`, `Added ${id}. Save the draft to keep it.`); return ui();
    }
  }
  async function onChange(ev) {
    const t = ev.target;
    if (t.dataset.k) {
      const k = t.dataset.k;
      if (k === 'pick' || k === 'kids') E[k] = t.checked;
      else if (k === 'mapFrame') E[k] = Math.max(0, +t.value | 0);
      else E[k] = t.value;
      E.cmp = null; return ui();
    }
    if (t.dataset.part) { const P = X().poses.poses[E.pose]; P.parts[t.dataset.part] = t.value || null; const hv = X().lib.variants[P.parts.head]; P.headView = hv && hv.view !== P.view ? hv.view : undefined; E.cmp = null; return ui(); }
    if (t.dataset.vf) { const v = X().lib.variants[E.sel], f = t.dataset.vf; v[f] = t.type === 'checkbox' ? t.checked : (t.value || null); v.draft = true; return ui(); }
    if (t.dataset.i) {
      const I = E.imp = E.imp || {}, k = t.dataset.i;
      if (k === 'game' || k === 'master') {
        const f = t.files[0]; if (!f) return;
        const im = await readPng(f);
        if (k === 'game') { I.game = im.src; I.gameImg = im; I.pivot = null; I.qa = qa(im, 96, 110); }
        else { I.master = im.src; I.masterImg = im; I.mpivot = null; I.qa = (I.qa || []).concat(qa(im).map(q => [q[0], T('alkuperäinen: ', 'original: ') + q[1]])); }
      } else I[k] = t.value;
      return ui();
    }
    if (t.dataset.gimp) {
      const lib = t.dataset.gimp, f = t.files[0]; if (!f) return;
      const v = X().lib.variants[E.sel], im = await readPng(f), q = qa(im, 96, 110);
      if (q.some(x => x[0] === 'bad')) { E.msg = q.map(x => x[1]).join(' · '); return ui(); }
      let piece;
      if (im.width === v.game.size[0] && im.height === v.game.size[1]) piece = { src: im.src, origin: v.game.origin, size: v.game.size, pivot: v.game.pivot.slice() };
      else if ((im.width === 64 || im.width === 96) && im.height === 110) {
        const c = crop(im); if (!c) { E.msg = T('Tyhjä kuva.', 'Empty picture.'); return ui(); }
        const pv = [v.game.origin[0] + v.game.pivot[0], v.game.origin[1] + v.game.pivot[1]];
        piece = { src: c.src, origin: c.origin, size: c.size, pivot: [pv[0] - c.origin[0], pv[1] - c.origin[1]] };
      } else { E.msg = T(`Koko ${im.width}×${im.height} ei sovi: käytä variantin kokoa ${v.game.size.join('×')} tai koko kanvaasia 64×110. Kuvaa ei skaalata.`, `Size ${im.width}×${im.height} does not fit: use the variant size ${v.game.size.join('×')} or the whole 64×110 canvas. Pictures are never scaled.`); return ui(); }
      const slot = (V().FIG.map.libraries[lib] || {}).slot || (X().garments.libs[lib] || {}).slot;
      const L = X().garments.libs[lib] = X().garments.libs[lib] || { slot, pieces: {}, hides: {} };
      L.pieces[E.sel] = { game: piece, draft: true };
      E.msg = T(`${lib}: kappale ${E.sel} lisätty (tallenna luonnos).`, `${lib}: piece ${E.sel} added (save the draft).`); return ui();
    }
  }
  window.SAEPARTS = { open, state: E, draw };
})();
