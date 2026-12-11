// Oviaukkojen ja sisäänkäyntien yksikkötestit (vaihe 3): node tests/doors.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { Math, console }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config', 'iso', 'room', 'sprites', 'walls', 'doors']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'), ctx);
const ISO = ctx.ISO; let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL', msg); } };
const build = def => { const r = new ISO.Room(def), w = ISO.buildWalls(r), en = ISO.buildEntrances(r, w); return { r, w, ...en }; };
const byId = id => ISO.ROOMS.find(r => r.id === id);
const DOOR_ROOMS = ISO.ROOMS.filter(r => r.doors).map(r => r.id);
const map = s => new Map(s.cls.map(q => [q[0] + ',' + q[1], q[2]]));
ok(ISO.DOOR_HEIGHT === 88 && ISO.WALL_HEIGHT === 112 && ISO.WALL_THICKNESS === 8 && ISO.BASEBOARD_HEIGHT === 6, 'mitat: ovi 88 px, seinä 112 / 8 / 6');

// 1) Oviaukon geometria vasemmassa palassa (oikea on peilikuva)
for (const variant of ['j', 'n']) {
  const d = map(ISO.wallShape('L', false, false, variant)), plain = map(ISO.wallShape('L', false, false));
  let above = 0, hole = 0, sill = 0, base = 0, bad = 0, edge = 0;
  for (let px = 0; px < 24; px++) {
    const X = px + 0.5, yb = 16 - X / 2;
    for (let py = -130; py < 20; py++) {
      const Y = py + 0.5, c = d.get(px + ',' + py);
      if (Y >= yb - 112 && Y < yb - 88) { if (c === 'face' || c === 'line') above++; else bad++; }
      else if (Y >= yb - 88 && Y < yb - 8) { if (px === 0) { if (c === 'line') edge++; } else if (c) hole++; }
      else if (Y >= yb - 8 && Y < yb) { if (c === 'sill' || c === 'line') sill++; else bad++; }
      if (c === 'base') base++;
    }
  }
  ok(above === 24 * 24 && bad === 0, `${variant}: aukon yläpuolella seinäpintaa 24 px joka sarakkeessa (112 − 88), alareunassa 1 px viiva (${above / 24})`);
  ok(hole === 0, `${variant}: aukko on oikeasti leikattu seinään: aukon kohdalla ei yhtään seinäpikseliä (${hole}), läpi näkyy tausta`);
  ok(edge === 80, `${variant}: aukon lähempi pystyreuna on 1 px viiva koko aukon korkeudelta kynnykseen asti (${edge}/80 px)`);
  ok(sill === 24 * 8, `${variant}: kynnys 8 px (seinän paksuus) joka sarakkeessa (${sill / 24})`);
  ok(base === 0, `${variant}: jalkalista poistettu oviaukon kohdalta`);
  // aukon leveys = koko pala: 32 saraketta, projektio lattialla 32 × 16 px
  const cols = new Set([...d].filter(([k, c]) => c === 'sill').map(([k]) => +k.split(',')[0]).filter(x => x >= 0));
  ok(Math.min(...cols) === 0 && Math.max(...cols) <= 31 && Math.max(...cols) >= 30, `${variant}: aukko kattaa palan koko leveyden (sarakkeet 0–${Math.max(...cols)})`);
  // ei ylimääräisiä pikseleitä: oven muoto on tavallisen palan osajoukko (paitsi kynnyksen jatko lähipään ohi)
  const extra = [...d.keys()].filter(k => !plain.has(k) && +k.split(',')[0] >= 0).length;
  ok(extra === 0, `${variant}: ei pikseleitä seinän ulkopuolella (${extra})`);
  // sivupinta: 'j' -> 8 saraketta (24–31), korkeus aukon yläreunasta kynnykseen; 'n' -> ei sivupintaa
  const jamb = [...d].filter(([k, c]) => c === 'jamb' || (c === 'line' && +k.split(',')[0] === 24 && +k.split(',')[1] > -86)).map(([k]) => +k.split(',')[0]);
  if (variant[0] === 'j') {
    const jc = [...new Set(jamb)].sort((a, b) => a - b);
    ok(jc.length === 8 && jc[0] === 24 && jc[7] === 31, `${variant}: sivupinta 8 px leveä (seinän paksuus) aukon kaukopäässä (${jc[0]}–${jc[jc.length - 1]})`);
    let hOk = 0; for (let px = 24; px < 32; px++) { const X = px + 0.5, yb = 16 - X / 2, bot = (X - 32) / 2, n = [...d].filter(([k, c]) => +k.split(',')[0] === px && (c === 'jamb' || c === 'line') && +k.split(',')[1] + 0.5 >= yb - 88 && +k.split(',')[1] + 0.5 < bot).length; if (n === Math.ceil(bot - 0.5) - Math.ceil(yb - 88 - 0.5)) hOk++; }
    ok(hOk === 8, `${variant}: sivupinta ulottuu aukon yläreunasta kynnykseen oikeassa 2:1-perspektiivissä (${hOk}/8 saraketta)`);
  } else ok(!jamb.some(x => x >= 25), `${variant}: ei sivupintaa, kun aukon takana ei ole seinää`);
  // ei kaksinkertaisia ääriviivoja: aukon alueella ei ole kahta viivapikseliä päällekkäin (paitsi sivupinnan pystyviiva)
  let dbl = 0; for (const [k, c] of d) { const [x, y] = k.split(',').map(Number); if (c === 'line' && x >= 1 && x < 24 && d.get(x + ',' + (y + 1)) === 'line' && y > -100) dbl++; }
  ok(dbl === 0, `${variant}: ei kaksinkertaisia ääriviivoja (${dbl})`);
  { let side = 0; for (const [k, c] of d) { const [x, y] = k.split(',').map(Number); if (c === 'line' && x === 1 && d.get('0,' + y) === 'line' && y > -84 && y < 6) side++; } ok(side === 0, `${variant}: pystyreunan viivan vieressä ei toista pystyviivaa (${side})`); }
  // oikea pala on vasemman peilikuva
  const R = ISO.wallShape('R', false, false, variant).cls.map(q => (63 - q[0]) + ',' + q[1] + ',' + q[2]).sort().join(), L = ISO.wallShape('L', false, false, variant).cls.map(q => q.join(',')).sort().join();
  ok(R === L, `${variant}: oikean seinän oviaukko = vasemman peilikuva`);
}
// paljas lähipää ovella: päätypinta oven yläpuolella (24 px), kynnys jatkuu, ei päätypintaa oven kohdalla
{
  const d = map(ISO.wallShape('L', true, false, 'j'));
  let endAbove = 0, endBelow = 0;
  for (const [k, c] of d) { const [x, y] = k.split(',').map(Number); if (x >= 0) continue; const X = x + 0.5, endBot = 16 + X / 2; if ((c === 'end' || c === 'endBase') && y + 0.5 >= endBot - 88) endBelow++; if (c === 'end' && y + 0.5 < endBot - 88) endAbove++; }
  ok(endBelow === 0 && endAbove > 0, `lähipään ovi: päätypinta vain oven yläpuolella (${endAbove} px), oven kohdalla 0 (${endBelow})`);
  ok([...d].some(([k, c]) => c === 'sill' && +k.split(',')[0] < 0), 'lähipään ovi: kynnys jatkuu pään ohi');
}

