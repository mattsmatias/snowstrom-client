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
  const GEN = { figure: OUTFIT, dir: 4, headDir: 4, action: 'idle', secondary: 'none', frame: 0, expression: 'auto', item: 'auto', scale: 4, transparent: true, bg: '#e8f1fb', play: false, timer: null, mode: 'game' };
  const E = { gen: GEN, lib: { view: 's', group: 'Arm L/R', status: 'all', prio: 'all', q: '' }, tab: 'generator', sel: 'head.s.front', pose: 'idle_s_look_se', joint: 'neck', kids: true, dressed: true, figure: OUTFIT, mode: 'game', joints: true, cmp: null, msg: '', pick: false, imp: null, mapAnim: 'idle', mapDir: 's', mapFrame: 0 };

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
    const tabs = `<div class="tabs sae-row"><button data-t="generator" class="${E.tab === 'generator' ? 'on' : ''}">Avatar Generator</button><button data-t="library" class="${E.tab === 'library' ? 'on' : ''}">Part Library</button><button data-t="parts" class="${E.tab === 'parts' ? 'on' : ''}">Body Part Editor</button><button data-t="pose" class="${E.tab === 'pose' ? 'on' : ''}">Pose Editor</button><button data-t="count" class="${E.tab === 'count' ? 'on' : ''}">${T('Kappalemäärät: kokonainen vs. modulaarinen', 'Piece counts: whole vs modular')}</button>
      <button data-x="save">${T('Tallenna luonnos', 'Save draft')}</button><button data-x="export">${T('Vie JSON-tiedostot', 'Export JSON files')}</button><button data-x="discard">${T('Hylkää luonnos', 'Discard draft')}</button><button data-x="close">${T('Sulje', 'Close')}</button>
      <small style="color:#8fa6c8;align-self:center">${X().draft ? T('Luonnos käytössä tässä selaimessa', 'Draft active in this browser') : T('Julkaistu versio', 'Published version')}</small></div>`;
    const body = E.tab === 'generator' ? generatorUI() : E.tab === 'library' ? libraryUI() : E.tab === 'parts' ? partsUI() : E.tab === 'pose' ? poseUI() : countUI();
    m.innerHTML = `<h3>Body Part &amp; Pose System</h3>${tabs}${body}<div class="msg">${esc(E.msg)}</div>`;
    m.onclick = onClick; m.onchange = onChange; m.onkeydown = onKey;
    draw();
  }



  // ---------------------------------------------------------------- Avatar Generator
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const EXPR = ['auto', 'neutral', 'happy', 'angry', 'sad', 'surprised', 'blink', 'eyes_closed', 'hurt', 'knocked_out'];
  function genOpts(extra) { const G = E.gen; return Object.assign({ figure: G.figure, dir: G.dir, headDir: G.headDir, action: G.action, secondary: G.secondary, frame: G.frame, expression: G.expression, item: G.item, mode: G.mode }, extra || {}); }
  function setFigureColor(cat, slot, cid) {
    const F = window.SAVFIG, P = F.parse(E.gen.figure).parts;
    const p = P.find(q => q.category === cat); if (!p) return;
    while (p.colors.length <= slot) p.colors.push(1); p.colors[slot] = +cid;
    E.gen.figure = F.stringify(P);
  }
  function generatorUI() {
    const G = E.gen, fd = V().FIG.data, F = window.SAVFIG, acts = V().FIG.actions.actions;
    const val = F.validate(G.figure, fd, { isAdmin: true });
    const base = Object.keys(acts).filter(a => (acts[a].composition || {}).layer === 'base'), over = Object.keys(acts).filter(a => (acts[a].composition || {}).layer === 'overlay');
    const n = (X().plan.actions[G.action] || [1]).length;
    const parts = F.parse(G.figure).parts;
    let colors = '';
    for (const p of parts) {
      const set = fd.sets[p.set]; if (!set) continue;
      const slots = []; for (const x of (set.parts || []).filter(q => q.colorable)) { if (x.regions) for (const r of x.regions) slots.push([r.fi || r.id, r.palette || x.palette]); else slots.push([p.category === 'hd' ? T('iho', 'skin') : T('väri', 'colour'), x.palette || fd.categories[p.category].palette]); }
      slots.forEach(([nm, pal], i) => {
        const P = fd.palettes[pal]; if (!P) return;
        const cur = p.colors[i] || (set.defaultColors || [])[i] || set.defaultColor || 1;
        colors += `<label><span>${esc(p.set)} · ${esc(nm)}</span><select data-gc="${esc(p.category)}:${i}">${P.colors.map(c => `<option value="${c.id}"${c.id === cur ? ' selected' : ''}>${c.id} ${esc(fi() ? c.nameFi || c.name : c.name)}</option>`).join('')}</select></label>`;
      });
    }
    const left = `<h4>Figure string</h4><input data-g="figure" value="${esc(G.figure)}" style="width:100%;font:12px ui-monospace,monospace">
      <div class="msg">${val.ok ? `<span class="ok">✓ ${esc(val.normalized)}</span>` : val.errors.map(e => `<span class="bad">✗ ${esc(e)}</span>`).join('\n')}</div>
      <h4>${T('Vartalon suunta', 'Body direction')}</h4><div class="sae-row">${DIRS.map((d, i) => `<button data-gdir="${i}" class="${G.dir === i ? 'on' : ''}">${d}</button>`).join('')}</div>
      <h4>${T('Pään suunta', 'Head direction')}</h4><div class="sae-row">${[-1, 0, 1].map(k => { const h = (G.dir + k + 8) % 8; return `<button data-ghd="${h}" class="${G.headDir === h ? 'on' : ''}">${DIRS[h]}${k ? (k > 0 ? ' +1' : ' −1') : ''}</button>`; }).join('')}</div>
      <label><span>${T('Toiminto', 'Action')}</span><select data-g="action">${base.map(a => `<option${a === G.action ? ' selected' : ''}>${a}</option>`).join('')}</select></label>
      <label><span>${T('Toinen toiminto', 'Secondary action')}</span><select data-g="secondary"><option value="none">–</option>${over.map(a => { const c = SAVPARTS().combinable(G.action, a); return `<option value="${a}"${a === G.secondary ? ' selected' : ''}${c.ok ? '' : ' disabled'}>${a}${c.ok ? '' : ' ✗'}</option>`; }).join('')}</select></label>
      <label><span>${T('Ruutu', 'Frame')}</span><input type="range" min="0" max="${n - 1}" value="${G.frame % n}" data-g="frame"> ${G.frame % n + 1}/${n} <button data-gx="play" class="${G.play ? 'on' : ''}">${G.play ? '❚❚' : '▶'}</button></label>
      <label><span>${T('Ilme', 'Expression')}</span><select data-g="expression">${EXPR.map(x => `<option${x === G.expression ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
      <label><span>${T('Käsitavara', 'Hand item')}</span><select data-g="item">${['auto', 'none', 'snowball', 'basketball', 'cocoa'].map(x => `<option${x === G.item ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
      <h4>${T('Iho ja vaatteiden värit', 'Skin and clothing colours')}</h4>${colors}
      <h4>${T('Vienti', 'Export')}</h4>
      <div class="sae-row">${[1, 2, 4, 8].map(k => `<button data-gs="${k}" class="${G.scale === k ? 'on' : ''}">${k}×</button>`).join('')}</div>
      <label><input type="checkbox" data-g="transparent"${G.transparent ? ' checked' : ''}> ${T('Läpinäkyvä tausta', 'Transparent background')}</label>
      ${G.transparent ? '' : `<label><span>${T('Tausta', 'Background')}</span><input type="color" data-g="bg" value="${G.bg}"></label>`}
      <label><input type="checkbox" data-g="master"${G.mode === 'master' ? ' checked' : ''}> ${T('Alkuperäinen koko', 'Original size')}</label>
      <div class="sae-row"><button data-gx="png" class="pri">${T('Vie PNG', 'Export PNG')}</button><button data-gx="png8">${T('Vie 8 suuntaa', 'Export 8 directions')}</button></div>`;
    const mid = `<canvas id="genCv" class="stage"></canvas><h4>${T('Kaikki 8 suuntaa', 'All 8 directions')}</h4><div class="row" id="gen8"></div>`;
    const right = `<h4>${T('Tila', 'Status')}</h4><div class="msg" id="genInfo"></div>`;
    return `<div class="sae-bp"><div class="col">${left}</div><div class="col">${mid}</div><div class="col">${right}</div></div>`;
  }
  const SAVPARTS = () => window.SAVPARTS;
  function drawGenerator() {
    const $ = id => document.getElementById(id), G = E.gen; if (!$('genCv')) return;
    const c = XP().compose(genOpts()), I = c._info;
    const sc = G.mode === 'master' ? 0.25 : G.scale;
    const big = G.mode === 'master' ? (() => { const o = document.createElement('canvas'); o.width = c.width * sc; o.height = c.height * sc; const g = o.getContext('2d'); g.drawImage(c, 0, 0, o.width, o.height); return o; })() : XP().toPng(c, sc, G.transparent ? null : G.bg);
    const cv = $('genCv'); cv.width = big.width; cv.height = big.height; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    if (G.transparent) { for (let y = 0; y < cv.height; y += 8) for (let x = 0; x < cv.width; x += 8) { g.fillStyle = ((x + y) / 8) % 2 ? '#d8e0ec' : '#eef2f8'; g.fillRect(x, y, 8, 8); } }
    g.drawImage(big, 0, 0);
    const strip = $('gen8'); strip.innerHTML = '';
    for (let d = 0; d < 8; d++) {
      const k = XP().compose(genOpts({ dir: d, headDir: d, mode: 'game' }));
      const f = document.createElement('figure'), cc = document.createElement('canvas'); f.appendChild(cc);
      const cap = document.createElement('figcaption'); cap.textContent = DIRS[d]; f.appendChild(cap); strip.appendChild(f);
      zoomTo(cc, k, 2, G.transparent ? '#eef2f8' : G.bg);
    }
    const C = I.compose || {}, miss = I.missingVariants || [], gm = (I.missing || []).filter(q => q.variant !== '*');
    const srcRows = Object.entries(C.parts || {}).map(([p, an]) => {
      const it = (I.layout || []).find(q => q.part === p); const id = it ? it.id : '–';
      const st = !it ? T('ei piirretä tässä suunnassa', 'not drawn in this view') : it.missing ? '✗ ' + T('puuttuu', 'missing') : it.empty ? T('piilossa', 'hidden') : (it.v && it.v.symmetric ? '✓ ' + T('peilattu (S/N)', 'mirrored (S/N)') : it.v && it.v.mirrorFrom ? '✓ ' + T('peilattu', 'mirrored') : '✓');
      return `${p.padEnd(6)} ${String(an).padEnd(14)} ${st}  <span class="note">${esc(C.sources[p] || '')}</span>`;
    }).join('\n');
    $('genInfo').innerHTML = [
      C.blocked ? `<span class="bad">✗ ${esc(C.blocked)}</span>` : (G.secondary !== 'none' ? `<span class="ok">✓ ${esc(G.action)} + ${esc(G.secondary)}</span>` : ''),
      C.headNote ? `<span class="warn">! ${esc(C.headNote)}</span>` : (C.headView !== C.view ? `<span class="ok">✓ ${T('pää', 'head')} ${C.headView.toUpperCase()}</span>` : ''),
      `${T('Ruutu', 'Frame')} ${(C.frame || 0) + 1}/${C.frames || 1} · ${T('suunta', 'view')} ${(C.view || '').toUpperCase()}`,
      `<b>${T('Osat', 'Parts')}</b>\n${srcRows}`,
      miss.length ? `<span class="bad">${T('Puuttuvat osat', 'Missing parts')} (${miss.length}) – ${T('ei piirretä korvikkeita', 'no stand-ins are drawn')}</span>` : `<span class="ok">✓ ${T('kaikki osat löytyvät', 'all parts found')}</span>`,
      gm.length ? `<span class="bad">${T('Puuttuvat vaatekappaleet', 'Missing garment pieces')} (${gm.length}): ${esc(gm.slice(0, 8).map(q => q.lib + ' ' + q.variant).join(', '))}${gm.length > 8 ? '…' : ''}</span>` : '',
      I.item ? `${T('Käsitavara', 'Hand item')}: ${esc(I.item.name)} – ${esc(I.item.state)}${I.item.z ? ' (' + I.item.z + ')' : ''}${I.item.why ? ' · ' + esc(I.item.why) : ''}` : '',
      I.regions ? `<span class="ok">✓ ${T('värialueet käytössä', 'colour regions in use')}</span>` : '',
      `<span class="note">${T('Välimuisti', 'Cache')}: ${XP().cache.size} · ${T('osumat', 'hits')} ${XP().cache.stats.hits} / ${T('ohi', 'misses')} ${XP().cache.stats.misses}</span>`,
    ].filter(Boolean).join('\n');
  }
  function genPlay() {
    const G = E.gen; clearTimeout(G.timer);
    if (!G.play || E.tab !== 'generator' || !document.getElementById('genCv')) { G.play = false; return; }
    const A = (V().FIG.animations.animations[G.action] || {}), ms = A.frameMs || 160;
    G.timer = setTimeout(() => { G.frame = (G.frame + 1) % ((X().plan.actions[G.action] || [1]).length * (G.secondary !== 'none' ? 4 : 1)); drawGenerator(); const r = document.querySelector('[data-g=frame]'); if (r) r.value = G.frame % (X().plan.actions[G.action] || [1]).length; genPlay(); }, ms);
  }

  // ---------------------------------------------------------------- Part Library (catalogue of every variant the 19 actions need)
  const GROUPS = { 'Head': ['head'], 'Eyes': ['eyes'], 'Brows': ['brows'], 'Mouth': ['mouth'], 'Torso': ['torso'], 'Pelvis': ['pelvis'],
    'Arm L/R': ['armL', 'armR'], 'Hand L/R': ['handL', 'handR'], 'Leg L/R': ['legL', 'legR'], 'Foot L/R': ['footL', 'footR'] };
  const ST = { ready: ['ok', T('Valmis', 'Ready')], missing: ['bad', T('Puuttuu', 'Missing')], fix: ['warn', T('Korjattava', 'Needs fixing')], mirror: ['note', T('Peilattu', 'Mirrored')] };
  /** live status: the plan's status, upgraded to ready when the variant now exists (imported in this browser) */
  function liveStatus(e) {
    const v = X().lib.variants[e.id];
    if (v && !v.empty && v.draft) return 'ready';
    return e.status;
  }
  function planList() {
    const P = X().plan; if (!P) return [];
    const L = E.lib, parts = GROUPS[L.group] || [];
    return Object.values(P.variants).filter(e => (L.view === 'all' || e.view === L.view) && parts.includes(e.part)
      && (L.status === 'all' || liveStatus(e) === L.status) && (L.prio === 'all' || String(e.priority) === L.prio)
      && (!L.q || (e.id + ' ' + e.fi + ' ' + e.actions.join(' ')).toLowerCase().includes(L.q.toLowerCase())));
  }
  function libraryUI() {
    const P = X().plan; if (!P) return `<div class="msg bad">${T('PartPlan.json puuttuu – aja tools/part_plan.py', 'PartPlan.json missing – run tools/part_plan.py')}</div>`;
    const sm = P.summary, L = E.lib, list = planList();
    const cnt = st => Object.values(P.variants).filter(e => liveStatus(e) === st).length;
    const head = `<div class="msg">${T('Variantteja', 'Variants')} ${sm.variants}: <span class="ok">${T('valmis', 'ready')} ${cnt('ready')}</span> · <span class="bad">${T('puuttuu', 'missing')} ${cnt('missing')}</span> · <span class="warn">${T('korjattava', 'needs fixing')} ${cnt('fix')}</span> · <span class="note">${T('peilattu', 'mirrored')} ${cnt('mirror')}</span>
${T('Toimitettavat PNG:t', 'PNG files to deliver')}: ${sm.deliveryFiles} – ${T('vartalo-osat', 'body parts')} ${sm.deliveryBodyParts} · ${T('ilmeet', 'expressions')} ${sm.deliveryFaces || 0} · ${T('vaatekappaleet', 'garment pieces')} ${sm.deliveryGarments} · ${T('käsitavarat', 'hand items')} ${sm.deliveryItems}
${(sm.steps || []).map(q => `${esc(q.name)} ${q.files}`).join(' → ')} · ${T('kokonaisina spriteinä vastaava määrä', 'same with whole sprites')}: ${sm.wholeSpriteEquivalent.files}</div>
      <div class="sae-row" style="margin:6px 0">${['all', ...P.drawnViews, ...Object.keys(P.mirroredViews)].map(v => `<button data-lv="${v}" class="${L.view === v ? 'on' : ''}">${v === 'all' ? T('kaikki', 'all') : v.toUpperCase()}</button>`).join('')}</div>
      <div class="sae-row" style="margin:6px 0">${Object.keys(GROUPS).map(gk => `<button data-lg="${gk}" class="${L.group === gk ? 'on' : ''}">${gk}</button>`).join('')}</div>
      <div class="sae-row" style="margin:6px 0">${['all', 'ready', 'missing', 'fix', 'mirror'].map(st => `<button data-ls="${st}" class="${L.status === st ? 'on' : ''}">${st === 'all' ? T('kaikki tilat', 'all states') : ST[st][1]}</button>`).join('')}
        <select data-k="libprio"><option value="all">${T('kaikki prioriteetit', 'all priorities')}</option>${[0, 1, 2, 3].map(p => `<option value="${p}"${L.prio === String(p) ? ' selected' : ''}>P${p}</option>`).join('')}</select>
        <input data-k="libq" placeholder="${T('hae (id, asento, toiminto)', 'search (id, pose, action)')}" value="${esc(L.q)}" style="width:200px">
        <button data-x="tplall">${T('Vie näkyvien puuttuvien mallipohjat', 'Export templates of the missing ones shown')}</button></div>`;
    const rows = list.slice(0, 160).map(e => {
      const st = liveStatus(e), [cls, label] = ST[st];
      return `<tr><td><canvas data-thumb="${esc(e.id)}" width="1" height="1"></canvas></td><td><b>${esc(e.id)}</b><br><small class="note">${esc(e.part)} · ${esc(e.view.toUpperCase())}${e.mirrorOf ? ' ← ' + esc(e.mirrorOf) : ''}</small></td>
        <td style="text-align:left;max-width:210px">${esc(fi() ? e.fi : e.en)}</td><td>${esc(e.pivotJoint)}<br>${e.pivot.join(',')}</td><td>${e.frame.join('×')}<br><small class="note">${e.masterFrame.join('×')}</small></td>
        <td style="text-align:left;max-width:240px;white-space:normal"><small>${esc(e.actions.join(', '))}</small><br><small class="note">${e.usedBy.length} ${T('ruutua', 'frames')} · P${e.priority}</small></td>
        <td><canvas data-ref="${esc(e.reference || '')}" width="1" height="1"></canvas>${e.referenceNote ? `<br><small class="note" style="display:inline-block;max-width:120px">${esc(e.referenceNote.startsWith('older') ? T('vanha tyyli – vain asentomalli', 'old style – pose model only') : T('vain asentomalli', 'pose model only'))}</small>` : ''}</td>
        <td><span class="${cls}">${label}</span>${e.garments.some(g => g.status === 'missing') ? `<br><small class="bad">${T('vaatteita puuttuu', 'garments missing')}: ${e.garments.filter(g => g.status === 'missing').length}</small>` : ''}${e.note ? `<br><small class="note">${esc(e.note)}</small>` : ''}</td>
        <td>${st === 'mirror' ? '' : `<button data-tpl="${esc(e.id)}">${T('Mallipohja', 'Template')}</button><br><label style="font-size:11px">${T('tuo', 'import')} <input type="file" accept="image/png" data-pimp="${esc(e.id)}" style="width:140px"></label>`}</td></tr>`;
    }).join('');
    return `${head}<div class="col" style="overflow:auto"><table><tr><th></th><th>ID</th><th>${T('Asento', 'Pose')}</th><th>${T('Nivel', 'Joint')}</th><th>${T('Koko (peli / alkup.)', 'Size (game / orig.)')}</th><th>${T('Toiminnot', 'Actions')}</th><th>${T('Referenssi', 'Reference')}</th><th>${T('Tila', 'Status')}</th><th></th></tr>${rows}</table>
      ${list.length > 160 ? `<div class="msg note">${T('Näytetään 160 / ', 'Showing 160 / ')}${list.length}</div>` : ''}${!list.length ? `<div class="msg note">${T('Ei osumia', 'Nothing matches')}</div>` : ''}</div>`;
  }
  function refFrame(path) {   // base/game/<anim>/<dir>/<anim>_<dir>_00.png → whole-sprite render (bare)
    const m = /base\/game\/([a-z_]+)\/([a-z]+)\//.exec(path || ''); if (!m) return null;
    return V().render({ skin: 'base', items: {} }, { anim: m[1], dir: VIEWS.indexOf(m[2]), frame: 0, mode: 'game' });
  }
  function drawLibrary() {
    document.querySelectorAll('canvas[data-thumb]').forEach(c => {
      const id = c.dataset.thumb, v = XP().variant(id);
      if (v && !v.empty && v.game) { const im = XP().pic(v.game, !!v.mirrorFrom); if (im.complete && im.naturalWidth) zoomTo(c, im, Math.max(1, Math.floor(56 / Math.max(im.width, im.height)))); return; }
      const t = template(id, 'guide'); if (t) zoomTo(c, t, Math.max(1, Math.floor(56 / Math.max(t.width, t.height))), '#fff');
    });
    document.querySelectorAll('canvas[data-ref]').forEach(c => { const r = refFrame(c.dataset.ref); if (r) zoomTo(c, r, 1); });
  }
  /** idle pose of a view with one part tinted (where the part sits on the figure) */
  function poseWithPart(view, part) {
    const P = X().poses.poses['idle_' + view] || X().poses.poses['mirror_' + view + '_from_' + ({ sw: 'se', w: 'e', nw: 'ne' }[view])];
    if (!P) return null;
    const all = XP().render(P, { skin: 'base', items: {} }), one = XP().render(P, { skin: 'base', items: {} }, { only: new Set([part]) });
    const c = document.createElement('canvas'); c.width = all.width; c.height = all.height; const g = c.getContext('2d');
    g.globalAlpha = .45; g.drawImage(all, 0, 0); g.globalAlpha = 1;
    const d = one.getContext('2d').getImageData(0, 0, one.width, one.height), od = g.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3]) { od.data[i] = Math.round(d.data[i] * .5 + 255 * .5); od.data[i + 1] = Math.round(d.data[i + 1] * .5 + 40 * .5); od.data[i + 2] = Math.round(d.data[i + 2] * .5 + 60 * .5); od.data[i + 3] = 255; }
    g.putImageData(od, 0, 0);
    const j = (P.joints || {})[X().body.parts[part].pivot]; c._joint = j; return c;
  }
  /**
   * Sprite template for one variant of the plan.
   *  kind 'guide': exactly the PNG to deliver (W×H) as a 1:1 reference layer – ghost of the existing variant of this part in this
   *                view, the pivot pixel in red, the frame edge. Draw on a new layer, export the new layer only.
   *  kind 'sheet': ×8 annotated sheet – pixel grid, frame (= PNG size), pivot, ghost, the figure with the part highlighted,
   *                the pose reference drawing, direction, palette and rules.
   */
  function template(id, kind = 'sheet') {
    const P = X().plan; const e = P && (P.variants[id]); if (!e) return null;
    const [W, H] = e.frame, [px, py] = e.pivot;
    // ghost: the idle variant of the same part in the same view (or the drawn view for mirrors)
    const ghostId = `${e.part}.${e.view}.${(P.actions.idle[0] || {})[e.part] || 'hang'}`;
    const gv = XP().variant(ghostId); let ghost = null, gp = null;
    if (gv && !gv.empty && gv.game) { const im = XP().pic(gv.game, !!gv.mirrorFrom); if (im.complete && im.naturalWidth) { ghost = im; gp = [gv.mirrorFrom ? gv.game.size[0] - 1 - gv.game.pivot[0] : gv.game.pivot[0], gv.game.pivot[1]]; } }
    if (kind === 'guide') {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      g.fillStyle = 'rgba(90,140,220,.10)'; g.fillRect(0, 0, W, H);
      if (ghost) { g.globalAlpha = .28; g.drawImage(ghost, px - gp[0], py - gp[1]); g.globalAlpha = 1; }
      g.fillStyle = 'rgba(40,90,200,.35)'; g.fillRect(0, 0, W, 1); g.fillRect(0, H - 1, W, 1); g.fillRect(0, 0, 1, H); g.fillRect(W - 1, 0, 1, H);
      g.fillStyle = 'rgba(255,40,70,.45)'; g.fillRect(px - 2, py, 5, 1); g.fillRect(px, py - 2, 1, 5);
      g.fillStyle = '#ff2846'; g.fillRect(px, py, 1, 1);
      return c;
    }
    const Z = 8, M = 24, panelW = 520;
    const fw = W * Z, fh = H * Z;
    const cw = M + fw + M + panelW + M, ch = Math.max(fh + M * 2 + 40, 980);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = '#f4f7fb'; g.fillRect(0, 0, cw, ch);
    g.fillStyle = '#1b2235'; g.font = 'bold 20px sans-serif'; g.fillText(e.id + '.png', M, 22);
    const ox = M, oy = M + 16;
    // frame + ghost + grid
    g.fillStyle = '#ffffff'; g.fillRect(ox, oy, fw, fh);
    if (ghost) { g.globalAlpha = .3; g.drawImage(ghost, ox + (px - gp[0]) * Z, oy + (py - gp[1]) * Z, ghost.width * Z, ghost.height * Z); g.globalAlpha = 1; }
    for (let x = 0; x <= W; x++) { g.fillStyle = x % 5 ? 'rgba(27,34,53,.10)' : 'rgba(27,34,53,.30)'; g.fillRect(ox + x * Z, oy, 1, fh); }
    for (let y = 0; y <= H; y++) { g.fillStyle = y % 5 ? 'rgba(27,34,53,.10)' : 'rgba(27,34,53,.30)'; g.fillRect(ox, oy + y * Z, fw, 1); }
    g.strokeStyle = '#2858c8'; g.lineWidth = 3; g.strokeRect(ox - 1.5, oy - 1.5, fw + 3, fh + 3);
    g.fillStyle = 'rgba(255,40,70,.85)'; g.fillRect(ox + px * Z, oy + py * Z, Z, Z);
    g.strokeStyle = '#ff2846'; g.lineWidth = 2; g.beginPath(); g.arc(ox + px * Z + Z / 2, oy + py * Z + Z / 2, Z * 1.6, 0, 7); g.stroke();
    g.font = '12px sans-serif'; g.fillStyle = '#1b2235';
    for (let x = 0; x <= W; x += 5) g.fillText(String(x), ox + x * Z + 1, oy - 3);
    for (let y = 5; y <= H; y += 5) g.fillText(String(y), ox - 20, oy + y * Z + 4);
    g.fillStyle = '#ff2846'; g.font = 'bold 13px sans-serif'; g.fillText(`${T('nivel', 'joint')} ${e.pivotJoint} (${px},${py})`, ox + px * Z + Z * 2.2, oy + py * Z + Z);
    // right panel
    let x0 = ox + fw + M, y = oy + 4; const line = (t, f = '14px sans-serif', col = '#1b2235', dy = 19) => { g.font = f; g.fillStyle = col; g.fillText(t, x0, y); y += dy; };
    const wrap = (t, f = '13px sans-serif', col = '#1b2235') => { g.font = f; const words = String(t).split(' '); let ln = ''; for (const wd of words) { if (g.measureText(ln + wd).width > panelW - 10) { line(ln, f, col, 17); ln = ''; } ln += wd + ' '; } if (ln) line(ln, f, col, 17); };
    line(`${T('Osa', 'Part')}: ${e.part}   ${T('Kuvakulma', 'View')}: ${e.view.toUpperCase()}`, 'bold 15px sans-serif');
    wrap(`${T('Asento', 'Pose')}: ${e.anatomy} – ${fi() ? e.fi : e.en}`, 'bold 14px sans-serif', '#a8203a');
    line(`${T('PNG-koko', 'PNG size')}: ${W}×${H} px (${T('peli', 'game')})  ·  ${e.masterFrame.join('×')} (${T('alkuperäinen, valinnainen', 'original, optional')})`);
    line(`${T('Nivelpiste', 'Joint pixel')}: (${px},${py}) ${T('peli', 'game')}  ·  (${e.masterPivot.join(',')}) ${T('alkuperäinen', 'original')}`);
    wrap(`${T('Toiminnot', 'Actions')}: ${e.actions.join(', ')} (${e.usedBy.length} ${T('ruutua', 'frames')}, P${e.priority})`, '13px sans-serif');
    if (e.garments.length) wrap(`${T('Testiasun kappaleet samaan kehykseen', 'Test-outfit pieces in the same frame')}: ${e.garments.map(q => q.garment + (q.status === 'ready' ? ' ✓' : '')).join(', ')}`, '13px sans-serif');
    y += 6;
    // direction compass
    const cx = x0 + 40, cy = y + 40, ang = { n: -90, ne: -45, e: 0, se: 45, s: 90, sw: 135, w: 180, nw: -135 }[e.view] * Math.PI / 180;
    g.strokeStyle = '#8fa6c8'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 34, 0, 7); g.stroke();
    g.strokeStyle = '#2858c8'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(ang) * 30, cy + Math.sin(ang) * 30); g.stroke();
    g.font = 'bold 13px sans-serif'; g.fillStyle = '#2858c8'; g.fillText(T('katse', 'facing') + ' ' + e.view.toUpperCase(), cx + 44, cy + 5);
    // figure with the part highlighted + pose reference
    const pw = poseWithPart(e.view, e.part), ref = refFrame(e.reference);
    const fy = y + 90;
    if (pw) { g.drawImage(pw, x0, fy, pw.width * 3, pw.height * 3); g.font = '12px sans-serif'; g.fillStyle = '#1b2235'; g.fillText(T('hahmo: osa korostettu', 'figure: the part highlighted'), x0, fy + pw.height * 3 + 14); }
    if (ref) { g.drawImage(ref, x0 + 210, fy, ref.width * 3, ref.height * 3); g.font = '12px sans-serif'; g.fillStyle = '#1b2235'; g.fillText(T('asentoreferenssi', 'pose reference') + ': ' + (e.reference || '').split('/').pop(), x0 + 210, fy + ref.height * 3 + 14); if (e.referenceNote) g.fillText(e.referenceNote.startsWith('older') ? T('(vanha tyyli – vain asentomalli)', '(old style – pose model only)') : T('(eri kulma/piirros – vain asentomalli)', '(other angle/drawing – pose model only)'), x0 + 210, fy + ref.height * 3 + 28); }
    y = fy + 350;
    // palette + rules
    const keys = [['#1b2235', T('ääriviiva', 'outline')], ['#ffe0c4', 'skin 1'], ['#f2c29b', 'skin 2'], ['#d9997a', 'skin 3'], ['#a8674f', 'skin 4']];
    keys.forEach(([hx, nm], i) => { g.fillStyle = hx; g.fillRect(x0 + i * 100, y, 22, 22); g.strokeStyle = '#8fa6c8'; g.strokeRect(x0 + i * 100, y, 22, 22); g.font = '11px sans-serif'; g.fillStyle = '#1b2235'; g.fillText(hx, x0 + i * 100 + 26, y + 10); g.fillText(nm, x0 + i * 100 + 26, y + 22); });
    y += 40;
    for (const r of [T('Tallenna tasan tämän kehyksen kokoisena PNG:nä; nivelpiste täsmälleen merkittyyn pikseliin.', 'Save as a PNG exactly this frame size; the joint exactly on the marked pixel.'),
      T('Läpinäkyvyys vain 0 tai 255, ei pehmennystä eikä varjoja. Ääriviiva #1b2235, iho neljällä yllä olevalla sävyllä.', 'Alpha 0 or 255 only, no anti-aliasing or shadows. Outline #1b2235, skin in the four tones above.'),
      T('Piirrä osa kokonaisena ja 2–3 px nivelen yli, myös se mikä jää toisen osan alle.', 'Draw the part whole and 2–3 px past the joint, also what another part covers.'),
      T('Ei skaalausta eikä kiertoa: eri kulma = oma piirros. Haamu = nykyinen idle-osa samassa mittakaavassa.', 'No scaling or rotation: another angle is its own drawing. Ghost = the current idle part at the same scale.'),
      T('Vaatekappaleet (parka, housut…) samaan kehykseen, sama nivelpiste, nimellä clothing/<vaate>/' + e.id + '.png.', 'Garment pieces (parka, trousers…) in the same frame, same joint, named clothing/<garment>/' + e.id + '.png.')]) wrap('• ' + r, '13px sans-serif');
    if (e.note) wrap(T('Huom: ', 'Note: ') + e.note, 'italic 13px sans-serif', '#a8203a');
    return c;
  }
  function downloadCanvas(c, name) { const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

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
    if (E.tab === 'library') return drawLibrary();
    if (E.tab === 'generator') return drawGenerator();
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
    const t = ev.target.closest('[data-t],[data-x],[data-v],[data-p],[data-mv],[data-k2],[data-lv],[data-lg],[data-ls],[data-tpl],[data-gdir],[data-ghd],[data-gs],[data-gx]') || ev.target;
    if (t.dataset.gdir) { const d = +t.dataset.gdir, k = (E.gen.headDir - E.gen.dir + 8) % 8; E.gen.dir = d; E.gen.headDir = (d + (k === 1 ? 1 : k === 7 ? -1 : 0) + 8) % 8; return ui(); }
    if (t.dataset.ghd) { E.gen.headDir = +t.dataset.ghd; return ui(); }
    if (t.dataset.gs) { E.gen.scale = +t.dataset.gs; return ui(); }
    if (t.dataset.gx === 'play') { E.gen.play = !E.gen.play; ui(); return genPlay(); }
    if (t.dataset.gx === 'png') { const G = E.gen, c = XP().compose(genOpts()); downloadCanvas(G.mode === 'master' ? c : XP().toPng(c, G.scale, G.transparent ? null : G.bg), `avatar_${G.action}${G.secondary !== 'none' ? '+' + G.secondary : ''}_${DIRS[G.dir].toLowerCase()}_${G.frame}${G.mode === 'master' ? '_orig' : '_' + G.scale + 'x'}.png`); return; }
    if (t.dataset.gx === 'png8') { const G = E.gen, cs = [0, 1, 2, 3, 4, 5, 6, 7].map(d => XP().compose(genOpts({ dir: d, headDir: d, mode: 'game' }))); const w = cs[0].width, h = cs[0].height, o = document.createElement('canvas'); o.width = w * 8; o.height = h; const g = o.getContext('2d'); cs.forEach((c, i) => g.drawImage(c, i * w, 0)); downloadCanvas(XP().toPng(o, G.scale, G.transparent ? null : G.bg), `avatar_${G.action}_8dirs_${G.frame}_${G.scale}x.png`); return; }
    if (t.dataset.lv) { E.lib.view = t.dataset.lv; return ui(); }
    if (t.dataset.lg) { E.lib.group = t.dataset.lg; return ui(); }
    if (t.dataset.ls) { E.lib.status = t.dataset.ls; return ui(); }
    if (t.dataset.tpl) { const c = template(t.dataset.tpl, 'sheet'), gd = template(t.dataset.tpl, 'guide'); if (c) { downloadCanvas(c, 'template_' + t.dataset.tpl + '.png'); downloadCanvas(gd, 'guide_' + t.dataset.tpl + '.png'); } return; }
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
    if (x === 'tplall') {
      const ids = planList().filter(e => liveStatus(e) === 'missing' || liveStatus(e) === 'fix').map(e => e.id).slice(0, 40);
      for (const id of ids) { downloadCanvas(template(id, 'sheet'), 'template_' + id + '.png'); downloadCanvas(template(id, 'guide'), 'guide_' + id + '.png'); }
      E.msg = T(`Viety ${ids.length} mallipohjaa (enintään 40 kerralla; kaikki mallipohjat ovat myös valmiina ZIP-tiedostona).`, `Exported ${ids.length} templates (at most 40 at a time; all templates also come as a ZIP).`); return ui();
    }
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
    if (t.dataset.g) {
      const k = t.dataset.g, G = E.gen;
      if (k === 'transparent') G.transparent = t.checked; else if (k === 'master') G.mode = t.checked ? 'master' : 'game';
      else if (k === 'frame') G.frame = +t.value; else G[k] = t.value;
      if (k === 'action') { G.frame = 0; if (!XP().combinable(G.action, G.secondary).ok) G.secondary = 'none'; }
      return ui();
    }
    if (t.dataset.gc) { const [cat, i] = t.dataset.gc.split(':'); setFigureColor(cat, +i, t.value); return ui(); }
    if (t.dataset.k === 'libprio') { E.lib.prio = t.value; return ui(); }
    if (t.dataset.k === 'libq') { E.lib.q = t.value; return ui(); }
    if (t.dataset.pimp) {
      const id = t.dataset.pimp, e = X().plan.variants[id], f = t.files[0]; if (!f || !e) return;
      const im = await readPng(f), q = qa(im, 96, 110);
      if (q.some(x => x[0] === 'bad')) { E.msg = id + ': ' + q.filter(x => x[0] !== 'ok').map(x => x[1]).join(' · '); return ui(); }
      if (im.width !== e.frame[0] || im.height !== e.frame[1]) { E.msg = T(`${id}: koko ${im.width}×${im.height}, mallipohja vaatii ${e.frame.join('×')} (nivel ${e.pivot.join(',')}). Kuvaa ei skaalata – tallenna mallipohjan kokoisena tai tuo Body Part Editorissa ja klikkaa nivelpiste.`, `${id}: size ${im.width}×${im.height}, the template needs ${e.frame.join('×')} (joint ${e.pivot.join(',')}). Pictures are never scaled – save it at the template size, or import it in the Body Part Editor and click the joint.`); return ui(); }
      const c = crop(im); if (!c) { E.msg = T('Tyhjä kuva.', 'Empty picture.'); return ui(); }
      X().lib.variants[id] = { part: e.part, view: e.view, anatomy: e.anatomy, source: { import: true, template: true }, face: e.part === 'head' ? 'baked' : null, mirrorOk: false, draft: true,
        game: { src: c.src, origin: c.origin, size: c.size, pivot: [e.pivot[0] - c.origin[0], e.pivot[1] - c.origin[1]] } };
      E.msg = T(`${id} tuotu (nivel mallipohjasta). Tallenna luonnos.`, `${id} imported (joint from the template). Save the draft.`); return ui();
    }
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
  window.SAEPARTS = { open, state: E, draw, template, planList };
})();
