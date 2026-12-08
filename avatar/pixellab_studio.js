/* Avatar Studio → PixelLab (SAEPL). Test bench for the PixelLab avatar system (pixellab.js).
 * Developer tool only: the game and its heroes are not touched.
 * Clothing per slot, skin tone, 8 directions, all animations, frame stop, per-layer visibility, anchors,
 * FPS, hair/headwear check, quality report, anchor + release editor (export JSON), 50-avatar performance test.
 */
(function () {
  'use strict';
  const fi = () => typeof LANG !== 'undefined' && LANG === 'fi';
  const T = (f, e) => fi() ? f : e;
  const DIRS = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];
  const ANIM_FI = { idle: 'Paikallaan', walk: 'Kävely', snow_pickup: 'Lumipallon poiminta', snow_hold: 'Lumipallo kädessä', snow_aim: 'Tähtäys',
    snow_throw: 'Heitto', hit: 'Osuma', fall: 'Kaatuminen', knocked_out: 'Tyrmätty', getup: 'Ylösnousu', victory: 'Voitto', cocoa_drink: 'Kaakao',
    sit: 'Istuminen', wave: 'Vilkutus', basketball_pickup: 'Koripallon poiminta', basketball_dribble: 'Kuljetus', basketball_shoot: 'Koriheitto' };
  const SLOT_FI = { hd: 'Pohjahahmo', lg: 'Housut', sh: 'Kengät', ch: 'Takit ja paidat', gl: 'Hanskat', hr: 'Hiukset', hat: 'Päähineet', items: 'Esineet', fx: 'Efektit' };
  const SLOT_EN = { hd: 'Base figure', lg: 'Trousers', sh: 'Shoes', ch: 'Jackets & tops', gl: 'Gloves', hr: 'Hair', hat: 'Headwear', items: 'Items', fx: 'Effects' };
  const LS = 'saepl_overrides_v1';
  const st = { fig: null, action: 'idle', dir: 0, frame: 0, play: true, fps: 0, zoom: 4, hidden: new Set(), hairMode: 'auto', all8: false,
    anchors: true, ground: true, checker: true, itemOverlay: false, edit: false, panel: 'qa', perf: null, transTo: '' };
  let ov = null, raf = 0, last = 0, acc = 0, report = null, tState = null;
  const ovr = (() => { try { return JSON.parse(localStorage.getItem(LS)) || { anchors: {}, release: {} }; } catch (e) { return { anchors: {}, release: {} }; } })();
  const saveOvr = () => { try { localStorage.setItem(LS, JSON.stringify(ovr)); } catch (e) { /* private mode */ } };

  const css = `#saeplOv{position:fixed;inset:0;z-index:100000;background:#0b1424;color:#dfe9f7;font:13px/1.4 system-ui,sans-serif;display:flex;flex-direction:column}
#saeplOv .top{display:flex;gap:10px;align-items:center;padding:8px 12px;border-bottom:2px solid #22355a;background:#101d33}
#saeplOv .top small{color:#8fa6c8}#saeplOv .top .x{margin-left:auto}
#saeplOv .main{flex:1;display:flex;min-height:0}
#saeplOv .side{width:300px;overflow:auto;padding:8px 10px;border-right:2px solid #22355a}
#saeplOv .stage{flex:1;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:10px}
#saeplOv h4{margin:10px 0 4px;color:#5aeeff;font-size:12px;text-transform:uppercase;letter-spacing:.05em}
#saeplOv label{display:flex;gap:6px;align-items:center;margin:3px 0}
#saeplOv select,#saeplOv input[type=number]{background:#16243d;color:#dfe9f7;border:1px solid #2c4470;border-radius:5px;padding:3px}
#saeplOv button{background:#1a2b4a;color:#dfe9f7;border:1px solid #2c4470;border-radius:6px;padding:4px 8px;cursor:pointer;font:inherit}
#saeplOv button.on{background:#1c5a7a;border-color:#5aeeff}
#saeplOv .row{display:flex;gap:4px;flex-wrap:wrap}
#saeplOv .sw{width:22px;height:22px;border-radius:5px;border:2px solid #22355a;cursor:pointer}#saeplOv .sw.on{border-color:#5aeeff}
#saeplOv canvas{image-rendering:pixelated;image-rendering:crisp-edges}
#saeplOv .cvwrap{display:flex;gap:8px;flex-wrap:wrap}
#saeplOv figure{margin:0;text-align:center;font-size:11px;color:#8fa6c8}
#saeplOv .rep{background:#111c30;border:2px solid #22355a;border-radius:8px;padding:8px 10px;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;max-height:46vh;overflow:auto}
#saeplOv .ok{color:#7ff0a8}#saeplOv .bad{color:#ff9b8a}#saeplOv .warn{color:#ffd23f}#saeplOv .note{color:#8fa6c8}
#saeplOv .tag{display:inline-block;padding:0 5px;border-radius:4px;font-size:11px;margin-left:4px}
#saeplOv .tag.w{background:#5a4a10;color:#ffd23f}#saeplOv .tag.e{background:#5a1f18;color:#ff9b8a}
@media (max-width:760px){#saeplOv .main{flex-direction:column}#saeplOv .side{width:auto;max-height:44vh;border-right:0;border-bottom:2px solid #22355a}}`;

  const P = () => window.SAPL;
  const M = () => P().R.M;
  const A = () => M().actions[st.action];
  const N = () => A().frames;
  const dc = () => DIRS[st.dir];
  const fps = () => st.fps || A().fps;
  const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };

  async function open() {
    if (ov) return;
    if (!document.getElementById('saeplCss')) { const s = document.createElement('style'); s.id = 'saeplCss'; s.textContent = css; document.head.appendChild(s); }
    ov = el(`<div id="saeplOv"><div class="top"><b>Avatar Studio · PixelLab</b><small>${T('testinäkymä – ei käytössä pelissä', 'test view – not used in the game')}</small><button class="x" data-a="close">${T('Sulje', 'Close')}</button></div>
      <div class="main"><div class="side" id="saeplSide">${T('Ladataan…', 'Loading…')}</div><div class="stage" id="saeplStage"></div></div></div>`);
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick); ov.addEventListener('change', onChange); ov.addEventListener('input', onChange);
    const base = (window.SAPL_BASE || 'avatar/');
    try { await P().load(base); report = await fetch(base + 'pixellab/report.json').then(r => r.json()).catch(() => null); }
    catch (e) { document.getElementById('saeplSide').textContent = T('PixelLab-assettien lataus epäonnistui: ', 'Could not load the PixelLab assets: ') + e.message; return; }
    if (!st.fig) st.fig = Object.assign({}, P().DEFAULT);
    applyOverrides();
    side(); draw(); last = performance.now(); raf = requestAnimationFrame(loop);
  }
  function close() { cancelAnimationFrame(raf); if (ov) ov.remove(); ov = null; }

  // manual anchors / release frames from the editor are applied on top of the built manifest (studio only, until exported + rebuilt)
  function applyOverrides() {
    for (const k in ovr.anchors) {
      const [a, d, f] = k.split('/'); const e = M().actions[a] && M().actions[a].dirs[d] && M().actions[a].dirs[d][+f]; if (!e) continue;
      e.item = Object.assign({ kind: M().actions[a].item || 'hand', baked: true }, e.item || {}, { anchor: ovr.anchors[k], auto: false });
    }
    for (const a in ovr.release) for (const d in ovr.release[a]) if (M().actions[a]) M().actions[a].release[d] = ovr.release[a][d];
  }

  function flagsOf(action) {
    const out = new Set(); for (const d in M().actions[action].dirs) for (const e of M().actions[action].dirs[d]) for (const f of (e.flags || [])) out.add(f.split(':')[0]);
    return [...out];
  }

  function side() {
    const s = document.getElementById('saeplSide'); if (!s || !M()) return;
    const n = N(), fr = Math.min(st.frame, n - 1);
    const sets = M().sets;
    const slotSel = c => `<label style="justify-content:space-between">${fi() ? SLOT_FI[c] : SLOT_EN[c]}<select data-k="slot:${c}">${c === 'hd' ? '' : `<option value="">${T('– ei –', '– none –')}</option>`}${(sets[c] || []).map(x => `<option value="${x.id}"${st.fig[c] === x.id ? ' selected' : ''}>${x.name}</option>`).join('')}${(sets[c] || []).length ? '' : `<option disabled>${T('ei grafiikkaa vielä', 'no art yet')}</option>`}</select></label>`;
    const tones = Object.keys(P().SKIN);
    let h = `<h4>${T('Animaatio', 'Animation')}</h4>
      <label><select data-k="action" style="flex:1">${M().required.map(a => { const fl = flagsOf(a); return `<option value="${a}"${a === st.action ? ' selected' : ''}>${a}${fi() ? ' – ' + ANIM_FI[a] : ''}${fl.length ? ' ⚠' : ''}</option>`; }).join('')}</select></label>
      <label>${T('Ruutu', 'Frame')} <input type="range" min="0" max="${n - 1}" value="${fr}" data-k="frame" style="flex:1"><b>${fr + 1}/${n}</b></label>
      <div class="row"><button data-a="play" class="${st.play ? 'on' : ''}">${st.play ? '❚❚ ' + T('Pysäytä', 'Pause') : '▶ ' + T('Toista', 'Play')}</button><button data-a="prev">‹</button><button data-a="next">›</button><button data-a="restart">⟲</button></div>
      <label>FPS <input type="number" min="1" max="30" value="${fps()}" data-k="fps" style="width:56px"><small class="note">${T('oletus', 'default')} ${A().fps}</small>${st.fps ? `<button data-a="fpsreset">${T('Palauta', 'Reset')}</button>` : ''}</label>
      <label>${T('Siirtymä seuraavaan', 'Transition to')} <select data-k="transTo"><option value="">${T('– ei –', '– none –')}</option>${M().required.map(a => `<option${a === st.transTo ? ' selected' : ''}>${a}</option>`).join('')}</select></label>
      <h4>${T('Suunta', 'Direction')}</h4>
      <div class="row">${DIRS.map((d, i) => `<button data-dir="${i}" class="${st.dir === i ? 'on' : ''}">${d.toUpperCase()}</button>`).join('')}</div>
      <label><input type="checkbox" data-k="all8"${st.all8 ? ' checked' : ''}> ${T('Kaikki 8 suuntaa', 'All 8 directions')}</label>
      <h4>${T('Vaatteet', 'Clothing')}</h4>
      ${['hd', 'hat', 'hr', 'ch', 'lg', 'sh', 'gl'].map(slotSel).join('')}
      <div class="row"><button data-a="dress">${T('Koko asu', 'Full outfit')}</button><button data-a="undress">${T('Riisu', 'Undress')}</button></div>
      <label><small class="note" style="font-family:ui-monospace,monospace">${P().figureString(st.fig)}</small></label>
      <h4>${T('Iho', 'Skin tone')}</h4>
      <div class="row">${tones.map(t => `<span class="sw${(st.fig.skin || 'base') === t ? ' on' : ''}" data-skin="${t}" title="${t}" style="background:${P().SKIN[t] ? P().SKIN[t][1] : '#fbb585'}"></span>`).join('')}</div>
      <h4>${T('Kerrokset näkyvissä', 'Visible layers')}</h4>
      <div class="row">${['hd', 'lg', 'sh', 'ch', 'gl', 'hr', 'hat', 'items'].map(l => `<button data-layer="${l}" class="${st.hidden.has(l) ? '' : 'on'}">${fi() ? SLOT_FI[l] : SLOT_EN[l]}</button>`).join('')}</div>
      <h4>${T('Hiukset ja päähine', 'Hair and headwear')}</h4>
      <div class="row">${[['auto', T('Automaattinen', 'Automatic')], ['raw', T('Alkuperäiset hiukset', 'Original hair')], ['fitted', T('Sovitetut', 'Fitted')]].map(([k, l]) => `<button data-hair="${k}" class="${st.hairMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <h4>${T('Näkymä', 'View')}</h4>
      <label>Zoom <select data-k="zoom">${[1, 2, 3, 4, 6].map(z => `<option${z === st.zoom ? ' selected' : ''}>${z}</option>`).join('')}</select>×</label>
      <label><input type="checkbox" data-k="anchors"${st.anchors ? ' checked' : ''}> ${T('Ankkuripisteet (maa, käsi, heitto)', 'Anchors (ground, hand, release)')}</label>
      <label><input type="checkbox" data-k="ground"${st.ground ? ' checked' : ''}> ${T('Maaviiva ja kanvaasin raja', 'Ground line and canvas bounds')}</label>
      <label><input type="checkbox" data-k="checker"${st.checker ? ' checked' : ''}> ${T('Läpinäkyvyysruudukko', 'Transparency checker')}</label>
      <label><input type="checkbox" data-k="itemOverlay"${st.itemOverlay ? ' checked' : ''}> ${T('Yhtenäinen esine ankkuriin (vertailu)', 'Unified item at anchor (compare)')}</label>
      <h4>${T('Ankkurieditori', 'Anchor editor')}</h4>
      <label><input type="checkbox" data-k="edit"${st.edit ? ' checked' : ''}> ${T('Klikkaa kuvaa = käden ankkuri tähän frameen', 'Click picture = hand anchor for this frame')}</label>
      <div class="row"><button data-a="setrelease">${T('Tämä frame = heittohetki', 'This frame = release')}</button><button data-a="clearanchor">${T('Poista ankkuri', 'Clear anchor')}</button><button data-a="exportovr">${T('Vie JSON', 'Export JSON')}</button></div>
      <small class="note">${Object.keys(ovr.anchors).length} ${T('käsin asetettua ankkuria', 'manual anchors')}, ${Object.values(ovr.release).reduce((n, o) => n + Object.keys(o).length, 0)} ${T('heittohetkeä', 'release frames')}</small>
      <h4>${T('Tarkistukset', 'Checks')}</h4>
      <div class="row"><button data-panel="qa" class="${st.panel === 'qa' ? 'on' : ''}">${T('Laatu', 'Quality')}</button><button data-panel="frames" class="${st.panel === 'frames' ? 'on' : ''}">${T('Puuttuvat framet', 'Missing frames')}</button><button data-panel="hair" class="${st.panel === 'hair' ? 'on' : ''}">${T('Hiukset / pipo', 'Hair / beanie')}</button><button data-panel="trans" class="${st.panel === 'trans' ? 'on' : ''}">${T('Siirtymät', 'Transitions')}</button><button data-a="perf">${T('Suorituskyky 50', 'Performance 50')}</button><button data-a="selftest">${T('Itsetesti', 'Self-test')}</button></div>`;
    s.innerHTML = h;
  }

  // ---------- drawing ----------
  const CV = M => M.canvas.w;
  function renderFrame(dir, frame, action = st.action, scale = st.zoom, opts = {}) {
    if (typeof dir === 'number') dir = DIRS[dir];         // studio index (S first) -> direction code; SAPL numbers follow engine order
    const m = M(), W = m.canvas.w * scale, H = m.canvas.h * scale;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    if (st.checker && !opts.plain) { const q = 8 * scale; for (let y = 0; y < H; y += q) for (let x = 0; x < W; x += q) { g.fillStyle = ((x + y) / q) % 2 ? '#1a2740' : '#14203a'; g.fillRect(x, y, q, q); } }
    const hidden = new Set([...st.hidden].filter(l => l !== 'items'));
    P().draw(g, st.fig, { action, dir, frame, x: m.ground.x * scale, y: m.ground.y * scale, scale, hidden, hairMode: st.hairMode, items: st.itemOverlay && !st.hidden.has('items') });
    if (st.itemOverlay && !st.hidden.has('items')) {      // compare: unified sprite at the anchor even where the item is baked in
      const e = P().frameData(action, dir, frame), im = e && e.item && P().R.itemImg[e.item.kind];
      if (im && e.item.baked) { g.globalAlpha = 0.75; g.drawImage(im, (e.item.anchor[0] - (im.width >> 1)) * scale, (e.item.anchor[1] - (im.height >> 1)) * scale, im.width * scale, im.height * scale); g.globalAlpha = 1; }
    }
    if (st.ground && !opts.plain) {
      g.strokeStyle = 'rgba(90,238,255,.35)'; g.strokeRect(0.5, 0.5, W - 1, H - 1);
      g.fillStyle = 'rgba(127,240,168,.7)'; g.fillRect(0, m.ground.y * scale, W, 1);
    }
    if (st.anchors && !opts.plain) {
      const cross = (x, y, c) => { g.fillStyle = c; g.fillRect(x * scale - 4, y * scale, 9, 1); g.fillRect(x * scale, y * scale - 4, 1, 9); };
      cross(m.ground.x, m.ground.y, '#7ff0a8');
      const e = P().frameData(action, dir, frame);
      if (e && e.item) cross(e.item.anchor[0], e.item.anchor[1], e.item.auto ? '#ffd23f' : '#ff6bd6');
      const rel = m.actions[action].release && m.actions[action].release[dir];
      if (rel != null && frame === rel) { g.fillStyle = '#ff9b8a'; g.font = `${10 + scale * 2}px ui-monospace,monospace`; g.fillText('RELEASE', 4, 14 + scale * 2); }
    }
    return cv;
  }

  function draw() {
    const s = document.getElementById('saeplStage'); if (!s || !M()) return;
    s.innerHTML = '';
    const wrap = el('<div class="cvwrap"></div>');
    const dirs = st.all8 ? DIRS.map((d, i) => i) : [st.dir];
    const z = st.all8 ? Math.min(st.zoom, 2) : st.zoom;
    for (const di of dirs) {
      const f = Math.min(st.frame, (M().actions[st.action].dirs[DIRS[di]] || []).length - 1);
      const cur = tState && tState.phase === 1 ? tState.to : st.action;
      const fr = tState ? tState.frame : f;
      const cv = renderFrame(di, fr, cur, z);
      const e = P().frameData(cur, DIRS[di], fr) || {};
      const fl = (e.flags || []).map(x => `<span class="tag w">${x}</span>`).join('');
      const fig = el(`<figure data-dir="${di}"></figure>`); fig.appendChild(cv);
      fig.appendChild(el(`<figcaption>${DIRS[di].toUpperCase()} · ${cur} ${fr + 1}/${M().actions[cur].frames}${fl}</figcaption>`));
      if (st.edit && !st.all8) cv.style.cursor = 'crosshair';
      cv.dataset.z = z;
      wrap.appendChild(fig);
    }
    s.appendChild(wrap);
    // frame strip of the current direction (frame stop by click)
    const strip = el('<div class="cvwrap"></div>');
    for (let i = 0; i < N(); i++) { const c = renderFrame(st.dir, i, st.action, 1, { plain: true }); c.style.width = (c.width * 1) + 'px'; c.dataset.frame = i; c.style.outline = i === st.frame ? '2px solid #5aeeff' : ''; c.style.cursor = 'pointer'; strip.appendChild(c); }
    s.appendChild(strip);
    const out = el('<div class="rep"></div>'); out.innerHTML = panelHtml(); s.appendChild(out);
  }

  // ---------- reports ----------
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function panelHtml() {
    const m = M();
    if (st.panel === 'perf' && st.perf) return st.perf;
    if (st.panel === 'test' && st.test) return st.test;
    if (st.panel === 'frames') {
      let h = `<b>${T('Framet animaatioittain (vihreä = kaikki kerrokset, keltainen = merkintä, punainen = puuttuu)', 'Frames per animation (green = all layers, yellow = flagged, red = missing)')}</b>\n`;
      for (const a of m.required) {
        const A = m.actions[a]; h += `\n${a.padEnd(19)} ${String(A.frames).padStart(2)}f ${A.fps}fps `;
        for (const d of DIRS) {
          const L = A.dirs[d] || []; let cells = '';
          for (const e of L) { const miss = ['hd', 'lg', 'sh', 'ch', 'hr', 'hat'].filter(l => !e.L[l]); cells += miss.length ? `<span class="bad" title="${miss}">■</span>` : (e.flags ? `<span class="warn" title="${esc(e.flags.join(', '))}">■</span>` : '<span class="ok">■</span>'); }
          h += ` ${d}:${L.length ? cells : '<span class="bad">–</span>'}`;
        }
      }
      h += `\n\n<b>${T('Puuttuu kokonaan', 'Missing entirely')}</b>\n` + m.missing.map(x => `<span class="bad">✗ ${esc(x)}</span>`).join('\n');
      return h;
    }
    if (st.panel === 'hair' && report) {
      let h = `<b>${T('Hiukset pipon kanssa', 'Hair with the beanie')}</b> – ${T('sovitettu versio johdettu PixelLabin omasta asukoosteesta', 'fitted version taken from PixelLab’s own outfit composite')}\n`;
      h += `${T('Framet', 'Frames')}: ${report.hairFit.frames}, ${T('poistettuja hiuspikseleitä', 'hair pixels removed')}: ${report.hairFit.hair_px_removed}, ${T('ero PixelLabin koosteeseen', 'difference to PixelLab composite')}: <span class="${report.hairFit.residual_px ? 'bad' : 'ok'}">${report.hairFit.residual_px} px</span>\n\n`;
      h += 'dir  hair  under-beanie  outside(raw)  outside(fitted)\n';
      for (const d of DIRS) { const c = report.hairCompat[d]; h += `${d.padEnd(4)} ${String(c.hair_px).padStart(4)}  ${String(c.under_hat).padStart(12)}  ${String(c.outside_hat_raw).padStart(12)}  ${String(c.outside_hat_fitted).padStart(15)}\n`; }
      h += `\n<span class="note">${T('Ilman pipoa käytetään alkuperäisiä hiuksia (hr). Pipon kanssa automaattitila vaihtaa sovitettuun (hrf). Sovitus koskee vain tätä pipoa: uusi päähine tarvitsee oman sovituksen.', 'Without the beanie the original hair (hr) is used. With it, automatic mode switches to the fitted hair (hrf). The fit is for this beanie only: a new headwear needs its own fit.')}</span>`;
      return h;
    }
    if (st.panel === 'trans' && report) {
      let h = `<b>${T('Siirtymät (pahin suunta)', 'Transitions (worst direction)')}</b>  ${T('raja: maa + jalat + korkeus/3 ≤ 3 px', 'limit: ground + feet + height/3 ≤ 3 px')}\n`;
      for (const t of report.transitions) h += `<span class="${t.ok ? 'ok' : 'warn'}">${t.ok ? '✓' : '!'} ${(t.from + ' → ' + t.to).padEnd(40)} ${t.worst_dir.padEnd(3)} ${T('maa', 'ground')} ${String(t.ground_dy).padStart(3)}  ${T('jalat', 'feet')} ${String(t.feet_dx).padStart(6)}  ${T('korkeus', 'height')} ${String(t.height_dh).padStart(4)}</span>\n`;
      h += `\n<span class="note">${T('Valitse animaatio + "Siirtymä seuraavaan" ja toista, niin näet siirtymän.', 'Pick an animation + "Transition to" and play it to see the transition.')}</span>`;
      return h;
    }
    if (!report) return T('report.json puuttuu', 'report.json missing');
    const sev = { error: 'bad', warn: 'warn', info: 'note' };
    const inv = report.inventory;
    let h = `<b>${T('Laaturaportti', 'Quality report')}</b>\n`;
    h += `PNG: ${Object.entries(inv.png_sizes).map(([k, v]) => k + ' × ' + v).join(', ')}  ·  alpha ${inv.alpha_values.join('/')}  ·  ${T('pohja-ZIP = Paperdoll-pohja', 'base ZIP = Paperdoll base')}: ${inv.base_zip_vs_paperdoll_base.identical}/${inv.base_zip_vs_paperdoll_base.compared}\n`;
    h += `${T('Kerrokset', 'Layers')}: ${inv.paperdoll_zip.present_slots.join(', ')}  ·  ${T('ilmoitettu', 'declared')}: ${inv.paperdoll_zip.slots.join(', ')}\n`;
    h += `${T('Maa-ankkuri', 'Ground anchor')}: (${m.ground.x}, ${m.ground.y}) · canvas ${m.canvas.w}×${m.canvas.h}\n\n`;
    const cur = report.issues.filter(i => i.text.startsWith(st.action + ' ') || i.text.includes(' ' + st.action + ' ') || i.text.startsWith(st.action + ':'));
    h += `<b>${st.action}</b>: ${cur.length ? '' : '<span class="ok">✓ ' + T('ei merkintöjä', 'no findings') + '</span>'}\n` + cur.map(i => `<span class="${sev[i.severity]}">${i.severity.toUpperCase()} ${i.code}: ${esc(i.text)}</span>`).join('\n');
    h += `\n\n<b>${T('Kaikki merkinnät', 'All findings')}</b> (${report.issues.length})\n` + report.issues.map(i => `<span class="${sev[i.severity]}">${i.severity.toUpperCase()} ${i.code}: ${esc(i.text)}</span>`).join('\n');
    return h;
  }

  // ---------- self-test: every action × direction × frame × layer resolves and draws ----------
  function selfTest() {
    const m = M(), lines = []; let pass = 0, fail = 0;
    const ok = (c, t) => { if (c) pass++; else { fail++; lines.push(['bad', t]); } };
    const cv = document.createElement('canvas'); cv.width = cv.height = 144; const g = cv.getContext('2d');
    let frames = 0, layers = 0;
    for (const a of m.required) {
      ok(!!m.actions[a], `${a}: action missing`);
      if (!m.actions[a]) continue;
      for (const d of DIRS) {
        const L = m.actions[a].dirs[d]; ok(L && L.length === m.actions[a].frames, `${a} ${d}: ${L ? L.length : 0}/${m.actions[a].frames} frames`);
        for (let i = 0; i < (L || []).length; i++) {
          frames++;
          for (const l of ['hd', 'lg', 'sh', 'ch', 'hr', 'hat']) { const has = !!L[i].L[l]; layers += has; ok(has || (L[i].flags || []).some(f => f.startsWith('empty_layer')), `${a} ${d} ${i}: layer ${l} missing`); }
          g.clearRect(0, 0, 144, 144); ok(P().draw(g, P().DEFAULT, { action: a, dir: d, frame: i, x: m.ground.x, y: m.ground.y }), `${a} ${d} ${i}: draw failed`);
        }
      }
    }
    // pixel identity: drawing a full outfit at scale 1 equals compositing the atlas rects (no smoothing / offset errors)
    g.clearRect(0, 0, 144, 144); P().draw(g, Object.assign({}, P().DEFAULT, { hat: null }), { action: 'idle', dir: 's', frame: 0, x: m.ground.x, y: m.ground.y });
    const d = g.getImageData(0, 0, 144, 144).data; let semi = 0; for (let i = 3; i < d.length; i += 4) if (d[i] && d[i] !== 255) semi++;
    ok(semi === 0, `semi-transparent pixels after draw: ${semi}`);
    // skin swap changes only skin colours
    const a1 = document.createElement('canvas'); a1.width = a1.height = 144; const g1 = a1.getContext('2d');
    P().draw(g1, { skin: 'deep', hd: 'pl_base' }, { action: 'idle', dir: 's', frame: 0, x: m.ground.x, y: m.ground.y });
    const b1 = document.createElement('canvas'); b1.width = b1.height = 144; const g2 = b1.getContext('2d');
    P().draw(g2, { skin: 'base', hd: 'pl_base' }, { action: 'idle', dir: 's', frame: 0, x: m.ground.x, y: m.ground.y });
    const p1 = g1.getImageData(0, 0, 144, 144).data, p2 = g2.getImageData(0, 0, 144, 144).data, skin = new Set(m.skinMap.map(s => s[0]));
    let changed = 0, wrong = 0; for (let i = 0; i < p1.length; i += 4) { if (p1[i] !== p2[i] || p1[i + 1] !== p2[i + 1] || p1[i + 2] !== p2[i + 2]) { changed++; const hx = '#' + [p2[i], p2[i + 1], p2[i + 2]].map(v => v.toString(16).padStart(2, '0')).join(''); if (!skin.has(hx)) wrong++; } }
    ok(changed > 0 && wrong === 0, `skin swap: ${changed} px changed, ${wrong} non-skin`);
    // timing
    ok(P().frameAt('walk', 1000).frame === (8 % m.actions.walk.frames), 'frameAt loop');
    ok(P().frameAt('snow_throw', 99999).done === true, 'frameAt one-shot end');
    lines.unshift(['ok', `${frames} frames, ${layers} ${T('kerroskuvaa piirretty', 'layer images drawn')}`]);
    return `<b>${T('Itsetesti', 'Self-test')}: ${pass} ${T('ok', 'passed')}, ${fail} ${T('virhettä', 'failed')}</b>\n` + lines.slice(0, 200).map(([c, t]) => `<span class="${c}">${esc(t)}</span>`).join('\n');
  }

  // ---------- performance: N avatars, mixed actions, 2× scale, drawn straight from the atlases ----------
  function perfTest(count = 50, seconds = 3) {
    return new Promise(done => {
      const m = M(), cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const g = cv.getContext('2d');
      const acts = m.required.filter(a => a !== 'knocked_out');
      const av = Array.from({ length: count }, (_, i) => ({ x: 60 + (i % 10) * 120, y: 150 + Math.floor(i / 10) * 130, a: acts[i % acts.length], d: DIRS[i % 8], t0: performance.now() - i * 37,
        fig: Object.assign({}, P().DEFAULT, { skin: Object.keys(P().SKIN)[i % 7], hat: i % 3 ? 'pl_beanie' : null }) }));
      const t0 = performance.now(); for (const k of Object.keys(P().SKIN)) P().skinAtlas(k); const warm = performance.now() - t0;
      const times = []; let n = 0; const end = performance.now() + seconds * 1000;
      function tick() {
        const s = performance.now();
        g.clearRect(0, 0, cv.width, cv.height);
        av.sort((p, q) => p.y - q.y);
        for (const v of av) { const f = P().frameAt(v.a, s - v.t0).frame; P().draw(g, v.fig, { action: v.a, dir: v.d, frame: f, x: v.x, y: v.y, scale: 1 }); }
        times.push(performance.now() - s); n++;
        if (performance.now() < end) requestAnimationFrame(tick);
        else {
          times.sort((a, b) => a - b);
          const avg = times.reduce((a, b) => a + b, 0) / times.length, p95 = times[Math.floor(times.length * 0.95)];
          done({ count, frames: n, avgMs: +avg.toFixed(3), p95Ms: +p95.toFixed(3), maxMs: +times[times.length - 1].toFixed(3), fps: +(n / seconds).toFixed(1), skinWarmMs: +warm.toFixed(1), canvas: cv });
        }
      }
      requestAnimationFrame(tick);
    });
  }

  // ---------- events ----------
  function onClick(e) {
    const b = e.target.closest('[data-a],[data-dir],[data-layer],[data-skin],[data-hair],[data-panel],canvas[data-frame],canvas[data-z]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'close') return close();
    if (a === 'play') { st.play = !st.play; tState = null; }
    if (a === 'prev') { st.play = false; st.frame = (st.frame - 1 + N()) % N(); }
    if (a === 'next') { st.play = false; st.frame = (st.frame + 1) % N(); }
    if (a === 'restart') { st.frame = 0; acc = 0; tState = st.transTo ? { phase: 0, frame: 0, to: st.transTo } : null; st.play = true; }
    if (a === 'fpsreset') st.fps = 0;
    if (a === 'dress') st.fig = Object.assign({}, P().DEFAULT, { skin: st.fig.skin });
    if (a === 'undress') st.fig = { skin: st.fig.skin, hd: 'pl_base' };
    if (a === 'setrelease') { (ovr.release[st.action] = ovr.release[st.action] || {})[dc()] = st.frame; saveOvr(); applyOverrides(); }
    if (a === 'clearanchor') { delete ovr.anchors[`${st.action}/${dc()}/${st.frame}`]; saveOvr(); }
    if (a === 'exportovr') { const blob = new Blob([JSON.stringify(ovr, null, 1)], { type: 'application/json' }); const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = 'anchors_override.json'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); }
    if (a === 'selftest') { st.test = selfTest(); st.panel = 'test'; }
    if (a === 'perf') {
      st.perf = T('Mitataan…', 'Measuring…'); st.panel = 'perf'; draw();
      perfTest(50, 3).then(r => { st.perf = `<b>${T('Suorituskyky', 'Performance')}: ${r.count} ${T('avataria', 'avatars')}, ${r.frames} ${T('ruutua', 'frames')} / 3 s</b>\n${T('piirto / ruutu', 'draw per frame')}: avg ${r.avgMs} ms, p95 ${r.p95Ms} ms, max ${r.maxMs} ms · ${r.fps} fps (${T('rajoittaa näytön virkistys', 'capped by display refresh')})\n${T('7 ihonväriatlasta lämmitetty', '7 skin atlases warmed')}: ${r.skinWarmMs} ms`; window.SAEPL_LAST_PERF = r; draw(); });
      return;
    }
    if (b.dataset.panel) st.panel = b.dataset.panel;
    if (b.dataset.dir) { st.dir = +b.dataset.dir; if (st.all8 && b.tagName === 'FIGURE') st.all8 = false; }
    if (b.dataset.layer) { const l = b.dataset.layer; st.hidden.has(l) ? st.hidden.delete(l) : st.hidden.add(l); }
    if (b.dataset.skin) st.fig.skin = b.dataset.skin;
    if (b.dataset.hair) st.hairMode = b.dataset.hair;
    if (b.dataset.frame != null && b.tagName === 'CANVAS') { st.frame = +b.dataset.frame; st.play = false; tState = null; }
    if (b.dataset.z && st.edit && !st.all8) {                                  // anchor editor: click on the big canvas
      const r = b.getBoundingClientRect(), z = +b.dataset.z;
      const x = Math.floor((e.clientX - r.left) * (b.width / r.width) / z), y = Math.floor((e.clientY - r.top) * (b.height / r.height) / z);
      ovr.anchors[`${st.action}/${dc()}/${st.frame}`] = [x, y]; saveOvr(); applyOverrides(); st.play = false;
    }
    side(); draw();
  }
  function onChange(e) {
    const t = e.target, k = t.dataset.k; if (!k) return;
    const v = t.type === 'checkbox' ? t.checked : t.value;
    if (k === 'action') { st.action = v; st.frame = 0; tState = null; }
    else if (k === 'frame') { st.frame = +v; st.play = false; tState = null; }
    else if (k === 'fps') st.fps = Math.max(1, Math.min(30, +v || 0));
    else if (k === 'zoom') st.zoom = +v;
    else if (k === 'transTo') st.transTo = v;
    else if (k.startsWith('slot:')) st.fig[k.slice(5)] = v || null;
    else st[k] = v;
    if (e.type === 'input' && k !== 'frame') return;
    side(); draw();
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = now - last; last = now; if (!st.play || !M()) return;
    acc += dt; const step = 1000 / fps();
    if (acc < step) return;
    acc %= step;
    if (tState) {                                        // transition preview: current action once, then the target action
      const cur = tState.phase ? tState.to : st.action, n = M().actions[cur].frames;
      tState.frame++;
      if (tState.frame >= n) { if (tState.phase) { tState.frame = M().actions[cur].loop ? 0 : n - 1; } else { tState.phase = 1; tState.frame = 0; } }
    } else {
      const A0 = A(); if (A0.loop) st.frame = (st.frame + 1) % N(); else st.frame = st.frame + 1 >= N() ? 0 : st.frame + 1;
    }
    syncFrame(); draw();
  }
  function syncFrame() {          // light update while playing: the side panel is not rebuilt (open selects stay open)
    const i = ov && ov.querySelector('input[data-k="frame"]'); if (!i) return;
    i.value = Math.min(st.frame, N() - 1); if (i.nextElementSibling) i.nextElementSibling.textContent = `${Math.min(st.frame, N() - 1) + 1}/${N()}`;
  }

  window.SAEPL = { open, close, state: st, selfTest, perfTest, renderFrame, overrides: ovr };
})();
