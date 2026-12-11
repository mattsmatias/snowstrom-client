// Yksikkötestit ilman selainta: node tests/unit.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { window: {}, Math, console }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config', 'iso', 'room', 'sprites']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'), ctx);
const ISO = ctx.ISO; let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL', msg); } };

// 1) Ruudun muoto: 64×32-solu, 2:1, symmetrinen, kaikki ruudut samaa sprite-maskia
const m = ISO.tileMask(); const widths = m.map(r => r.filter(Boolean).length);
ok(m.length === 32 && m[0].length === 64, 'sprite-solu 64×32');
ok(widths.every((w, i) => w === widths[31 - i]), 'pystysymmetria');
ok(m.every(r => r.every((v, x) => v === r[63 - x])), 'vaakasymmetria');
ok(widths.slice(0, 16).every((w, i) => w === 2 + 4 * i), 'rivin leveys kasvaa 4 px/rivi (2 px sivua kohden = 2:1)');
const area = widths.reduce((a, b) => a + b, 0); ok(area === 64 * 32 / 2, 'pinta-ala = 64·32/2 = 1024 px (oli ' + area + ')');
const P = ISO.tilePixels();
const perRow = (pts, y) => pts.filter(p => p[1] === y).length;
ok(perRow(P.top, 0) === 2 && [...Array(15)].every((_, i) => perRow(P.top, i + 1) === 4) && P.top.every(p => p[1] < 16), '1 px rajaviiva yläreunoissa: 2 px/rivi/sivu (2:1-porras), ei paksunnoksia');
ok(P.bl.length === 31 && P.br.length === 31 && P.bl.every(p => p[1] >= 16), 'alareunat 31 + 31 px');

// 2) Projektio annettujen kaavojen mukaan
const s = ISO.toScreen(3, 1, 0, 100, 50); ok(s.x === 100 + 2 * 32 && s.y === 50 + 4 * 16, 'toScreen kaava');
ok(ISO.toScreen(2, 2, 1, 0, 0).y === 64 - ISO.HEIGHT_UNIT, 'z vähentää HEIGHT_UNIT');
// käänteismuunnos: jokaisen ruudun keskipiste ja kulmien läheisyys palaavat samaan ruutuun, myös z ≠ 0
let rt = true;
for (let x = -5; x < 25; x++) for (let y = -5; y < 25; y++) for (const z of [0, 1, 3]) {
  const p = ISO.toScreen(x, y, z, 640, 120); for (const [dx, dy] of [[0, 16], [-30, 16], [30, 16], [0, 1.5], [0, 30.5]]) { const t = ISO.toTile(p.x + dx, p.y + dy, z, 640, 120); if (t.x !== x || t.y !== y) rt = false; }
}
ok(rt, 'käänteismuunnos palauttaa oikean ruudun (keskipiste ja reunat, z 0/1/3)');

// 3) Saumaton laatoitus ja pikselintarkka tunnistus: jokainen pikseli kuuluu täsmälleen yhteen ruutuun
function coverage(room) {
  const ox = room.height * 32 + 32, oy = 8, W = (room.width + room.height) * 32 + 64, H = (room.width + room.height) * 16 + 48;
  const cnt = new Uint8Array(W * H), own = new Int32Array(W * H).fill(-1);
  room.list.forEach((t, i) => { const p = ISO.toScreen(t.x, t.y, 0, ox, oy); for (let py = 0; py < 32; py++) for (let px = 0; px < 64; px++) if (m[py][px]) { const k = (p.y + py) * W + p.x - 32 + px; cnt[k]++; own[k] = i; } });
  let overlap = 0, gap = 0, wrong = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x, t = ISO.toTile(x + 0.5, y + 0.5, 0, ox, oy), tile = room.get(t.x, t.y);
    if (cnt[k] > 1) overlap++;
    if (tile && cnt[k] === 0) gap++;
    if (tile && own[k] >= 0 && room.list[own[k]] !== tile) wrong++;
    if (!tile && cnt[k]) wrong++;
  }
  return { overlap, gap, wrong };
}
const sizes = { '3x3': 9, '5x5': 25, '8x8': 64, '10x10': 100, '10x15': 150, '20x20': 400 };
for (const def of ISO.ROOMS) {
  const r = new ISO.Room(def);
  if (sizes[def.id]) ok(r.count === sizes[def.id], def.id + ' ruutumäärä ' + r.count);
  const c = coverage(r); ok(!c.overlap && !c.gap && !c.wrong, def.id + ' laatoitus: limitys ' + c.overlap + ', aukot ' + c.gap + ', väärä ruutu ' + c.wrong);
  ok(r.list.every(t => t.z === 0), def.id + ' kaikki z = 0');
}
const L = new ISO.Room(ISO.ROOMS.find(r => r.id === 'L'));
ok(L.count === 4 * 6 + 4 * 10 && L.has(9, 7) && !L.has(9, 0) && !L.has(6, 3) && L.has(5, 3), 'L-muoto: 64 ruutua, puuttuva kulma ei kuulu huoneeseen');
const Hh = new ISO.Room(ISO.ROOMS.find(r => r.id === 'holes'));
ok(!Hh.has(2, 2) && !Hh.has(3, 4) && !Hh.has(0, 7) && Hh.has(1, 7) && Hh.count === 64 - 8, 'puuttuvat ruudut: 56 ruutua');
ok(new ISO.Room({ heightmap: ['000', '000'] }).width === 3, 'huone suoraan datasta');
// syvyysjärjestys: x + y ei koskaan pienene
ok(new ISO.Room(ISO.ROOMS[5]).list.every((t, i, a) => !i || a[i - 1].x + a[i - 1].y <= t.x + t.y), 'piirtojärjestys takaa eteen');
console.log(`yksikkötestit: ${pass} ok, ${fail} virhettä`); process.exit(fail ? 1 : 0);
