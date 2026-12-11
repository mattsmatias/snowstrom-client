/* Online-huone (Habbo-tyyli): kirjautumisen jälkeen pelaaja astuu palvelimen julkiseen huoneeseen (Aula).
 * - Palvelin (emulaattori, src/rooms/pixel.ts) omistaa paikat: ruudun kosketus lähettää px_walk, palvelin laskee reitin
 *   samalla algoritmilla kuin src/movement.js ja lähettää jokaisen askeleen (px_step) ja pysähdyksen (px_stop) kaikille.
 * - Kaikki näkevät samat asiat: tulijat ja lähtijät, kävelyn, viestit (kupla + suu + hymiöt), "…"-kuplan,
 *   kääntymisen, motot ja huonekalun kääntämisen.
 * - Oma hahmo on aina R.actors[0] (profiili ja chat olettavat sen). Yhteyden katketessa yhdistetään uudelleen muistetulla tunnuksella.
 * Paketit: ks. emulaattorin src/net/protocol.ts (px_*). */
(function (ISO) {
  'use strict';
  const app = ISO.app, R = app.renderer;
  const byId = new Map();                 // pelaajan id -> hahmo
  let me = null, active = false, typingSent = false, lastChat = '';
  const css = `#pxToast{position:fixed;left:50%;top:56px;transform:translateX(-50%);z-index:20;padding:8px 14px;border-radius:10px;background:rgba(20,24,34,.94);
      border:1px solid #3a4560;color:#f1f4f8;font:600 14px/1.3 'Ubuntu',system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.4);pointer-events:none;max-width:calc(100% - 24px);text-align:center}
    #pxToast[hidden]{display:none!important}
    #pxCount{position:fixed;left:10px;top:10px;z-index:5;padding:6px 10px;border-radius:8px;background:rgba(10,12,18,.8);color:#dfe3ea;font:13px/1.35 'Ubuntu',system-ui,sans-serif}
    #pxCount[hidden]{display:none!important}
    #pxCount b{color:#7fe08f}
    body.pxNoDev #tp, body.pxNoDev #tpInfo{display:none!important}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const toast = Object.assign(document.createElement('div'), { id: 'pxToast', hidden: true }); toast.setAttribute('role', 'status'); document.body.appendChild(toast);
  const count = Object.assign(document.createElement('div'), { id: 'pxCount', hidden: true }); document.body.appendChild(count);
  let toastT = 0;
  function say(text, ms = 2600) { toast.textContent = text; toast.hidden = false; clearTimeout(toastT); if (ms) toastT = setTimeout(() => { toast.hidden = true; }, ms); }
  const FAIL = { 'Slow down a little': 'o_slow', 'Code is not allowed in chat': 'o_code', 'Links are not allowed in chat': 'o_link', "Don't repeat the same message": 'o_repeat', full: 'o_full' };
  const failText = why => FAIL[why] ? ISO.t(FAIL[why]) : (/^Max (\d+) characters$/.test(why) ? ISO.t('o_max', { n: why.match(/\d+/)[0] }) : why);

  function redraw() { R.dirty = true; app.draw(); }
  function placeCount() {                  // pelaajamäärä testipaneelin infon alle, ettei mene sen päälle
    const info = document.getElementById('tpInfo'), b = info && info.offsetParent ? info.getBoundingClientRect().bottom : 4; count.style.top = Math.round(b + 6) + 'px';
  }
  { const info = document.getElementById('tpInfo'); if (info && window.ResizeObserver) new ResizeObserver(placeCount).observe(info); addEventListener('resize', placeCount); }
  function showCount() { placeCount(); count.hidden = !active; const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
    count.innerHTML = ISO.t(byId.size === 1 ? 'o_count1' : 'o_count', { room: esc(ISO.roomName(R.room)), n: byId.size }); }
  ISO.onLang(() => { if (active) showCount(); });
  function actorFor(u) {
    const a = u.id === meId() ? me : { skin: 'neulepaita' };
    Object.assign(a, { id: u.id, name: u.name, skin: ISO.SKINS[u.skin] ? u.skin : 'neulepaita', motto: u.motto || '', x: u.nx !== undefined ? u.nx : u.x, y: u.ny !== undefined ? u.ny : u.y,
      dir: u.dir, state: 'idle', step: null, path: [], goal: null, fx: undefined, fy: undefined, frame: 0, net: true, netStop: null, typing: false });
    byId.set(u.id, a); return a;
  }
  let myId = 0; const meId = () => myId;
  function setActors() { app.setActors([me, ...[...byId.values()].filter(a => a !== me)]); showCount(); }

  function onRoom(pk) {
    byId.clear(); myId = pk.me; active = true;
    const def = pk.room, i = ISO.ROOMS.findIndex(r => r.id === def.id);
    if (i >= 0) ISO.ROOMS[i] = def; else ISO.ROOMS.push(def);
    app.loadRoom(def.id);
    for (const u of pk.users) actorFor(u);
    setActors();
    app.setFurni(pk.furni.map(f => ({ i: f.i, id: f.id, x: f.x, y: f.y, rot: f.rot })));
    // Habbo-koko: puhelimella huone saa olla vähän näyttöä leveämpi (vetämällä näkee reunat), ettei se jää pieneksi
    const s = R.fitScale(), W = R.buffer.width, H = R.buffer.height, cw = R.canvas.width, ch = R.canvas.height;
    if (W * (s + 1) <= cw * 1.25 && H * (s + 1) <= ch * 0.95) app.setScale(s + 1);
    if (ISO.testpanel) ISO.testpanel.renderPanel();
    applyDev();
    if (ISO.furniInfo) ISO.furniInfo.close(); if (ISO.profile) ISO.profile.close();
    redraw();
  }
  function handle(pk) {
    if (pk.h === 'px_room') { onRoom(pk); return; }
    if (pk.h === '_closed') { lost(); return; }
    if (!active) return;
    const a = pk.id !== undefined ? byId.get(pk.id) : null;
    switch (pk.h) {
      case 'px_join': actorFor(pk.u); setActors(); break;
      case 'px_left': if (a && a !== me) { byId.delete(pk.id); setActors(); if (ISO.profile && ISO.profile.current === a) ISO.profile.close(); } break;
      case 'px_step': if (a) { ISO.netStep(a, pk.x, pk.y, pk.nx, pk.ny, pk.dir); app.kick(); } break;
      case 'px_stop': if (a) { ISO.netStop(a, { x: pk.x, y: pk.y, dir: pk.dir }); redraw(); app.kick(); } break;
      case 'px_chat': if (a) { a.typing = false; if (ISO.chat.say(pk.text, a)) ISO.chat.said(); if (a === me) lastChat = ''; } break;
      case 'px_typing': if (a && a !== me) { a.typing = pk.on; ISO.chat.place(); } break;
      case 'px_dir': if (a && !a.step) { a.dir = pk.dir; redraw(); } break;
      case 'px_motto': if (a) { a.motto = pk.motto; if (ISO.profile) ISO.profile.refresh(); } break;
      case 'px_rot': { const f = R.furni.find(x => x.i === pk.i); if (f) { f.rot = pk.rot; redraw(); if (ISO.furniInfo && ISO.furniInfo.current === f) ISO.furniInfo.refresh(); } break; }
      case 'px_fail': say(failText(pk.why)); if (lastChat && !ISO.chat.input.value) { ISO.chat.input.value = lastChat; ISO.chat.place(); } lastChat = ''; break;
    }
  }
  ISO.net.on(handle);

  // kehitystyökalut (infopalkki, kääntö- ja zoomausnapit) näkyvät online-tilassa vain näille tileille
  ISO.DEV_USERS = ['maestro'];
  function applyDev() {
    const n = ISO.auth.user ? String(ISO.auth.user.name).toLowerCase() : '';
    document.body.classList.toggle('pxNoDev', active && !ISO.DEV_USERS.includes(n));
    placeCount();
  }
  function start() {
    me = ISO.testpanel ? ISO.testpanel.actors[0] : R.actors[0];
    me.name = ISO.auth.user ? ISO.auth.user.name : me.name;
    ISO.net.send({ h: 'px_enter' });
  }
  function stop() {
    if (!active) return;
    active = false; byId.clear(); typingSent = false; count.hidden = true; applyDev();
    if (me) { me.net = false; me.netStop = null; me.typing = false; app.setActors([me]); }
    if (ISO.testpanel) ISO.testpanel.renderPanel();
  }
  // yhteys katkesi: yritetään uudelleen muistetulla tunnuksella (ei uloskirjautumisen jälkeen)
  function lost() {
    const was = active; stop();
    if (!was || !ISO.auth.user) return;
    say(ISO.t('o_lost'), 0);
    setTimeout(() => { toast.hidden = true; ISO.auth.start(); }, 1500);
  }
  const prevEnter = ISO.auth.onEnter;
  ISO.auth.onEnter = user => { if (prevEnter) prevEnter(user); start(); };
  const prevLogout = ISO.auth.logout;
  ISO.auth.logout = () => { stop(); prevLogout(); };

  ISO.online = {
    get active() { return active; }, get me() { return me; }, byId,
    walk: t => ISO.net.send({ h: 'px_walk', x: t.x, y: t.y }),
    chat: text => { lastChat = text; typingSent = false; ISO.net.send({ h: 'px_chat', text }); },
    typing: on => { if (on === typingSent) return; typingSent = on; ISO.net.send({ h: 'px_typing', on }); },
    dir: d => ISO.net.send({ h: 'px_dir', dir: d }),
    motto: (() => { let t = 0; return m => { clearTimeout(t); t = setTimeout(() => ISO.net.send({ h: 'px_motto', text: m }), 500); }; })(),
    rot: i => ISO.net.send({ h: 'px_rot', i }),
    start, stop, applyDev,
  };
})(window.ISO = window.ISO || {});
