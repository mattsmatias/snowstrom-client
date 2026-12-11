/* Testipenkki (vain testi.html / testisivu) – EI osa pelin käyttöliittymää.
 * Hahmon kokeilu: kosketa ruutua -> hahmo kävelee sinne reittiä pitkin kävelyanimaatiolla.
 * Painikkeet: kääntö ↺ ↻ (paikallaan), huone, zoom. */
(function (ISO) {
  'use strict';
  const app = ISO.app, R = app.renderer;
  const ROOMS = ['5x5', 'ovi_vasen', 'ovi_oikea', '8x8', 'L2', 'kulma', '10x15'];
  const START = { '5x5': [[2, 2]], ovi_vasen: [[0, 2]], ovi_oikea: [[2, 0]], '8x8': [[3, 3]], L2: [[1, 5]], kulma: [[1, 4]], '10x15': [[3, 6]] };
  let roomIx = 0, sel = 0, msg = '';
  // huonekalut: kissapatsas huoneen takaoikeaan kulmaan (suurin x, pienin y), ei hahmon aloitusruutuun eikä oviaukkoon
  function furniFor(id) {
    const room = R.room, st = (START[id] || []).map(p => p.join(',')), doors = new Set((R.entrances || []).map(e => e.x + ',' + e.y));
    const cand = room.list.filter(t => !st.includes(t.x + ',' + t.y) && !doors.has(t.x + ',' + t.y)).sort((a, b) => (b.x - a.x) || (a.y - b.y));
    return cand.length ? [{ id: 'kissapatsas', x: cand[0].x, y: cand[0].y, rot: 0 }] : [];
  }
  const actors = [{ x: 2, y: 2, skin: 'neulepaita', state: 'idle', dir: 3 }];
  const css = `#tp{position:fixed;right:10px;top:calc(10px + env(safe-area-inset-top));display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;
    width:fit-content;max-width:calc(100% - 20px);padding:8px;border-radius:12px;background:rgba(10,12,18,.86);border:1px solid #2a3040;z-index:5;font:14px/1.2 'Ubuntu',system-ui,sans-serif;color:#dfe3ea}
    #tp button{min-width:44px;height:44px;padding:0 12px;border-radius:9px;border:1px solid #3a4256;background:#1b2130;color:#eef1f6;font:inherit;cursor:pointer}
    #tp button.on{background:#2c6fa8;border-color:#77b3d5}#tp button:active{transform:translateY(1px)}
    #tpInfo{position:fixed;left:10px;top:calc(10px + env(safe-area-inset-top));padding:6px 10px;border-radius:8px;background:rgba(10,12,18,.8);color:#dfe3ea;font:13px/1.35 'Ubuntu',system-ui,sans-serif;z-index:5;max-width:calc(100% - var(--tpw, 0px) - 34px)}
    @media (max-width:640px){#tpInfo{top:calc(var(--tph, 60px) + 16px + env(safe-area-inset-top));max-width:calc(100% - 20px)}}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const box = document.createElement('div'); box.id = 'tp'; document.body.appendChild(box);
  const info = document.createElement('div'); info.id = 'tpInfo'; document.body.appendChild(info);
  function renderPanel() {
    box.innerHTML = `<button data-rot="-1" aria-label="Käännä vasemmalle">↺</button><button data-rot="1" aria-label="Käännä oikealle">↻</button>` +
      (ISO.online && ISO.online.active ? '' : `<button data-room="1">Huone: ${R.room.name}</button>`) +
      `<button data-z="-1" aria-label="Loitonna">−</button><button data-z="1" aria-label="Lähennä">+</button>`;
    renderInfo();
  }
  function renderInfo() {
    const a = actors[sel], sk = ISO.SKINS[a.skin], walking = !!a.step || (a.path && a.path.length);
    info.textContent = `${a.name || sk.name}: ruutu ${a.x},${a.y} · suunta ${a.dir} (${ISO.DIRS[a.dir].name}) · ${walking ? 'kävelee' : 'seisoo'} · zoom ×${R.scale}` + (msg ? ` · ${msg}` : ' – kosketa ruutua kävelläksesi');
  }
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const a = actors[sel]; msg = '';
    if (b.dataset.rot && !a.step) { const order = [3, 2, 1, 0, 7, 6, 5, 4], i = order.indexOf(a.dir); a.dir = order[(i + (+b.dataset.rot) + 8) % 8]; if (ISO.online && ISO.online.active) ISO.online.dir(a.dir); }   // myötäpäivään ruudulla
    if (b.dataset.room) {
      roomIx = (roomIx + 1) % ROOMS.length; const id = ROOMS[roomIx]; app.loadRoom(id);
      START[id].forEach((p, i) => Object.assign(actors[i], { x: p[0], y: p[1], dir: 3, state: 'idle', step: null, path: [], goal: null, fx: undefined, fy: undefined, frame: 0 }));
      app.setActors(actors); app.setFurni(furniFor(id));
    }
    if (b.dataset.z) app.setScale(R.scale + (+b.dataset.z));
    R.dirty = true; app.draw(); renderPanel();
  });
  app.onTileSelect = t => {
    msg = '';
    if (ISO.online && ISO.online.active) { ISO.online.walk(t); return; }   // online: palvelin laskee reitin ja lähettää askeleet kaikille
    if (actors.some(a => a.x === t.x && a.y === t.y && !a.step)) return;   // oma ruutu: ei liikettä
    if (!app.walk(actors[sel], t)) msg = 'ei reittiä sinne';
    renderInfo();
  };
  app.onWalkUpdate = renderInfo;
  // paneelin koko infon sijoittamiseen (vieressä leveällä näytöllä, alla kapealla)
  const sizeVars = () => { document.documentElement.style.setProperty('--tpw', box.offsetWidth + 'px'); document.documentElement.style.setProperty('--tph', box.offsetHeight + 'px'); };
  if (window.ResizeObserver) new ResizeObserver(sizeVars).observe(box); addEventListener('resize', sizeVars);
  ISO.testpanel = { renderPanel, actors };
  app.setActors(actors); app.setFurni(furniFor(R.room.id)); renderPanel();
  Promise.all(Object.keys(ISO.SKINS).map(ISO.preloadSkin)).then(() => { R.dirty = true; app.draw(); });
})(window.ISO = window.ISO || {});
