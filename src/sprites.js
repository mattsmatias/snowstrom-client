/* Oma lattiasprite, piirretty pikseli kerrallaan (ei valmiita kuvia, ei Habbon grafiikkaa).
 * Ruudun muoto = ne 64×32-alueen pikselit, joiden keskipiste on vinoneliön sisällä.
 * Sama sääntö on käänteismuunnoksessa, joten piirto ja ruudun tunnistus vastaavat toisiaan pikselilleen,
 * ja ruudut täyttävät tason ilman päällekkäisyyttä tai aukkoja.
 * Rajaviivat: jokainen ruutu piirtää oman yläreunansa (1 px), alareuna piirretään vain huoneen reunalle. */
(function (ISO) {
  'use strict';
  const W = () => ISO.TILE_WIDTH, H = () => ISO.TILE_HEIGHT;
  const maskCache = {};
  // mask[py][px] = true, jos pikseli kuuluu ruutuun
  ISO.tileMask = function () {
    const k = W() + 'x' + H(); if (maskCache[k]) return maskCache[k];
    const m = [];
    for (let py = 0; py < H(); py++) { m[py] = []; for (let px = 0; px < W(); px++) m[py][px] = ISO.inDiamond(px + 0.5, py + 0.5, W() / 2, 0); }
    return (maskCache[k] = m);
  };
  const inM = (m, x, y) => y >= 0 && y < m.length && x >= 0 && x < m[0].length && m[y][x];
  // pikseliluokat: 'fill', 'top' (ylärajaviiva), 'bl' / 'br' (alareunat vasen/oikea)
  ISO.tilePixels = function () {
    const m = ISO.tileMask(), out = { fill: [], top: [], bl: [], br: [] };
    for (let y = 0; y < m.length; y++) for (let x = 0; x < m[0].length; x++) {
      if (!m[y][x]) continue;
      out.fill.push([x, y]);
      if (!inM(m, x, y - 1)) out.top.push([x, y]);
      if (!inM(m, x, y + 1)) (x < W() / 2 ? out.bl : out.br).push([x, y]);
    }
    return out;
  };
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function paint(c, pts, col, dy = 0) { const g = c.getContext('2d'); g.fillStyle = col; for (const [x, y] of pts) g.fillRect(x, y + dy, 1, 1); }
  // Uudelleenkäytettävät spritet (luodaan kerran)
  ISO.buildSprites = function () {
    const C = ISO.COLORS, P = ISO.tilePixels(), T = ISO.FLOOR_THICKNESS, w = W(), h = H();
    const s = {};
    s.floor = canvas(w, h); paint(s.floor, P.fill, C.floor); paint(s.floor, P.top, C.line);
    s.edgeL = canvas(w, h); paint(s.edgeL, P.bl, C.line);                     // vasen alareuna, kun naapuria (x, y+1) ei ole
    s.edgeR = canvas(w, h); paint(s.edgeR, P.br, C.line);                     // oikea alareuna, kun naapuria (x+1, y) ei ole
    // laatan paksuus: jokaiselle sarakkeelle T px lattian alareunan alle. Sarakkeet 0..31 = vasen pinta, 32..63 = oikea,
    // joten vierekkäisten reunaruutujen pinnat jatkuvat ilman aukkoa (reunasarake 0 / 63 käyttää viereisen sarakkeen korkeutta).
    const side = (x0, x1, col) => {
      const c = canvas(w, h + T), g = c.getContext('2d'), m = ISO.tileMask();
      for (let x = x0; x <= x1; x++) {
        const cx = Math.min(Math.max(x, 1), w - 2); let yb = h - 1; while (yb > 0 && !m[yb][cx]) yb--;
        if (cx !== x) yb--;                                    // kärkisarake: täytä myös kärkien väliin jäävä pikseli
        const seam = x === seamCol;                           // pystysauma ruudun reunassa (naapuriruudun pinta jatkuu tästä)
        g.fillStyle = seam ? C.sideLine : col; g.fillRect(x, yb + 1, 1, T - 1); g.fillStyle = C.sideLine; g.fillRect(x, yb + T, 1, 1);
      }
      return c;
    };
    let seamCol = 0; s.sideL = side(0, w / 2 - 1, C.sideLeft);
    seamCol = w - 1; s.sideR = side(w / 2, w - 1, C.sideRight);
    // korostus värittää vain ruudun pinnan: oma yläreunaviiva jää pois, joten ruudukon viivat pysyvät näkyvissä
    const topSet = new Set(P.top.map(p => p + '')), inner = P.fill.filter(p => !topSet.has(p + ''));
    s.hover = canvas(w, h); paint(s.hover, inner, C.hover);
    s.selected = canvas(w, h); paint(s.selected, inner, C.selected);
    return s;
  };
})(window.ISO = window.ISO || {});
