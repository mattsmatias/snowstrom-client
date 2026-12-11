/* Huonemalli. Huone määritellään datana korkeuskarttana (rivi = y, sarake = x):
 *   '0'–'9' = lattiaruutu korkeudella z,  'x' = ei ruutua (aukko / huoneen ulkopuoli).
 * Näin samaan malliin mahtuvat suorakaiteet, L-muodot ja puuttuvat ruudut ilman uutta kuvaa.
 * Rakenne on valmiina myöhemmille vaiheille: tile-olioissa on paikka esteille ja sisällölle,
 * neighbours() antaa 8 suunnan naapurit pathfindingia varten. */
(function (ISO) {
  'use strict';
  class Room {
    constructor(def) {
      this.id = def.id; this.name = def.name; this.doorDefs = def.doors || [];   // vaihe 3: ovet (ks. doors.js)
      const rows = (Array.isArray(def.heightmap) ? def.heightmap : def.heightmap.trim().split(/\s*\n\s*/)).map(r => r.trim());
      this.height = rows.length; this.width = Math.max(...rows.map(r => r.length));
      this.tiles = new Map(); this.list = [];
      rows.forEach((row, y) => [...row].forEach((ch, x) => {
        if (!/[0-9]/.test(ch)) return;
        const t = { x, y, z: +ch, blocked: false, items: [] };   // blocked/items: tulevat esteet ja huonekalut
        this.tiles.set(Room.key(x, y), t); this.list.push(t);
      }));
      // syvyysjärjestys: takaa eteen (x + y kasvaa ruudulla alaspäin), tasapelissä x
      this.list.sort((a, b) => (a.x + a.y) - (b.x + b.y) || a.x - b.x);
    }
    static key(x, y) { return x + ',' + y; }
    get(x, y) { return this.tiles.get(Room.key(x, y)) || null; }
    has(x, y) { return this.tiles.has(Room.key(x, y)); }
    get count() { return this.list.length; }
    neighbours(x, y) {
      const out = [];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const t = this.get(x + dx, y + dy); if (t) out.push(t); }
      return out;
    }
  }
  const rect = (w, h) => Array.from({ length: h }, () => '0'.repeat(w));
  ISO.Room = Room;
  ISO.ROOMS = [
    { id: '3x3', name: '3×3', heightmap: rect(3, 3) },
    { id: '5x5', name: '5×5', heightmap: rect(5, 5) },
    { id: '8x8', name: '8×8', heightmap: rect(8, 8) },
    { id: '10x10', name: '10×10', heightmap: rect(10, 10) },
    { id: '10x15', name: '10×15', heightmap: rect(10, 15) },
    { id: '20x20', name: '20×20', heightmap: rect(20, 20) },
    { id: 'L', name: 'L-muoto', heightmap: ['000000xxxx', '000000xxxx', '000000xxxx', '000000xxxx', '0000000000', '0000000000', '0000000000', '0000000000'] },
    { id: 'holes', name: 'Aukot', heightmap: ['00000000', '00000000', '00x00x00', '00000000', '000xx000', '000xx000', '00000000', 'x000000x'] },
    // vaihe 2: seinätestit – L, josta puuttuu etuoikea kulma, ja huone, jonka takaseinässä on ulkokulma
    { id: 'L2', name: 'L-muoto 2', heightmap: ['0000000000', '0000000000', '0000000000', '0000000000', '000000xxxx', '000000xxxx', '000000xxxx', '000000xxxx'] },
    { id: 'kulma', name: 'Ulkokulma', heightmap: ['xxxx0000', 'xxxx0000', '00000000', '00000000', '00000000', '00000000'] },
    // vaihe 2.1: uloke, syvennykset ja kaikki neljä seinän päätytilannetta
    { id: 'uloke', name: 'Uloke takana', heightmap: ['xx00xx', '000000', '000000', '000000'] },
    { id: 'syvennys', name: 'Syvennys oikeassa seinässä', heightmap: ['000x00', '000x00', '000000', '000000'] },
    { id: 'syvennys2', name: 'Syvennys vasemmassa seinässä', heightmap: ['0000', '0000', '0000', 'xx00', '0000', '0000'] },
    // vaihe 3: oviaukkojen testihuoneet (omat tunnisteet, jotta hyväksytyt huoneet pysyvät ennallaan)
    { id: 'ovi_vasen', name: 'Ovi vasemmassa seinässä', heightmap: rect(5, 5), doors: [{ id: 'd1', wall: 'L0,2', target: 'aula' }] },
    { id: 'ovi_oikea', name: 'Ovi oikeassa seinässä', heightmap: rect(5, 5), doors: [{ id: 'd1', wall: 'R2,0', target: null }] },
    { id: 'ovi_paaty', name: 'Ovet seinien päädyissä', heightmap: rect(5, 5), doors: [{ id: 'd1', wall: 'L0,4' }, { id: 'd2', wall: 'R4,0' }] },
    { id: 'ovi_kulma', name: 'Ovi sisäkulman vieressä (vasen seinä)', heightmap: rect(5, 5), doors: [{ id: 'd1', wall: 'L0,0' }] },
    { id: 'ovi_kulma2', name: 'Ovi sisäkulman vieressä (oikea seinä)', heightmap: rect(5, 5), doors: [{ id: 'd1', wall: 'R0,0' }] },
    { id: 'ovi_ulkokulma', name: 'Ovet ulkokulman lähellä', heightmap: ['xxxx0000', 'xxxx0000', '00000000', '00000000', '00000000', '00000000'], doors: [{ id: 'd1', wall: 'L4,0' }, { id: 'd2', wall: 'R2,2' }] },
    { id: 'ovi_kaukopaa', name: 'Ovi seinän kaukopäässä', heightmap: ['000x00', '000x00', '000000', '000000'], doors: [{ id: 'd1', wall: 'R4,0' }] },
    { id: 'ovi_L', name: 'Ovet L-huoneessa', heightmap: ['000000xxxx', '000000xxxx', '000000xxxx', '000000xxxx', '0000000000', '0000000000', '0000000000', '0000000000'], doors: [{ id: 'd1', wall: 'L0,6' }, { id: 'd2', wall: 'R3,0' }] },
    { id: 'ovi_L2', name: 'Ovet L-huoneessa 2', heightmap: ['0000000000', '0000000000', '0000000000', '0000000000', '000000xxxx', '000000xxxx', '000000xxxx', '000000xxxx'], doors: [{ id: 'd1', wall: 'L0,5' }, { id: 'd2', wall: 'R8,0' }] },
    { id: 'ovi_3x3', name: 'Ovi 3×3', heightmap: rect(3, 3), doors: [{ id: 'd1', wall: 'L0,1' }] },
    { id: 'ovi_10x15', name: 'Ovet 10×15', heightmap: rect(10, 15), doors: [{ id: 'd1', wall: 'L0,7' }, { id: 'd2', wall: 'R5,0' }] },
    { id: 'ovi_20x20', name: 'Ovet 20×20', heightmap: rect(20, 20), doors: [{ id: 'd1', wall: 'L0,10' }, { id: 'd2', wall: 'R10,0' }] }
  ];
})(window.ISO = window.ISO || {});
