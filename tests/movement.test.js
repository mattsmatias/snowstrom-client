// Kävelyn ja reitinhaun testit: node tests/movement.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { Math, console }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config', 'iso', 'room', 'sprites', 'walls', 'doors', 'skins', 'movement']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'), ctx);
const ISO = ctx.ISO; let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const room = id => new ISO.Room(ISO.ROOMS.find(r => r.id === id));
const steps = p => p.map(t => t.x + ',' + t.y).join(' ');
// 1) reitinhaku
{
  const r = room('5x5'), p = ISO.findPath(r, { x: 0, y: 0 }, { x: 4, y: 4 });
  ok(p && p.length === 4 && steps(p) === '1,1 2,2 3,3 4,4', `5×5: lävistäjä 4 viistoaskelta (${p && steps(p)})`);
  const q = ISO.findPath(r, { x: 0, y: 0 }, { x: 4, y: 1 });
  ok(q && steps(q) === '1,1 2,1 3,1 4,1', `Habbo: vinoaskel ensin, sitten suoraan (${q && steps(q)})`);
  const R8 = room('8x8'), q2 = ISO.findPath(R8, { x: 0, y: 0 }, { x: 5, y: 2 }), q3 = ISO.findPath(R8, { x: 6, y: 6 }, { x: 0, y: 3 });
  ok(steps(q2) === '1,1 2,2 3,2 4,2 5,2' && steps(q3) === '5,5 4,4 3,3 2,3 1,3 0,3', `Habbo: vinot ensin kaikkiin suuntiin (${steps(q2)} | ${steps(q3)})`);
  ok(ISO.findPath(r, { x: 2, y: 2 }, { x: 2, y: 2 }).length === 0, 'sama ruutu: tyhjä reitti');
  ok(ISO.findPath(r, { x: 0, y: 0 }, { x: 9, y: 9 }) === null, 'huoneen ulkopuolelle ei reittiä');
  const b = new Set(['1,1', '1,0', '0,1']); ok(ISO.findPath(r, { x: 0, y: 0 }, { x: 3, y: 3 }, b) === null, 'saarrettu kulma: ei reittiä');
  const c = ISO.findPath(r, { x: 0, y: 0 }, { x: 1, y: 1 }, new Set(['1,0']));
  ok(c && steps(c) === '1,1', `Habbo: vinoon yhden esteen kulman ohi (${c && steps(c)})`);
  const c2 = ISO.findPath(r, { x: 1, y: 1 }, { x: 2, y: 2 }, new Set(['2,1', '1,2']));
  ok(c2 && c2.length > 1 && !steps(c2).startsWith('2,2'), `Habbo: ei kahden vinottain olevan esteen välistä (${c2 && steps(c2)})`);
  const w = ISO.findPath(R8, { x: 0, y: 3 }, { x: 6, y: 3 }, new Set(['3,1', '3,2', '3,3', '3,4', '3,5']));
  ok(w && w.length === 6, `esteen kierto lyhintä reittiä (${w && steps(w)})`);
  let corner = 0; for (const [a, z] of [[{ x: 0, y: 0 }, { x: 7, y: 6 }], [{ x: 0, y: 3 }, { x: 6, y: 0 }]]) {
    const R2 = room('holes'), pp = ISO.findPath(R2, a, z); if (!pp) { corner++; continue; }
    let prev = a; for (const t of pp) { const dx = t.x - prev.x, dy = t.y - prev.y; if (!R2.has(t.x, t.y) || Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx && dy && !R2.has(prev.x + dx, prev.y) && !R2.has(prev.x, prev.y + dy))) corner++; prev = t; }
  }
  ok(corner === 0, `aukkohuone: reitit kiertävät aukot, askeleet viereisiin ruutuihin, ei kahden aukon välistä (${corner})`);
  const L = room('L'), lp = ISO.findPath(L, { x: 0, y: 0 }, { x: 9, y: 7 });
  ok(lp && lp.every(t => L.has(t.x, t.y)), `L-huone: reitti pysyy lattialla (${lp && lp.length} askelta)`);
}
// 2) kävely: animaatio, suunta, sijainti, perillä seisova
{
  const r = room('5x5'), a = { x: 0, y: 2, skin: 'neulepaita', state: 'idle', dir: 3 }, actors = [a];
  ok(ISO.walkTo(r, actors, a, { x: 3, y: 2 }), 'kävelyn kohde asetettu');
  const T = ISO.WALK.secondsPerTile, dt = 1 / 60; let frames = new Set(), dirs = new Set(), maxJump = 0, prev = [0, 2], t = 0, mid = null;
  while (ISO.updateWalkers(r, actors, dt) && t < 10) {
    t += dt; if (a.step) { frames.add(a.frame % 6); dirs.add(a.dir); const cur = [a.fx, a.fy]; maxJump = Math.max(maxJump, Math.hypot(cur[0] - prev[0], cur[1] - prev[1])); prev = cur; if (!mid && t > T * 1.5) mid = { ...a }; }
  }
  ok(a.x === 3 && a.y === 2 && a.state === 'idle' && a.fx === undefined, `perillä ruudussa ${a.x},${a.y}, tila ${a.state}`);
  ok(Math.abs(t - 3 * T) < 0.1, `3 askelta ${(t).toFixed(2)} s (askel ${T} s)`);
  ok([...dirs].join() === '2', `kävelee suuntaan 2 (+x), suunnat ${[...dirs]}`);
  ok(T === 0.5 && ISO.WALK.fps === 12, 'suora askel 0,5 s (2 ruutua sekunnissa), 12 kuvaa/s');
  { // nopeus ruudulla sama joka suuntaan
    const sp = ISO.DIRS.map(d => { const px = Math.hypot((d.dx - d.dy) * 32, (d.dx + d.dy) * 16); return px / ISO.stepSeconds(d.dx, d.dy); });
    ok(sp.every(v => Math.abs(v - sp[0]) < 1e-9), `nopeus ruudulla sama kaikkiin 8 suuntaan (${sp.map(v => v.toFixed(1)).join(' ')} px/s)`);
    ok(Math.abs(ISO.stepSeconds(1, -1) - 0.894) < 0.001 && Math.abs(ISO.stepSeconds(1, 1) - 0.447) < 0.001, `sivuttain askel ${ISO.stepSeconds(1, -1).toFixed(3)} s, pystyyn ${ISO.stepSeconds(1, 1).toFixed(3)} s`);
    const r2 = room('8x8'), speed = (from, to) => { const a = { x: from[0], y: from[1], skin: 'neulepaita', dir: 3 }, L = [a]; ISO.walkTo(r2, L, a, { x: to[0], y: to[1] });
      const scr = (x, y) => ({ x: (x - y) * 32, y: (x + y) * 16 }), c0 = scr(a.x, a.y); let t = 0; while (ISO.updateWalkers(r2, L, 1 / 120) && t < 20) t += 1 / 120;
      const c1 = scr(a.x, a.y); return Math.hypot(c1.x - c0.x, c1.y - c0.y) / t; };
    const vs = [speed([1, 6], [6, 1]), speed([0, 3], [5, 3]), speed([1, 1], [6, 6])];
    ok(vs.every(v => Math.abs(v - ISO.WALK.pxPerSecond) < 2), `kävely ruudulla: sivuttain ${vs[0].toFixed(1)}, suoraan ${vs[1].toFixed(1)}, pystyyn ${vs[2].toFixed(1)} px/s`);
  }
  ok(frames.size >= 5, `kävelyanimaatio käy läpi kuvat (${[...frames].sort()})`);
  ok(mid && mid.state === 'walk' && mid.fx > 1 && mid.fx < 2, `kesken kävelyn tila walk ja sijainti ruutujen välissä (${mid && mid.fx.toFixed(2)})`);
  ok(maxJump < 0.05, `liike on tasaista, suurin siirtymä kuvaa kohden ${maxJump.toFixed(3)} ruutua`);
  ok(a.dir === 2 && a.frame === 0, 'perillä katsoo kulkusuuntaan ja animaatio nollattu');
}
// 3) viisto ja suuntien vaihtuminen
{
  const r = room('5x5'), a = { x: 0, y: 0, skin: 'neulepaita', dir: 3 }, actors = [a], seen = [];
  ISO.walkTo(r, actors, a, { x: 2, y: 4 });
  for (let i = 0; i < 600 && ISO.updateWalkers(r, actors, 1 / 60); i++) if (a.step && seen[seen.length - 1] !== a.dir) seen.push(a.dir);
  ok(a.x === 2 && a.y === 4 && seen.every(d => [3, 4].includes(d)), `0,0 -> 2,4: suunnat ${seen.join(' -> ')} (viisto 3 ja +y 4)`);
}
// 4) toinen hahmo on este; uusi kohde kesken kävelyn
{
  const r = room('5x5'), a = { x: 0, y: 2, skin: 'neulepaita', dir: 3 }, b = { x: 2, y: 2, skin: 'neulepaita', dir: 3 }, actors = [a, b];
  ISO.walkTo(r, actors, a, { x: 4, y: 2 }); const visited = new Set();
  for (let i = 0; i < 2000 && ISO.updateWalkers(r, actors, 1 / 60); i++) visited.add(a.x + ',' + a.y);
  ok(a.x === 4 && a.y === 2 && !visited.has('2,2'), `kiertää toisen hahmon (ei käy ruudussa 2,2): ${[...visited].join(' ')}`);
  ok(!ISO.walkTo(r, actors, a, { x: 2, y: 2 }), 'toisen hahmon ruutuun ei voi kävellä');
  const c = { x: 0, y: 0, skin: 'neulepaita', dir: 3 }, solo = [c]; ISO.walkTo(r, solo, c, { x: 4, y: 0 });
  for (let i = 0; i < 20; i++) ISO.updateWalkers(r, solo, 1 / 60);
  ISO.walkTo(r, solo, c, { x: 0, y: 4 });
  for (let i = 0; i < 2000 && ISO.updateWalkers(r, solo, 1 / 60); i++);
  ok(c.x === 0 && c.y === 4 && c.state === 'idle', `uusi kohde kesken kävelyn: askel loppuun ja uusi reitti (${c.x},${c.y})`);
}
// 5) skinien kävelykuvat ja kohdistus
{
  ok(ISO.skinFrames('neulepaita', 'walk') === 6 && !ISO.SKINS.testi_poika, 'neulepaidalla 6 kävelykuvaa; testihahmo poistettu');
  const s = ISO.SKINS.neulepaita, e = ISO.skinExtent('neulepaita');
  ok(e.left >= s.anchor.x + 8 - 8 && e.up >= s.anchor.y, 'kuva-alue kattaa kaikki kohdistetut kävelykuvat');
  ok(Object.keys(s.offset.walk).length === 8, 'kävelykuvien kohdistus kaikille 8 suunnalle');
}
console.log(`kävelytestit: ${pass} ok, ${fail} virhettä`); process.exit(fail ? 1 : 0);
