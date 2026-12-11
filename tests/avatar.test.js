// Vaihe 4.0 – pohjahahmon mittasuhdetestit: node tests/avatar.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { Math, console }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config', 'iso', 'room', 'sprites', 'walls', 'doors', 'avatar']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'), ctx);
const ISO = ctx.ISO; let pass = 0, fail = 0; const table = [];
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL', msg); } };
const pts = s => [...s.px].map(([k, c]) => { const [x, y] = k.split(',').map(Number); return { x, y, c }; });
ok(ISO.AVATAR_SIZES.join() === '64,68,72,80', 'neljä vertailukokoa 64 / 68 / 72 / 80 px');
for (const H of ISO.AVATAR_SIZES) {
  const anchors = new Set(); let widths = [];
  for (let d = 0; d < 8; d++) {
    const s = ISO.avatarSprite(H, d), p = pts(s), ys = p.map(q => q.y), xs = p.map(q => q.x);
    anchors.add(s.ax + ',' + s.ay);
    ok(Math.max(...ys) === s.ay - 1 && Math.min(...ys) === s.ay - H, `${H} px suunta ${d}: korkeus tasan ${H} px, alin rivi heti kiinnityspisteen yläpuolella (${Math.max(...ys) - Math.min(...ys) + 1})`);
    const bottom = p.filter(q => q.y === s.ay - 1).map(q => q.x), mid = (Math.min(...bottom) + Math.max(...bottom) + 1) / 2;
    ok(Math.abs(mid - s.ax) <= 2, `${H} px suunta ${d}: jalkojen keskikohta kiinnityspisteessä (poikkeama ${mid - s.ax} px)`);
    ok(p.every(q => ISO.AVATAR_COLORS[q.c]), `${H} px suunta ${d}: vain hahmon paletin värit`);
    // 1 px ääriviiva: jokainen siluetin reunapikseli on ääriviivaa
    const has = new Set(p.map(q => q.x + ',' + q.y)); let edge = 0;
    for (const q of p) if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !has.has((q.x + dx) + ',' + (q.y + dy))) && q.c !== 'outline') edge++;
    ok(edge === 0, `${H} px suunta ${d}: 1 px ääriviiva koko siluetin ympäri (${edge} poikkeamaa)`);
    widths.push(Math.max(...xs) - Math.min(...xs) + 1);
  }
  ok(anchors.size === 1, `${H} px: kiinnityspiste sama kaikissa 8 suunnassa (${[...anchors]})`);
  // peilikuvat 4 = 2, 5 = 1, 6 = 0 kiinnityspisteen ympäri; 3 ja 7 symmetrisiä
  for (const [a, b] of [[4, 2], [5, 1], [6, 0]]) {
    // muoto, ääriviivat ja silmät peilautuvat; varjostus ei, koska valo tulee aina näytön vasemmalta yläviistosta
    const cls = c => c === 'outline' || c === 'eye' ? c : c.startsWith('under') ? 'under' : 'skin';
    const A = ISO.avatarSprite(H, a), B = ISO.avatarSprite(H, b), m = [...B.px].map(([k, c]) => { const [x, y] = k.split(',').map(Number); return (2 * B.ax - 1 - x) + ',' + y + ',' + cls(c); }).sort().join();
    ok(m === [...A.px].map(([k, c]) => k + ',' + cls(c)).sort().join(), `${H} px: suunta ${a} on suunnan ${b} peilikuva (muoto, viivat, silmät, materiaalit)`);
  }
  for (const d of [3, 7]) { const S = ISO.avatarSprite(H, d); let asym = 0; for (const [k, c] of S.px) { const [x, y] = k.split(',').map(Number), mc = S.px.get((2 * S.ax - 1 - x) + ',' + y); if (!mc || (mc === 'outline') !== (c === 'outline')) asym++; } ok(asym === 0, `${H} px suunta ${d}: siluetti symmetrinen kiinnityspisteen suhteen (${asym})`); }
  // pään koko: kapein kohta (kaula) ylimmässä puoliskossa -> pää = yläreunasta kaulaan
  const F = ISO.avatarSprite(H, 3), rowW = y => pts(F).filter(q => q.y === y).length;
  let neck = F.ay - H + 5; for (let y = F.ay - H + 5; y < F.ay - H * 0.55; y++) if (rowW(y) < rowW(neck)) neck = y;
  const headH = neck - (F.ay - H), headW = Math.max(...Array.from({ length: headH }, (_, i) => rowW(F.ay - H + i)));
  ok(Math.abs(headH / H - 0.34) <= 0.03, `${H} px: pää ${headH} px = ${(100 * headH / H).toFixed(1)} % korkeudesta (tavoite noin 34 %)`);
  // raajat erottuvat: jalkojen välissä tyhjä rako alaosassa, käsivarren ja vartalon välissä rako tai viiva
  let legGap = 0; for (let y = F.ay - Math.round(H * 0.3); y < F.ay - 2; y++) if (!F.px.has((F.ax - 1) + ',' + y) || !F.px.has(F.ax + ',' + y)) legGap++;
  ok(legGap >= Math.round(H * 0.3) - 3, `${H} px: jalat erottuvat (rako ${legGap} rivillä)`);
  const y0 = F.ay - Math.round(H * 0.5); let arm = 0; for (let x = F.ax; x < F.w; x++) { const c = F.px.get(x + ',' + y0); if (!c || c === 'outline') arm++; }
  ok(arm >= 3, `${H} px: käsivarsi erottuu vartalosta (erottavia pikseleitä ${arm})`);
  const front = widths[3], side = widths[1];
  ok(H < ISO.DOOR_HEIGHT, `${H} px: mahtuu oviaukkoon (ovi ${ISO.DOOR_HEIGHT} px, tilaa ${ISO.DOOR_HEIGHT - H} px)`);
  table.push(`${H} px | pää ${headH} px (${(100 * headH / H).toFixed(1)} %), leveys ${headW} px | leveys edestä ${front} px, sivulta ${side} px, enintään ${Math.max(...widths)} px | tilaa oviaukkoon ${ISO.DOOR_HEIGHT - H} px, seinään ${ISO.WALL_HEIGHT - H} px`);
}
ok(ISO.tileAnchor(2, 3, 0, 100, 40).x === 100 - 32 && ISO.tileAnchor(2, 3, 0, 100, 40).y === 40 + 80 + 16, 'kiinnityspiste = ruudun keskipiste kokonaislukuina');
console.log(table.join('\n'));
console.log(`hahmotestit: ${pass} ok, ${fail} virhettä`); process.exit(fail ? 1 : 0);
