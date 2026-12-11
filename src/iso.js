/* Isometrinen projektio ja käänteinen muunnos.
 * (x, y, z) -> ruudun yläkärjen kuvapiste:
 *   screenX = originX + (x - y) * (TILE_WIDTH / 2)
 *   screenY = originY + (x + y) * (TILE_HEIGHT / 2) - z * HEIGHT_UNIT
 * Ruutu (x, y) kattaa alueen [x, x+1) × [y, y+1) lattiatasossa. */
(function (ISO) {
  'use strict';
  const HW = () => ISO.TILE_WIDTH / 2, HH = () => ISO.TILE_HEIGHT / 2;

  ISO.toScreen = function (x, y, z, originX, originY) {
    return { x: originX + (x - y) * HW(), y: originY + (x + y) * HH() - (z || 0) * ISO.HEIGHT_UNIT };
  };
  // Jatkuva käänteismuunnos tasolle z: kuvapiste -> lattiakoordinaatit (desimaali)
  ISO.toWorld = function (sx, sy, z, originX, originY) {
    const a = (sx - originX) / HW(), b = (sy - originY + (z || 0) * ISO.HEIGHT_UNIT) / HH();
    return { x: (b + a) / 2, y: (b - a) / 2 };
  };
  // Kuvapisteen (pikselin keskipiste suositeltu: px + 0.5) alla oleva ruutu tasolla z
  ISO.toTile = function (sx, sy, z, originX, originY) {
    const w = ISO.toWorld(sx, sy, z, originX, originY);
    return { x: Math.floor(w.x), y: Math.floor(w.y), z: z || 0 };
  };
  // Onko kuvapiste ruudun (vinoneliön) sisällä, kun ruudun yläkärki on (tx, ty)
  ISO.inDiamond = function (px, py, tx, ty) {
    return Math.abs(px - tx) / HW() + Math.abs(py - ty - HH()) / HH() < 1;
  };
})(window.ISO = window.ISO || {});
