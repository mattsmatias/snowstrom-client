/* Kirjautuminen ja rekisteröityminen – perussivut, oikeat tilit Snowstormin palvelimella (src/net.js).
 * Ulkoasu on tarkoituksella yksinkertainen; hiotaan myöhemmin (spritepohjainen versio on gitissä).
 * - Kirjaudu: sähköposti + salasana (+ Muista minut). Rekisteröidy: käyttäjänimi, sähköposti, salasana, vahvistus.
 * - Palvelin tarkistaa kaiken (nimi 3–16: kirjaimet, numerot, välilyönti, _ ja -; sähköposti; salasana ≥ 6;
 *   varattu nimi/sähköposti; liian monta yritystä). Sivu tarkistaa samat ennen lähetystä ja näyttää palvelimen vastaukset suomeksi.
 * - Muista minut: palvelimen antama kirjautumistunnus (30 pv) tallennetaan selaimeen; seuraavalla kerralla kirjaudutaan
 *   sillä automaattisesti. Salasanaa ei tallenneta.
 * - Onnistuminen vie huoneeseen; hahmon nimeksi tulee tilin nimi. Uloskirjautuminen: ISO.auth.logout(). */
(function (ISO) {
  'use strict';
  const TOKEN = 'snowstorm.token';
  const MSG_KEYS = ['bad_name', 'bad_email', 'short_pass', 'email_taken', 'name_taken', 'wrong_login', 'slow_down', 'session_expired', 'banned', 'maintenance', 'origin', 'no_connection', 'timeout', 'error', 'mismatch'];
  const MSG = new Proxy({}, { get: (o, k) => MSG_KEYS.includes(k) ? ISO.t(k) : undefined });   // palvelimen vastaukset valitulla kielellä
  const css = `#auth{position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;
      background:radial-gradient(ellipse at 50% 30%,#1d3b66,#0a1424 70%);font-family:'Ubuntu',system-ui,sans-serif;color:#e8eef8;overflow:auto}
    #auth[hidden]{display:none!important}
    #auth .card{width:min(360px,100%);background:#10213b;border:1px solid #2d4f80;border-radius:16px;padding:22px 20px 18px;box-shadow:0 12px 40px rgba(0,0,0,.45)}
    #auth h1{margin:0 0 4px;font-size:26px;letter-spacing:.04em;text-align:center;color:#bfe6ff}
    #auth h2{margin:0 0 16px;font-size:16px;font-weight:400;text-align:center;color:#9fb6d6}
    #auth label{display:block;font-size:13px;color:#a9bfdc;margin:10px 0 4px}
    #auth input[type=text],#auth input[type=email],#auth input[type=password]{width:100%;box-sizing:border-box;height:44px;padding:0 12px;border-radius:10px;border:1px solid #33557f;background:#eef3fb;color:#0e1b33;font:16px 'Ubuntu',system-ui,sans-serif;outline:none}
    #auth input:focus{border-color:#7cc8ff;box-shadow:0 0 0 3px rgba(124,200,255,.3)}
    #auth .row{display:flex;align-items:center;gap:8px;margin:12px 0 4px;font-size:14px}
    #auth .row input{width:18px;height:18px;margin:0}
    #auth button.main{width:100%;height:46px;margin-top:14px;border:0;border-radius:10px;background:#1aa3e0;color:#fff;font:700 17px 'Ubuntu',system-ui,sans-serif;cursor:pointer}
    #auth button.main:disabled{opacity:.6;cursor:wait}
    #auth .switch{margin:14px 0 0;text-align:center;font-size:14px;color:#9fb6d6}
    #auth .switch button{border:0;background:none;color:#7cd0ff;font:700 14px 'Ubuntu',system-ui,sans-serif;text-decoration:underline;cursor:pointer;padding:4px}
    #auth .msg{min-height:18px;margin-top:10px;font-size:14px;color:#ffd36b;text-align:center}
    #auth .msg.ok{color:#8ef0a8}
    #auth .card{position:relative}
    #auth .card .langpick{position:absolute;top:12px;right:12px}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const root = document.createElement('div'); root.id = 'auth'; root.setAttribute('role', 'dialog');
  document.body.appendChild(root);
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* - */ } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* - */ } } };
  let screen = null;
  const $ = q => root.querySelector(q);

  function show(name, note) {
    screen = name; root.hidden = false; root.setAttribute('aria-label', ISO.t(name === 'login' ? 'a_dlg_login' : 'a_dlg_register')); const t = ISO.t;
    root.innerHTML = name === 'login' ? `<form class="card" novalidate>
        <h1>SNOWSTORM</h1><h2>${t('a_login_title')}</h2>
        <label for="a-email">${t('a_email')}</label><input id="a-email" name="email" type="email" autocomplete="email" maxlength="120" required>
        <label for="a-pass">${t('a_pass')}</label><input id="a-pass" name="pass" type="password" autocomplete="current-password" required>
        <label class="row"><input name="remember" type="checkbox" checked> ${t('a_remember')}</label>
        <button class="main" type="submit">${t('a_login_btn')}</button><div class="msg" role="alert"></div>
        <p class="switch">${t('a_no_account')} <button type="button" data-to="register">${t('a_to_register')}</button></p></form>`
      : `<form class="card" novalidate>
        <h1>SNOWSTORM</h1><h2>${t('a_register_title')}</h2>
        <label for="a-name">${t('a_name')}</label><input id="a-name" name="name" type="text" autocomplete="username" maxlength="16" required>
        <label for="a-email">${t('a_email')}</label><input id="a-email" name="email" type="email" autocomplete="email" maxlength="120" required>
        <label for="a-pass">${t('a_pass')}</label><input id="a-pass" name="pass" type="password" autocomplete="new-password" required>
        <label for="a-pass2">${t('a_pass2')}</label><input id="a-pass2" name="pass2" type="password" autocomplete="new-password" required>
        <button class="main" type="submit">${t('a_register_btn')}</button><div class="msg" role="alert"></div>
        <p class="switch">${t('a_have_account')} <button type="button" data-to="login">${t('a_to_login')}</button></p></form>`;
    $('.card').prepend(ISO.langPicker());
    $('.switch button').addEventListener('click', e => show(e.target.dataset.to));
    $('form').addEventListener('submit', e => { e.preventDefault(); submit(); });
    if (note) setMsg(note.key ? ISO.t(note.key) : note.text, note.ok, note.key);
  }
  // kielen vaihto kesken: sama sivu uudelleen, kentät ja viesti säilyvät (viesti käännetään, jos se on tunnettu)
  let lastMsg = null;
  ISO.onLang(() => {
    if (root.hidden || (screen !== 'login' && screen !== 'register')) return;
    const vals = {}; for (const i of root.querySelectorAll('input')) vals[i.name] = i.type === 'checkbox' ? i.checked : i.value;
    const focus = document.activeElement && document.activeElement.name;
    show(screen); for (const i of root.querySelectorAll('input')) if (i.name in vals) { if (i.type === 'checkbox') i.checked = vals[i.name]; else i.value = vals[i.name]; }
    if (lastMsg) setMsg(lastMsg.key ? ISO.t(lastMsg.key) : lastMsg.text, lastMsg.ok);
    if (focus) { const f = root.querySelector(`[name=${focus}]`); if (f) f.focus(); }
  });
  function setMsg(t, ok, key) { lastMsg = t ? { text: t, ok, key } : null; const m = $('.msg'); if (m) { m.textContent = t || ''; m.classList.toggle('ok', !!ok); } }
  const val = n => { const i = $(`[name=${n}]`); return i ? i.value : ''; };
  const NAME_RE = /^[A-Za-z0-9_ -]{3,16}$/, MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  async function submit() {
    const fail = (why, field) => { setMsg(MSG[why] || why, false, MSG[why] ? why : null); if (field) $(`[name=${field}]`).focus(); };
    const email = val('email').trim().toLowerCase(), pass = val('pass');
    if (screen === 'register' && !NAME_RE.test(val('name').trim())) return fail('bad_name', 'name');
    if (!MAIL_RE.test(email)) return fail('bad_email', 'email');
    if (screen === 'register') {
      if (pass.length < 6) return fail('short_pass', 'pass');
      if (pass !== val('pass2')) return fail('mismatch', 'pass2');
    } else if (!pass) return fail('wrong_login', 'pass');
    const btn = $('button.main'); btn.disabled = true; { const k = screen === 'login' ? 'a_logging_in' : 'a_creating'; setMsg(ISO.t(k), true, k); }
    try {
      const r = screen === 'login' ? await ISO.net.login(email, pass) : await ISO.net.register(val('name').trim(), email, pass);
      const remember = screen === 'register' || $('[name=remember]').checked;
      enter(r, remember);
    } catch (e) { btn.disabled = false; fail(e.message); }
  }
  // sisään huoneeseen: tilin nimi hahmolle; tunnus talteen, jos Muista minut
  // Tunnukset: jokainen välilehti muistaa OMAN tilinsä (sessionStorage + muisti), joten kaksi eri tiliä saman selaimen
  // välilehdissä eivät sekoitu katkoksen jälkeen tai sivua päivittäessä. "Muista minut" (localStorage) on vain uusia välilehtiä varten.
  const TAB = 'snowstorm.tabToken';
  const tab = { get() { try { return sessionStorage.getItem(TAB); } catch (e) { return null; } }, set(v) { try { sessionStorage.setItem(TAB, v); } catch (e) { /* - */ } }, del() { try { sessionStorage.removeItem(TAB); } catch (e) { /* - */ } } };
  let memToken = null;
  // remember: true = tallenna uusia välilehtiä varten, false = älä muista (poista vain oma), undefined = älä koske
  function enter(r, remember) {
    if (r.token) { memToken = r.token; tab.set(r.token); }
    if (remember === true && r.token) store.set(TOKEN, r.token);
    else if (remember === false && store.get(TOKEN) === memToken) store.del(TOKEN);
    const R = ISO.app && ISO.app.renderer, a = R && R.actors[0]; if (a) a.name = r.user.name;
    ISO.auth.user = r.user; root.hidden = true; root.innerHTML = '';
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (R) { R.dirty = true; ISO.app.draw(); }
    if (ISO.auth.onEnter) ISO.auth.onEnter(r.user);
  }
  // hiljainen paluu katkoksen jälkeen: aina tämän välilehden oma tili; ei kirjautumissivua; virhe heitetään kutsujalle
  async function reconnect() { const t = memToken || tab.get() || store.get(TOKEN); if (!t) throw new Error('session_expired'); enter(await ISO.net.resume(t)); }
  function logout() {
    const mine = memToken || tab.get(); memToken = null; tab.del(); if (mine && store.get(TOKEN) === mine) store.del(TOKEN);
    ISO.net.logout(); ISO.auth.user = null; show('login', { key: 'a_logged_out', ok: true });
  }
  // alussa: tämän välilehden tili (päivitys) tai muistettu tili (uusi välilehti) -> automaattinen kirjautuminen, muuten kirjautumissivu
  async function start() {
    const t = memToken || tab.get() || store.get(TOKEN);
    if (!t) { show('login'); return; }
    screen = 'resume'; root.hidden = false; root.innerHTML = '<div class="card"><h1>SNOWSTORM</h1><h2>' + ISO.t('a_logging_in') + '</h2></div>';
    try { enter(await ISO.net.resume(t)); }
    catch (e) {
      if (e.message === 'session_expired') { if (tab.get() === t) tab.del(); if (store.get(TOKEN) === t) store.del(TOKEN); if (memToken === t) memToken = null; }
      show('login', MSG[e.message] ? { key: e.message } : { text: e.message });
    }
  }

  ISO.auth = { show, logout, start, reconnect, el: root, user: null, get screen() { return screen; }, get MSG() { return Object.fromEntries(MSG_KEYS.map(k => [k, ISO.t(k)])); } };
  start();
})(window.ISO = window.ISO || {});
