/* Vaihe 4.0 – väliaikainen pohjahahmo mittasuhteiden testaamiseen (EI lopullinen pelihahmo).
 *
 * Hahmo määritellään suhteellisina mittoina (kokonaiskorkeus = 1) ja rasteroidaan pikselin keskipistesäännöllä
 * ilman pehmennystä halutulle korkeudelle H (64 / 68 / 72 / 80 px). Kaikki koot käyttävät täsmälleen samoja suhteita.
 *
 * Kiinnityspiste: jalkojen keskikohta. Spriten koordinaatistossa se on hilapiste (ax, ay):
 *   - sarakkeet ax−1 | ax ovat keskilinjan kummallakin puolella, alin rivi on ay − 1
 *   - piirrettäessä (ax, ay) asetetaan lattiaruudun keskipisteeseen (kokonaislukupiste)
 *   - piste on sama kaikissa suunnissa; läpinäkyvät pikselit eivät vaikuta sijaintiin
 * Suunnat: ISO.DIRS 0–7 (src/doors.js). Piirretyt näkymät: 3 edestä, 2 viisto edestä, 1 sivulta, 0 viisto takaa,
 * 7 takaa; 4, 5 ja 6 ovat suuntien 2, 1 ja 0 peilikuvia kiinnityspisteen ympäri.
 * Värit ovat hahmon omat (huoneen paletti ennallaan). 1 px ääriviiva siluetin reunassa ja raajojen erottamiseksi. */
