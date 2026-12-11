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
  ISO.ONLINE = { enterMs: 6000 };
  let toastT = 0;
  function say(text, ms = 2600) { toast.textContent = text; toast.hidden = false; clearTimeout(toastT); if (ms) toastT = setTimeout(() => { toast.hidden = true; }, ms); }
  const FAIL = { 'Slow down a little': 'o_slow', 'Code is not allowed in chat': 'o_code', 'Links are not allowed in chat': 'o_link', "Don't repeat the same message": 'o_repeat', full: 'o_full' };
  const failText = why => FAIL[why] ? ISO.t(FAIL[why]) : (/^Max (\d+) characters$/.test(why) ? ISO.t('o_max', { n: why.match(/\d+/)[0] }) : why);

  function redraw() { R.dirty = true; app.draw(); }
  function placeCount() {                  // pelaajamäärä testipaneelin infon alle, ettei mene sen päälle
    const info = document.getElementById('tpInfo'), b = info && getComputedStyle(info).display !== 'none' ? info.getBoundingClientRect().bottom : 4; count.style.top = Math.round(b + 6) + 'px';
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
    byId.clear(); myId = pk.me; active = true; linkUp = true; clearTimeout(enterT); enterTries = 0;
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
    if (ISO.chatlog) ISO.chatlog.set((pk.history || []).filter(m => !(ISO.social && ISO.social.isMuted(m.id))));
    applyDev();
    if (ISO.furniInfo) ISO.furniInfo.close(); if (ISO.profile) ISO.profile.close();
    redraw();
  }
  function handle(pk) {
    if (pk.h === 'px_room') { onRoom(pk); return; }
    if (pk.h === '_closed') { lost(pk); return; }
    if (pk.h === 'restart' || pk.h === 'restart_soon') { if (active) say(ISO.t('o_restart'), 0); return; }
    if (!active) return;
    if (pk.h === 'px_users') { reconcile(pk); return; }
    const a = pk.id !== undefined ? byId.get(pk.id) : null;
    switch (pk.h) {
      case 'px_join': actorFor(pk.u); setActors(); break;
      case 'px_left': if (a && a !== me) { byId.delete(pk.id); setActors(); if (ISO.profile && ISO.profile.current === a) ISO.profile.close(); } break;
      case 'px_step': if (a) { ISO.netStep(a, pk.x, pk.y, pk.nx, pk.ny, pk.dir); app.kick(); } break;
      case 'px_stop': if (a) { ISO.netStop(a, { x: pk.x, y: pk.y, dir: pk.dir }); redraw(); app.kick(); } break;
      case 'px_chat': if (a && ISO.social && ISO.social.isMuted(a.id)) break;   // mykistetty: ei kuplaa, ei historiaan
        if (a) { a.typing = false; if (ISO.chat.say(pk.text, a, pk.t)) ISO.chat.said(); if (a === me) lastChat = ''; } break;
      case 'px_typing': if (a && a !== me) { a.typing = pk.on && !(ISO.social && ISO.social.isMuted(a.id)); ISO.chat.place(); } break;
      case 'px_dir': if (a && !a.step) { a.dir = pk.dir; redraw(); } break;
      case 'px_motto': if (a) { a.motto = pk.motto; if (ISO.profile) ISO.profile.refresh(); } break;
      case 'px_rot': { const f = R.furni.find(x => x.i === pk.i); if (f) { f.rot = pk.rot; redraw(); if (ISO.furniInfo && ISO.furniInfo.current === f) ISO.furniInfo.refresh(); } break; }
      case 'px_fail': say(failText(pk.why)); if (lastChat && !ISO.chat.input.value) { ISO.chat.input.value = lastChat; ISO.chat.place(); } lastChat = ''; break;
    }
  }
  ISO.net.on(handle);

  // kehitystyökalut (infopalkki, kääntö- ja zoomausnapit) näkyvät online-tilassa vain näille tileille
  ISO.DEV_USERS = ['maestro'];
  const isDev = () => !!ISO.auth.user && ISO.DEV_USERS.includes(String(ISO.auth.user.name).toLowerCase());
  function applyDev() {
    document.body.classList.toggle('pxNoDev', active && !isDev());
    if (ISO.furniInfo) ISO.furniInfo.refresh();
    placeCount();
  }
  // huoneeseen tulo: jos vastausta ei tule (paketti hukkui), yritetään uudelleen ja lopulta uudella yhteydellä
  let enterT = 0, enterTries = 0, linkUp = false;
  function enter() {
    clearTimeout(enterT); ISO.net.send({ h: 'px_enter' });
    enterT = setTimeout(() => { if (++enterTries <= 2) enter(); else { enterTries = 0; ISO.net.dead(); } }, ISO.ONLINE.enterMs);
  }
  function start() {
    me = ISO.testpanel ? ISO.testpanel.actors[0] : R.actors[0];
    me.name = ISO.auth.user ? ISO.auth.user.name : me.name;
    enterTries = 0; enter();
  }
  // Tarkistus: palvelin kertoo, ketkä huoneessa oikeasti ovat. Puuttuvat lisätään, lähteneet poistetaan, seisovat siirretään
  // oikeaan ruutuun. Näin yksikin hukkunut viesti ei jätä pelaajaa näkymättömiin (ennen auttoi vain sivun päivitys).
  function reconcile(pk) {
    const ids = new Set(pk.users.map(u => u.id)); let changed = false;
    for (const [id, a] of byId) if (a !== me && !ids.has(id)) { byId.delete(id); changed = true; if (ISO.profile && ISO.profile.current === a) ISO.profile.close(); }
    for (const u of pk.users) {
      const a = byId.get(u.id);
      if (!a) { actorFor(u); changed = true; continue; }
      if (!a.step && !(a.path && a.path.length) && !u.nx && (a.x !== u.x || a.y !== u.y)) { a.x = u.x; a.y = u.y; a.dir = u.dir; a.state = 'idle'; a.fx = a.fy = undefined; changed = true; }
      if (a.motto !== (u.motto || '')) a.motto = u.motto || '';
    }
    for (const f of pk.furni || []) { const x = R.furni.find(q => q.i === f.i); if (x && x.rot !== f.rot) { x.rot = f.rot; changed = true; } }
    if (changed) { setActors(); redraw(); }
  }
  function syncNow() { if (active && linkUp && ISO.net.open) ISO.net.send({ h: 'px_sync' }); }
  setInterval(syncNow, 15000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
  function stop() {
    if (!active && tries < 0) { applyDev(); return; }
    tries = -1; clearTimeout(retryT); clearTimeout(enterT); active = false; linkUp = false; byId.clear(); typingSent = false; count.hidden = true; applyDev();
    if (me) { me.net = false; me.netStop = null; me.typing = false; app.setActors([me]); }
    if (ISO.testpanel) ISO.testpanel.renderPanel();
  }
  // Yhteys katkesi (verkko, puhelin lukittui, palvelimen päivitys): huone jää näkyviin ja yhdistetään hiljaa uudelleen
  // samalla tunnuksella, kunnes onnistuu (yhä harvemmin, enintään ~3 min). Toisessa ikkunassa kirjautuminen ja uloskirjautuminen eivät yhdistä.
  const RETRY = [500, 1000, 2000, 3000, 5000, 5000, 8000, 10000, 10000, 15000, 15000, 20000, 20000, 30000, 30000];
  let tries = -1, retryT = 0, connecting = false;
  function lost(pk) {
    const was = active || tries >= 0; linkUp = false; clearTimeout(enterT);
    for (const a of byId.values()) a.typing = false;                    // "…"-kuplat pois; hahmot jäävät paikoilleen
    if (!was || !ISO.auth.user) { stop(); return; }
    const why = pk && pk.reason || '';
    if (/somewhere else/i.test(why)) { stop(); ISO.auth.user = null; ISO.auth.show('login', { key: 'o_elsewhere' }); return; }
    if (pk && (pk.code === 4002 || pk.code === 4004 || why === 'logged_out')) { stop(); ISO.auth.user = null; ISO.auth.show('login', pk.code === 4002 ? { key: 'banned' } : pk.code === 4004 ? { key: 'maintenance' } : undefined); return; }
    if (tries < 0) tries = 0;
    say(ISO.t('o_reconnecting'), 0); schedule();
  }
  function clearOthers() { for (const [id, a] of byId) if (a !== me) byId.delete(id); if (me) { me.typing = false; app.setActors([me]); } }
  function schedule(now) { clearTimeout(retryT); if (tries < 0) return; retryT = setTimeout(retry, now ? 0 : RETRY[Math.min(tries, RETRY.length - 1)]); }
  async function retry() {
    if (connecting || tries < 0 || !ISO.auth.user) return;
    connecting = true;
    try { ISO.net.drop(); await ISO.auth.reconnect(); tries = -1; say(ISO.t('o_back')); }   // aina uusi yhteys: vanha voi olla puolikuollut     // auth.onEnter -> start() -> px_enter
    catch (e) {
      if (e.message === 'session_expired' || e.message === 'banned' || e.message === 'maintenance') { tries = -1; stop(); ISO.auth.user = null; ISO.auth.show('login', { key: e.message }); }
      else if (++tries > RETRY.length + 3) { tries = -1; stop(); ISO.auth.user = null; ISO.auth.show('login', { key: 'o_gave_up' }); }
      else schedule();
    } finally { connecting = false; }
  }
  // takaisin näkyviin (puhelin avattiin, välilehti valittiin): yhdistetään heti, jos yhteys on poikki
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && tries >= 0) schedule(true); });
  addEventListener('online', () => { if (tries >= 0) schedule(true); });
  const prevEnter = ISO.auth.onEnter;
  ISO.auth.onEnter = user => { if (prevEnter) prevEnter(user); start(); };
  const prevLogout = ISO.auth.logout;
  ISO.auth.logout = () => { stop(); prevLogout(); };

  ISO.online = {
    get active() { return active; }, get me() { return me; }, byId,
    walk: t => ISO.net.send({ h: 'px_walk', x: t.x, y: t.y }),
    chat: text => { if (!linkUp || !ISO.net.open) { say(ISO.t('o_reconnecting'), 2500); return false; } lastChat = text; typingSent = false; ISO.net.send({ h: 'px_chat', text }); return true; },
    typing: on => { if (on === typingSent) return; typingSent = on; ISO.net.send({ h: 'px_typing', on }); },
    dir: d => ISO.net.send({ h: 'px_dir', dir: d }),
    motto: (() => { let t = 0; return m => { clearTimeout(t); t = setTimeout(() => ISO.net.send({ h: 'px_motto', text: m }), 500); }; })(),
    rot: i => ISO.net.send({ h: 'px_rot', i }),
    start, stop, applyDev, isDev, toast: say, syncNow, get linkUp() { return linkUp; },
  };
})(window.ISO = window.ISO || {});
