/* Yhteys Snowstormin palvelimeen (emulaattori, GitHub mattsmatias/snowstrom) WebSocketilla.
 * - Osoite: ?server=… sivun osoitteessa, muuten ISO.NET.url (tuotanto wss://snowstrom.fly.dev/ws).
 * - Protokolla (src/net/protocol.ts): JSON {h:…}. hello{v} → welcome; tilit: acc_register{name,email,pass,char},
 *   acc_login{email,pass}, acc_resume{token}, acc_logout → auth_ok{user,token} tai auth_fail{why}.
 * - Palvelin katkaisee hiljaisen yhteyden 35 s jälkeen, joten ping lähtee 10 s välein.
 * - Kuollut yhteys, jota selain ei huomannut: jos pingiin ei tule mitään ISO.NET.deadMs kuluessa, yhteys suljetaan ja
 *   peli yhdistää uudelleen. Tarkistus myös heti, kun sivu tulee näkyviin tai verkko palaa.
 * - Vanhan yhteyden myöhästyneet viestit ja sulkeutuminen ohitetaan (uudelleenyhdistyksen jälkeen). */
(function (ISO) {
  'use strict';
  const qs = new URLSearchParams(location.search);
  ISO.NET = { url: qs.get('server') || 'wss://snowstrom.fly.dev/ws', protocol: 1, pingMs: 10000, timeoutMs: 12000, deadMs: 8000 };
  let ws = null, ready = null, pingTimer = 0, lastMsg = 0, pingSent = 0;
  const listeners = new Set();
  function on(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  const emit = pk => { for (const fn of [...listeners]) fn(pk); };
  // irrota yhteys: sen myöhästyneet viestit ja sulkeutuminen eivät enää vaikuta mihinkään
  function detach(sock) { if (!sock) return; sock.onopen = sock.onmessage = sock.onerror = sock.onclose = null; try { sock.close(); } catch (e) { /* - */ } }
  function drop() { const s = ws; ws = null; ready = null; clearInterval(pingTimer); detach(s); }
  // yhteys on kuollut, vaikka selain ei sitä huomannut (puhelin lepotilassa, verkko vaihtui): ping lähti, vastausta ei tullut
  function dead() { if (!ws) return; drop(); emit({ h: '_closed', code: 4900, reason: 'no_reply' }); }
  function ping() { if (!ws || ws.readyState !== WebSocket.OPEN) return; if (pingSent <= lastMsg) pingSent = Date.now(); send({ h: 'ping', t: Date.now() }); }
  setInterval(() => { if (ws && ws.readyState === WebSocket.OPEN && pingSent > lastMsg && Date.now() - pingSent > ISO.NET.deadMs) dead(); }, 2000);
  // takaisin näkyviin tai verkko palasi: tarkistetaan heti, onko yhteys vielä elossa
  const check = () => { if (ws && ws.readyState === WebSocket.OPEN) ping(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  addEventListener('online', check); addEventListener('pageshow', check);
  // avaa yhteys ja tee hello/welcome; palauttaa lupauksen, joka täyttyy kun palvelin on valmis
  function connect() {
    if (ws && ws.readyState === WebSocket.OPEN && ready) return ready;
    if (ws && ws.readyState === WebSocket.CONNECTING && ready) return ready;
    drop();
    ready = new Promise((resolve, reject) => {
      let done = false; const fail = why => { if (!done) { done = true; reject(new Error(why)); } };
      let sock; try { sock = ws = new WebSocket(ISO.NET.url); } catch (e) { fail('no_connection'); return; }
      const t = setTimeout(() => { fail('timeout'); if (ws === sock) drop(); }, ISO.NET.timeoutMs);
      sock.onopen = () => sock.send(JSON.stringify({ h: 'hello', v: ISO.NET.protocol }));
      sock.onmessage = ev => {
        if (ws !== sock) return;                                         // vanha yhteys: ei välitetä
        lastMsg = Date.now();
        let pk; try { pk = JSON.parse(ev.data); } catch (e) { return; }
        if (pk.h === 'welcome' && !done) { done = true; clearTimeout(t); resolve(pk); clearInterval(pingTimer); pingTimer = setInterval(ping, ISO.NET.pingMs); }
        emit(pk);
      };
      sock.onerror = () => fail('no_connection');
      sock.onclose = ev => {
        clearTimeout(t); fail(ev.code === 4003 ? 'origin' : 'no_connection');
        if (ws !== sock) return;                                         // vanhan yhteyden myöhästynyt sulkeutuminen: ohitetaan
        ws = null; ready = null; clearInterval(pingTimer);
        emit({ h: '_closed', code: ev.code, reason: ev.reason });
      };
    });
    return ready;
  }
  function send(pk) { if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(pk)); }
  // lähetä tilipaketti ja odota auth_ok / auth_fail
  async function auth(pk) {
    await connect();
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { off(); reject(new Error('timeout')); }, ISO.NET.timeoutMs);
      const off = on(r => {
        if (r.h === 'auth_ok') { clearTimeout(t); off(); resolve(r); }
        else if (r.h === 'auth_fail') { clearTimeout(t); off(); reject(new Error(r.why)); }
        else if (r.h === '_closed') { clearTimeout(t); off(); reject(new Error(r.code === 4003 ? 'origin' : 'no_connection')); }
      });
      send(pk);
    });
  }
  ISO.net = {
    connect, send, on, drop, dead,
    register: (name, email, pass) => auth({ h: 'acc_register', name, email, pass, char: 'ruska' }),
    login: (email, pass) => auth({ h: 'acc_login', email, pass }),
    resume: token => auth({ h: 'acc_resume', token }),
    logout() { send({ h: 'acc_logout' }); },
    get open() { return !!ws && ws.readyState === WebSocket.OPEN; },
    get socket() { return ws; },   // testeihin
  };
})(window.ISO = window.ISO || {});
