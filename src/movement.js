/* Kävely: reitinhaku ruutuja pitkin ja liike ruudusta toiseen.
 * - Habbo-tyyli: 8 suuntaa, vinoaskeleet ensin, 0,5 s / askel (myös vino), vinoon yhden esteen kulman ohi muttei kahden välistä.
 * - Esteet: puuttuvat ruudut, tile.blocked (tulevat huonekalut) ja muiden hahmojen ruudut (myös niiden seuraava askel).
 * - Askeleen kesto = askeleen pituus ruudulla / ISO.WALK.pxPerSecond, joten hahmo liikkuu ruudulla yhtä nopeasti joka suuntaan.
 * - Kävellessä tila on 'walk', animaatio etenee ISO.WALK.fps:n mukaan ja hahmo katsoo kulkusuuntaan; perillä 'idle'.
 * - Uusi kohde kesken kävelyn: nykyinen askel kävellään loppuun ja reitti lasketaan uudelleen siitä ruudusta.
 * Hahmo: { x, y } = ruutu, jossa se seisoo tai josta askel alkoi; kävellessä { fx, fy } = sijainti liukulukuina. */
(function (ISO) {
  'use strict';
  const DIRV = ISO.DIRS.map(d => [d.dx, d.dy]);
  const dirIndex = (dx, dy) => ISO.DIRS.findIndex(d => d.dx === Math.sign(dx) && d.dy === Math.sign(dy));
  ISO.dirIndex = dirIndex;

  /* Habbo-tyylinen reitinhaku:
   * - jokainen askel (suora tai vino) maksaa saman verran, koska jokainen askel kestää saman ajan
   * - lyhimmistä reiteistä valitaan se, jossa vinoaskeleet otetaan ensin ja suorat lopuksi
   * - vinoon pääsee yhden esteen kulman ohi, mutta ei kahden vinottain olevan esteen välistä
   * Palauttaa ruudut alusta (pois lukien) maaliin, tai null jos reittiä ei ole. */
  ISO.findPath = function (room, from, to, blocked) {
    const free = (x, y) => { const t = room.get(x, y); return !!t && !t.blocked && !(blocked && blocked.has(x + ',' + y)); };
    if (from.x === to.x && from.y === to.y) return [];
    if (!free(to.x, to.y)) return null;
    const key = (x, y) => x + ',' + y;
    const canStep = (x, y, dx, dy) => free(x + dx, y + dy) && !(dx && dy && !free(x + dx, y) && !free(x, y + dy));
    // 1) askeleet maaliin jokaisesta ruudusta (leveyshaku maalista; askeleet ovat symmetrisiä)
    const dist = new Map([[key(to.x, to.y), 0]]); let q = [to];
    while (q.length && !dist.has(key(from.x, from.y))) {
      const nq = [];
      for (const c of q) for (const [dx, dy] of DIRV) {
        const nx = c.x + dx, ny = c.y + dy, nk = key(nx, ny);
        if (dist.has(nk)) continue;
        const startOk = nx === from.x && ny === from.y;          // lähtöruutu ei ole este itselleen
        if (!startOk && !free(nx, ny)) continue;
        if (dx && dy && !free(nx, c.y) && !free(c.x, ny)) continue;   // kahden vinottain olevan esteen välistä ei mennä
        dist.set(nk, dist.get(key(c.x, c.y)) + 1); nq.push({ x: nx, y: ny });
      }
      q = nq;
    }
    if (!dist.has(key(from.x, from.y))) return null;
    // 2) kuljetaan lähdöstä aina ruutuun, joka on askeleen lähempänä: vino ensin, sitten suora
    const path = []; let x = from.x, y = from.y, d = dist.get(key(x, y));
    while (d > 0) {
      let best = null, bs = -Infinity;
      for (const [dx, dy] of DIRV) {
        if (dist.get(key(x + dx, y + dy)) !== d - 1 || !canStep(x, y, dx, dy)) continue;
        // suoraan kohti maalia (vino niin kauan kuin molemmat erot jäljellä), muuten lähimmäs maalia
        const direct = dx === Math.sign(to.x - x) && dy === Math.sign(to.y - y);
        const sc = (direct ? 1000 : 0) + (dx && dy ? 10 : 0) - Math.hypot(to.x - x - dx, to.y - y - dy);
        if (sc > bs) { bs = sc; best = [dx, dy]; }
      }
      if (!best) return null;
      x += best[0]; y += best[1]; d--; path.push({ x, y });
    }
    return path;
  };

  // Muiden hahmojen varaamat ruudut (nykyinen ja meneillään olevan askeleen kohde)
  function occupied(actors, me) {
    const s = new Set();
    for (const a of actors) if (a !== me) { s.add(a.x + ',' + a.y); if (a.step) s.add(a.step.x + ',' + a.step.y); }
    return s;
  }
  // Aseta kohde. Palauttaa true, jos reitti löytyi (tai hahmo on jo perillä).
  ISO.walkTo = function (room, actors, a, to) {
    if (a.step) { a.goal = { x: to.x, y: to.y }; return true; }      // jatketaan askeleen jälkeen
    const path = ISO.findPath(room, a, to, occupied(actors, a));
    if (!path) return false;
    a.goal = { x: to.x, y: to.y }; a.path = path; if (!path.length) { a.goal = null; }
    return true;
  };
  // Palvelimen askel (online): hahmo lähtee ruudusta x,y ruutuun nx,ny nyt. Kesken oleva askel hypätään loppuun.
  ISO.netStep = function (a, x, y, nx, ny, dir) {
    a.net = true; a.netStop = null; a.x = x; a.y = y; a.step = { x: nx, y: ny }; a.t = 0; a.dir = dir; a.state = 'walk'; a.path = []; a.goal = null;
  };
  // Palvelimen pysähdys: kesken oleva askel kävellään loppuun, sitten seisotaan ruudussa x,y suuntaan dir.
  ISO.netStop = function (a, stop) {
    a.net = true; if (stop) a.netStop = stop;
    if (a.step) return;                                                  // askeleen loputtua (updateWalkers)
    const s = a.netStop || { x: a.x, y: a.y, dir: a.dir };
    a.x = s.x; a.y = s.y; a.dir = s.dir; a.state = 'idle'; a.frame = 0; a.anim = 0; a.netStop = null; a.fx = a.fy = undefined; a.path = []; a.goal = null;
  };
  // Etene dt sekuntia. Palauttaa true, jos jokin hahmo liikkuu yhä (animaatiosilmukka jatkuu).
  ISO.updateWalkers = function (room, actors, dt) {
    let moving = false;
    for (const a of actors) {
      if (!a.step && a.path && a.path.length) {
        const n = a.path[0];
        if (occupied(actors, a).has(n.x + ',' + n.y)) {                 // joku tuli eteen: lasketaan uusi reitti
          const p = a.goal && ISO.findPath(room, a, a.goal, occupied(actors, a)); a.path = p || []; if (!p) a.goal = null;
          if (!a.path.length) { a.state = 'idle'; continue; }
        }
        a.step = a.path.shift(); a.t = 0; a.dir = dirIndex(a.step.x - a.x, a.step.y - a.y); a.state = 'walk';
      }
      if (a.step) {
        moving = true; a.t += dt; a.anim = (a.anim || 0) + dt;
        const T = ISO.stepSeconds(a.step.x - a.x, a.step.y - a.y), k = Math.min(1, a.t / T);
        a.fx = a.x + (a.step.x - a.x) * k; a.fy = a.y + (a.step.y - a.y) * k;
        a.frame = Math.floor(a.anim * ISO.WALK.fps);
        if (k >= 1 && a.net) {                                           // verkkohahmo: seuraava askel tulee palvelimelta
          a.x = a.step.x; a.y = a.step.y; a.step = null; a.fx = a.fy = undefined; a.path = [];
          if (a.netStop) ISO.netStop(a);                                  // muuten odottaa seuraavaa askelta kävelyasennossa
          continue;
        }
        if (k >= 1) {                                                    // askel valmis
          a.x = a.step.x; a.y = a.step.y; a.step = null; a.fx = a.fy = undefined; const rest = a.t - T;
          if (a.goal && (a.goal.x !== (a.path.length ? a.path[a.path.length - 1].x : a.x) || a.goal.y !== (a.path.length ? a.path[a.path.length - 1].y : a.y))) {
            a.path = ISO.findPath(room, a, a.goal, occupied(actors, a)) || [];   // kohde vaihtui kesken askeleen
          }
          if (a.path && a.path.length) { a.t = rest; }
          else { a.state = 'idle'; a.frame = 0; a.anim = 0; a.goal = null; a.path = []; }
        }
      }
    }
    return moving;
  };
})(window.ISO = window.ISO || {});
