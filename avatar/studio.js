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
  const HEROES = typeof SPR !== 'undefined' ? Object.keys(SPR.chars) : [];
  const st = {
    src: 'base', hero: HEROES.includes('ruska') ? 'ruska' : HEROES[0], skin: 'perus',
    anim: 'idle', dir: 4, frame: 0, headOff: 0, headMax: 1, play: true, zoom: 4,
    object: 'auto', grid: false, anchors: true, bounds: true, guides: true, checker: true,
    hidden: new Set(),
    look: { parts: { shadow: 'default', body: 'default', legs: 'pants', shoes: 'boots', torso: 'jacket', arms: 'default', gloves: 'mittens', head: 'default', hair: 'short', hat: 'beanie', accessory: 'scarf' },
            colors: { legs: 'navy', shoes: 'brown', torso: 'red', gloves: 'yellow', hat: 'teal' }, colors2: { accessory: 'snow', torso: 'snow' }, skin: 'light', hair: 'brown' },
    // the base figure (avatar/base): whole body drawn as one, clothing off by default
    baseLook: { parts: { shadow: 'default', body: 'base' }, colors: { legs: 'navy', shoes: 'brown', torso: 'red', gloves: 'yellow', hat: 'teal' }, colors2: { accessory: 'snow', torso: 'snow' }, skin: 'base', hair: 'brown' },
  };
  S.BASE.onready = () => { if (ov) draw(); };
  const OPTS = { legs: ['pants', ''], shoes: ['boots', ''], torso: ['jacket', 'stripes', ''], gloves: ['mittens', ''], hair: ['short', 'long', ''], hat: ['beanie', 'cap', ''], accessory: ['scarf', ''] };

  // ================= UI =================
  const css = `#saeOv{position:fixed;inset:0;z-index:9999;background:#0d1626;color:#e8f0fb;font:13px/1.35 Ubuntu,system-ui,sans-serif;display:flex;flex-direction:column}
#saeOv *{box-sizing:border-box}#saeOv button,#saeOv select,#saeOv input{font:inherit}
.sae-top{display:flex;align-items:center;gap:10px;padding:8px 12px;background:#16223a;border-bottom:2px solid #22355a}
.sae-top b{font:400 19px 'Ubuntu Condensed',Ubuntu,sans-serif;letter-spacing:.02em}.sae-top small{color:#8fa6c8}.sae-top .x{margin-left:auto;background:#c0372d;border:2px solid #7d1f1c;color:#fff;border-radius:8px;padding:4px 10px;cursor:pointer}
.sae-main{flex:1;display:flex;min-height:0}
.sae-side{width:300px;max-width:46vw;overflow:auto;padding:10px;background:#111c30;border-right:2px solid #22355a}
.sae-side h4{margin:10px 0 4px;font:400 14px 'Ubuntu Condensed',Ubuntu,sans-serif;color:#7fd8f0;letter-spacing:.04em;text-transform:uppercase}
.sae-side label{display:flex;align-items:center;gap:6px;margin:2px 0}.sae-side select{background:#0d1626;color:#e8f0fb;border:1px solid #2e4b7c;border-radius:6px;padding:3px}
.sae-row{display:flex;flex-wrap:wrap;gap:4px}.sae-row button{background:#1d2f52;border:2px solid #2e4b7c;color:#e8f0fb;border-radius:7px;padding:3px 7px;cursor:pointer;min-width:34px}
.sae-row button.on{background:#168aa3;border-color:#5aeeff}
.sae-sw{width:22px;height:22px;border-radius:5px;border:2px solid #0d1626;cursor:pointer}.sae-sw.on{outline:2px solid #5aeeff}
.sae-stage{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px;align-items:flex-start}
.sae-view{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}
.sae-cv{image-rendering:pixelated;border:2px solid #2e4b7c;border-radius:4px}
.sae-info{background:#111c30;border:2px solid #22355a;border-radius:8px;padding:8px 10px;min-width:260px;max-width:440px;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap}
.sae-strip{display:flex;gap:8px;flex-wrap:wrap}.sae-strip figure{margin:0;text-align:center;font-size:11px;color:#8fa6c8}.sae-strip figure.on canvas{outline:2px solid #5aeeff}
.sae-test{background:#111c30;border:2px solid #22355a;border-radius:8px;padding:8px 10px;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;max-width:900px}
.sae-test .ok{color:#7ff0a8}.sae-test .bad{color:#ff9b8a}.sae-test .warn{color:#ffd23f}
@media (max-width:700px){.sae-main{flex-direction:column}.sae-side{width:auto;max-width:none;max-height:42vh;border-right:0;border-bottom:2px solid #22355a}}`;

  function el(h) { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; }
  let ov = null, raf = 0, last = 0, acc = 0;

  function open() {
    if (ov) return;
    if (!document.getElementById('saeCss')) { const s = document.createElement('style'); s.id = 'saeCss'; s.textContent = css; document.head.appendChild(s); }
    ov = el(`<div id="saeOv"><div class="sae-top"><b>Avatar Studio</b><small>Snowstorm Avatar Engine ${S.version} · ${T('testiympäristö – ei käytössä pelissä', 'test bench – not used in the game')}</small><button class="x" data-a="close">${T('Sulje', 'Close')}</button></div>
      <div class="sae-main"><div class="sae-side" id="saeSide"></div><div class="sae-stage" id="saeStage"></div></div></div>`);
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick); ov.addEventListener('change', onChange); ov.addEventListener('input', onChange);
    side(); draw(); last = performance.now(); raf = requestAnimationFrame(loop);
  }
  function close() { cancelAnimationFrame(raf); if (ov) ov.remove(); ov = null; }

  function side() {
    const s = document.getElementById('saeSide'); if (!s) return;
    const A = { frames: FR() };
    const sel = (name, list, cur, lab) => `<label>${lab}<select data-k="${name}">${list.map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${v || T('– ei –', '– none –')}</option>`).join('')}</select></label>`;
    const sw = (k, pal, cur) => `<div class="sae-row">${Object.keys(pal).map(n => `<span class="sae-sw${n === cur ? ' on' : ''}" title="${n}" data-sw="${k}" data-v="${n}" style="background:${pal[n][1]}"></span>`).join('')}</div>`;
    s.innerHTML = `
      <h4>${T('Lähde', 'Source')}</h4>
      <div class="sae-row"><button data-src="base" class="${st.src === 'base' ? 'on' : ''}">${T('Perushahmo', 'Base figure')}</button><button data-src="mannequin" class="${st.src === 'mannequin' ? 'on' : ''}">${T('Testirunko (osat)', 'Test mannequin (parts)')}</button><button data-src="hero" class="${st.src === 'hero' ? 'on' : ''}">${T('Pelin sankari', 'Game hero')}</button></div>
      ${st.src === 'hero' ? sel('hero', HEROES, st.hero, T('Sankari', 'Hero')) : ''}
      <h4>${T('Animaatio', 'Animation')}</h4>
      ${sel('anim', Object.keys(S.ANIMS), st.anim, '')}
      <label>${T('Ruutu', 'Frame')} <input type="range" min="0" max="${A.frames - 1}" value="${st.frame}" data-k="frame" style="flex:1"> <b>${st.frame + 1}/${A.frames}</b></label>
      <div class="sae-row"><button data-a="play" class="${st.play ? 'on' : ''}">${st.play ? '❚❚ ' + T('Tauko', 'Pause') : '▶ ' + T('Toista', 'Play')}</button><button data-a="prev">‹</button><button data-a="next">›</button></div>
      <h4>${T('Suunta', 'Direction')}</h4>
      <div class="sae-row">${DIRS.map((d, i) => `<button data-dir="${i}" class="${st.dir === i ? 'on' : ''}">${d}</button>`).join('')}</div>
      <label>${T('Pään suunta', 'Head direction')} <select data-k="headOff">${[-2, -1, 0, 1, 2].map(v => `<option value="${v}"${v === st.headOff ? ' selected' : ''}>${v > 0 ? '+' : ''}${v}</option>`).join('')}</select>
        <select data-k="headMax"><option value="1"${st.headMax === 1 ? ' selected' : ''}>max ±1</option><option value="2"${st.headMax === 2 ? ' selected' : ''}>max ±2</option></select></label>
      <label><input type="checkbox" data-k="grid"${st.grid ? ' checked' : ''}> ${T('Kaikki 8 suuntaa rinnakkain', 'All 8 directions side by side')}</label>
      <h4>${T('Esine', 'Object')}</h4>
      ${sel('object', ['auto', '', 'snowball', 'hoopball', 'cocoa'], st.object, '')}
      ${st.src !== 'hero' ? `
      <h4>${T('Kerrokset näkyvissä', 'Visible layers')}</h4>
      <div class="sae-row">${S.LAYERS.concat(['object']).map(l => `<button data-layer="${l}" class="${st.hidden.has(l) ? '' : 'on'}">${l}</button>`).join('')}</div>
      <h4>${T('Varusteet', 'Equipment')}</h4>
      ${st.src === 'base' ? `<small style="color:#8fa6c8">${T('Testirungon vaatteet eivät ole piirretty perushahmon asentoihin – vain kerrostestiin.', 'The mannequin clothes are not drawn for the base figure poses – layer test only.')}</small>` : ''}
      ${Object.keys(OPTS).map(l => sel('part:' + l, OPTS[l], look().parts[l] || '', l)).join('')}
      <h4>${T('Iho', 'Skin tone')}</h4>${sw('skin', S.SKIN, look().skin)}
      <h4>${T('Hiukset', 'Hair colour')}</h4>${sw('hair', S.HAIR, look().hair)}
      <h4>${T('Vaatteiden värit', 'Clothing colours')}</h4>
      ${['torso', 'legs', 'shoes', 'gloves', 'hat'].map(l => `<div style="margin:3px 0"><small>${l}</small>${sw('c:' + l, S.CLOTH, look().colors[l])}</div>`).join('')}
      <div style="margin:3px 0"><small>accessory / ${T('raidat', 'stripes')}</small>${sw('c2:accessory', S.CLOTH, look().colors2.accessory)}</div>` : ''}
      <h4>${T('Näkymä', 'View')}</h4>
      <label>Zoom <select data-k="zoom">${[1, 2, 3, 4, 5, 6, 8].map(z => `<option value="${z}"${z === st.zoom ? ' selected' : ''}>${z}×</option>`).join('')}</select></label>
      <label><input type="checkbox" data-k="anchors"${st.anchors ? ' checked' : ''}> ${T('Kiinnityspisteet', 'Attachment points')}</label>
      <label><input type="checkbox" data-k="bounds"${st.bounds ? ' checked' : ''}> ${T('Kanvaasin rajat', 'Canvas bounds')} ${W}×${H}</label>
      <label><input type="checkbox" data-k="guides"${st.guides ? ' checked' : ''}> ${T('Apuviivat: jalat ja 81 px', 'Guides: feet and 81 px')}</label>
      <label><input type="checkbox" data-k="checker"${st.checker ? ' checked' : ''}> ${T('Läpinäkyvyysruudukko', 'Transparency checker')}</label>
      <h4>${T('Testit', 'Tests')}</h4>
      <div class="sae-row"><button data-a="selftest">${T('Aja itsetesti', 'Run self-test')}</button><button data-a="clearcache">${T('Tyhjennä välimuisti', 'Clear cache')}</button></div>`;
  }

  function FR() { return st.src === 'hero' ? S.ANIMS[st.anim].frames : S.framesOf(st.anim, look()); }
  function look() { return st.src === 'base' ? st.baseLook : st.look; }
  function headDir() { return (st.dir + st.headOff + 8) % 8; }
  function renderOne(dir, frame) {
    const o = { anim: st.anim, dir, frame, headDir: (dir + st.headOff + 8) % 8, headMax: st.headMax, hidden: st.hidden };
    if (st.object !== 'auto') o.object = st.object || null;
    return st.src === 'hero' ? S.renderHero(st.hero, st.skin, o) : S.render(look(), o);
  }
  function stageCanvas(src, z, showAnchors) {
    const c = document.createElement('canvas'); c.width = W * z; c.height = H * z; c.className = 'sae-cv';
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (st.checker) { for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { g.fillStyle = ((x + y) / 4) % 2 ? '#d7e2ef' : '#f4f8fc'; g.fillRect(x * z, y * z, 4 * z, 4 * z); } }
    else { g.fillStyle = '#e8f1fb'; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(src, 0, 0, W * z, H * z);
    if (st.guides) {
      g.fillStyle = 'rgba(255,80,80,.8)'; g.fillRect(0, S.FOOT.y * z, c.width, Math.max(1, z / 2));
      g.fillStyle = 'rgba(80,160,255,.8)'; g.fillRect(0, S.HEAD_TOP * z, c.width, Math.max(1, z / 2));
      g.fillStyle = 'rgba(80,80,80,.35)'; g.fillRect(S.FOOT.x * z, 0, Math.max(1, z / 3), c.height);
    }
    if (st.bounds) { g.strokeStyle = '#ff2fd0'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, c.width - 1, c.height - 1); }
    if (showAnchors && src._info && src._info.anchors) {
      const A = src._info.anchors, col = { foot: '#ff3b30', footL: '#ff9500', footR: '#ff9500', hip: '#34c759', chest: '#00c7be', neck: '#30b0c7', head: '#007aff', headTop: '#5856d6', shoulderL: '#af52de', shoulderR: '#af52de', handL: '#ff2d55', handR: '#ff2d55', mouth: '#a2845e' };
      for (const k in A) { if (k === 'hat') continue; const p = A[k]; g.fillStyle = col[k] || '#000'; g.fillRect(p.x * z, p.y * z, z, z); g.strokeStyle = '#000'; g.strokeRect(p.x * z - .5, p.y * z - .5, z + 1, z + 1); }
    }
    return c;
  }
  function draw() {
    const s = document.getElementById('saeStage'); if (!s) return;
    const cv = renderOne(st.dir, st.frame), m = S.measure(cv), info = cv._info || {};
    s.innerHTML = '';
    const view = el('<div class="sae-view"></div>');
    if (st.grid) { const strip = el('<div class="sae-strip"></div>'); for (let d = 0; d < 8; d++) { const f = el(`<figure class="${d === st.dir ? 'on' : ''}"></figure>`); f.appendChild(stageCanvas(renderOne(d, st.frame), Math.max(1, Math.min(st.zoom, 3)), st.anchors)); f.appendChild(el(`<figcaption>${DIRS[d]}</figcaption>`)); f.dataset.dir = d; strip.appendChild(f); } view.appendChild(strip); }
    else view.appendChild(stageCanvas(cv, st.zoom, st.anchors));
    const lines = [
      `${T('Kanvaasi', 'Canvas')}      ${m.w} × ${m.h} px`,
      `${T('Kuvio', 'Bounding box')}  ${m.bbox ? `x ${m.bbox[0]}–${m.bbox[2]}, y ${m.bbox[1]}–${m.bbox[3]}` : '–'}`,
      `${T('Korkeus', 'Height')}       ${m.height} px  (${T('tavoite', 'target')} ${S.STAND_H}${st.src !== 'hero' && !st.hidden.has('hat') && look().parts.hat ? T(', + hattu', ', + hat') : ''})`,
      `${T('Jalat', 'Feet')}         y ${m.bbox ? m.bbox[3] : '–'}  (${T('maa', 'ground')} y ${S.FOOT.y})`,
      `${T('Läpinäkyvyys', 'Transparency')}  ${m.corners ? T('kulmat tyhjät ✓', 'corners empty ✓') : T('KULMISSA KUVAA ✗', 'PIXELS IN CORNERS ✗')}, ${T('puoliläpinäkyviä', 'semi-transparent')} ${m.semi}${st.src === 'hero' ? T(' (sankarin skaalaus)', ' (hero scaling)') : ''}`,
      `${T('Reunat', 'Edges')}        ${m.touchesEdge ? T('KOSKEE REUNAAN ✗', 'TOUCHES THE EDGE ✗') : T('ei kosketa ✓', 'clear ✓')}`,
      `${T('Suunta', 'Direction')}       ${DIRS[info.dir ?? st.dir]}   ${T('pää', 'head')} ${DIRS[info.headDir ?? st.dir]}`,
      `${T('Ruutu', 'Frame')}         ${st.anim} ${st.frame + 1}/${FR()}`,
      `${T('Kerrosjärjestys', 'Layer order')}  ${(info.order || []).join(' › ')}`,
      `${T('Piirretty', 'Drawn')}       ${(info.drawn || []).join(', ')}`,
      info.note ? `${T('Huom', 'Note')}          ${info.note}` : '',
      info.cell != null ? `${T('Atlasruutu', 'Atlas cell')}    #${info.cell}${info.mirrored ? T(' (peilattu)', ' (mirrored)') : ''}${info.baked ? T(' · pallo piirretty kuvaan', ' · ball drawn in the art') : ''}` : '',
      info.pending ? T('Perushahmo latautuu…', 'Base figure loading…') : '',
      st.src === 'base' ? T('Pään suunta: perushahmon pää on piirretty vartaloon kiinni (ei erikseen käännettävä).', 'Head direction: the base figure\'s head is drawn with the body (not turnable on its own).') : '',
      info.key ? `${T('Sankarikuva', 'Hero frame')}    ${info.key}${info.flip ? T(' (peilattu)', ' (mirrored)') : ''}` : '',
      `${T('Välimuisti', 'Cache')}    ${S.cache.size} ${T('kpl', 'frames')} · ${T('osumat', 'hits')} ${S.cache.stats.hits} / ${T('ohi', 'misses')} ${S.cache.stats.misses}`,
      st.src === 'mannequin' ? T('\nTestirunko on koodilla piirretty testikuva vain studiota varten.\nOikeat osakuvat puuttuvat vielä (ks. raportti).', '\nThe test mannequin is drawn by code for the studio only.\nThe real part art is still missing (see the report).') : '',
    ].filter(Boolean);
    view.appendChild(el(`<div class="sae-info"></div>`)).textContent = lines.join('\n');
    s.appendChild(view);
    // all frames of this animation
    const strip = el('<div class="sae-strip"></div>');
    for (let f = 0; f < FR(); f++) { const fg = el(`<figure class="${f === st.frame ? 'on' : ''}"></figure>`); fg.appendChild(stageCanvas(renderOne(st.dir, f), 2, false)); fg.appendChild(el(`<figcaption>${f + 1}</figcaption>`)); fg.dataset.frame = f; strip.appendChild(fg); }
    s.appendChild(el(`<small style="color:#8fa6c8">${T('Kaikki ruudut', 'All frames')} – ${st.anim} ${DIRS[st.dir]}</small>`)); s.appendChild(strip);
    if (st.testOut) { const t = el('<div class="sae-test"></div>'); t.innerHTML = st.testOut; s.appendChild(t); }
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!st.play) return;
    const A = st.src === 'hero' ? S.ANIMS[st.anim] : S.animOf(st.anim, look()); acc += (now - last) / 1000; last = now;
    if (acc >= 1 / A.fps) { acc = 0; st.frame = (st.frame + 1) % A.frames; const r = ov && ov.querySelector('[data-k="frame"]'); if (r) { r.value = st.frame; r.nextElementSibling && (r.nextElementSibling.textContent = `${st.frame + 1}/${A.frames}`); } draw(); }
  }
  // re-draw when the hero sheet arrives
  setInterval(() => { if (ov && st.src === 'hero' && !st.play) draw(); }, 700);

  function onClick(e) {
    const b = e.target.closest('[data-a],[data-src],[data-dir],[data-layer],[data-sw],figure[data-frame],figure[data-dir]'); if (!b) return;
    if (b.dataset.a === 'close') return close();
    if (b.dataset.a === 'play') st.play = !st.play;
    if (b.dataset.a === 'prev') { st.play = false; st.frame = (st.frame - 1 + FR()) % FR(); }
    if (b.dataset.a === 'next') { st.play = false; st.frame = (st.frame + 1) % FR(); }
    if (b.dataset.a === 'selftest') { st.testOut = selfTest().html; }
    if (b.dataset.a === 'clearcache') S.cache.clear();
    if (b.dataset.src) { st.src = b.dataset.src; st.hidden.clear(); }
    if (b.dataset.dir != null && b.tagName !== 'FIGURE') st.dir = +b.dataset.dir;
    if (b.tagName === 'FIGURE' && b.dataset.dir != null) st.dir = +b.dataset.dir;
    if (b.tagName === 'FIGURE' && b.dataset.frame != null) { st.play = false; st.frame = +b.dataset.frame; }
    if (b.dataset.layer) { const l = b.dataset.layer; st.hidden.has(l) ? st.hidden.delete(l) : st.hidden.add(l); }
    if (b.dataset.sw) { const k = b.dataset.sw, v = b.dataset.v; const L = look(); if (k === 'skin') L.skin = v; else if (k === 'hair') L.hair = v; else if (k.startsWith('c2:')) L.colors2[k.slice(3)] = v, L.colors2.torso = v; else L.colors[k.slice(2)] = v; }
    side(); draw();
  }
  function onChange(e) {
    const k = e.target.dataset.k; if (!k) return;
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (k.startsWith('part:')) { const l = k.slice(5); if (v) look().parts[l] = v; else delete look().parts[l]; }
    else if (k === 'frame') { st.play = false; st.frame = +v; }
    else if (k === 'anim') { st.anim = v; st.frame = 0; }
    else if (k === 'zoom' || k === 'headOff' || k === 'headMax') st[k] = +v;
    else st[k] = v;
    if (e.type === 'change' || k === 'frame') { side(); draw(); }
  }

  // ================= self-test =================
  function selfTest() {
    const out = [], ok = (c, msg) => { out.push([c ? 'ok' : 'bad', (c ? '✓ ' : '✗ ') + msg]); return c; }, warn = msg => out.push(['warn', '! ' + msg]);
    let pass = 0, fail = 0; const chk = (c, m) => { ok(c, m) ? pass++ : fail++; };
    const lookNoHat = JSON.parse(JSON.stringify(st.look)); delete lookNoHat.parts.hat;
    // 1) every animation × direction × frame renders a 64×110 transparent frame
    let n = 0, bad = 0, edge = 0, semi = 0, corners = 0;
    for (const a in S.ANIMS) for (let d = 0; d < 8; d++) for (let f = 0; f < S.ANIMS[a].frames; f++) {
      const cv = S.render(st.look, { anim: a, dir: d, frame: f, noCache: true }), m = S.measure(cv); n++;
      if (m.w !== W || m.h !== H) bad++; if (m.touchesEdge) edge++; if (m.semi) semi++; if (!m.corners) corners++;
    }
    chk(bad === 0, `${n} ${T('testirungon ruutua (13 animaatiota × 8 suuntaa × ruudut) – kaikki', 'mannequin frames (13 animations × 8 directions × frames) – all')} ${W} × ${H} px`);
    chk(corners === 0, T('läpinäkyvä tausta: kulmat tyhjiä kaikissa ruuduissa', 'transparent background: corners empty in every frame'));
    chk(semi === 0, T('ei puoliläpinäkyviä pikseleitä osissa (pikselitarkka)', 'no semi-transparent pixels in parts (pixel-perfect)'));
    chk(edge === 0, T('mikään ruutu ei koske kanvaasin reunaan', 'no frame touches the canvas edge'));
    // 2) standing height 81 px and feet on the ground line, every direction
    const hs = []; for (let d = 0; d < 8; d++) { const m = S.measure(S.render(lookNoHat, { anim: 'idle', dir: d, frame: 0, object: null, hidden: new Set(['shadow']), noCache: true })); hs.push([m.height, m.bbox && m.bbox[3]]); }
    chk(hs.every(h => h[0] === 81), `${T('seisova korkeus 81 px kaikissa suunnissa', 'standing height 81 px in every direction')} (${hs.map(h => h[0]).join(', ')})`);
    chk(hs.every(h => h[1] === S.FOOT.y - 1), `${T('jalat maaviivalla y', 'feet on the ground line y')} ${S.FOOT.y - 1} (${hs.map(h => h[1]).join(', ')})`);
    // 3) anchors are integers and shared: every part of a frame gets the same anchor object
    let intOk = true; for (const a in S.ANIMS) for (let d = 0; d < 8; d++) for (let f = 0; f < S.ANIMS[a].frames; f++) { const A = S.anchors(a, d, f); for (const k in A) if (!Number.isInteger(A[k].x) || !Number.isInteger(A[k].y)) intOk = false; }
    chk(intOk, T('kaikki kiinnityspisteet kokonaisia pikseleitä', 'all anchors are whole pixels'));
    // 4) ordering: the near arm is in front of the torso when facing the viewer, the far one behind
    const oS = S.order('idle', 4, 0), oE = S.order('idle', 2, 0), oN = S.order('idle', 0, 0);
    chk(oE.indexOf('armsL') < oE.indexOf('torso') && oE.indexOf('armsR') > oE.indexOf('torso'), T('itään: kaukainen käsi vartalon takana, lähempi edessä', 'east: far arm behind the torso, near arm in front'));
    chk(oN.indexOf('hair') > oN.indexOf('head') && oN.indexOf('accessory') < oN.indexOf('head'), T('pohjoiseen (selkä): hiukset pään päällä, huivi pään takana', 'north (back): hair over the head, scarf behind the head'));
    const oT = S.order('throw', 4, 0); chk(oT.indexOf('armsR') > oT.indexOf('hat') || oT.indexOf('armsL') > oT.indexOf('hat'), T('heitto: nostettu käsi piirretään pään päälle', 'throw: the raised arm is drawn over the head'));
    const objN = S.order('hold', 0, 0), objS = S.order('hold', 4, 0); chk(objN.indexOf('object') < objN.indexOf('torso') && objS.indexOf('object') > objS.indexOf('torso'), T('esine: selän takana pohjoiseen, edessä etelään', 'object: behind the back facing north, in front facing south'));
    // 5) head direction: independent, limited to ±1 by default
    chk(S.clampHead(4, 6) === 5 && S.clampHead(4, 3) === 3 && S.clampHead(0, 7) === 7 && S.clampHead(4, 6, 2) === 6, T('pään suunta erikseen, rajoitus ±1 (tai ±2)', 'head direction independent, limited to ±1 (or ±2)'));
    const hA = S.render(st.look, { anim: 'idle', dir: 4, frame: 0, headDir: 5, noCache: true })._info; chk(hA.headDir === 5 && hA.dir === 4, T('pää kääntyy ilman vartaloa', 'the head turns without the body'));
    // 6) palettes swap exactly
    const c1 = S.render(Object.assign({}, st.look, { skin: 'deep', colors: Object.assign({}, st.look.colors, { torso: 'green' }) }), { anim: 'idle', dir: 4, frame: 0, noCache: true });
    const dta = c1.getContext('2d').getImageData(0, 0, W, H).data; let keyLeft = 0, green = 0, deep = 0;
    const hx = h => h.toLowerCase(), rgb = i => '#' + [dta[i], dta[i + 1], dta[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
    const keys = new Set([...S.KEY.skin, ...S.KEY.cloth, ...S.KEY.hair, ...S.KEY.cloth2].map(hx));
    for (let i = 0; i < dta.length; i += 4) { if (!dta[i + 3]) continue; const c = rgb(i); if (keys.has(c)) keyLeft++; if (S.CLOTH.green.includes(c)) green++; if (S.SKIN.deep.includes(c)) deep++; }
    chk(keyLeft === 0 && green > 0 && deep > 0, `${T('paletit vaihtuvat täsmälleen (avainvärejä jäljellä', 'palettes swap exactly (key colours left')} ${keyLeft}, ${T('vihreä takki', 'green jacket')} ${green} px, ${T('tumma iho', 'deep skin')} ${deep} px)`);
    // 7) cache
    S.cache.clear(); S.render(st.look, { anim: 'walk', dir: 2, frame: 1 }); S.render(st.look, { anim: 'walk', dir: 2, frame: 1 });
    chk(S.cache.stats.hits === 1 && S.cache.stats.misses === 1, T('välimuisti: toinen piirto tulee välimuistista', 'cache: the second render comes from the cache'));
    // 8) objects
    const sb = S.render(st.look, { anim: 'hold', dir: 4, frame: 0, object: 'snowball', noCache: true })._info, hb = S.render(st.look, { anim: 'shoot', dir: 4, frame: 0, noCache: true })._info;
    chk(sb.drawn.includes('object') && hb.drawn.includes('object'), T('lumipallo ja hoop-pallo piirtyvät omina esineinään', 'snowball and hoop ball draw as their own objects'));
    // 9) existing heroes
    if (typeof SPR !== 'undefined') {
      let heroBad = 0, notes = new Set(), hh = [];
      for (const ch of Object.keys(SPR.chars)) for (const a in S.ANIMS) for (let d = 0; d < 8; d++) { const info = S.heroInfo(ch); const [k] = S.HERO_MAP[a](d, 0); if (!info.frames[k]) heroBad++; }
      chk(heroBad === 0, `${T('sankarit: jokaiselle animaatiolle ja suunnalle löytyy ruutu', 'heroes: every animation and direction has a frame')} (${Object.keys(SPR.chars).length} ${T('sankaria', 'heroes')})`);
      for (const ch of Object.keys(SPR.chars)) { const cv = S.renderHero(ch, 'perus', { anim: 'idle', dir: 4, frame: 0, object: null, noCache: true }); if (cv._info.pending) { notes.add(T('osa sankarikuvista latautuu vielä – aja testi uudelleen', 'some hero sheets are still loading – run again')); continue; } const m = S.measure(cv); hh.push(ch + ' ' + m.height); }
      const hv = hh.map(s => +s.split(' ')[1]); if (hv.length) chk(hv.every(h => Math.abs(h - 81) <= 4), `${T('sankarit skaalautuvat samaan 81 px korkeuteen ±4', 'heroes scale to the same 81 px height ±4')} (${hh.join(', ')})`);
      notes.forEach(warn);
    }
    // 10) the base figure (avatar/base)
    if (!S.BASE.ready) warn(T('perushahmo latautuu vielä – aja testi uudelleen', 'the base figure is still loading – run again'));
    else {
      const BL = st.baseLook; let miss = 0, bn = 0, bsemi = 0, bedge = 0, bcor = 0, bsize = 0, bakedBad = 0;
      for (const a in S.ANIMS) for (let d = 0; d < 8; d++) for (let f = 0; f < S.framesOf(a, BL); f++) {
        if (!S.baseCell(a, d, f)) { miss++; continue; }
        const cv = S.render({ parts: { body: 'base' }, skin: 'base' }, { anim: a, dir: d, frame: f, hidden: new Set(['shadow']), noCache: true }), m = S.measure(cv); bn++;
        if (m.semi) bsemi++; if (m.touchesEdge) bedge++; if (!m.corners) bcor++; if (m.w !== W || m.h !== H) bsize++;
        if (cv._info.baked && cv._info.drawn.includes('object')) bakedBad++;
      }
      chk(miss === 0, `${T('perushahmo: ruutu jokaiselle animaatiolle, suunnalle ja ruudulle', 'base figure: a frame for every animation, direction and frame')} (${bn} ${T('ruutua', 'frames')}, ${S.BASE.json.cols ? Math.max(...Object.values(S.BASE.json.frames)) + 1 : 0} ${T('piirrettyä atlasruutua', 'drawn atlas cells')})`);
      chk(bsize === 0 && bcor === 0 && bsemi === 0 && bedge === 0, `${T('perushahmo: kaikki', 'base figure: all')} ${W}×${H}, ${T('kulmat tyhjät, ei puoliläpinäkyviä, ei reunakosketusta', 'corners empty, no semi-transparent pixels, clear of the edges')} (${bsize}/${bcor}/${bsemi}/${bedge})`);
      const bh = []; for (let d = 0; d < 8; d++) { const m = S.measure(S.render({ parts: { body: 'base' }, skin: 'base' }, { anim: 'idle', dir: d, frame: 0, hidden: new Set(['shadow']), noCache: true })); bh.push([m.height, m.bbox && m.bbox[3]]); }
      chk(bh.every(h => Math.abs(h[0] - 81) <= 1), `${T('perushahmo: seisova korkeus 81 px (±1) kaikissa suunnissa', 'base figure: standing height 81 px (±1) in every direction')} (${bh.map(h => h[0]).join(', ')})`);
      chk(bh.every(h => h[1] === S.FOOT.y - 1), `${T('perushahmo: jalat maaviivalla y', 'base figure: feet on the ground line y')} ${S.FOOT.y - 1} (${bh.map(h => h[1]).join(', ')})`);
      const cd = S.render({ parts: { body: 'base' }, skin: 'deep' }, { anim: 'idle', dir: 4, frame: 0, noCache: true }).getContext('2d').getImageData(0, 0, W, H).data; let kl = 0, dp = 0;
      const ks = new Set(S.KEY.skin.map(hx)); for (let i = 0; i < cd.length; i += 4) { if (!cd[i + 3]) continue; const c = '#' + [cd[i], cd[i + 1], cd[i + 2]].map(v => v.toString(16).padStart(2, '0')).join(''); if (ks.has(c)) kl++; if (S.SKIN.deep.includes(c)) dp++; }
      chk(kl === 0 && dp > 100, `${T('perushahmo: ihonvärin vaihto täsmällinen', 'base figure: skin tone swap exact')} (${T('tumma iho', 'deep skin')} ${dp} px)`);
      chk(bakedBad === 0, T('perushahmo: kuvaan piirretyn pallon päälle ei piirretä toista palloa', 'base figure: no second ball on frames with a drawn ball'));
    }
    warn(T('Vaatekerrosten osakuvat (avatar/parts/…) puuttuvat: vaatteiden testit ajettiin koodilla piirretyllä testirungolla.', 'Clothing part art (avatar/parts/…) is missing: the clothing tests ran on the code-drawn test mannequin.'));
    const html = `<b>${T('Itsetesti', 'Self-test')}: ${pass} ${T('ok', 'passed')}, ${fail} ${T('virhettä', 'failed')}</b>\n` + out.map(([c, t]) => `<span class="${c}">${t.replace(/</g, '&lt;')}</span>`).join('\n');
    return { pass, fail, lines: out, html };
  }

  window.SAESTUDIO = { open, close, selfTest, state: st };
})();