// 2) Sisäänkäyntien tiedot
for (const id of DOOR_ROOMS) {
  const b = build(byId(id)), defs = byId(id).doors;
  ok(b.errors.length === 0 && b.entrances.length === defs.length, `${id}: ${b.entrances.length}/${defs.length} sisäänkäyntiä, virheitä ${b.errors.length} ${b.errors.map(e => e.message).join('; ')}`);
  for (const en of b.entrances) {
    const e = b.w.find(w => w.id === en.wallId);
    const fields = ['id', 'wallId', 'x', 'y', 'z', 'side', 'arrival', 'facing', 'target'].every(f => f in en);
    ok(fields && e && e.visible && b.r.has(en.arrival.x, en.arrival.y) && en.arrival.x === e.x && en.arrival.y === e.y,
      `${id}/${en.id}: kaikki tiedot, seinä ${en.wallId} näkyvissä, saapumisruutu ${en.arrival.x},${en.arrival.y} on lattiaa`);
    ok(en.facing === (en.side === 'L' ? 2 : 4) && (en.side === 'L' ? en.x === e.x && en.y === e.y + 0.5 : en.x === e.x + 0.5 && en.y === e.y), `${id}/${en.id}: katselusuunta ${en.facing} ja oven keskikohta ${en.x},${en.y},${en.z}`);
  }
  ok(new Set(b.entrances.map(e => e.id)).size === b.entrances.length, `${id}: tunnisteet yksilöllisiä`);
}
ok(build(byId('ovi_vasen')).entrances[0].target === 'aula' && build(byId('ovi_oikea')).entrances[0].target === null, 'kohdehuoneen tunniste tallentuu (tai null)');
// virheelliset sijainnit hylätään (ensimmäisen version sijoittelurajoitukset)
const bad = (hm, doors) => { const b = build({ id: 't', heightmap: hm, doors }); return { msgs: b.errors.map(e => e.message), n: b.entrances.length, w: b.w }; };
const Lhm = byId('L').heightmap, kulma = byId('kulma').heightmap, r5 = byId('5x5').heightmap;
const rule = (name, hm, doors, re, accepted) => { const r = bad(hm, doors); ok(r.msgs.some(m => re.test(m)) && r.n === accepted, `${name}: hylätään (${r.msgs.join(' | ')}), hyväksyttyjä ${r.n}/${accepted}`); return r; };
rule('ovi piilotettuun seinään', Lhm, [{ id: 'a', wall: 'R6,4' }], /piilotettu/, 0);
rule('ovi puuttuvaan seinäelementtiin', r5, [{ id: 'a', wall: 'L3,3' }], /ei ole huonedatassa/, 0);
rule('sama tunniste kahdesti', r5, [{ id: 'a', wall: 'L0,1' }, { id: 'a', wall: 'L0,3' }], /tunniste on jo käytössä/, 1);
rule('kaksi ovea samaan seinäpalaan', r5, [{ id: 'a', wall: 'L0,1' }, { id: 'b', wall: 'L0,1' }], /jo ovi/, 1);
rule('ovi suoraan ulkokulmaan (vasen pala)', kulma, [{ id: 'a', wall: 'L4,1' }], /ulkokulmassa/, 0);
rule('ovi suoraan ulkokulmaan (oikea pala)', kulma, [{ id: 'a', wall: 'R3,2' }], /ulkokulmassa/, 0);
rule('vierekkäiset ovet vasemmalla seinällä', r5, [{ id: 'a', wall: 'L0,1' }, { id: 'b', wall: 'L0,2' }], /vierekkäinen ovi/, 1);
rule('vierekkäiset ovet oikealla seinällä', r5, [{ id: 'a', wall: 'R3,0' }, { id: 'b', wall: 'R2,0' }], /vierekkäinen ovi/, 1);
rule('kaksi ovea samaan saapumisruutuun (sisäkulma)', r5, [{ id: 'a', wall: 'L0,0' }, { id: 'b', wall: 'R0,0' }], /saapumisruutu 0,0/, 1);
rule('ovi ilman tunnistetta', r5, [{ wall: 'L0,1' }], /tunniste puuttuu/, 0);
{ const r = bad(r5, [{ id: 'a', wall: 'L0,1' }, { id: 'b', wall: 'L0,3' }, { id: 'c', wall: 'R1,0' }, { id: 'd', wall: 'R3,0' }]); ok(r.msgs.length === 0 && r.n === 4, 'sallittu: ovet yhden palan välein ja eri seinillä (' + r.n + ')'); }
{ const r = bad(r5, [{ id: 'a', wall: 'L0,1' }, { id: 'b', wall: 'L0,2' }]); ok(r.w.filter(e => e.door).length === 1, 'hylätty ovi ei muuta seinän grafiikkaa (vain hyväksytty ovi leikataan)'); }
// katselusuunta huoneeseen päin ja saapumisruutu heti aukon sisäpuolella
for (const id of DOOR_ROOMS) for (const en of build(byId(id)).entrances) {
  const d = ISO.DIRS[en.facing], r = new ISO.Room(byId(id)), inward = en.side === 'L' ? [1, 0] : [0, 1];
  ok(d.dx * inward[0] + d.dy * inward[1] > 0 && r.has(en.arrival.x + d.dx, en.arrival.y + d.dy), `${id}/${en.id}: katselusuunta ${en.facing} (${d.name}) osoittaa huoneeseen, edessä lattiaa`);
  const edge = en.side === 'L' ? [en.arrival.x, en.arrival.y + 0.5] : [en.arrival.x + 0.5, en.arrival.y];
  ok(edge[0] === en.x && edge[1] === en.y, `${id}/${en.id}: saapumisruutu on heti oviaukon sisäpuolella (oven keskikohta ruudun takareunalla)`);
}
ok(ISO.DIRS.length === 8 && ISO.DIRS.every((d, i) => d.id === i) && ISO.FACING.E === 2 && ISO.FACING.S === 4, 'yhtenäinen 8 suunnan numerointi 0–7');
// 3) Seinät ovien kanssa: ei limityksiä, ei lattian päällä, kohdistus ennallaan
for (const id of DOOR_ROOMS) {
  const b = build(byId(id)), seen = new Set(); let dup = 0, over = 0;
  for (const e of b.w.filter(e => e.visible)) for (const [x, y] of ISO.wallPixels(e)) {
    const k = x + ',' + y; if (seen.has(k)) dup++; seen.add(k);
    const t = ISO.toTile(x + 0.5, y + 0.5, 0, 0, 0); if (b.r.has(t.x, t.y)) over++;
  }
  ok(!dup && !over, `${id}: oviseinät eivät limity (${dup}) eivätkä peitä lattiaa (${over})`);
  const plainIds = b.w.filter(e => e.visible && !e.door).length, doorIds = b.w.filter(e => e.door).length;
  ok(doorIds === byId(id).doors.length && plainIds + doorIds === b.w.filter(e => e.visible).length, `${id}: ovi vain määritellyissä paloissa (${doorIds})`);
}
{ const b = build(byId('ovi_kaukopaa')); ok(b.w.find(e => e.id === 'R4,0').door === 'n', 'kaukopään ovi: ei sivupintaa, koska takana ei ole seinää'); }
{ for (const id of ['ovi_kulma', 'ovi_kulma2']) { const b = build(byId(id)); ok(b.w.filter(e => e.door).every(e => e.door === 'j') && b.entrances.length === 1, `${id}: sisäkulman vieressä sivupinta (kulmakappale)`); } }
// kynnys ei ole käveltävä ruutu: ruutumäärä ei muutu, eikä yksikään kynnyspikseli tunnistu ruuduksi
for (const id of DOOR_ROOMS) {
  const b = build(byId(id)), plain = new ISO.Room({ heightmap: byId(id).heightmap }); let sillPick = 0;
  for (const e of b.w.filter(e => e.door)) { const p = ISO.toScreen(e.x, e.y, 0, 0, 0); for (const [x, y, c] of ISO.wallShape(e.side, e.openNear, e.openFar, e.door).cls) if (c === 'sill') { const t = ISO.toTile(p.x - 32 + x + 0.5, p.y + y + 0.5, 0, 0, 0); if (b.r.has(t.x, t.y)) sillPick++; } }
  ok(b.r.count === plain.count && sillPick === 0, `${id}: kynnys ei ole käveltävä ruutu (ruutuja ${b.r.count}, kynnyksestä tunnistuvia ${sillPick})`);
}
console.log(`ovitestit: ${pass} ok, ${fail} virhettä`); process.exit(fail ? 1 : 0);
