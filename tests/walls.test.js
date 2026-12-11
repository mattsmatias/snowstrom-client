// Seinäjärjestelmän yksikkötestit (vaiheet 2 ja 2.1): node tests/walls.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { Math, console }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config', 'iso', 'room', 'sprites', 'walls']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'), ctx);
const ISO = ctx.ISO; let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL', msg); } };
const room = id => new ISO.Room(ISO.ROOMS.find(r => r.id === id));
const vis = id => ISO.buildWalls(room(id)).filter(e => e.visible);
const m = ISO.tileMask(), ALL = ISO.ROOMS.map(r => r.id);

// 0) Lukitut mitat
ok(ISO.TILE_WIDTH === 64 && ISO.TILE_HEIGHT === 32 && ISO.FLOOR_THICKNESS === 8 && ISO.WALL_HEIGHT === 112 && ISO.WALL_THICKNESS === 8 && ISO.BASEBOARD_HEIGHT === 6, 'lukitut mitat 64×32, lattia 8, seinä 112 / 8 / 6');

// 1) Olemassaolo huonedatasta ja näkyvyys erikseen: [vasen, oikea olemassa] / näkyvät
const expect = {
  '3x3': [3, 3, 6], '5x5': [5, 5, 10], '8x8': [8, 8, 16], '10x10': [10, 10, 20], '10x15': [15, 10, 25], '20x20': [20, 20, 40],
  L: [8, 10, 14], holes: [8, 8, 15], L2: [8, 10, 18], kulma: [6, 8, 14], uloke: [4, 6, 8], syvennys: [4, 6, 9], syvennys2: [6, 4, 9] };
for (const [id, [nl, nr, nv]] of Object.entries(expect)) {
  const w = ISO.buildWalls(room(id)), L = w.filter(e => e.side === 'L').length, R = w.filter(e => e.side === 'R').length, V = w.filter(e => e.visible).length;
  ok(L === nl && R === nr && V === nv, `${id}: olemassa vasen ${L}/${nl}, oikea ${R}/${nr}; näkyvissä ${V}/${nv}`);
}
{
  const w = ISO.buildWalls(room('L')), hid = w.filter(e => !e.visible);
  ok(hid.length === 4 && hid.every(e => e.side === 'R' && e.y === 4) && hid.every(e => e.hiddenReason), 'L: ulokkeen takaseinä (y = 4, x 6–9) on huonedatassa, mutta piilotettu, koska se peittäisi lattiaa');
  const h = ISO.buildWalls(room('holes')).find(e => e.side === 'L' && e.x === 1 && e.y === 7);
  ok(h && !h.visible, 'aukot: kulmaruudun (1,7) seinä on olemassa, mutta piilotettu');
  const u = ISO.buildWalls(room('uloke')).filter(e => !e.visible).map(e => e.id).sort().join();
  ok(u === 'R4,1,R5,1', 'uloke: koko seinälinja y = 1, x 4–5 piilotetaan, ei irrallista tynkää (' + u + ')');
  const sy = ISO.buildWalls(room('syvennys')).filter(e => !e.visible).map(e => e.id).join();
  ok(sy === 'R3,2', 'syvennys: syvennyksen takaseinä piilotettu (' + sy + ')');
}
// ei etuseiniä: jokainen seinä on ruudun takareunalla (vasen ylä- tai oikea yläreuna), jonka takana ei ole lattiaa
for (const id of ALL) {
  const r = room(id), bad = ISO.buildWalls(r).filter(e => e.side === 'L' ? r.has(e.x - 1, e.y) : r.has(e.x, e.y - 1)).length;
  ok(bad === 0, `${id}: ei etuseiniä eikä seiniä lattian keskellä (${bad})`);
}

// 2) Kohdistus: näkyvän seinän alin pikseli on heti lattian ylimmän pikselin yläpuolella joka sarakkeessa
let align = 0, cols = 0;
for (const id of ALL) for (const e of vis(id)) {
  const shape = ISO.wallShape(e.side, e.openNear, e.openFar), byCol = new Map();
  for (const [x, y, c] of shape.cls) if (x >= 0 && x < 64 && c !== 'end' && c !== 'endBase') byCol.set(x, Math.max(byCol.has(x) ? byCol.get(x) : -1e9, y));
  for (const [x, yMax] of byCol) { let top = 0; while (top < 32 && !m[top][x]) top++; if (top < 32) { cols++; if (yMax + 1 !== top) align++; } }
}
ok(align === 0, `seinän alareuna kohdistuu lattian reunaan pikselintarkasti (${cols} saraketta, virheitä ${align})`);

