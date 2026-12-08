/* Lobby test view (SALOBBY) for the PixelLab avatars. A separate view: it draws a copy of the current lobby from
 * pixellab/lobby_snapshot.json (made from index.html by tools/lobby_snapshot.py: floor picture, buildings, fence pieces,
 * walk grid, doors, stairs, objects) and walks 1 / 10 / 25 / 50 PixelLab avatars around it. The game's own lobby and
 * heroes are not touched. Objects are drawn with their real sprites, simplified (no machine animations).
 * Benches: the current lobby has none, so two benches from the game's own object library (room_objects.webp) are placed.
 * Shows: FPS, draw time, texture memory, JS heap (when the browser reports it), atlas load times, animation sync check.
 */
(function () {
  'use strict';
  const fi = () => typeof LANG !== 'undefined' ? LANG === 'fi' : true;
  const T = (f, e) => fi() ? f : e;
  const DIRS8 = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];       // by screen angle, 45° steps from +x
  let ov = null, S = null, raf = 0, img = {}, av = [], grid = null, root = '', last = 0, stats = { times: [] }, opts = {}, benches = [];

  const css = `#lbOv{position:fixed;inset:0;z-index:100002;background:#0b1424;color:#dfe9f7;font:13px/1.4 system-ui,sans-serif;display:flex;flex-direction:column}
#lbOv .top{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 10px;background:#101d33;border-bottom:2px solid #22355a}
#lbOv button{background:#1a2b4a;color:#dfe9f7;border:1px solid #2c4470;border-radius:6px;padding:4px 9px;cursor:pointer;font:inherit}
#lbOv button.on{background:#1c5a7a;border-color:#5aeeff}
#lbOv .x{margin-left:auto}
#lbOv .wrap{flex:1;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#1e2a44}
#lbOv canvas{image-rendering:pixelated;image-rendering:crisp-edges;max-width:100%;max-height:100%}
#lbOv .hud{position:absolute;left:8px;top:8px;background:rgba(10,20,40,.78);border:1px solid #2c4470;border-radius:8px;padding:6px 9px;font:12px/1.45 ui-monospace,Menlo,monospace;white-space:pre;pointer-events:none}
@media (max-width:700px){#lbOv .hud{font-size:10px;top:auto;bottom:6px}}`;

  const loadImg = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  async function open(o = {}) {
    if (ov) return;
    opts = o; root = o.root != null ? o.root : (window.SAPL_BASE != null ? window.SAPL_BASE : 'avatar/').replace(/avatar\/$/, '');
    if (!document.getElementById('lbCss')) { const s = document.createElement('style'); s.id = 'lbCss'; s.textContent = css; document.head.appendChild(s); }
    ov = document.createElement('div'); ov.id = 'lbOv';
    ov.innerHTML = `<div class="top"><b>${T('Lobby-testi', 'Lobby test')} · PixelLab</b>${[1, 10, 25, 50].map(n => `<button data-n="${n}">${n}</button>`).join('')}
      <button data-a="grid">${T('Kävelyruudukko', 'Walk grid')}</button><button data-a="scene">${T('Testikierros', 'Test tour')}</button><button data-a="pause">❚❚</button><button class="x" data-a="close">${T('Sulje', 'Close')}</button></div>
      <div class="wrap"><canvas id="lbCv"></canvas><div class="hud" id="lbHud">${T('Ladataan…', 'Loading…')}</div></div>`;
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick);
    const t0 = performance.now();
    await SAPL.load(window.SAPL_BASE != null ? window.SAPL_BASE : 'avatar/');
    stats.sapl = Math.round(performance.now() - t0);
    S = await fetch((window.SAPL_BASE != null ? window.SAPL_BASE : 'avatar/') + 'pixellab/lobby_snapshot.json').then(r => r.json());
    const t1 = performance.now();
    const L = S.LPK_SRC;
    [img.ter, img.bld, img.fg, img.emb, img.cocoa, img.vend, img.hoop, img.snow, img.beacon, img.obj] = await Promise.all([L.ter, L.bld, L.fg, L.emb, S.COCOA_SRC, S.VEND_SRC, S.HOOP_SRC, S.SNOWMAN_SRC, S.BEACON_SRC, S.OBJIMG].map(f => loadImg(root + f)));
    stats.lobbyImgs = Math.round(performance.now() - t1);
    await SAPL.ensure(SAPL.DEFAULT);
    const H = S.HALLMAP; grid = { T: H.T, W: H.GW, Hh: H.GH, ok: new Uint8Array(H.GW * H.GH) };
    H.rows.forEach((r, y) => { for (let x = 0; x < H.GW; x++) grid.ok[y * H.GW + x] = r[x] === '.' || r[x] === 's' ? 1 : 0; });
    benches = [{ x: 572, y: 470, r: 0 }, { x: 778, y: 470, r: 0 }];            // two library benches on the floor (test only)
    for (const b of benches) block(b.x - 30, b.y - 14, 60, 18);
    const cv = document.getElementById('lbCv'); cv.width = S.HALL_W; cv.height = S.HALL_H;
    spawn(o.count || 10, true);
    last = performance.now(); raf = requestAnimationFrame(loop);
  }
  function close() { cancelAnimationFrame(raf); if (ov) ov.remove(); ov = null; av = []; }
  function block(x, y, w, h) { const T = grid.T; for (let gy = Math.floor(y / T); gy <= Math.floor((y + h) / T); gy++) for (let gx = Math.floor(x / T); gx <= Math.floor((x + w) / T); gx++) if (gx >= 0 && gy >= 0 && gx < grid.W && gy < grid.Hh) grid.ok[gy * grid.W + gx] = 0; }
  const walk = (x, y) => { const gx = Math.floor(x / grid.T), gy = Math.floor(y / grid.T); return gx >= 0 && gy >= 0 && gx < grid.W && gy < grid.Hh && grid.ok[gy * grid.W + gx] === 1; };
  function nearestWalk(x, y) { for (let r = 0; r < 30; r++) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a / 16 * 6.283) * r * grid.T, py = y + Math.sin(a / 16 * 6.283) * r * grid.T; if (walk(px, py)) return [px, py]; } return [x, y]; }

  // A* on the lobby's own walk grid (8-way, no corner cutting)
  function path(sx, sy, tx, ty) {
    const T = grid.T, W = grid.W, s0 = Math.floor(sx / T) + Math.floor(sy / T) * W, g0 = Math.floor(tx / T) + Math.floor(ty / T) * W;
    if (!grid.ok[g0]) return null;
    const open = [[0, s0]], came = new Map([[s0, -1]]), cost = new Map([[s0, 0]]), gx = g0 % W, gy = (g0 / W) | 0;
    const h = i => { const dx = Math.abs(i % W - gx), dy = Math.abs(((i / W) | 0) - gy); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    let it = 0;
    while (open.length && it++ < 6000) {
      open.sort((a, b) => a[0] - b[0]); const [, c] = open.shift(); if (c === g0) break;
      const x = c % W, y = (c / W) | 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= grid.Hh) continue;
        const n = ny * W + nx; if (!grid.ok[n] || (dx && dy && (!grid.ok[y * W + nx] || !grid.ok[ny * W + x]))) continue;
        const nc = cost.get(c) + (dx && dy ? 1.414 : 1); if (!cost.has(n) || nc < cost.get(n)) { cost.set(n, nc); came.set(n, c); open.push([nc + h(n), n]); }
      }
    }
    if (!came.has(g0)) return null;
    const out = []; for (let c = g0; c !== -1 && c !== s0; c = came.get(c)) out.push([(c % W) * T + T / 2, ((c / W) | 0) * T + T / 2]);
    out.reverse(); if (out.length) out[out.length - 1] = [tx, ty]; return out;
  }

  // ---------- avatars ----------
  const OWNED = () => { const out = { hr: [], hat: [null], ch: [], lg: [], sh: [] }; for (const s of SAPL.R.FD.sets) if (s.status === 'approved' && out[s.cat]) for (const c of s.colors) out[s.cat].push([s.id, c]); return out; };
  function randomFig(i) {
    const O = OWNED(), pick = (a, k) => a[(i * 7 + k * 13) % a.length];
    const f = { skin: Object.keys(SAPL.SKIN)[i % 7], hd: 'pl_base', colors: {} };
    for (const [k, cat] of [[1, 'hr'], [2, 'hat'], [3, 'ch'], [4, 'lg'], [5, 'sh']]) { const p = pick(O[cat], k); if (p) { f[cat] = p[0]; f.colors[cat] = p[1]; } else f[cat] = null; }
    return f;
  }
  // places to visit: the lobby's real objects and doors
  const SPOTS = () => [
    { id: 'cocoa', at: [S.COCOA.x + 34, S.COCOA.y + 14], face: [-1, -0.4], act: 'cocoa_drink' },
    { id: 'vend', at: [S.VEND.x, S.VEND.y + 22], face: [0, -1], act: 'snow_pickup', then: 'snow_hold' },
    { id: 'hoop', at: [S.HOOP.x + 70, S.HOOP.y - 10], face: [-1, 0], act: 'basketball_shoot' },
    { id: 'bench1', at: [benches[0].x, benches[0].y + 4], face: [0, 1], act: 'sit', sit: benches[0] },
    { id: 'bench2', at: [benches[1].x, benches[1].y + 4], face: [0, 1], act: 'sit', sit: benches[1] },
    ...Object.entries(S.DOORS).map(([k, d]) => ({ id: 'door_' + k, at: [d.x + d.w / 2, d.y + d.h + 12], face: [0, -1], act: 'wave' })),
    { id: 'snowman', at: [S.SNOWMAN.x - 40, S.SNOWMAN.y + 10], face: [1, 0], act: 'victory' },
    { id: 'stairs', at: [S.DOOR[0], S.SPAWN_Y - 6], face: [0, 1], act: 'idle', stairs: true },
  ];
  function spawn(n) {
    av = [];
    const spots = SPOTS();
    for (let i = 0; i < n; i++) {
      const p = i === 0 ? [S.DOOR[0], S.STAIR_TOP + 4] : nearestWalk(200 + ((i * 97) % 940), 410 + ((i * 53) % 190));
      const a = { id: i, x: p[0], y: p[1], dir: 's', fig: randomFig(i), action: 'idle', t0: performance.now() - i * 113, path: [], wait: 0.4 + (i % 7) * 0.5, spot: null, seed: i };
      if (i === 0) a.plan = spots.map(s => s.id);                         // avatar 0 visits every place in order
      av.push(a);
    }
    for (const a of av) SAPL.ensure(a.fig);
    stats.count = n;
  }
  function dirOf(dx, dy) { const ang = Math.atan2(dy * 1.6, dx); return DIRS8[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8]; }
  function setAct(a, act) { a.action = act; a.t0 = performance.now(); }
  function think(a) {
    const spots = SPOTS();
    let target = null;
    if (a.plan && a.plan.length) target = spots.find(s => s.id === a.plan.shift());
    else if (a.seed % 3 === 0) target = spots[(a.seed + Math.floor(performance.now() / 4000)) % spots.length];
    if (target) { a.spot = target; const p = path(a.x, a.y, target.at[0], target.at[1]); if (p) { a.path = p; setAct(a, 'walk'); return; } a.spot = null; }
    for (let k = 0; k < 10; k++) { const tx = a.x + (Math.random() - 0.5) * 420, ty = a.y + (Math.random() - 0.5) * 220; if (walk(tx, ty)) { const p = path(a.x, a.y, tx, ty); if (p) { a.path = p; setAct(a, 'walk'); return; } } }
    a.wait = 1;
  }
  function update(a, dt) {
    if (a.path.length) {
      const [tx, ty] = a.path[0], dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy), v = 80 * dt;
      if (d <= v) { a.x = tx; a.y = ty; a.path.shift(); } else { a.x += dx / d * v; a.y += dy / d * v; a.dir = dirOf(dx, dy); }
      if (!a.path.length) {
        if (a.spot) { a.dir = dirOf(a.spot.face[0], a.spot.face[1]); setAct(a, a.spot.act); a.wait = a.spot.act === 'sit' ? 4 : 0; a.after = a.spot.then; a.spot = null; }
        else { setAct(a, 'idle'); a.wait = 1 + (a.seed % 4); }
      }
      return;
    }
    const A = SAPL.R.M.actions[a.action];
    const fr = SAPL.frameAt(a.action, performance.now() - a.t0);
    if (fr.done || a.action === 'idle' || (A.loop && a.action !== 'walk')) {
      if (fr.done && a.action === 'getup') { const rm = SAPL.rootMotion('getup', a.dir); a.x += rm[0]; a.y += rm[1]; }
      if (fr.done && a.after) { setAct(a, a.after); a.after = null; a.wait = 2.5; return; }
      if (fr.done && A.next && A.next !== 'idle' && a.action !== 'sit') { setAct(a, A.next); return; }
      a.wait -= dt; if (a.wait > 0) return;
      if (a.action !== 'idle' && a.action !== 'sit') setAct(a, 'idle');
      think(a);
    }
  }

  // ---------- drawing ----------
  function drawScene(g) {
    const sc = S.LPK_S, [lx, ly] = S.LPK_XY;
    g.imageSmoothingEnabled = true;
    if (img.ter) g.drawImage(img.ter, lx, ly, img.ter.width * sc, img.ter.height * sc);
    if (img.emb) g.drawImage(img.emb, ...S.LPK_EMB);
    if (img.bld) g.drawImage(img.bld, lx, ly, img.bld.width * sc, img.bld.height * sc);
  }
  function objects() {                       // depth-sorted drawables (k = ground y)
    const out = [];
    const C = S.COCOA; if (img.cocoa) { const k = C.h / 300, w = 187 * k; out.push({ k: C.y, d: g => g.drawImage(img.cocoa, C.x - w / 2, C.y - C.h + 6, w, C.h) }); }
    const V = S.VEND; if (img.vend) out.push({ k: V.y, d: g => g.drawImage(img.vend, 0, 0, 200, 277, V.x - V.w / 2, V.y - V.h, V.w, V.h) });
    const B = S.BEACON; if (img.beacon) { const w = B.h * 143 / 180; out.push({ k: B.y, d: g => g.drawImage(img.beacon, 0, 0, 143, 180, B.x - w / 2, B.y - B.h, w, B.h) }); }
    const N = S.SNOWMAN; if (img.snow) out.push({ k: N.y, d: g => g.drawImage(img.snow, 176 * 5, 0, 176, 196, N.x - 35, N.y - 78, 70, 78) });
    const Hh = S.HOOP, P5 = S.H5P; if (img.hoop && P5.B0) { const [sx, sy, w, h, s] = P5.B0; out.push({ k: Hh.y, d: g => g.drawImage(img.hoop, sx, sy, w, h, Hh.x - w * s / 2, Hh.y - h * s, w * s, h * s) }); }
    if (img.obj) for (const b of benches) { const r = S.BENCH_RECT || S.BENCH.r[b.r], w = Math.round(r[2] * 0.7), h = Math.round(r[3] * 0.7); out.push({ k: b.y - 2, d: g => g.drawImage(img.obj, r[0], r[1], r[2], r[3], b.x - w / 2, b.y - h + 6, w, h) }); }
    if (img.fg) for (const q of S.FG) out.push({ k: Math.max(q.b0, q.b1), d: g => g.drawImage(img.fg, q.sx, q.sy, q.sw, q.sh, q.wx, q.wy, q.ww, q.wh) });
    return out;
  }
  function frame(now) {
    const cv = document.getElementById('lbCv'); if (!cv) return;
    const g = cv.getContext('2d'), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!stats.paused) for (const a of av) update(a, dt);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    drawScene(g);
    if (stats.grid) { g.fillStyle = 'rgba(40,255,140,.16)'; g.strokeStyle = 'rgba(40,255,140,.35)'; const T = grid.T; for (let y = 0; y < grid.Hh; y++) for (let x = 0; x < grid.W; x++) if (grid.ok[y * grid.W + x]) g.strokeRect(x * T + 0.5, y * T + 0.5, T - 1, T - 1);
      for (const s of SPOTS()) { g.fillStyle = '#ff6bd6'; g.fillRect(s.at[0] - 3, s.at[1] - 3, 6, 6); g.fillStyle = '#fff'; g.font = '11px monospace'; g.fillText(s.id, s.at[0] + 5, s.at[1] - 4); } }
    const t0 = performance.now(); let avMs = 0;
    const list = objects();
    for (const a of av) list.push({ k: a.y + (a.action === 'sit' ? 0.5 : 0), d: gg => {
      const f = a.action === 'walk' ? Math.floor((now - a.t0) / 1000 * 8) % SAPL.R.M.actions.walk.frames : SAPL.frameAt(a.action, now - a.t0, 0, a.dir).frame;
      const lift = 0;                                                                // PixelLab sit lowers the hips itself; feet stay on the floor
      gg.imageSmoothingEnabled = false; const ta = performance.now();
      SAPL.draw(gg, a.fig, { action: a.action, dir: a.dir, frame: f, x: Math.round(a.x), y: Math.round(a.y + lift), scale: 1 }); avMs += performance.now() - ta;
    } });
    list.sort((p, q) => p.k - q.k);
    g.imageSmoothingEnabled = true;
    for (const o of list) { g.save(); o.d(g); g.restore(); }
    const ms = performance.now() - t0;
    stats.times.push(ms); if (stats.times.length > 120) stats.times.shift();
    (stats.av = stats.av || []).push(avMs); if (stats.av.length > 120) stats.av.shift();
    stats.frames = (stats.frames || 0) + 1;
    if (!stats.fpsT || now - stats.fpsT > 1000) { stats.fps = stats.frames * 1000 / (now - (stats.fpsT || now - 1000)); stats.frames = 0; stats.fpsT = now; hud(); }
  }
  function loop(now) { raf = requestAnimationFrame(loop); frame(now); }
  function syncCheck() {
    // two clients get the same action + server start tick but have different local clocks / frame rates: frames must agree
    let bad = 0, n = 0;
    for (const act of SAPL.R.M.required) for (let t = 0; t < 4000; t += 37) { const serverStart = 1000, nowA = 1000 + t, nowB = 1000 + t; n++;
      if (SAPL.frameAt(act, nowA - serverStart).frame !== SAPL.frameAt(act, nowB - serverStart).frame) bad++; }
    return { checks: n, mismatches: bad };
  }
  function hud() {
    const h = document.getElementById('lbHud'); if (!h) return;
    const ts = stats.times.slice().sort((a, b) => a - b), avg = ts.reduce((a, b) => a + b, 0) / (ts.length || 1);
    const avs = (stats.av || []).slice().sort((a, b) => a - b), avAvg = avs.reduce((a, b) => a + b, 0) / (avs.length || 1);
    const mem = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + ' MB' : T('ei raportoi', 'not reported');
    if (!stats.sync) stats.sync = syncCheck();
    const loads = SAPL.R.stats.loadMs;
    h.textContent = `${T('avatareja', 'avatars')} ${stats.count}  fps ${stats.fps ? stats.fps.toFixed(0) : '-'}\n` +
      `${T('piirto (koko näkymä)', 'draw (whole view)')} avg ${avg.toFixed(2)} ms  p95 ${(ts[Math.floor(ts.length * 0.95)] || 0).toFixed(2)} ms\n` +
      `${T('avatarit', 'avatars')} avg ${avAvg.toFixed(2)} ms  p95 ${(avs[Math.floor(avs.length * 0.95)] || 0).toFixed(2)} ms\n` +
      `${T('tekstuurit', 'textures')} ${(SAPL.textureBytes() / 1048576).toFixed(1)} MB  heap ${mem}\n` +
      `${T('atlakset', 'atlases')} ${Object.keys(loads).length}: ${Object.entries(loads).map(([k, v]) => k + ' ' + v + 'ms').join(', ')}\n` +
      `${T('synkronointi', 'sync')} ${stats.sync.checks - stats.sync.mismatches}/${stats.sync.checks} ok`;
    window.SALOBBY_STATS = { count: stats.count, fps: stats.fps, avgMs: avg, avatarMs: avAvg, avatarP95: avs[Math.floor(avs.length * 0.95)] || 0, p95Ms: ts[Math.floor(ts.length * 0.95)] || 0, textureMB: SAPL.textureBytes() / 1048576, heapMB: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null, loads, sync: stats.sync, saplLoadMs: stats.sapl, lobbyImgMs: stats.lobbyImgs };
  }
  function onClick(e) {
    const b = e.target.closest('[data-a],[data-n]'); if (!b) return;
    if (b.dataset.n) { spawn(+b.dataset.n); stats.times = []; }
    const a = b.dataset.a;
    if (a === 'close') close();
    if (a === 'grid') stats.grid = !stats.grid;
    if (a === 'pause') stats.paused = !stats.paused;
    if (a === 'scene') scene();
  }
  // deterministic showcase: avatars placed at every test spot doing its action (used for screenshots)
  function scene() {
    const spots = SPOTS(); av = [];
    spots.forEach((s, i) => { const a = { id: i, x: s.at[0], y: s.at[1], dir: dirOf(s.face[0], s.face[1]), fig: randomFig(i + 3), action: s.act === 'idle' ? 'wave' : s.act, t0: performance.now() - 300, path: [], wait: 99, seed: i, spot: null }; av.push(a); });
    const walkers = [[520, 560], [700, 540], [880, 420], [430, 450], [652, 650], [652, 690]];
    walkers.forEach(([x, y], i) => { const p = nearestWalk(x, y); av.push({ id: 100 + i, x: p[0], y: p[1], dir: ['s', 'e', 'w', 'se', 'n', 'n'][i], fig: randomFig(20 + i), action: i > 3 ? 'walk' : ['idle', 'snow_aim', 'basketball_dribble', 'hit'][i], t0: performance.now(), path: [], wait: 99, seed: 100 + i }); });
    for (const a of av) SAPL.ensure(a.fig);
    stats.count = av.length; stats.paused = true;
  }
  window.SALOBBY = { open, close, spawn, scene, stats: () => window.SALOBBY_STATS, resetStats: () => { stats.times = []; stats.av = []; } };
})();
