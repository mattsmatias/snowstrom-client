/* Vaihe 2 – modulaarinen seinäjärjestelmä.
 * Seinät lasketaan huonedatasta automaattisesti, eikä mitään huonekohtaista kuvaa piirretä.
 *   - Vasen seinäelementti (side 'L') on ruudun (x, y) vasemmassa yläreunassa, kun samalla rivillä
 *     ei ole ruutua sen takana (x' < x). Se katsoo +x-suuntaan ja on vaaleampi.
 *   - Oikea seinäelementti (side 'R') on ruudun (x, y) oikeassa yläreunassa, kun samassa sarakkeessa
 *     ei ole ruutua sen takana (y' < y). Se katsoo +y-suuntaan ja on hieman tummempi.
 *   - Seinä on aina olemassa huonedatassa. Jos sen linja peittäisi käveltävää lattiaa, se vain piilotetaan
 *     renderöinnissä (visible = false). Huoneen eteen ei tehdä etuseiniä.
 * Yksi elementti = yhden ruudun reuna = 32 px:n leveä pystysuora seinäpala. Vierekkäiset palat
 * jatkuvat toisistaan saumatta, joten palojen väliin ei tule pystyviivoja.
 * Paljaissa päissä näkyy seinän paksuus päätypintana. Sisä- ja ulkokulmissa palat kohtaavat suoraan.
 * Pikselit valitaan samalla pikselikeskipistesäännöllä kuin lattiassa: seinä alkaa täsmälleen lattian
 * reunan yläpuolelta. Väliin ei jää rakoa, eikä seinä mene lattian päälle.
 * Tulevaa varten (ei toteutettu): jokaisella elementillä on id ja tyhjä items-lista oville, ikkunoille
 * ja seinätavaroille, ja wallPoint(elementti, u, h) antaa kohdan seinäpinnalta. */
