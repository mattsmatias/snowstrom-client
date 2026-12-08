/* Avatar Studio 2.0 → PixelLab (SAEPL). Developer tool – the game and its heroes are not touched.
 * View: clothing per slot + colour, skin, 8 directions, all animations, frame stop, FPS, layer visibility, held items.
 * Fix tools: per-frame X/Y offset, ground anchor (click the foot contact), hand anchor (click), release frame,
 * item depth / no item, original vs corrected comparison, transition sequences, frame filter, lock approved frames,
 * export fixes.json. Garments: approve / reject pending sets (export catalog.json). Checks: quality, self-test, 50 avatars.
 */
(function () {
  'use strict';
  const fi = () => typeof LANG !== 'undefined' && LANG === 'fi';
  const T = (f, e) => fi() ? f : e;
  const DIRS = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];
  const ANIM_FI = { idle: 'Paikallaan', walk: 'Kävely', snow_pickup: 'Lumipallon poiminta', snow_hold: 'Lumipallo kädessä', snow_aim: 'Tähtäys',
    snow_throw: 'Heitto', hit: 'Osuma', fall: 'Kaatuminen', knocked_out: 'Tyrmätty', getup: 'Ylösnousu', victory: 'Voitto', cocoa_drink: 'Kaakao',
    sit: 'Istuminen', wave: 'Vilkutus', basketball_pickup: 'Koripallon poiminta', basketball_dribble: 'Kuljetus', basketball_shoot: 'Koriheitto' };
  const CAT = { hd: ['Pohjahahmo', 'Base figure'], lg: ['Housut', 'Trousers'], sh: ['Kengät', 'Shoes'], ch: ['Takit ja paidat', 'Tops'], gl: ['Hanskat', 'Gloves'],
    hr: ['Hiukset', 'Hair'], hat: ['Päähineet', 'Headwear'], items: ['Esineet', 'Items'] };
  const cl = c => fi() ? CAT[c][0] : CAT[c][1];
  const SEQS = { 'idle>snow_pickup>snow_hold>snow_aim>snow_throw>idle': 'Lumipallo', 'idle>snow_pickup>snow_hold>snow_aim*4>snow_throw>idle': 'Lumipallo, pitkä tähtäys', 'idle>hit>idle': 'Osuma', 'idle>fall>knocked_out>getup>idle': 'Kaatuminen',
    'idle>basketball_pickup>basketball_dribble>basketball_shoot>idle': 'Koripallo', 'idle>walk>idle': 'Kävely', 'idle>cocoa_drink>idle': 'Kaakao', 'idle>sit': 'Istuminen' };
  const LS = 'saepl_fixes_v2';
  const st = { fig: null, action: 'idle', dir: 0, frame: 0, play: true, fps: 0, zoom: 3, hidden: new Set(), hairMode: 'auto', all8: false,
    anchors: true, ground: true, checker: true, compare: true, edit: '', panel: 'qa', filter: 'all', seq: '', perf: null, test: null };
  let ov = null, raf = 0, last = 0, acc = 0, report = null, seqRun = null, base = 'avatar/';
  let fx = null, cat = null;                       // fixes draft, catalog draft

  const css = `#saeplOv{position:fixed;inset:0;z-index:100000;background:#0b1424;color:#dfe9f7;font:13px/1.4 system-ui,sans-serif;display:flex;flex-direction:column}
#saeplOv .top{display:flex;gap:10px;align-items:center;padding:8px 12px;border-bottom:2px solid #22355a;background:#101d33}
#saeplOv .top small{color:#8fa6c8}#saeplOv .top .x{margin-left:auto}
#saeplOv .main{flex:1;display:flex;min-height:0}
#saeplOv .side{width:310px;overflow:auto;padding:8px 10px;border-right:2px solid #22355a}
#saeplOv .stage{flex:1;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:10px}
#saeplOv h4{margin:10px 0 4px;color:#5aeeff;font-size:12px;text-transform:uppercase;letter-spacing:.05em}
#saeplOv label{display:flex;gap:6px;align-items:center;margin:3px 0}
#saeplOv select,#saeplOv input[type=number]{background:#16243d;color:#dfe9f7;border:1px solid #2c4470;border-radius:5px;padding:3px}
#saeplOv button{background:#1a2b4a;color:#dfe9f7;border:1px solid #2c4470;border-radius:6px;padding:4px 8px;cursor:pointer;font:inherit}
#saeplOv button.on{background:#1c5a7a;border-color:#5aeeff}#saeplOv button:disabled{opacity:.4;cursor:default}
#saeplOv button.ok{background:#174a2e;border-color:#3fbf73}#saeplOv button.no{background:#4a1d1a;border-color:#bf4f3f}
#saeplOv .row{display:flex;gap:4px;flex-wrap:wrap;align-items:center}
#saeplOv .sw{width:22px;height:22px;border-radius:5px;border:2px solid #22355a;cursor:pointer;display:inline-block}#saeplOv .sw.on{border-color:#5aeeff}
#saeplOv canvas{image-rendering:pixelated;image-rendering:crisp-edges}
#saeplOv .cvwrap{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-start}
#saeplOv figure{margin:0;text-align:center;font-size:11px;color:#8fa6c8}
#saeplOv .rep{background:#111c30;border:2px solid #22355a;border-radius:8px;padding:8px 10px;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;max-height:48vh;overflow:auto}
#saeplOv .rep a{color:#5aeeff;cursor:pointer;text-decoration:underline}
#saeplOv .ok{color:#7ff0a8}#saeplOv .bad{color:#ff9b8a}#saeplOv .warn{color:#ffd23f}#saeplOv .note{color:#8fa6c8}
#saeplOv .tag{display:inline-block;padding:0 5px;border-radius:4px;font-size:11px;margin:1px 2px;background:#5a4a10;color:#ffd23f}
#saeplOv .tag.r{background:#5a1f18;color:#ff9b8a}#saeplOv .tag.l{background:#174a2e;color:#7ff0a8}
#saeplOv .fixbox{background:#101d33;border:1px solid #2c4470;border-radius:8px;padding:6px 8px;margin-top:4px}
@media (max-width:760px){#saeplOv .main{flex-direction:column}#saeplOv .side{width:auto;max-height:44vh;border-right:0;border-bottom:2px solid #22355a}}`;

  const P = () => window.SAPL;
  const M = () => P().R.M;
  const A = (a = st.action) => M().actions[a];
  const N = () => A().frames;
  const dc = () => DIRS[st.dir];
  const fps = () => st.fps || A().fps;
  const key = (a = st.action, d = dc(), f = st.frame) => `${a}/${d}/${f}`;
  const E = (a = st.action, d = dc(), f = st.frame) => A(a).dirs[d][Math.min(f, A(a).frames - 1)];
  const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const regenOf = k => (report && report.regenerate || []).filter(r => `${r.action}/${r.dir}/${r.frame}` === k);

  async function open() {
    if (ov) return;
    if (!document.getElementById('saeplCss')) { const s = document.createElement('style'); s.id = 'saeplCss'; s.textContent = css; document.head.appendChild(s); }
    ov = el(`<div id="saeplOv"><div class="top"><b>Avatar Studio 2.0 · PixelLab</b><small>${T('testinäkymä – ei käytössä pelissä', 'test view – not used in the game')}</small><button data-a="locker">${T('Pukukaappi', 'Locker')}</button><button data-a="lobby">${T('Lobby-testi', 'Lobby test')}</button><button class="x" data-a="close">${T('Sulje', 'Close')}</button></div>
      <div class="main"><div class="side" id="saeplSide">${T('Ladataan…', 'Loading…')}</div><div class="stage" id="saeplStage"></div></div></div>`);
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick); ov.addEventListener('change', onChange); ov.addEventListener('input', onChange);
    base = window.SAPL_BASE != null ? window.SAPL_BASE : 'avatar/';
    try {
      await P().load(base);
      const j = f => fetch(base + 'pixellab/' + f).then(r => r.ok ? r.json() : null).catch(() => null);
      [report, fx, cat] = await Promise.all([j('report.json'), j('fixes.json'), j('catalog.json')]);
      fx = fx || {}; for (const k of ['offsets', 'anchors', 'release', 'locked', 'depth', 'noItem']) fx[k] = fx[k] || {};
      try { const d = JSON.parse(localStorage.getItem(LS) || 'null'); if (d) { for (const k of ['offsets', 'anchors', 'release', 'locked', 'depth', 'noItem']) Object.assign(fx[k], d.fx[k] || {}); if (d.cat) for (const s in d.cat) if (cat.sets[s]) cat.sets[s].status = d.cat[s]; } } catch (e) { /* no draft */ }
    } catch (e) { document.getElementById('saeplSide').textContent = T('PixelLab-assettien lataus epäonnistui: ', 'Could not load the PixelLab assets: ') + e.message; return; }
    if (!st.fig) st.fig = JSON.parse(JSON.stringify(P().DEFAULT));
    applyDraft();
    await P().ensure(st.fig);
    side(); draw(); last = performance.now(); raf = requestAnimationFrame(loop);
  }
  function close() { cancelAnimationFrame(raf); if (ov) ov.remove(); ov = null; }
  function saveDraft() {
    const d = { fx: {}, cat: {} }; for (const k of ['offsets', 'anchors', 'release', 'locked', 'depth', 'noItem']) d.fx[k] = fx[k];
    for (const s in cat.sets) d.cat[s] = cat.sets[s].status;
    try { localStorage.setItem(LS, JSON.stringify(d)); } catch (e) { /* private mode */ }
  }
  // draft edits applied on top of the built manifest (studio only, until exported + rebuilt)
  function applyDraft() {
    const m = M();
    const at = k => { const [a, d, f] = k.split('/'); return m.actions[a] && m.actions[a].dirs[d] && m.actions[a].dirs[d][+f]; };
    for (const k in fx.offsets) { const e = at(k); if (e && !fx.locked[k]) { e.off = fx.offsets[k].slice(); e.offSrc = 'manual'; } }
    for (const k in fx.anchors) { const e = at(k); if (e && !fx.locked[k]) e.item = Object.assign({ kind: m.actions[k.split('/')[0]].item || 'hand', depth: 'front' }, e.item || {}, { anchor: fx.anchors[k].slice(), src: 'manual', baked: m.unify && !m.unify.includes(m.actions[k.split('/')[0]].item) }); }
    for (const k in fx.noItem) { const e = at(k); if (e && fx.noItem[k]) e.item = null; }
    for (const k in fx.depth) { const e = at(k); if (e && e.item) e.item.depth = fx.depth[k]; }
    for (const a in fx.release) for (const d in fx.release[a]) if (m.actions[a]) { m.actions[a].release[d] = fx.release[a][d]; (m.actions[a].releaseSrc = m.actions[a].releaseSrc || {})[d] = 'confirmed'; }
  }

  // ---------- side panel ----------
  function side() {
    const s = document.getElementById('saeplSide'); if (!s || !M()) return;
    const n = N(), fr = Math.min(st.frame, n - 1), e = E(), k = key(), locked = !!fx.locked[k];
    const sets = P().R.FD.sets;
    const slotSel = c => { const list = sets.filter(x => x.cat === c && x.status !== 'rejected');
      return `<label style="justify-content:space-between">${cl(c)}<select data-k="slot:${c}"><option value="">${T('– ei –', '– none –')}</option>${list.map(x => `<option value="${x.id}"${st.fig[c] === x.id ? ' selected' : ''}>${esc(x.name)}${x.status === 'pending' ? ' (pending)' : ''}</option>`).join('')}${list.length ? '' : `<option disabled>${T('ei grafiikkaa', 'no art')}</option>`}</select>${colourSel(c)}</label>`; };
    const colourSel = c => { const x = P().R.setById[st.fig[c]], pal = P().paletteOf(c); if (!x || !pal) return '';
      return `<select data-k="col:${c}" style="width:70px">${x.colors.map(id => { const col = pal.colors.find(q => q.id === id); return `<option value="${id}"${((st.fig.colors || {})[c] || 1) === id ? ' selected' : ''}>${col ? col.name : id}${col && col.rarity ? ' ★' : ''}</option>`; }).join('')}</select>`; };
    const rel = A().release && A().release[dc()];
    let h = `<h4>${T('Animaatio', 'Animation')}</h4>
      <label><select data-k="action" style="flex:1">${M().required.map(a => `<option value="${a}"${a === st.action ? ' selected' : ''}>${a}${fi() ? ' – ' + ANIM_FI[a] : ''}</option>`).join('')}</select></label>
      <label>${T('Ruutu', 'Frame')} <input type="range" min="0" max="${n - 1}" value="${fr}" data-k="frame" style="flex:1"><b>${fr + 1}/${n}</b></label>
      <div class="row"><button data-a="play" class="${st.play ? 'on' : ''}">${st.play ? '❚❚ ' + T('Pysäytä', 'Pause') : '▶ ' + T('Toista', 'Play')}</button><button data-a="prev">‹</button><button data-a="next">›</button>
        <label style="margin:0">FPS <input type="number" min="1" max="30" value="${fps()}" data-k="fps" style="width:48px"></label>${st.fps ? `<button data-a="fpsreset">${T('oletus', 'default')} ${A().fps}</button>` : ''}</div>
      <h4>${T('Siirtymätesti', 'Transition test')}</h4>
      <label><select data-k="seq" style="flex:1"><option value="">${T('– valitse ketju –', '– pick a sequence –')}</option>${Object.entries(SEQS).map(([q, nme]) => `<option value="${q}"${st.seq === q ? ' selected' : ''}>${nme}: ${q.replace(/>/g, ' → ')}</option>`).join('')}</select></label>
      <div class="row"><button data-a="runseq"${st.seq ? '' : ' disabled'}>▶ ${T('Toista ketju', 'Play sequence')}</button>${seqRun ? `<small class="note">${seqRun.list[seqRun.i]} ${seqRun.f + 1}</small>` : ''}</div>
      <h4>${T('Suunta', 'Direction')}</h4>
      <div class="row">${DIRS.map((d, i) => `<button data-dir="${i}" class="${st.dir === i ? 'on' : ''}">${d.toUpperCase()}</button>`).join('')}</div>
      <label><input type="checkbox" data-k="all8"${st.all8 ? ' checked' : ''}> ${T('Kaikki 8 suuntaa', 'All 8 directions')}</label>
      <label><input type="checkbox" data-k="compare"${st.compare ? ' checked' : ''}> ${T('Vertaa: alkuperäinen | korjattu', 'Compare: original | corrected')}</label>

      <h4>${T('Korjaus', 'Fix')} · ${k} ${locked ? `<span class="tag l">🔒 ${T('lukittu', 'locked')}</span>` : ''}</h4>
      <div class="fixbox">
        <div class="row">X/Y offset <b>${e.off[0]}, ${e.off[1]}</b> <small class="note">(${esc(e.offSrc || '')})</small></div>
        <div class="row"><button data-off="-1,0"${locked ? ' disabled' : ''}>←</button><button data-off="1,0"${locked ? ' disabled' : ''}>→</button><button data-off="0,-1"${locked ? ' disabled' : ''}>↑</button><button data-off="0,1"${locked ? ' disabled' : ''}>↓</button>
          <button data-a="offall"${locked ? ' disabled' : ''} title="${T('sama offset tämän suunnan kaikkiin frameihin', 'same offset for every frame of this direction')}">${T('→ kaikki framet', '→ all frames')}</button></div>
        <div class="row" style="margin-top:4px">${T('Klikkaa kuvaa', 'Click picture')}: <button data-edit="ground" class="${st.edit === 'ground' ? 'on' : ''}"${locked ? ' disabled' : ''}>${T('maa-ankkuri', 'ground anchor')}</button><button data-edit="hand" class="${st.edit === 'hand' ? 'on' : ''}"${locked ? ' disabled' : ''}>${T('käsiankkuri', 'hand anchor')}</button></div>
        <div class="row" style="margin-top:4px">${T('Esine', 'Item')}: <b>${e.item ? `${e.item.kind} @ ${e.item.anchor} · ${e.item.depth || 'front'} · ${e.item.src}${e.item.baked ? ' · baked' : ''}` : '–'}</b></div>
        <div class="row"><button data-a="depth"${locked || !e.item ? ' disabled' : ''}>${T('syvyys', 'depth')} front/mid/back</button><button data-a="noitem"${locked ? ' disabled' : ''}>${fx.noItem[k] ? T('palauta esine', 'restore item') : T('ei esinettä', 'no item')}</button></div>
        ${A().release && Object.keys(A().release).length ? `<div class="row" style="margin-top:4px">${T('Heittohetki', 'Release')} ${dc().toUpperCase()}: <b>${rel == null ? '–' : rel + 1}</b> <small class="note">${(A().releaseSrc || {})[dc()] || ''}</small><button data-a="setrelease"${locked ? ' disabled' : ''}>${T('tämä frame', 'this frame')}</button></div>` : ''}
        <div class="row" style="margin-top:4px"><button data-a="lock" class="${locked ? 'no' : 'ok'}">${locked ? T('Avaa lukitus', 'Unlock') : '🔒 ' + T('Hyväksy ja lukitse', 'Approve & lock')}</button><button data-a="lockdir">🔒 ${T('koko suunta', 'whole direction')}</button></div>
        <div class="row" style="margin-top:4px"><button data-a="exportfix">💾 ${T('Tallenna fixes.json', 'Save fixes.json')}</button><button data-a="cleardraft">${T('Hylkää luonnos', 'Discard draft')}</button></div>
        <small class="note">${Object.keys(fx.offsets).length} offset · ${Object.keys(fx.anchors).length} ${T('ankkuria', 'anchors')} · ${Object.keys(fx.locked).length} ${T('lukittua', 'locked')}</small>
      </div>

      <h4>${T('Vaatteet', 'Clothing')}</h4>
      ${['hat', 'hr', 'ch', 'lg', 'sh', 'gl'].map(slotSel).join('')}
      <div class="row"><button data-a="dress">${T('Koko asu', 'Full outfit')}</button><button data-a="undress">${T('Riisu', 'Undress')}</button></div>
      <small class="note" style="font-family:ui-monospace,monospace">${P().figureString(st.fig)}</small>
      <h4>${T('Iho', 'Skin tone')}</h4>
      <div class="row">${Object.keys(P().SKIN).map(t => `<span class="sw${(st.fig.skin || 'base') === t ? ' on' : ''}" data-skin="${t}" title="${t}" style="background:${P().SKIN[t] ? P().SKIN[t][1] : '#fbb585'}"></span>`).join('')}</div>
      <h4>${T('Kerrokset', 'Layers')}</h4>
      <div class="row">${['hd', 'lg', 'sh', 'ch', 'gl', 'hr', 'hat', 'items'].map(l => `<button data-layer="${l}" class="${st.hidden.has(l) ? '' : 'on'}">${cl(l)}</button>`).join('')}</div>
      <h4>${T('Hiukset + päähine', 'Hair + headwear')}</h4>
      <div class="row">${[['auto', T('Auto', 'Auto')], ['raw', T('Alkuperäiset', 'Original')], ['fitted', T('Sovitetut', 'Fitted')]].map(([q, l]) => `<button data-hair="${q}" class="${st.hairMode === q ? 'on' : ''}">${l}</button>`).join('')}
        <small class="note">${st.fig.hr && st.fig.hat ? (P().compat(st.fig.hr, st.fig.hat) === 'fitted' ? '✓ ' + T('sovitettu', 'fitted') : '⚠ ' + T('ei sovitusta', 'no fitted version')) : ''}</small></div>
      <h4>${T('Näkymä', 'View')}</h4>
      <label>Zoom <select data-k="zoom">${[1, 2, 3, 4, 6].map(z => `<option${z === st.zoom ? ' selected' : ''}>${z}</option>`).join('')}</select>×
        <input type="checkbox" data-k="anchors"${st.anchors ? ' checked' : ''}>${T('ankkurit', 'anchors')} <input type="checkbox" data-k="ground"${st.ground ? ' checked' : ''}>${T('maa', 'ground')} <input type="checkbox" data-k="checker"${st.checker ? ' checked' : ''}>${T('ruutu', 'checker')}</label>
      <h4>${T('Paneelit', 'Panels')}</h4>
      <div class="row">${[['qa', T('Laatu', 'Quality')], ['filter', T('Virheelliset framet', 'Faulty frames')], ['regen', T('Uudelleengenerointi', 'Regenerate')], ['trans', T('Siirtymät', 'Transitions')], ['garments', T('Vaatteet', 'Garments')], ['hair', T('Hius/pipo', 'Hair/hat')]].map(([q, l]) => `<button data-panel="${q}" class="${st.panel === q ? 'on' : ''}">${l}</button>`).join('')}
        <button data-a="selftest">${T('Itsetesti', 'Self-test')}</button><button data-a="perf">${T('50 avataria', '50 avatars')}</button></div>`;
    s.innerHTML = h;
  }

  // ---------- drawing ----------
  function renderFrame(dir, frame, action = st.action, scale = st.zoom, opts = {}) {
    if (typeof dir === 'number') dir = DIRS[dir];
    const m = M(), W = m.canvas.w * scale, H = m.canvas.h * scale, mode = opts.mode || 'fixed';
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    if (st.checker && !opts.plain) { const q = 8 * scale; for (let y = 0; y < H; y += q) for (let x = 0; x < W; x += q) { g.fillStyle = ((x + y) / q) % 2 ? '#1a2740' : '#14203a'; g.fillRect(x, y, q, q); } }
    const hidden = new Set([...st.hidden]);
    P().draw(g, st.fig, { action, dir, frame, x: m.ground.x * scale, y: m.ground.y * scale, scale, hidden, hairMode: st.hairMode, mode });
    if (opts.plain) return cv;
    if (st.ground) { g.strokeStyle = 'rgba(90,238,255,.35)'; g.strokeRect(0.5, 0.5, W - 1, H - 1); g.fillStyle = 'rgba(127,240,168,.7)'; g.fillRect(0, m.ground.y * scale, W, 1); }
    if (st.anchors) {
      const cross = (x, y, c) => { g.fillStyle = c; g.fillRect(x * scale - 4, y * scale, 9, 1); g.fillRect(x * scale, y * scale - 4, 1, 9); };
      const e = P().frameData(action, dir, frame), off = mode === 'original' ? [0, 0] : e.off;
      cross(m.ground.x, m.ground.y, '#7ff0a8');
      if (e && e.item && mode !== 'original') cross(e.item.anchor[0] + off[0], e.item.anchor[1] + off[1], e.item.src === 'detected' ? '#ffd23f' : '#ff6bd6');
      const rel = m.actions[action].release && m.actions[action].release[dir];
      if (rel != null && frame === rel && mode !== 'original') { g.fillStyle = '#ff9b8a'; g.font = `${10 + scale * 2}px ui-monospace,monospace`; g.fillText('RELEASE', 4, 14 + scale * 2); }
      g.fillStyle = mode === 'original' ? '#ffb27a' : '#7ff0a8'; g.font = '11px ui-monospace,monospace'; g.fillText(mode === 'original' ? T('ALKUPERÄINEN', 'ORIGINAL') : T('KORJATTU', 'CORRECTED'), 4, H - 5);
    }
    return cv;
  }

  function draw() {
    const s = document.getElementById('saeplStage'); if (!s || !M()) return;
    s.innerHTML = '';
    const wrap = el('<div class="cvwrap"></div>');
    const cur = seqRun ? seqRun.list[seqRun.i] : st.action, frm = seqRun ? seqRun.f : st.frame;
    const dirs = st.all8 ? DIRS.map((d, i) => i) : [st.dir];
    const z = st.all8 ? Math.min(st.zoom, 2) : st.zoom;
    for (const di of dirs) {
      const f = Math.min(frm, M().actions[cur].frames - 1), e = P().frameData(cur, DIRS[di], f) || {};
      const k = `${cur}/${DIRS[di]}/${f}`;
      const tags = (e.flags || []).map(x => `<span class="tag">${esc(x)}</span>`).join('') + regenOf(k).map(r => `<span class="tag r" title="${esc(r.reason)}">regen</span>`).join('') + (fx.locked[k] ? '<span class="tag l">🔒</span>' : '');
      for (const mode of (st.compare && !st.all8 ? ['original', 'fixed'] : ['fixed'])) {
        const cv = renderFrame(di, f, cur, z, { mode });
        const fig = el(`<figure data-dir="${di}"></figure>`); fig.appendChild(cv);
        if (mode === 'fixed') { cv.dataset.z = z; cv.dataset.pick = '1'; if (st.edit) cv.style.cursor = 'crosshair'; }
        fig.appendChild(el(`<figcaption>${DIRS[di].toUpperCase()} · ${cur} ${f + 1}/${M().actions[cur].frames} ${mode === 'fixed' ? tags : ''}</figcaption>`));
        wrap.appendChild(fig);
      }
    }
    s.appendChild(wrap);
    const strip = el('<div class="cvwrap"></div>');
    for (let i = 0; i < N(); i++) { const c = renderFrame(st.dir, i, st.action, 1, { plain: true }); c.dataset.frame = i; c.style.outline = i === st.frame ? '2px solid #5aeeff' : (fx.locked[key(st.action, dc(), i)] ? '2px solid #3fbf73' : ''); c.style.cursor = 'pointer'; strip.appendChild(c); }
    s.appendChild(strip);
    const out = el('<div class="rep"></div>'); out.innerHTML = panelHtml(); s.appendChild(out);
  }

  // ---------- panels ----------
  function frameLink(a, d, f, label) { return `<a data-goto="${a}/${d}/${f}">${label || `${a} ${d.toUpperCase()} ${f + 1}`}</a>`; }
  function panelHtml() {
    const m = M();
    if (st.panel === 'perf' && st.perf) return st.perf;
    if (st.panel === 'test' && st.test) return st.test;
    if (st.panel === 'filter') {
      const kinds = new Set(); const rows = [];
      for (const a of m.required) for (const d of DIRS) (m.actions[a].dirs[d] || []).forEach((e, f) => {
        const k = `${a}/${d}/${f}`, fl = (e.flags || []).map(x => x.split(/_[+-]/)[0]), rg = regenOf(k);
        fl.forEach(x => kinds.add(x)); if (rg.length) kinds.add('regenerate'); if (fx.locked[k]) kinds.add('locked');
        if (!fl.length && !rg.length) return;
        if (st.filter !== 'all' && !fl.includes(st.filter) && !(st.filter === 'regenerate' && rg.length)) return;
        rows.push(`${frameLink(a, d, f)}  ${fl.map(x => `<span class="warn">${x}</span>`).join(' ')} ${rg.map(r => `<span class="bad">regen: ${esc(r.reason)}</span>`).join(' ')}${fx.locked[k] ? ' <span class="ok">🔒</span>' : ''}`);
      });
      return `<b>${T('Virheelliset framet', 'Faulty frames')}</b>  <select data-k="filter"><option value="all">${T('kaikki', 'all')}</option>${[...kinds].sort().map(x => `<option${st.filter === x ? ' selected' : ''}>${x}</option>`).join('')}</select>  (${rows.length})\n` + rows.join('\n');
    }
    if (st.panel === 'regen' && report) {
      const g = {}; for (const r of report.regenerate) { const k2 = `${r.action} ${r.dir.toUpperCase()}|${r.reason}`; (g[k2] = g[k2] || []).push(r.frame); }
      return `<b>${T('PixelLabissa uudelleen generoitavat framet', 'Frames to regenerate in PixelLab')}</b> (${report.regenerate.length})\n` +
        Object.entries(g).map(([k2, fr]) => { const [ad, why] = k2.split('|'); const [a, d] = ad.split(' '); return `${frameLink(a, d.toLowerCase(), fr[0], ad)}  ${T('framet', 'frames')} ${fr.map(f => f + 1).join(', ')}  <span class="note">${esc(why)}</span>`; }).join('\n');
    }
    if (st.panel === 'trans' && report) {
      let h = `<b>${T('Siirtymät ennen → jälkeen korjausten (pahin suunta, jalat x / maa y px)', 'Transitions before → after fixes (worst direction, feet x / ground y px)')}</b>\n`;
      for (const t of report.transitions) h += `<span class="${t.ok ? 'ok' : 'warn'}">${t.ok ? '✓' : '!'} ${(t.from + ' → ' + t.to).padEnd(42)} ${t.worstBefore[0]} ${t.worstBefore[1]},${t.worstBefore[2]}  →  ${t.worstAfter[0]} ${t.worstAfter[1]},${t.worstAfter[2]}</span> <span class="note">${esc(t.note || '')}</span>\n`;
      h += `\n${T('Liukumat animaatioiden sisällä', 'Slides inside animations')}: ${report.slides.before} → ${report.slides.after}\n${T('Ylösnousun root motion (avatar siirtyy lopussa)', 'Getup root motion (the avatar moves at the end)')}: ${esc(JSON.stringify(m.actions.getup.rootMotion || {}))}`;
      return h;
    }
    if (st.panel === 'garments') {
      let h = `<b>${T('Vaatesetit', 'Garment sets')}</b>  <button data-a="exportcat">💾 ${T('Vie catalog.json', 'Export catalog.json')}</button>\n`;
      for (const x of P().R.FD.sets) {
        const s = cat.sets[x.id] || {}, status = s.status || x.status;
        const rep = report && Object.values(report.packs || {}).flatMap(p => p.slots).find(q => q.set === x.id);
        h += `${x.id.padEnd(26)} ${x.cat.padEnd(4)} <span class="${status === 'approved' ? 'ok' : status === 'rejected' ? 'bad' : 'warn'}">${status.padEnd(9)}</span> ${(x.rarity || '').padEnd(7)} ${String(x.price || 0).padStart(3)}👑 ${rep ? `${rep.frames}/${rep.of}` : ''} ${esc(x.name)}  <button data-wear="${x.id}">${T('Pue', 'Wear')}</button> <button class="ok" data-approve="${x.id}">✓</button> <button class="no" data-reject="${x.id}">✗</button>\n`;
      }
      return h + `\n<span class="note">${T('Uudet paketit: tools/pixellab_import.py (ks. pixellab/IMPORT.md). Vain hyväksytyt näkyvät pukukaapissa.', 'New packs: tools/pixellab_import.py (see pixellab/IMPORT.md). Only approved sets show in the Locker.')}</span>`;
    }
    if (st.panel === 'hair' && report) {
      let h = `<b>${T('Hiukset ja päähineet', 'Hair and headwear')}</b>\n${T('Sovitettu versio', 'Fitted version')}: ${report.hairFit.frames} ${T('framea', 'frames')}, ${T('ero PixelLabin koosteeseen', 'difference to PixelLab composite')} <span class="${report.hairFit.residual_px ? 'bad' : 'ok'}">${report.hairFit.residual_px} px</span>\n\n`;
      for (const c of report.compat) h += `${c.hair.padEnd(16)} + ${c.hat.padEnd(16)} ${c.fitted ? '<span class="ok">✓ ' + T('sovitettu', 'fitted') + '</span>' : '<span class="warn">⚠ ' + T('ei sovitusta – alkuperäiset hiukset pipon alla', 'no fit – original hair under the hat') + '</span>'}\n`;
      return h;
    }
    if (!report) return 'report.json missing';
    const S = report.stats || {};
    let h = `<b>${T('Laatu', 'Quality')}</b>\n${T('Framet', 'Frames')} ${S.frames} · offset ${S.offset_frames} · ${T('johdettuja pohjaframeja', 'derived base frames')} ${S.derived_frames} (${S.erased_px} px ${T('poistettu', 'erased')})\n`;
    h += `${T('Esineet', 'Items')}: ${T('tunnistettu', 'detected')} ${S.item_detected || 0} · ${T('käden mukaan', 'from hand')} ${S.item_hand || 0} · ${T('käsin', 'manual')} ${S.item_manual || 0} · ${T('ankkuri puuttuu', 'anchor needed')} ${S.flag_anchor_needed || 0}\n`;
    h += `${T('Yhtenäistetty malli', 'Unified model')}: ${(m.unify || []).join(', ')} · ${T('mallit', 'models')}: ${Object.entries(m.items).map(([k2, v]) => `${k2} ${v.w}×${v.h} (${v.from})`).join(', ')}\n`;
    h += `${T('Siirtymät ok', 'Transitions ok')}: ${report.transitions.filter(t => t.ok).length}/${report.transitions.length} · ${T('liukumat', 'slides')} ${report.slides.before} → ${report.slides.after} · ${T('uudelleengeneroitavia', 'to regenerate')} ${report.regenerate.length}\n\n`;
    h += report.issues.map(i => `<span class="${i.severity === 'error' ? 'bad' : i.severity === 'warn' ? 'warn' : 'note'}">${i.severity.toUpperCase()} ${i.code}: ${esc(i.text)}</span>`).join('\n');
    return h;
  }

  // ---------- self-test ----------
  async function selfTest() {
    const m = M(), lines = []; let pass = 0, fail = 0;
    const ok = (c, t) => { if (c) pass++; else { fail++; lines.push(['bad', t]); } };
    const fig = P().DEFAULT; await P().ensure(fig);
    const cv = document.createElement('canvas'); cv.width = cv.height = 144; const g = cv.getContext('2d');
    let frames = 0, layers = 0;
    for (const a of m.required) {
      ok(!!m.actions[a], `${a}: action missing`); if (!m.actions[a]) continue;
      for (const d of DIRS) {
        const L = m.actions[a].dirs[d]; ok(L && L.length === m.actions[a].frames, `${a} ${d}: frames`);
        for (let i = 0; i < (L || []).length; i++) {
          frames++;
          for (const mode of ['fixed', 'original']) { const p = P().plan(fig, { action: a, dir: d, frame: i, mode }); ok(p && p.length >= 4, `${a} ${d} ${i} ${mode}: ${p ? p.length : 0} layers`); layers += p ? p.length : 0; }
          g.clearRect(0, 0, 144, 144); ok(P().draw(g, fig, { action: a, dir: d, frame: i, x: m.ground.x, y: m.ground.y }), `${a} ${d} ${i}: draw`);
        }
      }
    }
    const d = g.getImageData(0, 0, 144, 144).data; let semi = 0; for (let i = 3; i < d.length; i += 4) if (d[i] && d[i] !== 255) semi++;
    ok(semi === 0, `semi-transparent pixels after draw: ${semi}`);
    // colour swap touches only the garment's material colours
    const a1 = document.createElement('canvas'), b1 = document.createElement('canvas'); a1.width = a1.height = b1.width = b1.height = 144;
    P().draw(a1.getContext('2d'), Object.assign({}, fig, { colors: { ch: 2 } }), { action: 'idle', dir: 's', frame: 0, x: m.ground.x, y: m.ground.y });
    P().draw(b1.getContext('2d'), fig, { action: 'idle', dir: 's', frame: 0, x: m.ground.x, y: m.ground.y });
    const p1 = a1.getContext('2d').getImageData(0, 0, 144, 144).data, p2 = b1.getContext('2d').getImageData(0, 0, 144, 144).data;
    const ramp = new Set(P().R.setById.pl_jacket.recolor.map(r => r[0])); let changed = 0, wrong = 0;
    for (let i = 0; i < p1.length; i += 4) if (p1[i] !== p2[i] || p1[i + 1] !== p2[i + 1] || p1[i + 2] !== p2[i + 2]) { changed++; const hx = '#' + [p2[i], p2[i + 1], p2[i + 2]].map(v => v.toString(16).padStart(2, '0')).join(''); if (!ramp.has(hx)) wrong++; }
    ok(changed > 0 && wrong === 0, `jacket colour swap: ${changed} px changed, ${wrong} outside the material ramp`);
    ok(P().frameAt('walk', 1000).frame === (8 % m.actions.walk.frames), 'frameAt loop');
    ok(P().frameAt('snow_throw', 99999).done === true, 'frameAt one-shot end');
    { const A = m.actions.snow_aim, fa = (f, d) => P().frameAt('snow_aim', (f + 0.5) * 1000 / A.fps, 0, d).frame, l = (A.loopFrom || {}).sw;
      if (l) { const seq = []; for (let f = 0; f < 40; f++) seq.push(fa(f, 'sw'));
        ok(seq.slice(0, A.frames).every((x, i) => x === i) && seq.slice(A.frames).every(x => x >= l), 'aim SW: raise once, then only the ready pose');
        ok(fa(A.frames + 1, 's') === 1, 'aim S loop unchanged'); } }
    // release(): 16 throw anchors = build's anchor of the frame before the release + that frame's offset (null if none)
    const same = (a, b) => (a === null && b === null) || (!!a && !!b && a[0] === b[0] && a[1] === b[1]);
    let relChecked = 0;
    for (const act of ['snow_throw', 'basketball_shoot']) for (const d of DIRS) {
      const Ac = m.actions[act], f = Ac.release[d], prev = f > 0 ? Ac.dirs[d][f - 1] : null, ba = Ac.releaseAnchor && Ac.releaseAnchor[d];
      const drafted = prev && (fx.anchors[`${act}/${d}/${f - 1}`] || fx.offsets[`${act}/${d}/${f - 1}`] || fx.noItem[`${act}/${d}/${f - 1}`]) || (fx.release[act] && fx.release[act][d] != null);
      const want = drafted ? (prev && prev.item ? [prev.item.anchor[0] + prev.off[0], prev.item.anchor[1] + prev.off[1]] : null) : (ba && prev ? [ba[0] + prev.off[0], ba[1] + prev.off[1]] : null);
      const r = P().release(act, d); ok(r && r.frame === f && same(r.anchor, want), `release ${act} ${d}: ${JSON.stringify(r && r.anchor)} vs ${JSON.stringify(want)}`); relChecked++;
    }
    // edits apply at once (temporary, restored): release frame, hand anchor, offset, frame 0, missing anchor
    { const Ac = m.actions.snow_throw, d = 'sw', keep = { rel: Ac.release[d], dirs: JSON.parse(JSON.stringify(Ac.dirs[d])) };
      try {
        Ac.release[d] = 5; const p = Ac.dirs[d][4]; p.item = { kind: 'snowball', anchor: [60, 50], depth: 'front', src: 'manual' }; p.off = [2, -1];
        ok(same(P().release('snow_throw', d).anchor, [62, 49]) && P().release('snow_throw', d).frame === 5, 'release edit: frame + hand anchor + offset');
        p.item.anchor = [61, 52]; ok(same(P().release('snow_throw', d).anchor, [63, 51]), 'release edit: hand anchor moved');
        p.off = [3, -1]; ok(same(P().release('snow_throw', d).anchor, [64, 51]), 'release edit: offset moved');
        p.item = null; ok(P().release('snow_throw', d).anchor === null, 'release: frame before has no hand anchor -> null');
        Ac.release[d] = 0; ok(P().release('snow_throw', d).frame === 0 && P().release('snow_throw', d).anchor === null, 'release at frame 0 -> null');
      } finally { Ac.release[d] = keep.rel; Ac.dirs[d].forEach((e, i) => { e.item = keep.dirs[i].item; e.off = keep.dirs[i].off; }); } }
    lines.push(['ok', `release: ${relChecked} ${T('heittoankkuria + 5 muokkaustestiä', 'throw anchors + 5 edit tests')}`]);
    lines.unshift(['ok', `${frames} frames × 2 modes, ${layers} ${T('kerroskuvaa', 'layer images')}`]);
    window.SAEPL_LAST_TEST = { pass, fail };
    return `<b>${T('Itsetesti', 'Self-test')}: ${pass} ${T('ok', 'passed')}, ${fail} ${T('virhettä', 'failed')}</b>\n` + lines.slice(0, 200).map(([c, t]) => `<span class="${c}">${esc(t)}</span>`).join('\n');
  }

  function perfTest(count = 50, seconds = 3) {
    return new Promise(done => {
      const m = M(), cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const g = cv.getContext('2d');
      const acts = m.required.filter(a => a !== 'knocked_out');
      const av = Array.from({ length: count }, (_, i) => ({ x: 60 + (i % 10) * 120, y: 150 + Math.floor(i / 10) * 130, a: acts[i % acts.length], d: DIRS[i % 8], t0: performance.now() - i * 37,
        fig: Object.assign({}, P().DEFAULT, { skin: Object.keys(P().SKIN)[i % 7], hat: i % 3 ? 'pl_beanie' : null, colors: { ch: [1, 2, 3, 4, 5][i % 5], lg: [1, 2, 7][i % 3] } }) }));
      const t0 = performance.now(); for (const v of av) P().draw(g, v.fig, { action: 'idle', dir: 's', frame: 0, x: 0, y: 0 }); const warm = performance.now() - t0;
      const times = []; let n = 0; const end = performance.now() + seconds * 1000;
      function tick() {
        const s = performance.now(); g.clearRect(0, 0, cv.width, cv.height); av.sort((p, q) => p.y - q.y);
        for (const v of av) P().draw(g, v.fig, { action: v.a, dir: v.d, frame: P().frameAt(v.a, s - v.t0).frame, x: v.x, y: v.y, scale: 1 });
        times.push(performance.now() - s); n++;
        if (performance.now() < end) requestAnimationFrame(tick);
        else { times.sort((a, b) => a - b); const avg = times.reduce((a, b) => a + b, 0) / times.length;
          done({ count, frames: n, avgMs: +avg.toFixed(3), p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(3), maxMs: +times[times.length - 1].toFixed(3), fps: +(n / seconds).toFixed(1), warmMs: +warm.toFixed(1), textureMB: +(P().textureBytes() / 1048576).toFixed(1), canvas: cv }); }
      }
      requestAnimationFrame(tick);
    });
  }

  // ---------- edits ----------
  function setOff(k, off) { fx.offsets[k] = off; const [a, d, f] = k.split('/'); const e = M().actions[a].dirs[d][+f]; e.off = off.slice(); e.offSrc = 'manual'; }
  function download(name, obj) { const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' }); const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = name; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); }

  async function onClick(ev) {
    const b = ev.target.closest('[data-a],[data-dir],[data-layer],[data-skin],[data-hair],[data-panel],[data-off],[data-edit],[data-goto],[data-wear],[data-approve],[data-reject],canvas[data-frame],canvas[data-pick]'); if (!b) return;
    const a = b.dataset.a, k = key(), locked = !!fx.locked[k];
    if (a === 'close') return close();
    if (a === 'locker' && window.SALOCKER) return SALOCKER.open({ test: true });
    if (a === 'lobby' && window.SALOBBY) return SALOBBY.open();
    if (a === 'play') { st.play = !st.play; seqRun = null; }
    if (a === 'prev') { st.play = false; st.frame = (st.frame - 1 + N()) % N(); }
    if (a === 'next') { st.play = false; st.frame = (st.frame + 1) % N(); }
    if (a === 'fpsreset') st.fps = 0;
    if (a === 'runseq' && st.seq) { seqRun = buildSeq(st.seq, DIRS[st.dir]); st.play = true; }
    if (a === 'dress') st.fig = Object.assign(JSON.parse(JSON.stringify(P().DEFAULT)), { skin: st.fig.skin });
    if (a === 'undress') st.fig = { skin: st.fig.skin, hd: 'pl_base', colors: {} };
    if (b.dataset.off && !locked) { const [x, y] = b.dataset.off.split(',').map(Number), e = E(); setOff(k, [e.off[0] + x, e.off[1] + y]); }
    if (a === 'offall' && !locked) { const o = E().off; A().dirs[dc()].forEach((e, f) => { if (!fx.locked[key(st.action, dc(), f)]) setOff(key(st.action, dc(), f), o.slice()); }); }
    if (b.dataset.edit) st.edit = st.edit === b.dataset.edit ? '' : b.dataset.edit;
    if (a === 'depth' && !locked && E().item) { const v = { front: 'mid', mid: 'back', back: 'front' }[E().item.depth || 'front']; fx.depth[k] = v; E().item.depth = v; }
    if (a === 'noitem' && !locked) { if (fx.noItem[k]) { delete fx.noItem[k]; } else { fx.noItem[k] = true; E().item = null; } }
    if (a === 'setrelease' && !locked) { (fx.release[st.action] = fx.release[st.action] || {})[dc()] = st.frame; applyDraft(); }
    if (a === 'lock') { if (locked) delete fx.locked[k]; else { const e = E(); fx.locked[k] = { off: e.off.slice(), anchor: e.item ? e.item.anchor.slice() : null }; } }
    if (a === 'lockdir') A().dirs[dc()].forEach((e, f) => { fx.locked[key(st.action, dc(), f)] = { off: e.off.slice(), anchor: e.item ? e.item.anchor.slice() : null }; });
    if (a === 'exportfix') { const out = JSON.parse(JSON.stringify(fx)); out.saved = new Date().toISOString(); download('fixes.json', out); }
    if (a === 'cleardraft') { try { localStorage.removeItem(LS); } catch (e) { /* ignore */ } location.reload(); return; }
    if (a === 'exportcat') download('catalog.json', cat);
    if (b.dataset.approve || b.dataset.reject) { const id = b.dataset.approve || b.dataset.reject; if (cat.sets[id]) cat.sets[id].status = b.dataset.approve ? 'approved' : 'rejected'; P().R.setById[id].status = cat.sets[id].status; }
    if (b.dataset.wear) { const s = P().R.setById[b.dataset.wear]; st.fig[s.cat] = s.id; await P().ensure(st.fig); }
    if (b.dataset.goto) { const [ga, gd, gf] = b.dataset.goto.split('/'); st.action = ga; st.dir = DIRS.indexOf(gd); st.frame = +gf; st.play = false; seqRun = null; }
    if (a === 'selftest') { st.test = T('Ajetaan…', 'Running…'); st.panel = 'test'; draw(); st.test = await selfTest(); }
    if (a === 'perf') { st.perf = T('Mitataan…', 'Measuring…'); st.panel = 'perf'; draw();
      const r = await perfTest(50, 3); window.SAEPL_LAST_PERF = r;
      st.perf = `<b>${T('Suorituskyky', 'Performance')}: ${r.count} ${T('avataria', 'avatars')}</b>\n${T('piirto / ruutu', 'draw per frame')}: avg ${r.avgMs} ms · p95 ${r.p95Ms} ms · max ${r.maxMs} ms · ${r.fps} fps\n${T('väriatlasten lämmitys', 'colour atlas warm-up')} ${r.warmMs} ms · ${T('tekstuurimuisti', 'texture memory')} ${r.textureMB} MB`; }
    if (b.dataset.panel) st.panel = b.dataset.panel;
    if (b.dataset.dir) st.dir = +b.dataset.dir;
    if (b.dataset.layer) { const l = b.dataset.layer; st.hidden.has(l) ? st.hidden.delete(l) : st.hidden.add(l); }
    if (b.dataset.skin) st.fig.skin = b.dataset.skin;
    if (b.dataset.hair) st.hairMode = b.dataset.hair;
    if (b.dataset.frame != null && b.tagName === 'CANVAS') { st.frame = +b.dataset.frame; st.play = false; seqRun = null; }
    if (b.dataset.pick && st.edit && !locked) {                    // click on the corrected picture
      const r = b.getBoundingClientRect(), z = +b.dataset.z, e = E();
      const x = Math.floor((ev.clientX - r.left) * (b.width / r.width) / z), y = Math.floor((ev.clientY - r.top) * (b.height / r.height) / z);
      if (st.edit === 'hand') { const ax = x - e.off[0], ay = y - e.off[1]; fx.anchors[k] = [ax, ay]; delete fx.noItem[k]; applyDraft(); }
      if (st.edit === 'ground') { const G = M().ground; setOff(k, [e.off[0] + (G.x - x), e.off[1] + (G.y - 1 - y)]); }   // clicked foot contact → onto the ground line
      st.play = false;
    }
    saveDraft(); side(); draw();
  }
  async function onChange(ev) {
    const t = ev.target, k = t.dataset.k; if (!k) return;
    const v = t.type === 'checkbox' ? t.checked : t.value;
    if (k === 'action') { st.action = v; st.frame = 0; seqRun = null; }
    else if (k === 'frame') { st.frame = +v; st.play = false; seqRun = null; }
    else if (k === 'fps') st.fps = Math.max(1, Math.min(30, +v || 0));
    else if (k === 'zoom') st.zoom = +v;
    else if (k.startsWith('slot:')) { st.fig[k.slice(5)] = v || null; await P().ensure(st.fig); }
    else if (k.startsWith('col:')) { (st.fig.colors = st.fig.colors || {})[k.slice(4)] = +v; }
    else st[k] = v;
    if (ev.type === 'input' && k !== 'frame') return;
    side(); draw();
  }
  // a chain 'a>b*N>c' as a flat list of [entry, frame]: one-shots once, a looping entry with *N plays its intro once
  // (actions[...].loopFrom[dir]) and then its loop part N times; the last entry keeps looping
  function buildSeq(q, dir) {
    const ent = q.split('>').map(x => { const [a, n] = x.split('*'); return { a, n: n ? +n : 1 }; }), flat = [];
    let loopAt = 0;
    ent.forEach((e, i) => { const A = M().actions[e.a], l = (A.loopFrom && A.loopFrom[dir]) || 0;
      if (i === ent.length - 1) loopAt = flat.length + (A.loop ? l : A.frames - 1);
      if (!A.loop) { for (let f = 0; f < A.frames; f++) flat.push([i, f]); return; }
      for (let f = 0; f < l; f++) flat.push([i, f]);
      for (let r = 0; r < e.n; r++) for (let f = l; f < A.frames; f++) flat.push([i, f]); });
    return { list: ent.map(e => e.a), flat, k: 0, i: 0, f: 0, loopAt };
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = now - last; last = now; if (!st.play || !M()) return;
    acc += dt;
    const cur = seqRun ? seqRun.list[seqRun.i] : st.action, step = 1000 / (st.fps || M().actions[cur].fps);
    if (acc < step) return; acc %= step;
    if (seqRun) {
      seqRun.k++;
      if (seqRun.k >= seqRun.flat.length) seqRun.k = seqRun.loopAt;   // the last action keeps looping (its loop part only)
      [seqRun.i, seqRun.f] = seqRun.flat[seqRun.k];
    } else { st.frame = (st.frame + 1) % N(); }
    const i = ov && ov.querySelector('input[data-k="frame"]'); if (i && !seqRun) { i.value = st.frame; if (i.nextElementSibling) i.nextElementSibling.textContent = `${st.frame + 1}/${N()}`; }
    draw();
  }

  window.SAEPL = { open, close, state: st, selfTest, perfTest, renderFrame, buildSeq, fixes: () => fx, seq: () => seqRun };
})();
