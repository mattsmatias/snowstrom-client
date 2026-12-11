/* Yhteys Snowstormin palvelimeen (emulaattori, GitHub mattsmatias/snowstrom) WebSocketilla.
 * - Osoite: ?server=… sivun osoitteessa, muuten ISO.NET.url (tuotanto wss://snowstrom.fly.dev/ws).
 * - Protokolla (src/net/protocol.ts): JSON {h:…}. hello{v} → welcome; tilit: acc_register{name,email,pass,char},
 *   acc_login{email,pass}, acc_resume{token}, acc_logout → auth_ok{user,token} tai auth_fail{why}.
 * - Palvelin katkaisee hiljaisen yhteyden 35 s jälkeen, joten ping lähtee 10 s välein. */
(function (ISO) {
  'use strict';
  const qs = new URLSearchParams(location.search);
  ISO.NET = { url: qs.get('server') || 'wss://snowstrom.fly.dev/ws', protocol: 1, pingMs: 10000, timeoutMs: 12000 };
  let ws = null, ready = null, pingTimer = 0;
  const listeners = new Set();
  function on(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  // avaa yhteys ja tee hello/welcome; palauttaa lupauksen, joka täyttyy kun palvelin on valmis
  function connect() {
    if (ws && ws.readyState === WebSocket.OPEN && ready) return ready;
    ready = new Promise((resolve, reject) => {
      let done = false; const fail = why => { if (!done) { done = true; reject(new Error(why)); } };
      try { ws = new WebSocket(ISO.NET.url); } catch (e) { fail('no_connection'); return; }
      const t = setTimeout(() => { fail('timeout'); try { ws.close(); } catch (e) { /* - */ } }, ISO.NET.timeoutMs);
      ws.onopen = () => ws.send(JSON.stringify({ h: 'hello', v: ISO.NET.protocol }));
      ws.onmessage = ev => {
        let pk; try { pk = JSON.parse(ev.data); } catch (e) { return; }
        if (pk.h === 'welcome' && !done) { done = true; clearTimeout(t); resolve(pk); clearInterval(pingTimer); pingTimer = setInterval(() => send({ h: 'ping', t: Date.now() }), ISO.NET.pingMs); }
        for (const fn of [...listeners]) fn(pk);
      };
      ws.onerror = () => fail('no_connection');
      ws.onclose = ev => {
        clearTimeout(t); clearInterval(pingTimer); ready = null;
        fail(ev.code === 4003 ? 'origin' : 'no_connection');
        for (const fn of [...listeners]) fn({ h: '_closed', code: ev.code, reason: ev.reason });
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
    connect, send, on,
    register: (name, email, pass) => auth({ h: 'acc_register', name, email, pass, char: 'ruska' }),
    login: (email, pass) => auth({ h: 'acc_login', email, pass }),
    resume: token => auth({ h: 'acc_resume', token }),
    logout() { send({ h: 'acc_logout' }); },
    get open() { return !!ws && ws.readyState === WebSocket.OPEN; },
    get socket() { return ws; },   // testeihin
  };
})(window.ISO = window.ISO || {});
