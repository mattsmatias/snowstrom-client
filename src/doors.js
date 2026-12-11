/* Vaihe 3 – sisäänkäynnit (oviaukot). Huonedata kertoo ovet: def.doors = [{ id, wall: 'L0,2' | 'R3,0', target }].
 *
 * Jokaisesta sisäänkäynnistä muodostetaan tiedot:
 *   id          yksilöllinen tunniste
 *   wallId      seinäelementin tunniste (side + x,y)
 *   x, y, z     oviaukon keskikohta maailmakoordinaateissa (ruudun reunan keskipiste), z = lattian korkeus
 *   side        'L' (vasen seinä, aukko katsoo +x) tai 'R' (oikea seinä, aukko katsoo +y)
 *   arrival     saapumisruutu {x, y, z}: lattiaruutu heti oviaukon sisäpuolella (ruutu, jonka reunassa ovi on)
 *   facing      hahmon katselusuunta saapuessa, ISO.DIRS-numeroinnilla; aina huoneeseen päin (seinästä poispäin)
 *   target      kohdehuoneen tunniste tai null (huoneesta toiseen siirtymistä ei vielä toteuteta)
 *
 * Kahdeksan suunnan numerointi (yhteinen koko pelille), maailmakoordinaateissa ja ruudulla:
 *   0 = −y (ylös oikealle)   1 = +x −y (oikealle)   2 = +x (alas oikealle)   3 = +x +y (alas)
 *   4 = +y (alas vasemmalle) 5 = −x +y (vasemmalle) 6 = −x (ylös vasemmalle) 7 = −x −y (ylös)
 *
 * ENSIMMÄISEN VERSION TARKOITUKSELLISET SIJOITTELURAJOITUKSET – virheellinen ovi hylätään validointivirheellä:
 *   1. tunniste puuttuu tai on jo käytössä
 *   2. seinäelementtiä ei ole huonedatassa
 *   3. seinäelementti on piilotettu
 *   4. seinäpalassa on jo ovi (kaksi ovea samassa palassa)
 *   5. ovi on suoraan ulkokulmassa (pala liittyy toisen suunnan seinän päähän)
 *   6. ovi on samalla seinälinjalla vierekkäisen oven kanssa (aukot yhdistyisivät yhdeksi leveäksi aukoksi)
 *   7. kahdella sisäänkäynnillä olisi sama saapumisruutu (esim. molemmat sisäkulman palat)
 * Leveitä pariovia ei vielä tueta: jokainen sisäänkäynti on yhden ruudun levyinen.
 * Hylätty ovi ei vaikuta seinän grafiikkaan. Kynnys on seinägrafiikkaa, ei käveltävä ruutu. */
(function (ISO) {
  'use strict';
  ISO.DIRS = [
    { id: 0, dx: 0, dy: -1, name: '−y' }, { id: 1, dx: 1, dy: -1, name: '+x −y' }, { id: 2, dx: 1, dy: 0, name: '+x' }, { id: 3, dx: 1, dy: 1, name: '+x +y' },
    { id: 4, dx: 0, dy: 1, name: '+y' }, { id: 5, dx: -1, dy: 1, name: '−x +y' }, { id: 6, dx: -1, dy: 0, name: '−x' }, { id: 7, dx: -1, dy: -1, name: '−x −y' }];
  ISO.FACING = { N: 0, NE: 1, E: 2, SE: 3, S: 4, SW: 5, W: 6, NW: 7 };
  // seinän normaali huoneeseen päin: vasen seinä +x, oikea seinä +y
  const INWARD = { L: ISO.FACING.E, R: ISO.FACING.S };
  const lineNeighbours = (e, byId) => e.side === 'L'
    ? [byId.get('L' + e.x + ',' + (e.y - 1)), byId.get('L' + e.x + ',' + (e.y + 1))]
    : [byId.get('R' + (e.x - 1) + ',' + e.y), byId.get('R' + (e.x + 1) + ',' + e.y)];

  ISO.buildEntrances = function (room, walls) {
    const out = [], errors = [], byId = new Map(walls.map(e => [e.id, e])), ids = new Set(), used = new Map(), arrivals = new Map();
    for (const d of room.doorDefs || []) {
      const err = msg => errors.push({ door: d.id || null, wall: d.wall, message: msg });
      if (!d.id) { err('oven tunniste puuttuu'); continue; }
      if (ids.has(d.id)) { err(`ovi ${d.id}: tunniste on jo käytössä`); continue; }
      const e = byId.get(d.wall);
      if (!e) { err(`ovi ${d.id}: seinäelementtiä ${d.wall} ei ole huonedatassa`); continue; }
      if (!e.visible) { err(`ovi ${d.id}: seinäelementti ${d.wall} on piilotettu`); continue; }
      if (used.has(e.id)) { err(`ovi ${d.id}: seinäpalassa ${d.wall} on jo ovi ${used.get(e.id)}`); continue; }
      const outer = e.side === 'L' ? byId.get('R' + (e.x - 1) + ',' + (e.y + 1)) : byId.get('L' + (e.x + 1) + ',' + (e.y - 1));
      if (outer && outer.visible) { err(`ovi ${d.id}: seinäpala ${d.wall} on ulkokulmassa (liittyy seinään ${outer.id})`); continue; }
      const adj = lineNeighbours(e, byId).find(n => n && used.has(n.id));
      if (adj) { err(`ovi ${d.id}: vierekkäinen ovi ${used.get(adj.id)} samalla seinälinjalla (${adj.id}) – leveitä aukkoja ei vielä tueta`); continue; }
      const t = room.get(e.x, e.y);
      if (!t) { err(`ovi ${d.id}: saapumisruutua ${e.x},${e.y} ei ole`); continue; }
      const ak = t.x + ',' + t.y;
      if (arrivals.has(ak)) { err(`ovi ${d.id}: saapumisruutu ${ak} on jo oven ${arrivals.get(ak)} käytössä`); continue; }
      ids.add(d.id); used.set(e.id, d.id); arrivals.set(ak, d.id);
      out.push({
        id: d.id, wallId: e.id, side: e.side,
        x: e.side === 'L' ? e.x : e.x + 0.5, y: e.side === 'L' ? e.y + 0.5 : e.y, z: t.z,
        arrival: { x: t.x, y: t.y, z: t.z },
        facing: INWARD[e.side],
        target: d.target == null ? null : d.target
      });
    }
    // ovityyppi grafiikalle: sivupinta ('j'), paitsi paljaassa kaukopäässä, jossa takana ei ole seinää ('n')
    for (const w of walls) delete w.door;
    for (const en of out) { const e = byId.get(en.wallId); e.door = e.openFar ? 'n' : 'j'; }
    return { entrances: out, errors };
  };
})(window.ISO = window.ISO || {});
