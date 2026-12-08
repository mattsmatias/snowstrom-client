/* Snowstorm Avatar Studio – internal test bench for the Avatar Engine (engine.js). Opened from Settings.
 * The "test mannequin" below is drawn by code only inside the Studio, to test layers, anchors and ordering
 * before the real part art exists. It is not a game asset and replaces nothing.
 */
(function () {
  'use strict';
  const S = window.SAE; if (!S) return;
  const { W, H, DIRS } = S;
  const fi = () => typeof LANG !== 'undefined' && LANG === 'fi';
  const T = (f, e) => fi() ? f : e;

  // ================= test mannequin (code-drawn, studio only) =================
  const O = '#1b2235';
  const K = S.KEY;
  const px = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
  const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  function disc(g, cx, cy, r, fill, edge, shade) {   // pixel disc with outline and a lower-right shade
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
      const q = x * x + y * y;
      if (q <= r * r + r * 0.6) px(g, cx + x, cy + y, shade && x + y > r * 0.7 ? shade : fill);
      else if (q <= (r + 1) * (r + 1) + r * 0.6) px(g, cx + x, cy + y, edge);
    }
  }
  function thickLine(g, a, b, w, fill, edge) {   // limb: outline pass then fill pass
    const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
    for (const [ww, c] of [[w + 2, edge], [w, fill]]) for (let i = 0; i <= n; i++) {
      const x = Math.round(a.x + (b.x - a.x) * i / n), y = Math.round(a.y + (b.y - a.y) * i / n), o = Math.floor(ww / 2);
      rect(g, x - o, y - o, ww, ww, c);
    }
  }
  const front = d => S.FACE[d][1] > 0.1, back = d => S.FACE[d][1] < -0.1, isSide = d => Math.abs(S.FACE[d][0]) > 0.6;
  function torsoW(d) { return isSide(d) && !front(d) && !back(d) ? 12 : (d === 0 || d === 4) ? 18 : 15; }

  const MANNEQUIN = {
    shadow: { default: (g, c) => { const A = c.A.foot; for (let y = -2; y <= 2; y++) for (let x = -12; x <= 12; x++) if ((x * x) / 144 + (y * y) / 4 <= 1 && (x + y) % 2 === 0) px(g, A.x + x, A.y + y - 2, '#a9bfd8'); } },
    body: { default: (g, c) => { const A = c.A; rect(g, A.neck.x - 2, A.head.y + 5, 5, A.neck.y - A.head.y - 2, O); rect(g, A.neck.x - 1, A.head.y + 5, 3, A.neck.y - A.head.y - 3, K.skin[1]); } },
    legs: {
      pants: (g, c) => { const A = c.A, hipL = { x: A.hip.x - 4, y: A.hip.y }, hipR = { x: A.hip.x + 4, y: A.hip.y };
        const fl = { x: A.footL.x, y: A.footL.y - 4 }, fr = { x: A.footR.x, y: A.footR.y - 4 };
        const far = A.footL.d < A.footR.d ? [hipL, fl] : [hipR, fr], near = far[0] === hipL ? [hipR, fr] : [hipL, fl];
        thickLine(g, far[0], far[1], 5, K.cloth[2], O); thickLine(g, near[0], near[1], 5, K.cloth[1], O); },
    },
    shoes: {
      boots: (g, c) => { const A = c.A, fx = Math.sign(S.FACE[c.dir][0]);
        for (const f of [A.footL, A.footR].sort((a, b) => a.d - b.d)) { const x = f.x - 3 + fx, y = f.y - 4;
          rect(g, x - 1, y - 1, 8, 5, O); rect(g, x, y, 6, 3, K.cloth[1]); rect(g, x, y + 2, 6, 1, K.cloth[3]); } },
    },
    torso: {
      jacket: (g, c) => { const A = c.A, w = torsoW(c.dir), top = A.shoulderL.y < A.shoulderR.y ? A.shoulderL.y : A.shoulderR.y;
        const x = A.chest.x - Math.floor(w / 2), y = top - 1, h = A.hip.y - y + 3;
        rect(g, x - 1, y - 1, w + 2, h + 2, O); rect(g, x, y, w, h, K.cloth[1]); rect(g, x, y + h - 2, w, 2, K.cloth[2]);
        rect(g, x + w - 2, y + 1, 2, h - 3, K.cloth[2]); rect(g, x, y, w, 1, K.cloth[0]);
        if (front(c.dir)) { rect(g, A.chest.x, y + 2, 1, h - 3, K.cloth[3]); }
        if (back(c.dir)) { rect(g, x + 2, y + 3, w - 4, 1, K.cloth[2]); } },
      stripes: (g, c) => { MANNEQUIN.torso.jacket(g, c); const A = c.A, w = torsoW(c.dir), x = A.chest.x - Math.floor(w / 2);
        for (let y = A.chest.y - 3; y < A.hip.y; y += 4) rect(g, x, y, w, 2, K.cloth2[1]); },
    },
    arms: {
      default: (g, c) => { const A = c.A, sh = c.side === 'L' ? A.shoulderL : A.shoulderR, hd = c.side === 'L' ? A.handL : A.handR;
        thickLine(g, sh, hd, 4, K.cloth[c.side === 'L' && A.handL.d < A.handR.d || c.side === 'R' && A.handR.d < A.handL.d ? 2 : 1], O);
        rect(g, hd.x - 1, hd.y - 1, 3, 3, K.skin[1]); },
    },
    gloves: {
      mittens: (g, c) => { const A = c.A, hd = c.side === 'L' ? A.handL : A.handR; rect(g, hd.x - 2, hd.y - 2, 5, 5, O); rect(g, hd.x - 1, hd.y - 1, 3, 3, K.cloth[1]); px(g, hd.x - 1, hd.y - 1, K.cloth[0]); },
    },
    head: {
      default: (g, c) => { const A = c.A, h = A.head; disc(g, h.x, h.y, 9, K.skin[1], O, K.skin[2]);
        if (!back(c.dir)) { const fx = Math.round(S.FACE[c.dir][0] * 4), e = isSide(c.dir) && !front(c.dir) ? [fx + 1] : [-3 + fx, 3 + fx];
          for (const ex of e) { rect(g, h.x + ex, h.y, 1, 2, O); }
          px(g, h.x + Math.round(fx * 1.3), h.y + 5, K.skin[3]); px(g, h.x + Math.round(fx * 1.3) + 1, h.y + 5, K.skin[3]);
          if (front(c.dir)) { rect(g, h.x - 6 + fx, h.y + 3, 2, 1, '#f2a0a0'); rect(g, h.x + 5 + fx, h.y + 3, 2, 1, '#f2a0a0'); } } },
    },
    hair: {
      short: (g, c) => { const h = c.A.head; for (let y = -10; y <= (back(c.dir) ? 6 : -3); y++) for (let x = -10; x <= 10; x++) { const q = x * x + y * y; if (q > 100 + 5) continue;
          const fx = S.FACE[c.dir][0]; if (!back(c.dir) && y > -3 && Math.sign(x) === Math.sign(fx) && Math.abs(fx) > .5) continue;
          px(g, h.x + x, h.y + y, q > 81 + 4 ? O : (y < -6 ? K.hair[0] : K.hair[1])); } },
      long: (g, c) => { MANNEQUIN.hair.short(g, c); const h = c.A.head, b = back(c.dir), fx = S.FACE[c.dir][0];
        for (let y = -2; y <= 12; y++) for (let x = -10; x <= 10; x++) { if (!b && (Math.abs(x) < 8 || Math.sign(x) === Math.sign(fx) && Math.abs(fx) > .5)) continue; const edge = Math.abs(x) === 10 || y === 12; px(g, h.x + x, h.y + y, edge ? O : K.hair[2]); } },
    },
    hat: {
      beanie: (g, c) => { const t = c.A.headTop; for (let y = 0; y <= 10; y++) for (let x = -10; x <= 10; x++) { const q = x * x + (10 - y) * (10 - y) * 1.3; if (q > 110) continue; px(g, t.x + x, t.y + y - 2, q > 90 ? O : (y > 7 ? K.cloth[0] : K.cloth[1])); }
          disc(g, t.x, t.y - 4, 2, '#ffffff', O); },
      cap: (g, c) => { const t = c.A.headTop, fx = Math.round(S.FACE[c.dir][0] * 9), fy = S.FACE[c.dir][1];
        for (let y = 0; y <= 7; y++) for (let x = -10; x <= 10; x++) { const q = x * x + (8 - y) * (8 - y) * 1.6; if (q > 104) continue; px(g, t.x + x, t.y + y - 1, q > 84 ? O : K.cloth[1]); }
        if (fy > -0.1) { rect(g, t.x + fx - 6 + (fx < 0 ? -2 : 0), t.y + 6, 12 + (Math.abs(fx) > 4 ? 2 : 0), 3, O); rect(g, t.x + fx - 5 + (fx < 0 ? -2 : 0), t.y + 7, 10 + (Math.abs(fx) > 4 ? 2 : 0), 1, K.cloth[2]); } },
    },
    accessory: {
      scarf: (g, c) => { const n = c.A.neck; rect(g, n.x - 8, n.y - 2, 17, 5, O); rect(g, n.x - 7, n.y - 1, 15, 3, K.cloth2[1]); rect(g, n.x - 7, n.y - 1, 15, 1, K.cloth2[0]);
        if (!back(c.dir)) { const tx = n.x + (S.FACE[c.dir][0] < 0 ? 2 : -4); rect(g, tx - 1, n.y + 1, 5, 8, O); rect(g, tx, n.y + 2, 3, 6, K.cloth2[2]); } },
    },
  };
  for (const layer in MANNEQUIN) for (const item in MANNEQUIN[layer]) S.registerPart(layer, item, { draw: MANNEQUIN[layer][item], test: true });


  // ================= studio state =================
  const V = () => window.SAV;                         // runtime (base figure + clothing + effects)
  const HEROES = typeof SPR !== 'undefined' ? Object.keys(SPR.chars) : [];
  const TESTSET = { legs: 'cargo_black', shoes: 'sneakers_white', torso: 'parka_white', gloves: 'mittens_black', hair: 'hair_messy_black', hat: 'beanie_navy' };
  const st = {
    src: 'base', hero: HEROES.includes('ruska') ? 'ruska' : HEROES[0], skin: 'perus',
    anim: 'idle', dir: 4, frame: 0, headOff: 0, headMax: 1, play: true, speed: 1, zoom: 4, mzoom: 0.25, view: 'game',
    object: 'auto', grid: false, pxgrid: false, anchors: true, bounds: true, guides: true, checker: true, compare: '', outfitTest: false,
    hidden: new Set(),
    outfit: { skin: 'base', items: Object.assign({}, TESTSET) },
    look: { parts: { shadow: 'default', body: 'default', legs: 'pants', shoes: 'boots', torso: 'jacket', arms: 'default', gloves: 'mittens', head: 'default', hair: 'short', hat: 'beanie', accessory: 'scarf' },
            colors: { legs: 'navy', shoes: 'brown', torso: 'red', gloves: 'yellow', hat: 'teal' }, colors2: { accessory: 'snow', torso: 'snow' }, skin: 'light', hair: 'brown' },
  };
  const OPTS = { legs: ['pants', ''], shoes: ['boots', ''], torso: ['jacket', 'stripes', ''], gloves: ['mittens', ''], hair: ['short', 'long', ''], hat: ['beanie', 'cap', ''], accessory: ['scarf', ''] };
  const ANIM_FI = { idle: 'seisoo', walk: 'kävely', run: 'juoksu', snow_pickup: 'lumen otto', snow_hold: 'lumipallo kädessä', snow_aim: 'tähtäys', snow_throw: 'heitto',
    hit: 'osuma', fall: 'kaatuminen', knocked_out: 'maassa', getup: 'nousu', basketball_pickup: 'koripallon nosto', basketball_hold: 'koripallo kädessä',
    basketball_dribble: 'pomputus', basketball_shoot: 'koriheitto', cocoa_drink: 'kaakao', sit: 'istuminen', wave: 'vilkutus', victory: 'tuuletus' };
  const SLOT_FI = { base: 'hahmopohja', legs: 'housut', shoes: 'kengät', torso: 'takki', gloves: 'hanskat', hair: 'hiukset', hat: 'päähine', effects: 'efektit' };

  // ================= UI =================
  const css = `#saeOv{position:fixed;inset:0;z-index:9999;background:#0d1626;color:#e8f0fb;font:13px/1.35 Ubuntu,system-ui,sans-serif;display:flex;flex-direction:column}
#saeOv *{box-sizing:border-box}#saeOv button,#saeOv select,#saeOv input{font:inherit}
.sae-top{display:flex;align-items:center;gap:10px;padding:8px 12px;background:#16223a;border-bottom:2px solid #22355a}
.sae-top b{font:400 19px 'Ubuntu Condensed',Ubuntu,sans-serif;letter-spacing:.02em}.sae-top small{color:#8fa6c8}.sae-top .x{margin-left:auto;background:#c0372d;border:2px solid #7d1f1c;color:#fff;border-radius:8px;padding:4px 10px;cursor:pointer}
.sae-main{flex:1;display:flex;min-height:0}
.sae-side{width:310px;max-width:46vw;overflow:auto;padding:10px;background:#111c30;border-right:2px solid #22355a}
.sae-side h4{margin:10px 0 4px;font:400 14px 'Ubuntu Condensed',Ubuntu,sans-serif;color:#7fd8f0;letter-spacing:.04em;text-transform:uppercase}
.sae-side label{display:flex;align-items:center;gap:6px;margin:2px 0}.sae-side select{background:#0d1626;color:#e8f0fb;border:1px solid #2e4b7c;border-radius:6px;padding:3px;max-width:200px}
.sae-row{display:flex;flex-wrap:wrap;gap:4px}.sae-row button{background:#1d2f52;border:2px solid #2e4b7c;color:#e8f0fb;border-radius:7px;padding:3px 7px;cursor:pointer;min-width:34px}
.sae-row button.on{background:#168aa3;border-color:#5aeeff}
.sae-sw{width:22px;height:22px;border-radius:5px;border:2px solid #0d1626;cursor:pointer}.sae-sw.on{outline:2px solid #5aeeff}
.sae-stage{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px;align-items:flex-start}
.sae-view{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}
.sae-cv{image-rendering:pixelated;border:2px solid #2e4b7c;border-radius:4px}
.sae-info{background:#111c30;border:2px solid #22355a;border-radius:8px;padding:8px 10px;min-width:260px;max-width:460px;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap}
.sae-strip{display:flex;gap:8px;flex-wrap:wrap}.sae-strip figure{margin:0;text-align:center;font-size:11px;color:#8fa6c8;max-width:200px}.sae-strip figure.on canvas{outline:2px solid #5aeeff}
.sae-strip figcaption.bad{color:#ff9b8a}
.sae-test{background:#111c30;border:2px solid #22355a;border-radius:8px;padding:8px 10px;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;max-width:980px}
.sae-test .ok{color:#7ff0a8}.sae-test .bad{color:#ff9b8a}.sae-test .warn{color:#ffd23f}.sae-test .note{color:#8fa6c8}
@media (max-width:700px){.sae-main{flex-direction:column}.sae-side{width:auto;max-width:none;max-height:42vh;border-right:0;border-bottom:2px solid #22355a}}`;

  function el(h) { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; }
  let ov = null, raf = 0, last = 0, acc = 0;

  function open() {
    if (ov) return;
    if (!document.getElementById('saeCss')) { const s = document.createElement('style'); s.id = 'saeCss'; s.textContent = css; document.head.appendChild(s); }
    ov = el(`<div id="saeOv"><div class="sae-top"><b>Avatar Studio</b><small>Snowstorm Avatar Engine · ${T('kehittäjätyökalu – ei käytössä pelissä', 'developer tool – not used in the game')}</small><button class="x" data-a="close">${T('Sulje', 'Close')}</button></div>
      <div class="sae-main"><div class="sae-side" id="saeSide"></div><div class="sae-stage" id="saeStage"></div></div></div>`);
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick); ov.addEventListener('change', onChange); ov.addEventListener('input', onChange);
    if (V()) { let tm = 0; V().R.onchange = () => { clearTimeout(tm); tm = setTimeout(() => { if (ov) { side(); draw(); } }, 250); }; V().load(); }   // debounced: many originals arrive one by one
    side(); draw(); last = performance.now(); raf = requestAnimationFrame(loop);
  }
  function close() { cancelAnimationFrame(raf); if (ov) ov.remove(); ov = null; }

  const isBase = () => st.src === 'base';
  function animList() {
    if (isBase()) { const have = V() ? V().anims() : []; const all = Object.keys(V() ? V().REQUIRED : {}); return { have, missing: all.filter(a => !have.includes(a)) }; }
    return { have: Object.keys(S.ANIMS), missing: [] };
  }
  function FR(anim = st.anim) {
    if (st.src === 'hero') return S.ANIMS[anim] ? S.ANIMS[anim].frames : 1;
    if (isBase()) { if (!V() || !V().R.ready) return 1; const r = V().resolve(anim, st.dir); return Math.max(1, r.frames.length); }
    return S.framesOf(anim, look());
  }
  function frameMs() {
    if (isBase()) return V() ? V().msOf(st.anim) : 200;
    const A = st.src === 'hero' ? S.ANIMS[st.anim] : S.animOf(st.anim, look()); return 1000 / A.fps;
  }
  function look() { return st.look; }

  function side() {
    const s = document.getElementById('saeSide'); if (!s) return;
    const sel = (name, list, cur, lab, labf) => `<label>${lab}<select data-k="${name}">${list.map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${labf ? labf(v) : (v || T('– ei –', '– none –'))}</option>`).join('')}</select></label>`;
    const sw = (k, pal, cur) => `<div class="sae-row">${Object.keys(pal).map(n => `<span class="sae-sw${n === cur ? ' on' : ''}" title="${n}" data-sw="${k}" data-v="${n}" style="background:${pal[n][1]}"></span>`).join('')}</div>`;
    const AL = animList(), n = FR();
    const animSel = `<label><select data-k="anim">${AL.have.map(a => `<option value="${a}"${a === st.anim ? ' selected' : ''}>${a}${isBase() && fi() && ANIM_FI[a] ? ' – ' + ANIM_FI[a] : ''}</option>`).join('')}${AL.missing.length ? `<optgroup label="${T('Puuttuu (ei piirroksia)', 'Missing (no drawings)')}">${AL.missing.map(a => `<option disabled>${a}${fi() && ANIM_FI[a] ? ' – ' + ANIM_FI[a] : ''}</option>`).join('')}</optgroup>` : ''}</select></label>`;
    let h = `
      <h4>${T('Lähde', 'Source')}</h4>
      <div class="sae-row"><button data-src="base" class="${isBase() ? 'on' : ''}">${T('Hahmopohja + vaatteet', 'Base figure + clothing')}</button><button data-src="mannequin" class="${st.src === 'mannequin' ? 'on' : ''}">${T('Testirunko', 'Test mannequin')}</button><button data-src="hero" class="${st.src === 'hero' ? 'on' : ''}">${T('Pelin sankari', 'Game hero')}</button></div>
      ${st.src === 'hero' ? sel('hero', HEROES, st.hero, T('Sankari', 'Hero')) : ''}
      <h4>${T('Animaatio', 'Animation')}</h4>${animSel}
      <label>${T('Ruutu', 'Frame')} <input type="range" min="0" max="${n - 1}" value="${Math.min(st.frame, n - 1)}" data-k="frame" style="flex:1"> <b>${Math.min(st.frame, n - 1) + 1}/${n}</b></label>
      <div class="sae-row"><button data-a="play" class="${st.play ? 'on' : ''}">${st.play ? '❚❚ ' + T('Tauko', 'Pause') : '▶ ' + T('Toista', 'Play')}</button><button data-a="prev">‹</button><button data-a="next">›</button></div>
      ${sel('speed', ['0.25', '0.5', '1', '2'], String(st.speed), T('Nopeus', 'Speed'), v => v + '×')}
      ${isBase() ? `${sel('compare', [''].concat(AL.have), st.compare, T('Vertaa', 'Compare'), v => v || T('– ei –', '– none –'))}` : ''}
      <h4>${T('Suunta', 'Direction')}</h4>
      <div class="sae-row">${DIRS.map((d, i) => `<button data-dir="${i}" class="${st.dir === i ? 'on' : ''}">${d}</button>`).join('')}</div>
      <label><input type="checkbox" data-k="grid"${st.grid ? ' checked' : ''}> ${T('Kaikki 8 suuntaa rinnakkain', 'All 8 directions side by side')}</label>`;
    if (isBase()) {
      const C = V() && V().R.cloth;
      const byslot = {}; if (C) for (const id in C.items) (byslot[C.items[id].slot] = byslot[C.items[id].slot] || []).push(id);
      h += `
      <h4>Figure string</h4>
      <label><input data-k="figure" value="${st.outfit.figure || ''}" placeholder="hd-100-1.hr-101-2.hat-200-3" style="flex:1;font:12px ui-monospace,monospace"></label>
      ${st.outfit.figure && window.SAVFIG && V().FIG.data ? (() => { const r = SAVFIG.validate(st.outfit.figure, V().FIG.data, { isAdmin: true }); return `<small style="color:${r.ok ? '#7ff0a8' : '#ff9b8a'}">${r.ok ? '✓ ' + r.normalized : '✗ ' + r.errors.join('; ')}</small>`; })() : `<small style="color:#8fa6c8">${T('Tyhjä = vaatteet alla olevista valinnoista', 'Empty = clothing from the selects below')}</small>`}
      <h4>${T('Vaatteet', 'Clothing')}</h4>
      <div class="sae-row"><button data-a="dress">${T('Testisetti päälle', 'Wear test set')}</button><button data-a="undress">${T('Riisu kaikki', 'Remove all')}</button></div>
      ${V() ? V().SLOTS.map(sl => sel('item:' + sl, [''].concat(byslot[sl] || []), (st.outfit.items || {})[sl] || '', fi() ? SLOT_FI[sl] : sl, v => v ? (C.items[v].name) : T('– ei –', '– none –'))).join('') : ''}
      <h4>${T('Kerrokset näkyvissä', 'Visible layers')}</h4>
      <div class="sae-row">${['base'].concat(V() ? V().SLOTS : [], ['effects']).map(l => `<button data-layer="${l}" class="${st.hidden.has(l) ? '' : 'on'}">${fi() ? SLOT_FI[l] : l}</button>`).join('')}</div>
      <h4>${T('Iho', 'Skin tone')}</h4>${sw('oskin', S.SKIN, st.outfit.skin)}
      <small style="color:#8fa6c8">${T('Ihonväri vaihtuu pelikoossa. Alkuperäiset kuvat näytetään sellaisinaan.', 'Skin tone changes at game size. Originals are shown as drawn.')}</small>
      <h4>${T('Näkymä', 'View')}</h4>
      <div class="sae-row"><button data-view="game" class="${st.view === 'game' ? 'on' : ''}">${T('Pelikoko', 'Game size')}</button><button data-view="master" class="${st.view === 'master' ? 'on' : ''}">${T('Alkuperäinen', 'Original')}</button></div>
      ${st.view === 'master' ? sel('mzoom', ['0.125', '0.25', '0.5', '1'], String(st.mzoom), T('Mittakaava', 'Scale'), v => v === '1' ? '1:1' : v + '×') : sel('zoom', ['1', '2', '4', '8'], String(st.zoom), 'Zoom', v => v + '×')}`;
    } else if (st.src === 'mannequin') {
      h += `
      <label>${T('Pään suunta', 'Head direction')} <select data-k="headOff">${[-2, -1, 0, 1, 2].map(v => `<option value="${v}"${v === st.headOff ? ' selected' : ''}>${v > 0 ? '+' : ''}${v}</option>`).join('')}</select>
        <select data-k="headMax"><option value="1"${st.headMax === 1 ? ' selected' : ''}>max ±1</option><option value="2"${st.headMax === 2 ? ' selected' : ''}>max ±2</option></select></label>
      <h4>${T('Esine', 'Object')}</h4>${sel('object', ['auto', '', 'snowball', 'hoopball', 'cocoa'], st.object, '')}
      <h4>${T('Kerrokset näkyvissä', 'Visible layers')}</h4>
      <div class="sae-row">${S.LAYERS.concat(['object']).map(l => `<button data-layer="${l}" class="${st.hidden.has(l) ? '' : 'on'}">${l}</button>`).join('')}</div>
      <h4>${T('Varusteet', 'Equipment')}</h4>${Object.keys(OPTS).map(l => sel('part:' + l, OPTS[l], st.look.parts[l] || '', l)).join('')}
      <h4>${T('Iho', 'Skin tone')}</h4>${sw('skin', S.SKIN, st.look.skin)}
      <h4>${T('Hiukset', 'Hair colour')}</h4>${sw('hair', S.HAIR, st.look.hair)}
      <h4>${T('Vaatteiden värit', 'Clothing colours')}</h4>
      ${['torso', 'legs', 'shoes', 'gloves', 'hat'].map(l => `<div style="margin:3px 0"><small>${l}</small>${sw('c:' + l, S.CLOTH, st.look.colors[l])}</div>`).join('')}
      <h4>${T('Näkymä', 'View')}</h4>${sel('zoom', ['1', '2', '4', '8'], String(st.zoom), 'Zoom', v => v + '×')}`;
    } else h += `<h4>${T('Näkymä', 'View')}</h4>${sel('zoom', ['1', '2', '4', '8'], String(st.zoom), 'Zoom', v => v + '×')}`;
    h += `
      <label><input type="checkbox" data-k="pxgrid"${st.pxgrid ? ' checked' : ''}> ${T('Pikseliruudukko', 'Pixel grid')}</label>
      <label><input type="checkbox" data-k="anchors"${st.anchors ? ' checked' : ''}> ${T('Kiinnityspisteet', 'Attachment points')}</label>
      <label><input type="checkbox" data-k="bounds"${st.bounds ? ' checked' : ''}> ${T('Kanvaasin rajat', 'Canvas bounds')}</label>
      <label><input type="checkbox" data-k="guides"${st.guides ? ' checked' : ''}> ${T('Apuviivat: maa ja 81 px', 'Guides: ground and 81 px')}</label>
      <label><input type="checkbox" data-k="checker"${st.checker ? ' checked' : ''}> ${T('Läpinäkyvyysruudukko', 'Transparency checker')}</label>
      <h4>${T('Työkalut', 'Tools')}</h4>
      <div class="sae-row"><button data-a="export">${T('Vie PNG', 'Export PNG')}</button>${isBase() ? `<button data-a="outfittest" class="${st.outfitTest ? 'on' : ''}">${T('Vaatesetti kaikissa animaatioissa', 'Outfit in every animation')}</button><button data-a="qa">${T('Laadunvalvonta', 'Quality check')}</button><button data-a="table">${T('Puuttuvat spritet', 'Missing sprites')}</button><button data-a="figed">FigureData / FigureMap</button><button data-a="bodyparts">Body Part / Pose</button><button data-a="generator">Avatar Generator</button><button data-a="spriteed">Pixel Sprite Editor</button><button data-a="import">${T('Tuo sprite', 'Import sprite')}</button>` : ''}<button data-a="pixellab">PixelLab</button></div>
      <div class="sae-row" style="margin-top:4px"><button data-a="selftest">${T('Aja itsetesti', 'Run self-test')}</button><button data-a="clearcache">${T('Tyhjennä välimuisti', 'Clear cache')}</button></div>`;
    s.innerHTML = h;
  }

  function renderOne(dir, frame, anim = st.anim) {
    if (isBase()) return V() ? V().render(st.outfit, { anim, dir, frame, mode: st.view, hidden: st.hidden }) : el('<canvas width="64" height="110">');
    const o = { anim, dir, frame, headDir: (dir + st.headOff + 8) % 8, headMax: st.headMax, hidden: st.hidden };
    if (st.object !== 'auto') o.object = st.object || null;
    return st.src === 'hero' ? S.renderHero(st.hero, st.skin, o) : S.render(look(), o);
  }
  function zoomOf() { return isBase() && st.view === 'master' ? st.mzoom : st.zoom; }
  function stageCanvas(src, z, showAnchors) {
    const w = src.width, h = src.height, c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * z)); c.height = Math.max(1, Math.round(h * z)); c.className = 'sae-cv';
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; const info = src._info || {};
    const cell = Math.max(4, Math.round(4 * z * (w > 200 ? 16 : 1)));
    if (st.checker) { for (let y = 0; y < c.height; y += cell) for (let x = 0; x < c.width; x += cell) { g.fillStyle = ((x + y) / cell) % 2 ? '#d7e2ef' : '#f4f8fc'; g.fillRect(x, y, cell, cell); } }
    else { g.fillStyle = '#e8f1fb'; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(src, 0, 0, c.width, c.height);
    if (st.pxgrid && z >= 4) { g.fillStyle = 'rgba(0,0,0,.10)'; for (let x = 0; x <= w; x++) g.fillRect(x * z, 0, 1, c.height); for (let y = 0; y <= h; y++) g.fillRect(0, y * z, c.width, 1); }
    if (st.guides) {
      const gy = info.ground ? info.ground[1] : S.FOOT.y, gx = info.ground ? info.ground[0] : S.FOOT.x;
      g.fillStyle = 'rgba(255,80,80,.8)'; g.fillRect(0, gy * z, c.width, Math.max(1, z / 2));
      if (!(isBase() && st.view === 'master')) { g.fillStyle = 'rgba(80,160,255,.8)'; g.fillRect(0, (gy - S.STAND_H) * z, c.width, Math.max(1, z / 2)); }
      g.fillStyle = 'rgba(80,80,80,.35)'; g.fillRect(gx * z, 0, Math.max(1, z / 3), c.height);
    }
    if (st.bounds) { g.strokeStyle = '#ff2fd0'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, c.width - 1, c.height - 1); }
    if (showAnchors && info.anchors) {
      const A = info.anchors, col = { root: '#ff3b30', ground: '#ff3b30', foot: '#ff3b30', footL: '#ff9500', footR: '#ff9500', hip: '#34c759', chest: '#00c7be', neck: '#30b0c7', head: '#007aff', hair: '#007aff', hat: '#5856d6', headTop: '#5856d6', shoulderL: '#af52de', shoulderR: '#af52de', elbowL: '#c47bff', elbowR: '#c47bff', wristL: '#ff6482', wristR: '#ff6482', handL: '#ff2d55', handR: '#ff2d55', kneeL: '#ffcc00', kneeR: '#ffcc00', mouth: '#a2845e' };
      const d = Math.max(3, Math.min(z, 8));
      for (const k in A) {
        if (/^(snowball|basketball|cocoa|back|effect)$/.test(k)) continue;
        const p = Array.isArray(A[k]) ? { x: A[k][0], y: A[k][1] } : A[k];
        g.fillStyle = col[k] || '#000'; g.fillRect(p.x * z - d / 2 + z / 2, p.y * z - d / 2 + z / 2, d, d); g.strokeStyle = '#000'; g.strokeRect(p.x * z - d / 2 + z / 2 - .5, p.y * z - d / 2 + z / 2 - .5, d + 1, d + 1);
      }
    }
    c._src = src;
    return c;
  }
  function infoLines(cv) {
    const m = S.measure(cv), info = cv._info || {};
    const L = [
      `${T('Kanvaasi', 'Canvas')}      ${cv.width} × ${cv.height} px`,
      `${T('Kuvio', 'Bounding box')}  ${m.bbox ? `x ${m.bbox[0]}–${m.bbox[2]}, y ${m.bbox[1]}–${m.bbox[3]}` : '–'}`,
      isBase() && st.view === 'game' && V() && V().R.ready ? (() => { const hh = V().heights(st.outfit, st.anim, st.dir, st.frame); return `${T('Korkeus', 'Height')}       ${T('paljas hahmopohja', 'bare base figure')} ${hh.bare} px${st.anim === 'idle' ? ` (${T('vaatimus', 'spec')} ${S.STAND_H})` : ''} · ${T('puettuna', 'dressed')} ${hh.dressed} px`; })()
        : `${T('Korkeus', 'Height')}       ${m.height} px${isBase() && st.view === 'master' ? '' : `  (${T('seisova tavoite', 'standing target')} ${S.STAND_H})`}`,
      `${T('Läpinäkyvyys', 'Transparency')}  ${m.corners ? T('kulmat tyhjät ✓', 'corners empty ✓') : T('KULMISSA KUVAA ✗', 'PIXELS IN CORNERS ✗')}, ${T('puoliläpinäkyviä', 'semi-transparent')} ${m.semi}`,
      `${T('Reunat', 'Edges')}        ${m.touchesEdge ? T('KOSKEE REUNAAN ✗', 'TOUCHES THE EDGE ✗') : T('ei kosketa ✓', 'clear ✓')}`,
      `${T('Suunta', 'Direction')}       ${DIRS[info.dir ?? st.dir]}${info.source ? '   ' + T('lähde', 'source') + ' ' + info.source : ''}${info.flip ? T(' (peilattu)', ' (mirrored)') : ''}`,
      `${T('Ruutu', 'Frame')}         ${st.anim} ${(info.frame ?? st.frame) + 1}/${FR()}`,
    ];
    if (isBase() && info.rec) {
      L.push(`${T('Tiedosto', 'File')}      ${st.view === 'master' ? info.rec.master : info.rec.file}`);
      L.push(`${T('Piirros', 'Drawing')}       ${info.rec.source}${info.rec.masterScale ? `   (${T('alkuperäinen', 'original')} ${info.rec.masterScale}×)` : ''}`);
      L.push(`${T('Kerrokset', 'Layers')}      ${info.order.join(' › ')}`);
      L.push(`${T('Piirretty', 'Drawn')}       ${info.drawn.join(', ') || '–'}`);
      if (info.effects && info.effects.length) L.push(`${T('Efektit', 'Effects')}       ${info.effects.join(', ')}`);
      const ev = (V().animInfo(st.anim).events || []).filter(e => e.frame === info.frame); if (ev.length) L.push(`${T('Tapahtuma', 'Event')}     ${ev.map(e => e.event + (e.item ? ' (' + e.item + ')' : '')).join(', ')}`);
      if (info.missingClothing.length) L.push(`${T('PUUTTUU', 'MISSING')}       ${T('vaatevariantti tälle asennolle', 'clothing variant for this pose')}: ${info.missingClothing.map(s => fi() ? SLOT_FI[s] : s).join(', ')}`);
      if (info.review) L.push(`${T('TARKISTA', 'REVIEW')}      ${info.review}`);
      if (info.imported) L.push(T('Tuotu sprite (tallessa tässä selaimessa)', 'Imported sprite (kept in this browser)'));
      if (info.baked) L.push(`${T('VIRHE', 'ERROR')}         ${info.baked} ${T('on piirretty hahmon kuvaan (pitää olla oma kerros)', 'is drawn into the body art (must be its own layer)')}`);
      if (info.pending) L.push(T('Ladataan alkuperäistä kuvaa…', 'Loading the original…'));
      if (st.view === 'master' && !info.rec.masterScale) L.push(T('Kiinnityspisteet: alkuperäisen mittakaava tuntematon (1. arkki)', 'Anchors: original scale unknown (first sheet)'));
    } else {
      L.push(`${T('Kerrosjärjestys', 'Layer order')}  ${(info.order || []).join(' › ')}`);
      if (info.note) L.push(`${T('Huom', 'Note')}          ${info.note}`);
    }
    const cs = isBase() && V() ? V().cache : S.cache;
    L.push(`${T('Välimuisti', 'Cache')}    ${cs.size} ${T('kpl', 'frames')} · ${T('osumat', 'hits')} ${cs.stats.hits} / ${T('ohi', 'misses')} ${cs.stats.misses}`);
    return L.filter(Boolean).join('\n');
  }
  function draw() {
    const s = document.getElementById('saeStage'); if (!s) return;
    if (isBase() && V() && !V().R.ready) { s.innerHTML = `<div class="sae-test">${V().R.failed ? T('Hahmoaineiston lataus epäonnistui: ', 'Could not load the avatar assets: ') + V().R.error : T('Ladataan hahmoaineistoa…', 'Loading avatar assets…')}</div>`; return; }
    const n = FR(); if (st.frame >= n) st.frame = 0;
    const cv = renderOne(st.dir, st.frame), z = zoomOf();
    s.innerHTML = '';
    const view = el('<div class="sae-view"></div>');
    if (st.grid) { const strip = el('<div class="sae-strip"></div>'); for (let d = 0; d < 8; d++) { const c = renderOne(d, st.frame), f = el(`<figure class="${d === st.dir ? 'on' : ''}"></figure>`); f.appendChild(stageCanvas(c, isBase() && st.view === 'master' ? Math.min(z, .125) : Math.max(1, Math.min(z, 3)), st.anchors)); f.appendChild(el(`<figcaption class="${c._info && (c._info.missing || (c._info.missingClothing || []).length) ? 'bad' : ''}">${DIRS[d]}${c._info && c._info.source && c._info.source !== 'own' ? ' · ' + c._info.source : ''}</figcaption>`)); f.dataset.dir = d; strip.appendChild(f); } view.appendChild(strip); }
    else {
      view.appendChild(stageCanvas(cv, z, st.anchors));
      if (isBase() && st.compare) { const c2 = renderOne(st.dir, st.frame, st.compare), f = el('<figure style="margin:0;text-align:center;color:#8fa6c8;font-size:11px"></figure>'); f.appendChild(stageCanvas(c2, z, st.anchors)); f.appendChild(el(`<figcaption>${st.compare} ${(c2._info.frame || 0) + 1}/${c2._info.frames || 1}</figcaption>`)); view.appendChild(f); }
    }
    view.appendChild(el(`<div class="sae-info"></div>`)).textContent = infoLines(cv);
    s.appendChild(view);
    if (isBase() && st.outfitTest) {
      s.appendChild(el(`<small style="color:#8fa6c8">${T('Vaatesetti kaikissa animaatioissa', 'Outfit in every animation')} – ${DIRS[st.dir]} (${T('punainen = vaatevariantti puuttuu', 'red = clothing variant missing')})</small>`));
      const strip = el('<div class="sae-strip"></div>');
      for (const a of V().anims()) { const c = V().render(st.outfit, { anim: a, dir: st.dir, frame: st.frame, mode: 'game', hidden: st.hidden }), mc = c._info.missingClothing || []; const f = el('<figure></figure>'); f.appendChild(stageCanvas(c, 2, false)); const fb = c._info.source === 'fallback:idle'; f.appendChild(el(`<figcaption class="${mc.length || fb ? 'bad' : ''}">${a}${fb ? '<br>' + T('ei piirretty tähän suuntaan – seisova ruutu', 'not drawn for this direction – standing frame') : ''}${mc.length ? '<br>' + T('puuttuu: ', 'missing: ') + mc.map(x => fi() ? SLOT_FI[x] : x).join(', ') : ''}</figcaption>`)); strip.appendChild(f); }
      s.appendChild(strip);
    }
    const strip = el('<div class="sae-strip"></div>');
    for (let f = 0; f < n; f++) { const fg = el(`<figure class="${f === st.frame ? 'on' : ''}"></figure>`); fg.appendChild(stageCanvas(isBase() && st.view === 'master' ? V().render(st.outfit, { anim: st.anim, dir: st.dir, frame: f, mode: 'game', hidden: st.hidden }) : renderOne(st.dir, f), 2, false)); fg.appendChild(el(`<figcaption>${f + 1}</figcaption>`)); fg.dataset.frame = f; strip.appendChild(fg); }
    s.appendChild(el(`<small style="color:#8fa6c8">${T('Kaikki ruudut', 'All frames')} – ${st.anim} ${DIRS[st.dir]}</small>`)); s.appendChild(strip);
    if (st.testOut) { const t = el('<div class="sae-test"></div>'); t.innerHTML = st.testOut; s.appendChild(t); }
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = now - last; last = now;
    if (!st.play) return;
    acc += dt * st.speed;
    if (acc >= frameMs()) { acc = 0; const n = FR(); st.frame = (st.frame + 1) % n; const r = ov && ov.querySelector('[data-k="frame"]'); if (r) { r.value = st.frame; r.nextElementSibling && (r.nextElementSibling.textContent = `${st.frame + 1}/${n}`); } draw(); }
  }
  setInterval(() => { if (ov && st.src === 'hero' && !st.play) draw(); }, 700);

  function exportPng() {
    const cv = renderOne(st.dir, st.frame), info = cv._info || {};
    const name = isBase() ? `${st.anim}_${(V().DIRN[st.dir])}_${String(info.frame || 0).padStart(2, '0')}${st.view === 'master' ? '_master' : ''}.png` : `${st.src}_${st.anim}_${DIRS[st.dir].toLowerCase()}_${String(st.frame).padStart(2, '0')}.png`;
    const a = document.createElement('a'); a.download = name; a.href = cv.toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove();
    return name;
  }
  function qaHtml() {
    const r = V().qa(), esc = t => t.replace(/</g, '&lt;');
    return `<b>${T('Laadunvalvonta', 'Quality check')}: ${r.errors.length} ${T('virhettä', 'errors')}, ${r.warnings.length} ${T('varoitusta', 'warnings')}</b>\n` +
      `${T('Animaatioita', 'Animations')} ${r.stats.animations} · ${T('omia ruutuja', 'own frames')} ${r.stats.ownFrames} · ${T('omia suuntia', 'own directions')} ${r.stats.directionsOwn}/${r.stats.directionsTotal}\n` +
      r.errors.map(t => `<span class="bad">✗ ${esc(t)}</span>`).join('\n') + '\n' + r.warnings.map(t => `<span class="warn">! ${esc(t)}</span>`).join('\n') + '\n' + r.notes.map(t => `<span class="note">· ${esc(t)}</span>`).join('\n');
  }

  function onClick(e) {
    const b = e.target.closest('[data-a],[data-src],[data-dir],[data-layer],[data-sw],[data-view],figure[data-frame],figure[data-dir]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'close') return close();
    if (a === 'play') st.play = !st.play;
    if (a === 'prev') { st.play = false; st.frame = (st.frame - 1 + FR()) % FR(); }
    if (a === 'next') { st.play = false; st.frame = (st.frame + 1) % FR(); }
    if (a === 'selftest') {
      const r = selfTest(); st.testOut = r.html;
      if (window.SAVPARTS) SAVPARTS.selfTest().then(p => {   // body parts + poses (async: pictures load first)
        const pass = r.pass + p.pass, fail = r.fail + p.fail;
        st.testOut = `<b>${T('Itsetesti', 'Self-test')}: ${pass} ${T('ok', 'passed')}, ${fail} ${T('virhettä', 'failed')}</b>\n` + r.lines.concat(p.lines).map(([c, t]) => `<span class="${c}">${t.replace(/</g, '&lt;')}</span>`).join('\n');
        st.lastTest = { pass, fail }; side(); draw();
      });
    }
    if (a === 'qa') st.testOut = qaHtml();
    if (a === 'export') exportPng();
    if (a === 'outfittest') st.outfitTest = !st.outfitTest;
    if (a === 'table' && window.SAEIMPORT) return SAEIMPORT.openTable();
    if (a === 'figed' && window.SAEFIGURE) return SAEFIGURE.open();
    if (a === 'bodyparts' && window.SAEPARTS) return SAEPARTS.open('library');
    if (a === 'generator' && window.SAEPARTS) return SAEPARTS.open('generator');
    if (a === 'spriteed' && window.SAESPRITE) return SAESPRITE.open('batch');
    if (a === 'pixellab' && window.SAEPL) return SAEPL.open();   // PixelLab avatar system (pixellab.js, own panel)
    if (a === 'import' && window.SAEIMPORT) return SAEIMPORT.openImport({ kind: 'base', anim: st.anim, dir: st.dir, frame: st.frame });
    if (a === 'dress') st.outfit = { skin: st.outfit.skin || 'base', items: Object.assign({}, TESTSET) };
    if (a === 'undress') st.outfit = { skin: st.outfit.skin || 'base', items: {} };
    if (a === 'clearcache') { S.cache.clear(); if (V()) V().cache.clear(); }
    if (b.dataset.src) { st.src = b.dataset.src; st.hidden.clear(); st.anim = st.src === 'base' ? 'idle' : 'idle'; st.frame = 0; st.compare = ''; }
    if (b.dataset.view) { st.view = b.dataset.view; }
    if (b.dataset.dir != null) st.dir = +b.dataset.dir;
    if (b.tagName === 'FIGURE' && b.dataset.frame != null) { st.play = false; st.frame = +b.dataset.frame; }
    if (b.dataset.layer) { const l = b.dataset.layer; st.hidden.has(l) ? st.hidden.delete(l) : st.hidden.add(l); }
    if (b.dataset.sw) { const k = b.dataset.sw, v = b.dataset.v, L = look(); if (k === 'oskin') st.outfit.skin = v; else if (k === 'skin') L.skin = v; else if (k === 'hair') L.hair = v; else L.colors[k.slice(2)] = v; }
    side(); draw();
  }
  function onChange(e) {
    const k = e.target.dataset.k; if (!k) return;
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (k.startsWith('part:')) { const l = k.slice(5); if (v) look().parts[l] = v; else delete look().parts[l]; }
    else if (k === 'figure') { const f = v.trim(); if (f) st.outfit = { figure: f }; else st.outfit = { skin: 'base', items: Object.assign({}, TESTSET) }; }
    else if (k.startsWith('item:')) { const l = k.slice(5); if (!st.outfit.items) st.outfit = { skin: 'base', items: {} }; if (v) st.outfit.items[l] = v; else delete st.outfit.items[l]; }
    else if (k === 'frame') { st.play = false; st.frame = +v; }
    else if (k === 'anim') { st.anim = v; st.frame = 0; }
    else if (k === 'zoom' || k === 'headOff' || k === 'headMax' || k === 'speed' || k === 'mzoom') st[k] = +v;
    else st[k] = v;
    if (e.type === 'change' || k === 'frame') { side(); draw(); }
  }

  // ================= self-test =================
  function selfTest() {
    const out = [], ok = (c, msg) => { out.push([c ? 'ok' : 'bad', (c ? '✓ ' : '✗ ') + msg]); return c; }, warn = msg => out.push(['warn', '! ' + msg]);
    let pass = 0, fail = 0; const chk = (c, m) => { ok(c, m) ? pass++ : fail++; };
    // ---- A) the new base figure + clothing (runtime)
    const Vx = V();
    if (!Vx || !Vx.R.ready) warn(T('hahmoaineisto latautuu vielä – aja testi uudelleen', 'avatar assets still loading – run again'));
    else {
      const q = Vx.qa();
      const errs = (re) => q.errors.filter(t => re.test(t));
      chk(errs(/size|canvas/).length === 0, T('kaikki pelikokoiset ruudut oikean kokoisia (64×110, makaavat 96×110)', 'every game frame has the right size (64×110, lying 96×110)'));
      chk(errs(/semi-transparent/).length === 0, T('ei puoliläpinäkyviä pikseleitä (ei antialiasointia)', 'no semi-transparent pixels (no anti-aliasing)'));
      chk(errs(/touch the canvas edge|empty frame/).length === 0, T('mikään ruutu ei ole tyhjä eikä koske reunaan', 'no frame is empty or touches the edge'));
      chk(errs(/feet at y/).length === 0, T('seisovissa animaatioissa jalat maaviivalla', 'feet on the ground line in standing animations'));
      chk(errs(/standing height/).length === 0, T('paljas hahmopohja 81 px kaikissa 8 suunnassa (vaatteet eivät kuulu tähän mittaan)', 'bare base figure 81 px in all 8 directions (clothing not part of this measure)'));
      const dh = DIRS.map((_, d) => Vx.heights({ skin: 'base', items: TESTSET }, 'idle', d, 0).dressed);
      ok(true, `${T('puettuna kokonaiskorkeus (pipo mukana)', 'dressed total height (with beanie)')}: ${dh.join(', ')} px`);
      chk(errs(/loose pixels/).length === 0, T('hahmospriteissä ei irrallisia (efekti)pikseleitä', 'no loose (effect) pixels in the figure sprites'));
      chk(errs(/proportions differ/).length === 0, T('hahmopohjan mittasuhteet (pään koko) yhtenäiset kaikissa animaatioissa', 'base figure proportions (head size) consistent in every animation'));
      // front view: exactly two mittens
      { const c = Vx.render({ skin: 'base', items: { gloves: 'mittens_black' } }, { anim: 'idle', dir: 4, frame: 0, noCache: true, hidden: new Set(['base']) }); const a2 = Vx.analyse(c.getContext('2d').getImageData(0, 0, c.width, c.height)); chk(a2.parts === 2, `${T('edestä: tasan kaksi hanskaa', 'front view: exactly two mittens')} (${a2.parts})`); }
      { let okc = true; for (let d = 0; d < 8; d++) { const c = Vx.render({ skin: 'base', items: { gloves: 'mittens_black' } }, { anim: 'idle', dir: d, frame: 0, noCache: true, hidden: new Set(['base']) }); const a2 = Vx.analyse(c.getContext('2d').getImageData(0, 0, c.width, c.height)); if (a2.parts < 1 || a2.parts > 2) okc = false; } chk(okc, T('hanskoja 1–2 joka suunnassa', '1–2 mittens in every direction')); }
      chk(errs(/anchor .* outside/).length === 0, T('kiinnityspisteet kokonaislukuja ja kanvaasin sisällä', 'anchors are whole pixels inside the canvas'));
      chk(errs(/file name/).length === 0, T('tiedostonimet muotoa <animaatio>_<suunta>_<nn>.png', 'file names follow <anim>_<dir>_<nn>.png'));
      chk(errs(/frame duration|release frame|event/).length === 0, T('metadata kunnossa (kestot, release-ruutu, tapahtumat)', 'metadata valid (durations, release frame, events)'));
      const idleOwn = DIRS.every((_, d) => Vx.resolve('idle', d).source === 'own');
      chk(idleOwn, T('seisoma-asento: oma piirros kaikkiin 8 suuntaan', 'idle: own drawing in all 8 directions'));
      // clothing on idle in every direction, with body masks
      let clOk = true, maskOk = true;
      for (let d = 0; d < 8; d++) { const c = Vx.render({ skin: 'base', items: TESTSET }, { anim: 'idle', dir: d, frame: 0, noCache: true }); if (c._info.missingClothing.length || c._info.drawn.length !== 7) clOk = false; }
      for (const id of ['parka_white', 'cargo_black', 'sneakers_white']) for (const dn of Vx.DIRN) if (!Vx.R.cloth.items[id].anims.idle[dn][0].hide) maskOk = false;
      chk(clOk, T('testivaatesetti (6 osaa) pukeutuu seisoma-asentoon kaikissa 8 suunnassa', 'test outfit (6 pieces) dresses the idle pose in all 8 directions'));
      chk(maskOk, T('takki, housut ja kengät piilottavat alleen jäävät vartalon osat (vartalomaskit)', 'parka, trousers and shoes hide the body parts they cover (body masks)'));
      // each piece can be taken off on its own
      let offOk = true; for (const sl of Vx.SLOTS) { const it = Object.assign({}, TESTSET); delete it[sl]; const c = Vx.render({ skin: 'base', items: it }, { anim: 'idle', dir: 4, frame: 0, noCache: true }); if (c._info.drawn.includes(sl)) offOk = false; }
      chk(offOk, T('jokainen vaate puetaan ja riisutaan erikseen', 'every garment can be put on and taken off on its own'));
      // skin swap exact on the game-size figure
      const cd = Vx.render({ skin: 'deep', items: {} }, { anim: 'idle', dir: 4, frame: 0, noCache: true }).getContext('2d').getImageData(0, 0, 64, 110).data;
      let kl = 0, dp = 0; const ks = new Set(S.KEY.skin.map(h => h.toLowerCase()));
      for (let i = 0; i < cd.length; i += 4) { if (!cd[i + 3]) continue; const c = '#' + [cd[i], cd[i + 1], cd[i + 2]].map(v => v.toString(16).padStart(2, '0')).join(''); if (ks.has(c)) kl++; if (S.SKIN.deep.includes(c)) dp++; }
      chk(kl === 0 && dp > 300, `${T('ihonvärin vaihto täsmällinen', 'skin tone swap exact')} (${dp} px)`);
      // effects are separate layers
      const tw = Vx.render({ skin: 'base', items: {} }, { anim: 'snow_throw', dir: 2, frame: 1, noCache: true })._info;
      const tw2 = Vx.render({ skin: 'base', items: {} }, { anim: 'snow_throw', dir: 2, frame: 1, noCache: true, hidden: new Set(['effects']) })._info;
      chk(tw.effects.includes('snowball') && tw.drawn.includes('effects') && !tw2.drawn.includes('effects'), T('heiton lumipallo ja vana ovat erillisiä efektikerroksia', 'the thrown snowball and trail are separate effect layers'));
      // never a standing garment on another pose
      const wk = Vx.render({ skin: 'base', items: TESTSET }, { anim: 'walk', dir: 2, frame: 0, noCache: true })._info;
      chk(wk.missingClothing.length === 6 && !wk.drawn.some(x => Vx.SLOTS.includes(x)), T('seisovan asennon vaatekuvia ei liimata muihin asentoihin (puuttuva variantti näytetään)', 'standing-pose garments are never pasted on other poses (missing variant is shown)'));
      // mirror for the west
      const we = Vx.render({ skin: 'base', items: {} }, { anim: 'run', dir: 6, frame: 0, noCache: true })._info;
      chk(we.flip && we.source === 'mirror:e', T('juoksu länteen peilataan idästä', 'run west is mirrored from east'));
      // cache
      Vx.cache.clear(); Vx.render({ skin: 'base', items: TESTSET }, { anim: 'idle', dir: 3, frame: 0 }); Vx.render({ skin: 'base', items: TESTSET }, { anim: 'idle', dir: 3, frame: 0 });
      chk(Vx.cache.stats.hits === 1, T('koostevälimuisti: toinen piirto tulee välimuistista', 'composition cache: the second render comes from the cache'));
      // figure strings (FigureData + FigureMap)
      if (window.SAVFIG && Vx.FIG.data && Vx.FIG.map) {
        const ex = 'hd-100-1.hr-101-2.hat-200-3.ch-300-1.lg-400-2.sh-500-1.gl-600-2';
        const v1 = SAVFIG.validate(ex, Vx.FIG.data, { owned: ['hat-200', 'ch-300', 'lg-400', 'gl-600'], ltdSerials: { 'gl-600': 1 } });
        chk(v1.ok, `${T('figure string kelpaa ja normalisoituu', 'figure string valid and normalised')}: ${v1.normalized}`);
        chk(!SAVFIG.validate('hd-100-1.hat-200-3', Vx.FIG.data, {}).ok, T('omistamaton vaate hylätään', 'a garment that is not owned is refused'));
        let figOk = true; for (let d = 0; d < 8; d++) { const c = Vx.render({ figure: ex }, { anim: 'idle', dir: d, frame: 0, noCache: true }); if (c._info.missingClothing.length || c._info.drawn.length !== 7) figOk = false; }
        chk(figOk, T('figure string rakentaa koko asun 8 suuntaan (FigureMap → atlas)', 'the figure string builds the whole outfit in 8 directions (FigureMap → atlas)'));
        const a1 = Vx.render({ figure: 'hd-100-1.hat-200-1' }, { anim: 'idle', dir: 4, frame: 0, noCache: true }), a2 = Vx.render({ figure: 'hd-100-1.hat-200-2' }, { anim: 'idle', dir: 4, frame: 0, noCache: true });
        const p1 = a1.getContext('2d').getImageData(0, 0, 64, 110).data, p2 = a2.getContext('2d').getImageData(0, 0, 64, 110).data; let diff = 0, red = 0;
        for (let i = 0; i < p1.length; i += 4) { if (p1[i] !== p2[i] || p1[i + 1] !== p2[i + 1] || p1[i + 2] !== p2[i + 2]) diff++; if (p2[i + 3] && p2[i] > 120 && p2[i + 1] < 70 && p2[i + 2] < 80) red++; }
        chk(diff > 150 && red > 150, `${T('värjäys: pipo värillä 2 (punainen) muuttaa vain pipon alueen', 'colouring: beanie in colour 2 (red) recolours the beanie region')} (${red} px)`);
        const sk = Vx.render({ figure: 'hd-100-7' }, { anim: 'idle', dir: 4, frame: 0, noCache: true }).getContext('2d').getImageData(0, 0, 64, 110).data; let deep = 0;
        for (let i = 0; i < sk.length; i += 4) { const h = '#' + [sk[i], sk[i + 1], sk[i + 2]].map(v => v.toString(16).padStart(2, '0')).join(''); if (sk[i + 3] && S.SKIN.deep.includes(h)) deep++; }
        chk(deep > 300, T('ihonväri tulee hd-osan väristä (hd-100-7 = tumma)', 'skin colour comes from the hd colour (hd-100-7 = deep)'));
        const fd2 = JSON.parse(JSON.stringify(Vx.FIG.data)); fd2.sets['hat-299'] = { id: 299, category: 'hat', name: 'Test', parts: [{ type: 'hat', lib: 'beanie_navy', colorable: true, palette: 'fabric', region: fd2.sets['hat-200'].parts[0].region }], hides: [], unlock: { type: 'free' }, compat: {} };
        const keep = Vx.FIG.data; Vx.FIG.data = fd2; Vx.changed();
        const nw = Vx.render({ figure: 'hd-100-1.hat-299-4' }, { anim: 'idle', dir: 2, frame: 0, noCache: true })._info; Vx.FIG.data = keep; Vx.changed();
        chk(nw.drawn.includes('hat'), T('uusi vaate pelkällä datalla (ei koodimuutosta) piirtyy', 'a new garment defined by data only (no code change) renders'));
        const geo = Vx.FIG.geometry, act = Vx.FIG.actions, ani = Vx.FIG.animations;
        chk(!!(geo && act && ani && Object.keys(act.actions).length === 19 && geo.depth.s && ani.animations.snow_throw.releaseFrame === 1), T('AvatarGeometry, AvatarActions (19) ja AvatarAnimations ladattu', 'AvatarGeometry, AvatarActions (19) and AvatarAnimations loaded'));
      }
      // what is still missing (reported, not failed silently)
      const miss = Object.keys(Vx.REQUIRED).filter(a => !Vx.animInfo(a));
      if (miss.length) warn(`${T('puuttuvat animaatiot (ei piirroksia)', 'missing animations (no drawings)')}: ${miss.join(', ')}`);
      const short = Vx.anims().filter(a => Vx.REQUIRED[a] && Vx.framesOf(a) < Vx.REQUIRED[a]).map(a => `${a} ${Vx.framesOf(a)}/${Vx.REQUIRED[a]}`);
      if (short.length) warn(`${T('liian vähän ruutuja', 'too few frames')}: ${short.join(', ')}`);
      const dirs = Vx.anims().filter(a => a !== 'idle').map(a => `${a} ${DIRS.filter((_, d) => Vx.resolve(a, d).source === 'own').length}/8`);
      warn(`${T('omat kuvakulmat', 'own directions')}: idle 8/8, ${dirs.join(', ')}`);
      const baked = q.errors.filter(t => /drawn into the body art/.test(t)).length;
      if (baked) warn(`${baked} ${T('ruudussa pallo/muki on piirretty hahmon kuvaan (vaatii käsien uudelleenpiirron)', 'frames have the ball/mug drawn into the body art (needs the hands redrawn)')}`);
      warn(T('vaatesetistä on piirretty vain seisoma-asento – muut asennot vaativat omat vaatepiirrokset', 'the outfit is drawn for the idle pose only – other poses need their own garment drawings'));
    }
    // ---- B) the code-drawn test mannequin (layers, anchors, ordering)
    const lookNoHat = JSON.parse(JSON.stringify(st.look)); delete lookNoHat.parts.hat;
    let n = 0, bad = 0, edge = 0, semi = 0, corners = 0;
    for (const a in S.ANIMS) for (let d = 0; d < 8; d++) for (let f = 0; f < S.ANIMS[a].frames; f++) {
      const cv = S.render(st.look, { anim: a, dir: d, frame: f, noCache: true }), m = S.measure(cv); n++;
      if (m.w !== W || m.h !== H) bad++; if (m.touchesEdge) edge++; if (m.semi) semi++; if (!m.corners) corners++;
    }
    chk(bad === 0 && corners === 0 && semi === 0 && edge === 0, `${T('testirunko', 'mannequin')}: ${n} ${T('ruutua', 'frames')} ${W}×${H}, ${T('puhtaat', 'clean')}`);
    const hs = []; for (let d = 0; d < 8; d++) { const m = S.measure(S.render(lookNoHat, { anim: 'idle', dir: d, frame: 0, object: null, hidden: new Set(['shadow']), noCache: true })); hs.push(m.height); }
    chk(hs.every(h => h === 81), `${T('testirunko: korkeus 81 px', 'mannequin: height 81 px')} (${hs.join(', ')})`);
    const oE = S.order('idle', 2, 0), oN = S.order('idle', 0, 0), oT = S.order('throw', 4, 0);
    chk(oE.indexOf('armsL') < oE.indexOf('torso') && oE.indexOf('armsR') > oE.indexOf('torso') && oN.indexOf('hair') > oN.indexOf('head') && (oT.indexOf('armsR') > oT.indexOf('hat') || oT.indexOf('armsL') > oT.indexOf('hat')), T('testirunko: kerrosjärjestys suunnan ja asennon mukaan', 'mannequin: layer order by direction and pose'));
    chk(S.clampHead(4, 6) === 5 && S.clampHead(4, 3) === 3 && S.clampHead(4, 6, 2) === 6, T('testirunko: pään suunta erikseen ±1/±2', 'mannequin: head direction ±1/±2'));
    // ---- C) existing heroes
    if (typeof SPR !== 'undefined') {
      let heroBad = 0; for (const ch of Object.keys(SPR.chars)) for (const a in S.ANIMS) for (let d = 0; d < 8; d++) { const [k] = S.HERO_MAP[a](d, 0); if (!S.heroInfo(ch).frames[k]) heroBad++; }
      chk(heroBad === 0, `${T('nykyiset sankarit yhteensopivia (ruutu jokaiselle tilalle)', 'existing heroes compatible (a frame for every state)')} (${Object.keys(SPR.chars).length})`);
    }
    const html = `<b>${T('Itsetesti', 'Self-test')}: ${pass} ${T('ok', 'passed')}, ${fail} ${T('virhettä', 'failed')}</b>\n` + out.map(([c, t]) => `<span class="${c}">${t.replace(/</g, '&lt;')}</span>`).join('\n');
    return { pass, fail, lines: out, html };
  }

  window.SAESTUDIO = { open, close, selfTest, state: st, exportPng, qa: () => V() && V().qa(), refresh: () => { if (ov) { side(); draw(); } }, ANIM_FI };
})();
