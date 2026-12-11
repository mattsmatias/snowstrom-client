/* Renderöinti kahdessa vaiheessa:
 *  1) maailma piirretään 1:1-pikseleinä puskuriin ruutu kerrallaan syvyysjärjestyksessä (takaa eteen)
 *  2) puskuri skaalataan näytölle kokonaislukukertoimella, nearest-neighbor, keskitettynä.
 * Sama kamera (origin, offset, scale) muuntaa osoittimen sijainnin takaisin ruuduksi. */
(function (ISO) {
  'use strict';
  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
      this.sprites = ISO.buildSprites(); this.buffer = document.createElement('canvas');
      this.scale = 1; this.ox = 0; this.oy = 0; this.hover = null; this.selected = null; this.room = null;
      this.camX = 0; this.camY = 0;                              // kameran siirto laitepikseleinä keskitetystä asennosta
      this.furni = [];                                           // huonekalut { id, x, y, rot } (src/furni.js)
      this.actors = [];                                          // hahmot { x, y, skin, dir } tai pohjahahmo { x, y, H, dir } (tyhjä = huone kuten ennen)
    }
    setRoom(room) {
      this.room = room; this.hover = this.selected = null;
      const hw = ISO.TILE_WIDTH / 2, hh = ISO.TILE_HEIGHT / 2; let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
      for (const k of room.list) {
        const sx = (k.x - k.y) * hw, sy = (k.x + k.y) * hh - k.z * ISO.HEIGHT_UNIT;
        l = Math.min(l, sx - hw); r = Math.max(r, sx + hw); t = Math.min(t, sy); b = Math.max(b, sy + ISO.TILE_HEIGHT + ISO.FLOOR_THICKNESS);
      }
      // vaihe 2: seinät (showWalls = false piirtää pelkän lukitun lattian, testejä varten)
      this.allWalls = ISO.buildWalls(room);                                                  // kaikki huonedatan seinät
      const ent = ISO.buildEntrances(room, this.allWalls); this.entrances = ent.entrances; this.entranceErrors = ent.errors;   // vaihe 3: ovet
      this.walls = this.showWalls === false ? [] : this.allWalls.filter(e => e.visible);   // piirrettävät seinät
      if (this.walls.length) { const w = ISO.wallBounds(this.walls); l = Math.min(l, w.l); r = Math.max(r, w.r); t = Math.min(t, w.t); b = Math.max(b, w.b); }
      for (const a of this.actors) {                              // hahmot puskurin rajoihin (vain jos hahmoja on)
        const f = Renderer.actorBox(a);
        // skin-hahmo voi kävellä mihin tahansa ruutuun: varataan tila sen kuvalle jokaisen ruudun kohdalla
        for (const k of a.skin ? room.list : [room.get(a.x, a.y) || { x: a.x, y: a.y, z: 0 }]) {
          const c = ISO.tileAnchor(k.x, k.y, k.z, 0, 0);
          l = Math.min(l, c.x - f.ax); r = Math.max(r, c.x - f.ax + f.w); t = Math.min(t, c.y - f.ay); b = Math.max(b, c.y - f.ay + f.h);
        }
      }
      for (const f of this.furni) {                               // huonekalut puskurin rajoihin
        const k = room.get(f.x, f.y), fr = ISO.furniFrame(f.id, f.rot); if (!k) continue;
        const c = ISO.tileAnchor(k.x, k.y, k.z, 0, 0), w = fr ? fr.w : 64, h = fr ? fr.h : 140, ax = fr ? fr.ax : 32, ay = fr ? fr.ay : 124;
        l = Math.min(l, c.x - ax); r = Math.max(r, c.x - ax + w); t = Math.min(t, c.y - ay); b = Math.max(b, c.y - ay + h);
      }
      this.originX = -l; this.originY = -t;                     // maailman origo puskurissa (ruudun 0,0 yläkärki)
      this.buffer.width = r - l; this.buffer.height = b - t;
      this.camX = this.camY = 0; this.dirty = true;
    }
    // suurin kokonaislukuskaala (laitepikseleinä), jolla huone mahtuu; vähintään 1
    fitScale() {
      const m = 0.92; let s = Math.floor(Math.min(this.canvas.width * m / this.buffer.width, this.canvas.height * m / this.buffer.height));
      return Math.max(Renderer.MIN_SCALE, Math.min(s, Renderer.MAX_SCALE));
    }
    drawWorld() {
      const g = this.buffer.getContext('2d'), S = this.sprites, room = this.room, hw = ISO.TILE_WIDTH / 2;
      g.imageSmoothingEnabled = false; g.clearRect(0, 0, this.buffer.width, this.buffer.height);
      // seinät ensin: ne ovat aina lattian takana eivätkä peitä lattiapikseleitä
      for (const e of this.walls) {
        const p = ISO.toScreen(e.x, e.y, e.z, this.originX, this.originY), sp = ISO.wallSprite(e.side, e.openNear, e.openFar, e.door);
        g.drawImage(sp.canvas, p.x - hw + sp.dx, p.y + sp.dy);
      }
      for (const k of room.list) {
        const p = ISO.toScreen(k.x, k.y, k.z, this.originX, this.originY), x = p.x - hw, y = p.y;
        const noL = !room.has(k.x, k.y + 1), noR = !room.has(k.x + 1, k.y);
        if (noL) g.drawImage(S.sideL, x, y); if (noR) g.drawImage(S.sideR, x, y);
        g.drawImage(S.floor, x, y);
        if (noL) g.drawImage(S.edgeL, x, y); if (noR) g.drawImage(S.edgeR, x, y);
      }
      for (const [k, spr] of [[this.selected, S.selected], [this.hover, S.hover]]) {
        if (!k) continue; const p = ISO.toScreen(k.x, k.y, k.z, this.originX, this.originY); g.drawImage(spr, p.x - hw, p.y);
        if (!room.has(k.x, k.y + 1)) g.drawImage(S.edgeL, p.x - hw, p.y);          // huoneen reunaviiva pysyy korostuksen päällä
        if (!room.has(k.x + 1, k.y)) g.drawImage(S.edgeR, p.x - hw, p.y);
      }
      // hahmot lattian, seinien ja korostusten päälle, takaa eteen (x + y, sitten x); kiinnityspiste = ruudun keskipiste
      // kävellessä sijainti (fx, fy) on liukuluku: piirtopiste pyöristetään kokonaisluvuiksi, joten pikselit pysyvät terävinä
      const px = a => a.fx !== undefined ? a.fx : a.x, py = a => a.fy !== undefined ? a.fy : a.y;
      // hahmot ja huonekalut samassa syvyysjärjestyksessä
      const items = [...this.actors, ...this.furni.map(f => ({ furni: f, x: f.x, y: f.y }))];
      for (const a of items.sort((p, q) => (px(p) + py(p)) - (px(q) + py(q)) || px(p) - px(q))) {
        const t = room.get(a.x, a.y); if (!t) continue;
        if (a.furni) { const fr = ISO.furniFrame(a.furni.id, a.furni.rot); if (fr) { const c = ISO.tileAnchor(a.x, a.y, t.z, this.originX, this.originY); g.drawImage(fr.img, Math.round(c.x - fr.ax), Math.round(c.y - fr.ay)); } continue; }
        const c0 = ISO.tileAnchor(px(a), py(a), t.z, this.originX, this.originY), c = { x: Math.round(c0.x), y: Math.round(c0.y) };
        if (a.skin) { const f = ISO.skinFrame(a.skin, Renderer.actorState(a), a.dir, a.frame || 0); if (f) g.drawImage(f.img, c.x - f.ax, c.y - f.ay); }   // skin: kokonainen hahmo
        else { const sp = ISO.avatarCanvas(a.H, a.dir); g.drawImage(sp.canvas, c.x - sp.ax, c.y - sp.ay); }                       // väliaikainen pohjahahmo
      }
      this.dirty = false;
    }
    render() {
      if (this.dirty) this.drawWorld();
      const c = this.canvas, g = this.ctx, s = this.scale;
      this.clampCamera();
      this.ox = Math.round((c.width - this.buffer.width * s) / 2) + this.camX; this.oy = Math.round((c.height - this.buffer.height * s) / 2) + this.camY;
      g.imageSmoothingEnabled = false; g.fillStyle = ISO.COLORS.background; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(this.buffer, this.ox, this.oy, this.buffer.width * s, this.buffer.height * s);
      if (this.dev) this.drawDevOverlay(g);
    }
    /* Kehittäjätila (?dev=1): saapumisruudun korostus, katselusuunnan nuoli ja oven tiedot. Ei koskaan normaalinäkymässä. */
    drawDevOverlay(g) {
      const s = this.scale, hw = ISO.TILE_WIDTH / 2, hh = ISO.TILE_HEIGHT / 2, px = (x, y) => [this.ox + x * s, this.oy + y * s];
      g.save(); g.lineWidth = Math.max(1, Math.round(s)); g.font = `${Math.max(11, 5 * s)}px ${ISO.FONT || 'monospace'}`; g.textBaseline = 'top';
      for (const en of this.entrances || []) {
        const a = en.arrival, t = ISO.toScreen(a.x, a.y, a.z, this.originX, this.originY), dir = ISO.DIRS[en.facing];
        const pts = [[t.x, t.y], [t.x + hw, t.y + hh], [t.x, t.y + 2 * hh], [t.x - hw, t.y + hh]].map(q => px(...q));
        g.fillStyle = 'rgba(255,170,40,0.35)'; g.strokeStyle = '#ffaa28';
        g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.fill(); g.stroke();
        // nuoli ruudun keskeltä katselusuuntaan
        const c = [t.x, t.y + hh], v = [(dir.dx - dir.dy) * hw * 0.55, (dir.dx + dir.dy) * hh * 0.55], e = [c[0] + v[0], c[1] + v[1]];
        const [c0, e0] = [px(...c), px(...e)], ang = Math.atan2(e0[1] - c0[1], e0[0] - c0[0]), L = 5 * s;
        g.strokeStyle = '#ffffff'; g.beginPath(); g.moveTo(...c0); g.lineTo(...e0); g.lineTo(e0[0] - L * Math.cos(ang - 0.5), e0[1] - L * Math.sin(ang - 0.5));
        g.moveTo(...e0); g.lineTo(e0[0] - L * Math.cos(ang + 0.5), e0[1] - L * Math.sin(ang + 0.5)); g.stroke();
        const label = `${en.id}  ruutu ${a.x},${a.y},${a.z}  suunta ${en.facing} (${dir.name})`, tp = px(t.x - hw, t.y + 2 * hh + 4);
        const w = g.measureText(label).width; g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(tp[0] - 3, tp[1] - 2, w + 6, Math.max(11, 5 * s) + 4);
        g.fillStyle = '#ffd27a'; g.fillText(label, ...tp);
      }
      g.restore();
    }
    /* Kamera: jos huone (lattia, seinät, paksuudet ja päätypinnat = koko puskuri) mahtuu näkymään, se on keskitetty
     * eikä siirry. Muuten kameraa voi siirtää täsmälleen niin paljon, että huoneen jokainen reuna saadaan näkyviin
     * (pieni marginaali). Siirto on kokonaislukupikseleitä, joten grafiikka pysyy terävänä. */
    camRange() {
      const c = this.canvas, s = this.scale, m = Renderer.CAM_MARGIN, r = {};
      for (const [ax, size, view] of [['x', this.buffer.width * s, c.width], ['y', this.buffer.height * s, c.height]]) {
        // offset = free + cam; sallitaan offset välillä [view - m - size, m], kun huone on näkymää suurempi
        const free = Math.round((view - size) / 2);
        r[ax] = size <= view ? [0, 0] : [view - m - size - free, m - free];
      }
      return r;
    }
    clampCamera() {
      const r = this.camRange();
      this.camX = Math.round(Math.min(r.x[1], Math.max(r.x[0], this.camX)));
      this.camY = Math.round(Math.min(r.y[1], Math.max(r.y[0], this.camY)));
    }
    pan(dx, dy) { this.camX += dx; this.camY += dy; this.clampCamera(); }
    // zoomaus pitää näkymän keskikohdan paikallaan
    setScale(s) {
      s = Math.max(Renderer.MIN_SCALE, Math.min(Renderer.MAX_SCALE, Math.round(s))); if (s === this.scale) return;
      this.camX = Math.round(this.camX * s / this.scale); this.camY = Math.round(this.camY * s / this.scale); this.scale = s; this.clampCamera();
    }
    // laitepikseli (canvasin koordinaatisto) -> ruutu tai null
    pick(dx, dy) {
      const wx = Math.floor((dx - this.ox) / this.scale), wy = Math.floor((dy - this.oy) / this.scale);
      if (wx < 0 || wy < 0 || wx >= this.buffer.width || wy >= this.buffer.height) return null;
      const t = ISO.toTile(wx + 0.5, wy + 0.5, 0, this.originX, this.originY);   // tässä vaiheessa kaikki z = 0
      return this.room.get(t.x, t.y);
    }
    // laitepikseli -> hahmo, jonka oma (läpinäkymätön) pikseli on kohdassa; edessä oleva ensin. null jos ei osu.
    pickActor(dx, dy) {
      const wx = Math.floor((dx - this.ox) / this.scale), wy = Math.floor((dy - this.oy) / this.scale);
      const px = a => a.fx !== undefined ? a.fx : a.x, py = a => a.fy !== undefined ? a.fy : a.y;
      for (const a of [...this.actors].sort((p, q) => (px(q) + py(q)) - (px(p) + py(p)))) {
        if (!a.skin) continue; const t = this.room.get(a.x, a.y); if (!t) continue;
        const f = ISO.skinFrame(a.skin, Renderer.actorState(a), a.dir, a.frame || 0); if (!f) continue;
        const c0 = ISO.tileAnchor(px(a), py(a), t.z, this.originX, this.originY), ix = wx - (Math.round(c0.x) - f.ax), iy = wy - (Math.round(c0.y) - f.ay);
        if (ix < 0 || iy < 0 || ix >= f.w || iy >= f.h) continue;
        if (Renderer.alphaAt(f.img, ix, iy)) return a;
      }
      return null;
    }
    // laitepikseli -> huonekalu, jonka oma pikseli on kohdassa (edessä oleva ensin), ja sen syvyys; null jos ei osu
    pickFurni(dx, dy) {
      const wx = Math.floor((dx - this.ox) / this.scale), wy = Math.floor((dy - this.oy) / this.scale);
      for (const f of [...this.furni].sort((p, q) => (q.x + q.y) - (p.x + p.y))) {
        const t = this.room.get(f.x, f.y), fr = ISO.furniFrame(f.id, f.rot); if (!t || !fr) continue;
        const c = ISO.tileAnchor(f.x, f.y, t.z, this.originX, this.originY), ix = wx - Math.round(c.x - fr.ax), iy = wy - Math.round(c.y - fr.ay);
        if (ix >= 0 && iy >= 0 && ix < fr.w && iy < fr.h && Renderer.alphaAt(fr.img, ix, iy)) return f;
      }
      return null;
    }
    // ruudun keskipiste laitepikseleinä (testeihin)
    tileCenter(x, y) { const p = ISO.toScreen(x, y, 0, this.originX, this.originY); return { x: this.ox + (p.x) * this.scale, y: this.oy + (p.y + ISO.TILE_HEIGHT / 2) * this.scale }; }
  }
  // hahmon kuva-alue ja kiinnityspiste (skin tai väliaikainen pohjahahmo)
  // Puhuminen (Habbo-tyyli): seisova hahmo vuorottelee suu kiinni / auki ISO.TALK.flipMs välein, kunnes a.talkUntil on ohi.
  ISO.TALK = { flipMs: 150, laughMs: 180, exprMs: 3000 };
  Renderer.now = () => performance.now();
  // kuvan läpinäkyvyys pikselin kohdalla (osumatestiin); maski lasketaan kerran kuvaa kohden
  const alphaMasks = new WeakMap();
  Renderer.alphaAt = (img, x, y) => {
    let m = alphaMasks.get(img);
    if (!m) { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      m = { w: c.width, d: g.getImageData(0, 0, c.width, c.height).data }; alphaMasks.set(img, m); }
    return m.d[(y * m.w + x) * 4 + 3] > 0;
  };
  Renderer.actorState = a => {
    const st = a.state || 'idle', s = ISO.SKINS[a.skin], now = Renderer.now();
    // ilme (:) hymy, :D nauru) menee puhumisen edelle; nauru vuorottelee suu auki / hymy
    if (st === 'idle' && a.expr && now < a.exprUntil && s && s.states.includes(a.expr)) {
      if (a.expr === 'laugh') return Math.floor((now - a.exprStart) / ISO.TALK.laughMs) % 2 === 0 ? 'laugh' : 'smile';
      return a.expr;
    }
    if (st === 'idle' && a.talkUntil && Renderer.now() < a.talkUntil && s && s.states.includes('talk'))
      return Math.floor((Renderer.now() - (a.talkStart || 0)) / ISO.TALK.flipMs) % 2 === 0 ? 'talk' : 'idle';
    return st;
  };
  Renderer.actorBox = a => { if (a.skin) { const e = ISO.skinExtent(a.skin); return { w: e.left + e.right, h: e.up + e.down, ax: e.left, ay: e.up }; } const sp = ISO.avatarCanvas(a.H, a.dir); return { w: sp.canvas.width, h: sp.canvas.height, ax: sp.ax, ay: sp.ay }; };
  Renderer.MIN_SCALE = 1; Renderer.MAX_SCALE = 4;             // zoomin rajat kaikille ohjaustavoille (rulla, näppäimet, nipistys, ohjelma, sovitus)
  Renderer.CAM_MARGIN = 8;                                       // laitepikseliä tyhjää huoneen ympärillä, kun kamera on reunassa
  ISO.Renderer = Renderer;
})(window.ISO = window.ISO || {});