(function (ISO) {
  'use strict';
  ISO.AVATAR_SIZES = [64, 68, 72, 80];
  ISO.AVATAR_COLORS = {
    skin: '#e3b994', skinShade: '#c9997a', under: '#8f939b', underShade: '#777b84', outline: '#4a3a33', eye: '#2a2730'
  };
  // Suhteelliset mitat (H = 1). Pää 34 % (−1.00 … −0.66).
  const P = {
    headTop: -1.0, headBot: -0.66, headRX: 0.145,
    neckW: 0.035, shoulderY: -0.645, hipY: -0.42, crotchY: -0.37,
    shoulderHW: 0.16, waistHW: 0.115, hipHW: 0.12,
    armW: 0.06, armTop: -0.635, handBot: -0.315,
    legHW: 0.048, legGap: 0.03, footBot: 0, footH: 0.03,
    topTop: -0.61, topBot: -0.49, briefTop: -0.45, briefBot: -0.355, eyeY: -0.815
  };
  const between = (v, a, b) => v >= a && v < b;
  const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

  /* Näkymät: palauttaa osat järjestyksessä takaa eteen. Osa: { g: ryhmä, z, test(x, y) -> 'skin'|'under'|null }.
   * Ryhmän vaihtuminen etummaisen osan reunassa piirtää ääriviivan (raajat erottuvat vartalosta). */
  function view(kind) {
    const parts = [];
    // vartalo levenee lantiosta hartioihin; hartioiden yläkulmat pyöristetty
    const torsoHW = y => {
      const base = y < P.hipY ? P.waistHW + (P.shoulderHW - P.waistHW) * Math.min(1, (P.hipY - y) / (P.hipY - P.shoulderY)) : P.hipHW;
      const r = 0.04, d = y - P.shoulderY; return d < r ? base - (r - Math.sqrt(Math.max(0, r * r - (r - d) ** 2))) : base;
    };
    const mat = y => (between(y, P.topTop, P.topBot) || between(y, P.briefTop, P.briefBot)) ? 'under' : 'skin';
    if (kind === 'front' || kind === 'back') {
      for (const s of [-1, 1]) parts.push({ g: 'leg' + s, z: 1, test: (x, y) => {
        const c = s * (P.legGap / 2 + P.legHW), hw = P.legHW + (y > -P.footH ? 0.012 : 0);
        return between(y, P.crotchY - 0.04, P.footBot) && Math.abs(x - c) < hw ? (y < P.briefBot ? 'under' : 'skin') : null; } });
      parts.push({ g: 'torso', z: 2, test: (x, y) => between(y, P.shoulderY, P.crotchY) && Math.abs(x) < torsoHW(y) ? mat(y) : null });
      parts.push({ g: 'torso', z: 2, test: (x, y) => between(y, -0.7, P.shoulderY + 0.01) && Math.abs(x) < P.neckW ? 'skin' : null });
      parts.push({ g: 'torso', z: 3, test: (x, y) => ell(x, y, 0, (P.headTop + P.headBot) / 2, P.headRX, (P.headBot - P.headTop) / 2) ? 'skin' : null });
      for (const s of [-1, 1]) parts.push({ g: 'arm' + s, z: 4, test: (x, y) => {
        const c = s * (P.shoulderHW + P.armW / 2 - 0.012), w = y > P.handBot - 0.05 ? P.armW * 0.55 : P.armW / 2;
        return (between(y, P.armTop + 0.02, P.handBot - 0.02) && Math.abs(x - c) < w) || ell(x, y, c, P.armTop + 0.025, P.armW / 2, 0.03) || ell(x, y, c, P.handBot - 0.025, P.armW * 0.5, 0.03) ? 'skin' : null; } });
    } else if (kind === 'side') {                       // katsoo oikealle (+x −y)
      parts.push({ g: 'leg-1', z: 1, test: (x, y) => between(y, P.crotchY - 0.04, P.footBot) && Math.abs(x + 0.02) < P.legHW ? (y < P.briefBot ? 'under' : 'skin') : null });
      parts.push({ g: 'leg1', z: 2, test: (x, y) => (between(y, P.crotchY - 0.04, P.footBot) && Math.abs(x - 0.02) < P.legHW) || (between(y, -P.footH, P.footBot) && between(x, -0.02, 0.1)) ? (y < P.briefBot ? 'under' : 'skin') : null });
      parts.push({ g: 'torso', z: 3, test: (x, y) => between(y, P.shoulderY, P.crotchY) && Math.abs(x - 0.005) < torsoHW(y) * 0.62 ? mat(y) : null });
      parts.push({ g: 'torso', z: 3, test: (x, y) => between(y, -0.7, P.shoulderY + 0.01) && Math.abs(x - 0.01) < P.neckW ? 'skin' : null });
      parts.push({ g: 'torso', z: 4, test: (x, y) => ell(x, y, 0.012, (P.headTop + P.headBot) / 2, P.headRX * 0.9, (P.headBot - P.headTop) / 2) || ell(x, y, 0.13, -0.8, 0.02, 0.025) ? 'skin' : null });
      parts.push({ g: 'arm1', z: 5, test: (x, y) => (between(y, P.armTop + 0.02, P.handBot - 0.02) && Math.abs(x) < P.armW / 2) || ell(x, y, 0.004, P.handBot - 0.025, P.armW * 0.5, 0.03) ? 'skin' : null });
    } else {                                            // 'front3' / 'back3': viisto, katsoo alas oikealle / ylös oikealle
      const k = 0.85, sh = 0.012;
      parts.push({ g: 'arm-1', z: 0, test: (x, y) => { const c = -(P.shoulderHW * k) - P.armW / 2 + 0.03; return (between(y, P.armTop + 0.01, P.handBot - 0.02) && Math.abs(x - c) < P.armW * 0.45) || ell(x, y, c, P.handBot - 0.025, P.armW * 0.45, 0.028) ? 'skin' : null; } });
      for (const s of [-1, 1]) parts.push({ g: 'leg' + s, z: s > 0 ? 2 : 1, test: (x, y) => {
        const c = s * (P.legGap / 2 + P.legHW) * 0.85 + sh, foot = y > -P.footH ? (kind === 'front3' ? [0.0, 0.025] : [0.02, 0.0]) : [0, 0];
        return between(y, P.crotchY - 0.04, P.footBot) && x > c - P.legHW - foot[0] && x < c + P.legHW + foot[1] ? (y < P.briefBot ? 'under' : 'skin') : null; } });
      parts.push({ g: 'torso', z: 3, test: (x, y) => between(y, P.shoulderY, P.crotchY) && Math.abs(x - sh) < torsoHW(y) * k ? mat(y) : null });
      parts.push({ g: 'torso', z: 3, test: (x, y) => between(y, -0.7, P.shoulderY + 0.01) && Math.abs(x - sh) < P.neckW ? 'skin' : null });
      parts.push({ g: 'torso', z: 4, test: (x, y) => ell(x, y, sh + 0.005, (P.headTop + P.headBot) / 2, P.headRX * 0.95, (P.headBot - P.headTop) / 2) ? 'skin' : null });
      parts.push({ g: 'arm1', z: 5, test: (x, y) => { const c = P.shoulderHW * k + P.armW / 2 - 0.01 + sh; return (between(y, P.armTop, P.handBot - 0.02) && Math.abs(x - c) < P.armW / 2) || ell(x, y, c, P.handBot - 0.025, P.armW * 0.5, 0.03) ? 'skin' : null; } });
    }
    return parts.sort((a, b) => a.z - b.z);
  }
  const VIEW = { 3: ['front', false], 7: ['back', false], 2: ['front3', false], 4: ['front3', true], 1: ['side', false], 5: ['side', true], 0: ['back3', false], 6: ['back3', true] };

  const cache = {};
  /* Rasteroi hahmon: palauttaa { w, h, ax, ay, px: Map 'x,y' -> värin nimi, H, dir }. */
  ISO.avatarSprite = function (H, dir) {
    const key = H + ':' + dir; if (cache[key]) return cache[key];
    const [kind, mirror] = VIEW[dir], parts = view(kind);
    const half = Math.ceil(H * 0.3) + 2, w = half * 2, h = H + 2, ax = half, ay = H + 1;
    const own = new Map();   // 'x,y' -> { g, m }
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      // peilikuva kiinnityspisteen ympäri: sarake px vastaa saraketta 2·ax − 1 − px
      const sx = mirror ? 2 * ax - 1 - px : px, x = (sx + 0.5 - ax) / H, y = (py + 0.5 - ay) / H;
      let hit = null; for (const part of parts) { const m = part.test(x, y); if (m) hit = { g: part.g, z: part.z, m }; }
      if (hit) own.set(px + ',' + py, hit);
    }
    const out = new Map(), C = ISO.AVATAR_COLORS;
    for (const [k, o] of own) {
      const [px, py] = k.split(',').map(Number);
      let line = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = own.get((px + dx) + ',' + (py + dy));
        if (!n) { line = true; break; }                                  // siluetin reuna
        if (n.g !== o.g && n.z < o.z) { line = true; break; }           // etummaisen raajan reuna toista osaa vasten
      }
      // varjostus: osan oikea reuna (valo vasemmalta ylhäältä), 1 px sisäreunasta
      const r2 = own.get((px + 2) + ',' + py), shade = !line && (!r2 || r2.g !== o.g);
      out.set(k, line ? 'outline' : o.m === 'under' ? (shade ? 'underShade' : 'under') : (shade ? 'skinShade' : 'skin'));
    }
    // silmät suunnissa, joissa kasvot näkyvät
    const eyes = { front: [-0.055, 0.055], front3: [0.025, 0.105], side: [0.085] }[kind] || [];
    for (const ex of eyes) {
      const sx = Math.floor(ax + ex * H), px = mirror ? 2 * ax - 1 - sx : sx, py = Math.floor(ay + P.eyeY * H);
      for (const yy of [py, py + 1]) if (out.has(px + ',' + yy)) out.set(px + ',' + yy, 'eye');
    }
    return (cache[key] = { w, h, ax, ay, px: out, H, dir });
  };
  const canvasCache = {};
  ISO.avatarCanvas = function (H, dir) {
    const key = H + ':' + dir; if (canvasCache[key]) return canvasCache[key];
    const s = ISO.avatarSprite(H, dir), c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
    const g = c.getContext('2d');
    for (const [k, col] of s.px) { const [x, y] = k.split(',').map(Number); g.fillStyle = ISO.AVATAR_COLORS[col]; g.fillRect(x, y, 1, 1); }
    return (canvasCache[key] = { canvas: c, ax: s.ax, ay: s.ay });
  };
  // Ruudun keskipiste maailman pikselikoordinaateissa (kokonaisluvut): kiinnityspisteen paikka
  ISO.tileAnchor = function (x, y, z, originX, originY) { const p = ISO.toScreen(x, y, z, originX, originY); return { x: p.x, y: p.y + ISO.TILE_HEIGHT / 2 }; };
})(window.ISO = window.ISO || {});
