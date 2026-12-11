/* Käynnistys ja osoitin (hiiri + kosketus). Ei näkyvää käyttöliittymää.
 * - napautus / klikkaus valitsee ruudun, hiiri korostaa
 * - veto (hiiri tai sormi) siirtää kameraa, kun huone ei mahdu näkymään; kahden sormen nipistys zoomaa
 * - kehittäjälle: ?room=…, ?dev=1 näyttää ruudun X/Y/Z, zoom hiiren rullalla tai + / − / 0, nuolinäppäimet siirtävät
 * Oletus: 5×5-testihuone. */
(function (ISO) {
  'use strict';
  const cv = document.getElementById('game'), info = document.getElementById('info');
  const q = new URLSearchParams(location.search), dev = q.get('dev') === '1';
  const R = new ISO.Renderer(cv); R.dev = dev;
  if (ISO.onSkinLoad) ISO.onSkinLoad(() => { R.dirty = true; draw(); });   // skin-kuva latautui -> piirrä uudelleen
  let dpr = 1, roomId = null;
  /* Kanvas = täsmälleen näytön fyysiset pikselit. Selain kertoo kanvaksen koon laitepikseleinä
   * (device-pixel-content-box), jolloin kuvaa ei venytetä edes, kun pikselisuhde ei ole kokonaisluku (1,25 / 1,5 / 2,625).
   * Ilman sitä kanvas olisi pyöristyksen verran väärän kokoinen, ja selain skaalaisi koko kuvan: pikselirivejä tuplaantuisi tai katoaisi. */
  let devSize = null;
  function resize() {
    dpr = window.devicePixelRatio || 1;
    const w = devSize ? devSize[0] : Math.round(cv.clientWidth * dpr), h = devSize ? devSize[1] : Math.round(cv.clientHeight * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    R.scale = R.fitScale(); R.camX = R.camY = 0; draw();
  }
  try {
    new ResizeObserver(es => {
      const e = es[es.length - 1], d = e.devicePixelContentBoxSize && e.devicePixelContentBoxSize[0];
      // käytetään vain, jos se vastaa pikselisuhdetta (±1 px); muuten pyöristetty CSS-koko × pikselisuhde
      const ok = d && Math.abs(d.inlineSize - cv.clientWidth * (window.devicePixelRatio || 1)) <= 1 && Math.abs(d.blockSize - cv.clientHeight * (window.devicePixelRatio || 1)) <= 1;
      devSize = ok ? [d.inlineSize, d.blockSize] : null; resize();
    }).observe(cv, { box: 'device-pixel-content-box' });
  } catch (err) { /* vanha selain: käytetään pyöristettyä kokoa */ }
  function loadRoom(id) { roomId = id; R.setRoom(new ISO.Room(ISO.ROOMS.find(r => r.id === id) || ISO.ROOMS[1])); R.scale = R.fitScale(); draw(); }
  function draw() {
    R.render();
    info.textContent = dev ? `${R.room.name} · ${R.room.count} ruutua · zoom ×${R.scale}` + (R.entrances && R.entrances.length ? ` · ovet ${R.entrances.map(e => e.id + '@' + e.wallId).join(', ')}` : '') + (R.entranceErrors && R.entranceErrors.length ? ` · OVIVIRHEET: ${R.entranceErrors.map(e => e.message).join('; ')}` : '') + (R.camX || R.camY ? ` · kamera ${R.camX}, ${R.camY}` : '') + (R.hover ? ` · hiiri x ${R.hover.x}, y ${R.hover.y}, z ${R.hover.z}` : '') + (R.selected ? ` · valittu x ${R.selected.x}, y ${R.selected.y}, z ${R.selected.z}` : '') : '';
  }
  const setScale = s => { R.setScale(s); draw(); };   // kaikki zoomaustavat kulkevat tästä: rajat Renderer.MIN_SCALE–MAX_SCALE (×1–×4)
  const devPx = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  function setHover(t) { if (t !== R.hover) { R.hover = t; R.dirty = true; draw(); } }
  // osoittimet: napautus valitsee, veto siirtää kameraa, kaksi sormea zoomaa
  const ptrs = new Map(); let pinch = null;
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false });
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: R.scale }; ptrs.forEach(p => p.moved = true); }
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') { setHover(R.pick(...devPx(e))); actorHover(R.pickActor(...devPx(e))); } return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pinch && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], s = Math.round(pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d);
      if (s !== R.scale) setScale(s); return;
    }
    if (!p.moved && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 10) p.moved = true;
    if (p.moved) { R.pan(Math.round(dx * dpr), Math.round(dy * dpr)); if (e.pointerType === 'mouse') R.hover = R.pick(...devPx(e)), R.dirty = true; draw(); }
    else if (e.pointerType === 'mouse') setHover(R.pick(...devPx(e)));
  });
  const end = e => {
    const p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
    if (!p || p.moved || e.type === 'pointercancel') return;            // veto tai nipistys, ei valintaa
    // hahmon tai huonekalun pikseli: edessä oleva voittaa (syvyys x + y)
    const hit = R.pickActor(...devPx(e)), fh = R.pickFurni ? R.pickFurni(...devPx(e)) : null;
    const depth = o => (o.fx !== undefined ? o.fx : o.x) + (o.fy !== undefined ? o.fy : o.y);
    if (fh && (!hit || depth(fh) > depth(hit)) && ISO.app.onFurniTap) { ISO.app.onFurniTap(fh); return; }
    if (hit && ISO.app.onActorTap) { ISO.app.onActorTap(hit); return; }
    const t = R.pick(...devPx(e)); if (!t) return;                       // huoneen ulkopuolta ei voi valita
    R.selected = t; if (e.pointerType !== 'mouse') R.hover = t; R.dirty = true; draw();
    if (ISO.app.onTileSelect) ISO.app.onTileSelect(t);                  // testipenkki (testi.html) kuuntelee valintoja
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !ptrs.size) { setHover(null); actorHover(null); } });
  // hiiri hahmon päällä: ISO.app.onActorHover(hahmo | null), vain kun hahmo vaihtuu (nimilappu, src/social.js)
  let hovered = null;
  function actorHover(a) { if (a === hovered) return; hovered = a; cv.style.cursor = a ? 'pointer' : ''; if (ISO.app.onActorHover) ISO.app.onActorHover(a); }
  cv.addEventListener('wheel', e => { e.preventDefault(); setScale(R.scale + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
  addEventListener('keydown', e => {
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;   // kirjoittaminen ei liikuta kameraa eikä zoomaa
    const st = Math.round(48 * dpr), mv = { ArrowLeft: [st, 0], ArrowRight: [-st, 0], ArrowUp: [0, st], ArrowDown: [0, -st] }[e.key];
    if (mv) { R.pan(...mv); draw(); }
    else if (e.key === '+') setScale(R.scale + 1); else if (e.key === '-') setScale(R.scale - 1); else if (e.key === '0') { R.scale = R.fitScale(); R.camX = R.camY = 0; draw(); }
  });
  addEventListener('resize', resize);
  roomId = ISO.ROOMS.some(r => r.id === q.get('room')) ? q.get('room') : '5x5';
  R.setRoom(new ISO.Room(ISO.ROOMS.find(r => r.id === roomId)));
  resize();
  // setWalls(false) = pelkkä lukittu lattia (testit); pan(dx, dy) laitepikseleinä
  ISO.app = { renderer: R, loadRoom, draw, setScale, setWalls: on => { R.showWalls = on; loadRoom(roomId); }, pan: (dx, dy) => { R.pan(dx, dy); draw(); }, setDev: on => { R.dev = on; draw(); },
    // huonekalut: varaavat ruutunsa ja kasvattavat piirtopuskuria tarvittaessa
    setFurni: list => { R.furni = list || []; ISO.applyFurniBlocking(R.room, R.furni); const h = R.hover, sel = R.selected, sc = R.scale; R.setRoom(R.room); R.scale = sc; R.hover = h; R.selected = sel; draw(); },
    setActors: list => { R.actors = list || []; const h = R.hover, sel = R.selected, sc = R.scale; R.setRoom(R.room); R.scale = sc; R.hover = h; R.selected = sel; draw(); },   // hahmot (sama lista elää kävellessä)
    // kävely: hahmo (R.actors-listan olio) kävelee ruutuun; palauttaa false, jos reittiä ei ole
    kick: () => startLoop(),
    walk: (a, tile) => { const ok = ISO.walkTo(R.room, R.actors, a, tile); startLoop(); return ok; } };
  // animaatiosilmukka pyörii vain, kun joku kävelee
  let looping = false, last = 0;
  function startLoop() { if (!looping) { looping = true; last = performance.now(); requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const moving = ISO.updateWalkers(R.room, R.actors, dt); R.dirty = true; draw();
    if (ISO.app.onWalkUpdate) ISO.app.onWalkUpdate();
    if (moving) requestAnimationFrame(tick); else looping = false;
  }
})(window.ISO = window.ISO || {});