(function (ISO) {
  'use strict';
  const W = () => ISO.TILE_WIDTH, H = () => ISO.TILE_HEIGHT;
  // Seinäelementit huoneelle. Olemassaolo ja näkyvyys erotetaan toisistaan:
  //   kaikki palautetut elementit ovat huonedatan seiniä, visible kertoo, piirretäänkö pala.
  // Seinälinja (saman suunnan peräkkäiset palat samalla suoralla) piilotetaan kokonaan, jos jokin sen pala
  // peittäisi käveltävää lattiaa. Näin syvennyksiin ja ulokkeisiin ei jää irrallisia seinätynkiä.
  ISO.buildWalls = function (room) {
    const els = [];
    for (const t of room.list) {
      if (![...Array(t.x)].some((_, i) => room.has(i, t.y))) els.push({ side: 'L', x: t.x, y: t.y, z: t.z, items: [] });
      if (![...Array(t.y)].some((_, i) => room.has(t.x, i))) els.push({ side: 'R', x: t.x, y: t.y, z: t.z, items: [] });
    }
    const at = new Map(els.map(e => [e.side + e.x + ',' + e.y, e]));
    for (const e of els) { e.id = e.side + e.x + ',' + e.y; e.covers = ISO.wallCoversFloor(room, e); e.visible = true; e.hiddenReason = null; }
    // linjat: L = sama x ja peräkkäiset y, R = sama y ja peräkkäiset x
    for (const e of els) {
      if (e.run) continue;
      const run = [e], step = e.side === 'L' ? [0, 1] : [1, 0];
      for (const d of [1, -1]) { let n = 1, q; while ((q = at.get(e.side + (e.x + step[0] * d * n) + ',' + (e.y + step[1] * d * n)))) { run.push(q); n++; } }
      const hide = run.some(q => q.covers);
      for (const q of run) { q.run = e.id; if (hide) { q.visible = false; q.hiddenReason = q.covers ? 'peittäisi lattiaa' : 'samalla linjalla oleva pala peittäisi lattiaa'; } }
    }
    // paljaat päät näkyvistä paloista: päätepisteet maailman kulmapisteinä, L = (x, y+1)–(x, y), R = (x, y)–(x+1, y)
    const deg = new Map(), k = (x, y) => x + ',' + y, inc = (x, y) => deg.set(k(x, y), (deg.get(k(x, y)) || 0) + 1);
    for (const e of els) if (e.visible) { if (e.side === 'L') { inc(e.x, e.y + 1); inc(e.x, e.y); } else { inc(e.x, e.y); inc(e.x + 1, e.y); } }
    for (const e of els) {
      if (!e.visible) { e.openNear = e.openFar = false; continue; }
      if (e.side === 'L') { e.openNear = deg.get(k(e.x, e.y + 1)) === 1; e.openFar = deg.get(k(e.x, e.y)) === 1; }   // near = katsojaa kohti oleva pää (päätypinta näkyy)
      else { e.openNear = deg.get(k(e.x + 1, e.y)) === 1; e.openFar = deg.get(k(e.x, e.y)) === 1; }                 // far = poispäin katsova pää (päätypinta ei näy)
    }
    // piirtojärjestys takaa eteen, kuten lattiassa
    return els.sort((a, b) => (a.x + a.y) - (b.x + b.y) || a.x - b.x);
  };
  // Elementin pikselit maailmakoordinaatteina (origo = ruudun 0,0 yläkärki); käytetään peittotarkistukseen
  ISO.wallPixels = function (e) {
    const spr = ISO.wallShape(e.side, e.openNear, e.openFar, e.door), p = ISO.toScreen(e.x, e.y, e.z, 0, 0), out = [];
    for (const [x, y] of spr.pts) out.push([p.x - W() / 2 + x, p.y + y]);
    return out;
  };
  // Peittäisikö pala käveltävää lattiaa. Lattialaatan jatke pään alla on lattian tason alapuolella, joten se ei peitä lattiaa.
  ISO.wallCoversFloor = function (room, e) {
    const sh = ISO.wallShape(e.side, true, false), p = ISO.toScreen(e.x, e.y, e.z, 0, 0);
    for (const [x, y, c] of sh.cls) {
      if (c === 'slab' || c === 'slabLine') continue;
      const t = ISO.toTile(p.x - W() / 2 + x + 0.5, p.y + y + 0.5, 0, 0, 0); if (room.has(t.x, t.y)) return true;
    }
    return false;
  };
  // Tuleville seinätavaroille: piste seinäpinnalla, u = 0..1 elementin pituudella, h = korkeus lattiasta (px)
  ISO.wallPoint = function (e, u, h, originX, originY) {
    const p = ISO.toScreen(e.x, e.y, e.z, originX, originY);
    return e.side === 'L' ? { x: p.x - W() / 2 + u * W() / 2, y: p.y + H() / 2 - u * H() / 2 - h } : { x: p.x + u * W() / 2, y: p.y + u * H() / 2 - h };
  };

  /* Seinäpalan muoto ruudun koordinaateissa (ruudun vasen kärki x = 0, yläkärki (32, 0)).
   * Pikseli kuuluu palaan, kun sen keskipiste on muodon sisällä. Vasen pala lasketaan suoraan;
   * oikea pala on sen peilikuva (x -> 63 - x), koska geometria on symmetrinen. Luokat:
   * 'face' seinäpinta, 'base' jalkalista, 'cap' yläreuna, 'end' päätypinta, 'endBase', 'line' ääriviiva,
   * 'slab' / 'slabLine' lattialaatan paksuus seinän paljaan pään alla,
   * oviaukossa lisäksi 'jamb' (aukon sivupinta) ja 'sill' (kynnys = aukon pohja seinän paksuudella). */
  const shapeCache = {};
  ISO.wallShape = function (side, openNear, openFar, door) {
    const key = side + +openNear + +openFar + (door || ''); if (shapeCache[key]) return shapeCache[key];   // door: 'j' = ovi ja sivupinta, 'n' = ovi ilman sivupintaa (paljas kaukopää)
    const WH = ISO.WALL_HEIGHT, T = ISO.WALL_THICKNESS, B = ISO.BASEBOARD_HEIGHT, cls = new Map();
    const put = (px, py, c) => cls.set(px + ',' + py, c);
    for (let px = -T; px < W() / 2; px++) {
      const X = px + 0.5;
      if (px >= 0) {
        const yb = H() / 2 - X / 2;                                   // lattian reunaviiva tässä sarakkeessa
        const capTop = yb - WH - T;
        for (let py = Math.floor(capTop); py < Math.ceil(yb); py++) {
          const Y = py + 0.5; if (Y < capTop || Y >= yb) continue;
          if (Y < yb - WH) {                                           // kansi
            const first = Y - capTop < 1, last = yb - WH - Y <= 1;
            put(px, py, first || last ? 'line' : 'cap');
          } else put(px, py, Y >= yb - B ? 'base' : 'face');
        }
      } else if (openNear) {                                           // näkyvä päätypinta lähemmässä päässä
        const d = -X;                                                  // etäisyys pään reunasta taaksepäin
        const capTop = H() / 2 - X / 2 - WH - T, endTop = H() / 2 - WH + X / 2, endBot = H() / 2 + X / 2;
        for (let py = Math.floor(capTop) - 1; py < Math.ceil(endBot) + 1; py++) {
          const Y = py + 0.5; if (Y < capTop || Y >= endBot) continue;
          let c;
          if (Y < endTop) c = Y - capTop < 1 ? 'line' : 'cap';
          else c = (Y - endTop < 1 || endBot - Y <= 1 || px === -T) ? 'line' : Y >= endBot - B ? 'endBase' : 'end';
          put(px, py, c);
        }
        // lattialaatan paksuus jatkuu seinän pään alla: seinä seisoo laatan päällä, eikä pään alle jää lovea
        const FT = ISO.FLOOR_THICKNESS;
        for (let py = Math.floor(endBot) - 1; py < Math.ceil(endBot + FT) + 1; py++) {
          const Y = py + 0.5; if (Y < endBot || Y >= endBot + FT) continue;
          put(px, py, px === -T || endBot + FT - Y <= 1 ? 'slabLine' : 'slab');
        }
      }
    }
    // kauemman pään kansi: kansi päättyy pään reunaviivaan, joka kulkee kannen etukulmasta (32, -WH) taaksepäin 2:1.
    // Viivan yläpuolelle jäävä kolmio poistetaan (siellä olisi poispäin katsova, näkymätön päätypinta).
    if (openFar) for (const [k] of [...cls]) {
      const [px, py] = k.split(',').map(Number), X = px + 0.5, Y = py + 0.5, yb = H() / 2 - X / 2;
      if (Y < yb - WH && Y < -WH - (W() / 2 - X) / 2) cls.delete(k);
    }
    // kaukopään ääriviivat: rajatun kannen yläreuna ja pään pystyreuna (viimeinen sarake), kuten lähipäässä
    if (openFar) {
      const tops = new Map();
      for (const [k] of cls) { const [px, py] = k.split(',').map(Number); if (px >= W() / 2 - T && (!tops.has(px) || py < tops.get(px))) tops.set(px, py); }
      for (const [px, py] of tops) cls.set(px + ',' + py, 'line');
      for (const [k] of [...cls]) { const [px] = k.split(',').map(Number); if (px === W() / 2 - 1) cls.set(k, 'line'); }
    }
    if (door) cutDoor(cls, openNear, openFar || door === 'n');
    let pts = [...cls].map(([k, c]) => { const [x, y] = k.split(',').map(Number); return [x, y, c]; });
    if (side === 'R') pts = pts.map(([x, y, c]) => [W() - 1 - x, y, c]);
    return (shapeCache[key] = { pts: pts.map(p => [p[0], p[1]]), cls: pts });
  };
  /* Vaihe 3 – oviaukko seinäpalassa (vasen pala; oikea saadaan peilaamalla).
   * Aukko on palan koko leveys (ruudun reuna: 32 px vaakaan, 16 px pystyyn) ja DOOR_HEIGHT korkea lattiasta.
   * Aukko leikataan seinästä, joten sen läpi näkyy tausta (musta). Seinän paksuus näkyy aukossa oikeassa perspektiivissä:
   *   - kynnys: aukon pohja seinän paksuuden matkalta (katsoo ylös, lattian väri), takareunassa 1 px viiva
   *   - sivupinta: kaukaisemman pään pinta, joka katsoo katsojaan päin (+y vasemmassa seinässä),
   *     näkyy aukon oikeassa reunassa 8 px leveänä, takareunassa 1 px viiva. Lähemmän pään pinta katsoo poispäin, eikä se näy.
   *   - yläpinta (aukon katto) katsoo alas, eikä se näy ylhäältä katsottaessa
   *   - aukon yläpuolelle jää seinäpintaa (WALL_HEIGHT − DOOR_HEIGHT = 24 px), alareuna 1 px viiva
   *   - jalkalista poistuu vain aukon kohdalta
   *   - aukon lähempi pystyreuna on 1 px viiva (lähisivupinta näkyy sivuttain); kaukaisempi reuna on sivupinnan takaviiva
   * Paljaassa lähipäässä päätypinta katkeaa oven korkeudelle ja kynnys jatkuu pään ohi. Paljaassa kaukopäässä
   * sivupintaa ei ole, koska siellä ei ole seinämateriaalia. */
  function cutDoor(cls, openNear, openFar) {
    const WH = ISO.WALL_HEIGHT, DH = ISO.DOOR_HEIGHT, T = ISO.WALL_THICKNESS, half = W() / 2;
    const del = [];
    for (const [k, c] of cls) {
      const [px, py] = k.split(',').map(Number), X = px + 0.5, Y = py + 0.5;
      if (px >= 0) { const yb = H() / 2 - X / 2; if (Y >= yb - DH && Y < yb && c !== 'cap') del.push(k); }
      else { const endBot = H() / 2 + X / 2; if (Y >= endBot - DH && Y < endBot) del.push(k); }   // laatan paksuus pään alla säilyy
    }
    for (const k of del) cls.delete(k);
    const put = (px, py, c) => cls.set(px + ',' + py, c);
    for (let px = openNear ? -T : 0; px < half; px++) {
      const X = px + 0.5;
      if (px >= 0) {
        const yb = H() / 2 - X / 2, tmax = Math.min(1, (half - X) / T), sillTop = yb - T * tmax, jambBot = (X - half) / 2;
        for (let py = Math.floor(yb - DH - 2); py < Math.ceil(yb); py++) {
          const Y = py + 0.5;
          if (Y >= yb - DH - 1 && Y < yb - DH) put(px, py, 'line');                                  // aukon yläreuna
          else if (Y >= yb - DH && Y < yb) {
            if (Y >= sillTop) put(px, py, Y - sillTop < 1 && X < half - T ? 'line' : 'sill');          // kynnys
            else if (px === 0 && !openNear) put(px, py, 'line');                                       // aukon lähempi pystyreuna: lähisivupinta näkyy sivuttain 1 px viivana
            else if (!openFar && X >= half - T && Y < jambBot) put(px, py, px === half - T ? 'line' : 'jamb');   // sivupinta
          }
        }
      } else {   // paljas lähipää: päätypinta oven yläpuolella, kynnys jatkuu pään ohi
        const yb = H() / 2 - X / 2, endBot = H() / 2 + X / 2;
        for (let py = Math.floor(endBot - DH - 2); py < Math.ceil(endBot); py++) {
          const Y = py + 0.5;
          if (Y >= endBot - DH - 1 && Y < endBot - DH) put(px, py, 'line');
          else if (Y >= yb - T && Y < endBot) put(px, py, Y - (yb - T) < 1 ? 'line' : 'sill');
        }
      }
    }
  }
  // Uudelleenkäytettävät seinäspritet: kaksi suuntaa × päätyvariantit, luodaan tarpeen mukaan
  const PAD_X = ISO.WALL_THICKNESS + 1, PAD_Y = 0;
  const sprCache = {};
  ISO.wallSprite = function (side, openNear, openFar, door) {
    const key = side + +openNear + +openFar + (door || ''); if (sprCache[key]) return sprCache[key];
    const C = ISO.WALL_COLORS, s = ISO.wallShape(side, openNear, openFar, door), top = -(ISO.WALL_HEIGHT + ISO.WALL_THICKNESS) - 8;
    const c = document.createElement('canvas'); c.width = W() + 2 * PAD_X; c.height = H() - top + 8; const g = c.getContext('2d');
    const col = { face: side === 'L' ? C.left : C.right, base: side === 'L' ? C.baseLeft : C.baseRight,
      end: side === 'L' ? C.right : C.left, endBase: side === 'L' ? C.baseRight : C.baseLeft, cap: C.cap, line: C.outline,   // päätypinta katsoo vastakkaiseen suuntaan
      jamb: side === 'L' ? C.right : C.left, sill: ISO.COLORS.floor,
      slab: side === 'L' ? ISO.COLORS.sideLeft : ISO.COLORS.sideRight, slabLine: ISO.COLORS.sideLine };   // oviaukon sivupinta kuten päätypinta, kynnys lattian värinen; laatan reuna seinän pään alla
    for (const [x, y, k] of s.cls) { g.fillStyle = col[k]; g.fillRect(x + PAD_X, y - top, 1, 1); }
    return (sprCache[key] = { canvas: c, dx: -PAD_X, dy: top });
  };
  // Seinien rajat maailmakoordinaateissa (puskurin koon laskentaan)
  ISO.wallBounds = function (els) {
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const e of els) for (const [x, y] of ISO.wallPixels(e)) { l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
    return { l, r, t, b };
  };
})(window.ISO = window.ISO || {});