// 3) Näkyvä seinä ei peitä lattiaa, eivätkä palat limity (piirtojärjestys ei voi tuottaa virheitä)
for (const id of ALL) {
  const r = room(id), seen = new Set(); let over = 0, dup = 0;
  for (const e of vis(id)) for (const [x, y] of ISO.wallPixels(e)) {
    const key = x + ',' + y; if (seen.has(key)) dup++; seen.add(key);
    const t = ISO.toTile(x + 0.5, y + 0.5, 0, 0, 0); if (r.has(t.x, t.y)) over++;
  }
  ok(!over && !dup, `${id}: näkyvä seinä ei peitä lattiaa (${over}), palat eivät limity (${dup})`);
}

// 4) Mitat joka sarakkeessa: pinta 112 px (jalkalista 6), kansi 8 px
let dims = 0;
for (const side of ['L', 'R']) {
  const s = ISO.wallShape(side, false, false), cnt = {};
  for (const [x, , c] of s.cls) { cnt[x] = cnt[x] || { face: 0, base: 0, cap: 0 }; if (c === 'face') cnt[x].face++; else if (c === 'base') cnt[x].base++; else cnt[x].cap++; }
  for (const x in cnt) if (cnt[x].face + cnt[x].base !== 112 || cnt[x].base !== 6 || cnt[x].cap !== 8) dims++;
  ok(Object.keys(cnt).length === 32, `${side}: palan leveys 32 saraketta = yksi ruudun reuna`);
}
ok(dims === 0, `korkeus 112 px, jalkalista 6 px ja paksuus 8 px joka sarakkeessa (poikkeamia ${dims})`);

// 5) Saumattomuus ja kulmat: yläreuna jatkuu 2:1-portaana palasta toiseen, eikä seinäpinnassa ole pystyviivoja
for (const id of ALL) {
  const top = new Map(); let lines = 0;
  for (const e of vis(id)) {
    const p = ISO.toScreen(e.x, e.y, 0, 0, 0), sh = ISO.wallShape(e.side, e.openNear, e.openFar);
    for (const [x, y, c] of sh.cls) { const X = p.x - 32 + x, Y = p.y + y; if (c !== 'end' && c !== 'endBase' && x >= 0 && x < 64) top.set(X, Math.min(top.has(X) ? top.get(X) : 1e9, Y)); }
    const faceCols = new Set(sh.cls.filter(q => q[2] === 'face').map(q => q[0]));
    for (const [x, y, c] of sh.cls) if (c === 'line' && faceCols.has(x) && sh.cls.some(q => q[0] === x && q[2] === 'face' && q[1] < y)) lines++;
  }
  const xs = [...top.keys()].sort((a, b) => a - b); let jumps = 0;
  for (let i = 1; i < xs.length; i++) if (xs[i] === xs[i - 1] + 1 && Math.abs(top.get(xs[i]) - top.get(xs[i - 1])) > 1) jumps++;
  ok(jumps === 0 && lines === 0, `${id}: yläreuna jatkuu saumatta (hyppyjä ${jumps}), ei pystysaumoja pinnassa (${lines})`);
}
const capTop = (e, X) => { const p = ISO.toScreen(e.x, e.y, 0, 0, 0); return Math.min(...ISO.wallShape(e.side, e.openNear, e.openFar).cls.filter(q => p.x - 32 + q[0] === X).map(q => p.y + q[1])); };
{
  const w = vis('5x5'), a = w.find(e => e.side === 'L' && e.x === 0 && e.y === 0), b = w.find(e => e.side === 'R' && e.x === 0 && e.y === 0);
  ok(capTop(a, -1) === capTop(b, 0), 'sisäkulma: seinät kohtaavat saumatta');
  for (const [id, x, y] of [['kulma', 4, 2], ['uloke', 2, 1]]) {
    const w2 = vis(id), c = w2.find(e => e.side === 'R' && e.x === x - 1 && e.y === y), d = w2.find(e => e.side === 'L' && e.x === x && e.y === y - 1), C = ISO.toScreen(x, y, 0, 0, 0).x;
    ok(c && d && capTop(c, C - 1) === capTop(d, C) && !c.openNear && !d.openNear, `${id}: ulkokulma (${x},${y}) kohtaa saumatta ilman päätypintoja`);
  }
}

