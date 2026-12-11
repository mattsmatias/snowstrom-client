/* Skinit: kokonaiset hahmot (ei vaatekerroksia, ks. docs/HAHMOT.md).
 * Jokaisella skinillä on yksilöllinen id, nimi, harvinaisuus, 8 suuntaa (ISO.DIRS 0–7), tilat (idle, walk ...),
 * hankintatapa ja omistajuus (myöhemmin). Kuvat ladataan tiedostoina:
 *   assets/skins/<id>/<tila>_<suunta>.png            (tilassa yksi kuva)
 *   assets/skins/<id>/<tila>_<suunta>_<kuva>.png     (animaatio, frames[tila] kuvaa)
 * Kiinnityspiste on skinikohtainen piste kuvan koordinaateissa (kenkien keskikohta seisovassa asennossa): se asetetaan
 * lattiaruudun keskipisteeseen kokonaislukuina. Läpinäkyvät reunat eivät vaikuta sijaintiin.
 * offset[tila][suunta] = [dx, dy]: jos animaation kuvat on viety kankaalle eri kohtaan kuin seisova asento, siirtymä
 * kohdistaa ne (pää ja vartalo pysyvät paikallaan tilan vaihtuessa). Kuvien pikseleitä ei muuteta. */
(function (ISO) {
  'use strict';
  ISO.SKINS = {
    neulepaita: {
      id: 'neulepaita', name: 'Neulepaita', rarity: 'testi', acquisition: null, owner: null,
      size: { w: 96, h: 96 },                 // PixelLab-vienti 96×96
      anchor: { x: 49, y: 77 },               // kenkien keskikohta (8 suunnan keskiarvo 48,5 / 77,0) -> ruudun keskelle
      states: ['idle', 'walk', 'talk', 'smile', 'laugh'],
      frames: { idle: 1, walk: 6, talk: 1, smile: 1, laugh: 1 },   // smile = hymy :), laugh = nauru :D  // kävely 6 kuvaa per suunta; talk = suu auki (vuorottelee idlen kanssa)
      // PixelLabin kävelykuvat ovat kankaalla eri kohdassa kuin seisova asento (kohdistettu pään ja hartioiden mukaan)
      canvas: { walk: { 1: 112, 2: 112, 3: 112, 4: 112, 5: 112 } },   // suunnat 1–5 on viety isommalla kankaalla
    offset: { walk: { 0: [0, 0], 1: [8, 8], 2: [8, 8], 3: [8, 8], 4: [7, 8], 5: [7, 8], 6: [-1, 0], 7: [0, 0] } },
      base: 'assets/skins/neulepaita/'
    }
  };
  // Kävelynopeus on sama ruudulla joka suuntaan: suora askel (+x, +y, −x, −y) kestää 0,5 s (2 ruutua sekunnissa),
  // sivuttainen askel (näytöllä vaakaan, 64 px) noin 0,89 s ja pystysuora (32 px) noin 0,45 s.
  // Kävelyanimaatio 12 kuvaa/s, joten 6 kuvan sykli vastaa aina samaa matkaa ruudulla (jalat eivät liu'u).
  ISO.WALK = { secondsPerTile: 0.5, fps: 12 };
  ISO.WALK.pxPerSecond = Math.hypot(ISO.TILE_WIDTH / 2, ISO.TILE_HEIGHT / 2) / ISO.WALK.secondsPerTile;   // ≈ 71,6 px/s
  ISO.stepSeconds = (dx, dy) => Math.hypot((dx - dy) * ISO.TILE_WIDTH / 2, (dx + dy) * ISO.TILE_HEIGHT / 2) / ISO.WALK.pxPerSecond;
  const imgs = {};
  let onLoad = null;
  ISO.onSkinLoad = fn => { onLoad = fn; };
  ISO.skinFrames = (skinId, state) => { const s = ISO.SKINS[skinId]; return (s && s.frames && s.frames[state]) || 1; };
  // Kuva skinin tilalle, suunnalle ja animaatiokuvalle; null kunnes ladattu (piirto päivittyy latauksen jälkeen)
  ISO.skinFrame = function (skinId, state, dir, frame) {
    const s = ISO.SKINS[skinId]; if (!s) return null;
    if (!s.states.includes(state)) state = 'idle';       // tila puuttuu skinistä (esim. ei kävelyä) -> seisova asento
    const n = ISO.skinFrames(skinId, state), f = n > 1 ? (((frame | 0) % n) + n) % n : 0;
    const key = skinId + '/' + state + '/' + dir + (n > 1 ? '/' + f : '');
    let im = imgs[key];
    if (!im) {
      im = imgs[key] = new Image();
      im.onload = () => onLoad && onLoad(key);
      im.onerror = () => { im.failed = true; console.warn('skin-kuvaa ei löydy', key); };
      im.src = (ISO.ASSET_BASE || '') + s.base + state + '_' + dir + (n > 1 ? '_' + f : '') + '.png';
    }
    const o = (s.offset && s.offset[state] && s.offset[state][dir]) || [0, 0];
    return im.complete && im.naturalWidth ? { img: im, ax: s.anchor.x + o[0], ay: s.anchor.y + o[1], w: im.naturalWidth, h: im.naturalHeight, frame: f } : null;
  };
  // Skinin kuva-alue kiinnityspisteen ympärillä kaikissa tiloissa ja suunnissa (puskurin rajoihin)
  ISO.skinExtent = function (skinId) {
    const s = ISO.SKINS[skinId]; let l = 0, r = 0, t = 0, b = 0;
    for (const st of s.states) for (let d = 0; d < 8; d++) {
      const o = (s.offset && s.offset[st] && s.offset[st][d]) || [0, 0], ax = s.anchor.x + o[0], ay = s.anchor.y + o[1];
      const c = (s.canvas && s.canvas[st] && s.canvas[st][d]) || s.size.w;
      l = Math.max(l, ax); r = Math.max(r, c - ax); t = Math.max(t, ay); b = Math.max(b, c - ay);
    }
    return { left: l, right: r, up: t, down: b };
  };
  ISO.preloadSkin = function (skinId) {
    const s = ISO.SKINS[skinId], jobs = [];
    for (const st of s.states) for (let d = 0; d < 8; d++) for (let f = 0; f < ISO.skinFrames(skinId, st); f++) jobs.push(new Promise(res => {
      ISO.skinFrame(skinId, st, d, f); const n = ISO.skinFrames(skinId, st), im = imgs[skinId + '/' + st + '/' + d + (n > 1 ? '/' + f : '')];
      if (im.complete) res(); else { im.addEventListener('load', res); im.addEventListener('error', res); }
    }));
    return Promise.all(jobs);
  };
})(window.ISO = window.ISO || {});
