/* Huonekalut (furni): kuvat, kääntäminen ja kiinnityspiste.
 * - Jokaisella huonekalulla on kääntökuvat rot_0..rot_(n-1).png (assets/furni/<id>/).
 * - Habbon tapaan jalusta on ruutua pienempi (kissapatsas 44 px / ruutu 64 px) ja seisoo ruudun keskellä:
 *   kuvan alin rivi on jalustan etukärki = ruudun keskipiste + (TILE_HEIGHT / 2) * (kuvan leveys / TILE_WIDTH).
 * - Huonekalu varaa ruutunsa: sen läpi ei kävellä (tile.blocked), ja se piirretään hahmojen kanssa syvyysjärjestyksessä.
 * Huonekalu huoneessa: { id, x, y, rot } */
(function (ISO) {
  'use strict';
  ISO.FURNI_RARITY = ['common', 'rare', 'ltd'];   // harvinaisuus: otsikon väri huonekalukortissa (src/furniinfo.js)
  ISO.FURNI = {
    kissapatsas: { name: 'Kissapatsas', rots: 4, rotNames: ['edestä', 'oikealle', 'takaa', 'vasemmalle'], base: 'assets/furni/kissapatsas/', card: true, rarity: 'ltd' },   // card: tarkat kortti_0..3.png kortissa
  };
  const cache = {};
  ISO.furniFrame = function (id, rot) {
    const d = ISO.FURNI[id]; if (!d) return null; const r = ((rot % d.rots) + d.rots) % d.rots, key = id + ':' + r;
    let img = cache[key];
    if (!img) { img = cache[key] = new Image(); img.src = d.base + 'rot_' + r + '.png'; img.onload = () => { if (ISO.app && ISO.app.renderer) { ISO.app.renderer.dirty = true; ISO.app.draw(); } }; }
    if (!img.complete || !img.naturalWidth) return null;
    const w = img.naturalWidth, h = img.naturalHeight;
    return { img, w, h, ax: w / 2, ay: h - 1 - Math.round(ISO.TILE_HEIGHT / 2 * w / ISO.TILE_WIDTH) };   // jalusta keskellä ruutua
  };
  ISO.preloadFurni = id => Promise.all(Array.from({ length: ISO.FURNI[id].rots }, (_, r) => new Promise(res => {
    const f = ISO.furniFrame(id, r); if (f) return res(); const im = cache[id + ':' + r]; im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true });
  })));
  // varatut ruudut huoneeseen (tile.blocked) – kutsutaan aina, kun huonekalut muuttuvat
  ISO.applyFurniBlocking = function (room, list) {
    for (const t of room.list) if (t.furniBlocked) { t.blocked = false; t.furniBlocked = false; }
    for (const f of list) { const t = room.get(f.x, f.y); if (t) { t.blocked = true; t.furniBlocked = true; } }
  };
})(window.ISO = window.ISO || {});