// 6) Neljä päätytilannetta
const kinds = {};
for (const id of ALL) for (const e of vis(id)) { if (e.openNear) (kinds[e.side + '-lähi'] = kinds[e.side + '-lähi'] || []).push(id); if (e.openFar) (kinds[e.side + '-kauko'] = kinds[e.side + '-kauko'] || []).push(id); }
ok(['L-lähi', 'R-lähi', 'L-kauko', 'R-kauko'].every(k => kinds[k]), 'kaikki neljä päätytilannetta esiintyvät: ' + Object.entries(kinds).map(([k, v]) => k + ' (' + [...new Set(v)].join(', ') + ')').join('; '));
ok(vis('syvennys').some(e => e.side === 'R' && e.openFar) && vis('syvennys2').some(e => e.side === 'L' && e.openFar), 'syvennys: oikean seinän kaukopää; syvennys2: vasemman seinän kaukopää');
const C = ISO.WALL_COLORS;
for (const side of ['L', 'R']) {
  const s = ISO.wallShape(side, true, false), sgn = side === 'L' ? -1 : 1;
  const endPx = s.cls.filter(q => side === 'L' ? q[0] < 0 : q[0] > 63), endCols = [...new Set(endPx.map(q => q[0]))].sort((a, b) => a - b);
  // lähipää: päätypinta 8 px leveä (= seinän paksuus), seinän ulkopuolella oikeaan suuntaan (vasen seinä vasemmalle, oikea oikealle)
  ok(endCols.length === 8 && endCols.every(x => side === 'L' ? x >= -8 && x <= -1 : x >= 64 && x <= 71), `${side}-lähipää: päätypinta 8 saraketta seinän ${side === 'L' ? 'vasemmalla' : 'oikealla'} puolella`);
  // suunta: päätypinta nousee taaksepäin 1 px / 2 px (2:1), koska se on seinän paksuuden suuntainen
  const tops = endCols.map(x => Math.min(...endPx.filter(q => q[0] === x && q[2] !== 'cap' && !(q[2] === 'line' && endPx.some(r => r[0] === x && r[2] === 'cap' && r[1] > q[1]))).map(q => q[1])));
  const slope = side === 'L' ? tops[0] - tops[7] : tops[7] - tops[0];
  ok(slope === -4 || slope === -3, `${side}-lähipää: päätypinta suuntautuu taaksepäin 2:1 (${slope} px / 8 px)`);
  // pinnan korkeus 112 px joka sarakkeessa, väri vastakkaisen seinän sävy (pinta katsoo samaan suuntaan kuin vastakkainen seinä)
  // päätypinnan yläreuna geometrisesti: vasemmalla y = 16 - 112 + X/2 (X < 0), oikealla peilikuvana
  const perCol = endCols.map(x => { const X = (side === 'L' ? x : 63 - x) + 0.5, top = 16 - 112 + X / 2; return endPx.filter(q => q[0] === x && q[1] + 0.5 >= top && !q[2].startsWith('slab')).length; });
  ok(perCol.every(n => n === 112), `${side}-lähipää: päätypinnan korkeus 112 px (${[...new Set(perCol)]})`);
  // lattialaatan paksuus jatkuu pään alla: 8 px joka päätysarakkeessa, heti päätypinnan alla, alin rivi ja ulkoreuna viivaa
  const slab = endCols.map(x => { const col = endPx.filter(q => q[0] === x), sl = col.filter(q => q[2].startsWith('slab')), endMax = Math.max(...col.filter(q => !q[2].startsWith('slab')).map(q => q[1])); return sl.length === ISO.FLOOR_THICKNESS && Math.min(...sl.map(q => q[1])) === endMax + 1 && sl.find(q => q[1] === Math.max(...sl.map(r => r[1])))[2] === 'slabLine'; });
  ok(slab.every(Boolean), `${side}-lähipää: lattialaatan paksuus ${ISO.FLOOR_THICKNESS} px jatkuu seinän pään alla ilman rakoa (${slab.filter(Boolean).length}/8 saraketta)`);
  const spr = { end: side === 'L' ? C.right : C.left }; ok(spr.end === (side === 'L' ? '#c3c7cf' : '#dfe2e8'), `${side}-lähipää: päätypinnan väri ${spr.end}`);
  // liitos: päätypinnan ja seinäpinnan kansi jatkuu ilman hyppyä
  const capAt = x => Math.min(...s.cls.filter(q => q[0] === x).map(q => q[1]));
  ok(Math.abs(capAt(side === 'L' ? -1 : 64) - capAt(side === 'L' ? 0 : 63)) <= 1, `${side}-lähipää: kansi jatkuu saumatta päätyyn`);
  // kaukopää: ei päätypintaa (pinta katsoo poispäin), kansi rajautuu pään reunaviivaan eikä ylitä sitä
  const f = ISO.wallShape(side, false, true), extra = f.cls.filter(q => q[0] < 0 || q[0] > 63).length;
  const straight = ISO.wallShape(side, false, false).cls.length, removed = straight - f.cls.length;
  ok(extra === 0 && removed === 32, `${side}-kaukopää: ei päätypintaa, kannesta rajattu ${removed} px (8 × 8 px kolmio) pään viivan taakse`);
  ok(!f.cls.some(q => q[2] === 'end' || q[2] === 'endBase'), `${side}-kaukopää: ei ylimääräisiä päätypikseleitä`);
}
// wallPoint tuleville seinätavaroille
{ const e = { side: 'L', x: 0, y: 0, z: 0 }, a = ISO.wallPoint(e, 0, 0, 0, 0), b = ISO.wallPoint(e, 1, 0, 0, 0); ok(a.x === -32 && a.y === 16 && b.x === 0 && b.y === 0, 'wallPoint: seinän alareuna = ruudun reuna'); }
console.log(`seinätestit: ${pass} ok, ${fail} virhettä`); process.exit(fail ? 1 : 0);
