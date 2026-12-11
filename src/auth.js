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
  const MSG = {
    bad_name: 'Käyttäjänimessä 3–16 merkkiä: kirjaimia, numeroita, välilyönti, _ tai -',
    bad_email: 'Tarkista sähköpostiosoite', short_pass: 'Salasanassa vähintään 6 merkkiä',
    email_taken: 'Sähköpostilla on jo tili – kirjaudu sisään', name_taken: 'Käyttäjänimi on jo käytössä',
    wrong_login: 'Väärä sähköposti tai salasana', slow_down: 'Liian monta yritystä – odota hetki',
    session_expired: 'Kirjautuminen vanheni – kirjaudu uudelleen', banned: 'Tili on estetty', maintenance: 'Huoltokatko – yritä myöhemmin',
    origin: 'Palvelin ei hyväksy yhteyttä tästä osoitteesta', no_connection: 'Palvelimeen ei saada yhteyttä', timeout: 'Palvelin ei vastaa',
    error: 'Palvelimella tapahtui virhe – yritä uudelleen', mismatch: 'Salasanat eivät täsmää',
  };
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
    #auth .msg.ok{color:#8ef0a8}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const root = document.createElement('div'); root.id = 'auth'; root.setAttribute('role', 'dialog');
  document.body.appendChild(root);
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* - */ } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* - */ } } };
  let screen = null;
  const $ = q => root.querySelector(q);

  function show(name, note) {
    screen = name; root.hidden = false; root.setAttribute('aria-label', name === 'login' ? 'Kirjaudu' : 'Rekisteröidy');
    root.innerHTML = name === 'login' ? `<form class="card" novalidate>
        <h1>SNOWSTORM</h1><h2>Kirjaudu sisään</h2>
        <label for="a-email">Sähköposti</label><input id="a-email" name="email" type="email" autocomplete="email" maxlength="120" required>
        <label for="a-pass">Salasana</label><input id="a-pass" name="pass" type="password" autocomplete="current-password" required>
        <label class="row"><input name="remember" type="checkbox" checked> Muista minut</label>
        <button class="main" type="submit">Kirjaudu</button><div class="msg" role="alert"></div>
        <p class="switch">Eikö sinulla ole tiliä? <button type="button" data-to="register">Rekisteröidy</button></p></form>`
      : `<form class="card" novalidate>
        <h1>SNOWSTORM</h1><h2>Luo tili</h2>
        <label for="a-name">Käyttäjänimi</label><input id="a-name" name="name" type="text" autocomplete="username" maxlength="16" required>
        <label for="a-email">Sähköposti</label><input id="a-email" name="email" type="email" autocomplete="email" maxlength="120" required>
        <label for="a-pass">Salasana</label><input id="a-pass" name="pass" type="password" autocomplete="new-password" required>
        <label for="a-pass2">Vahvista salasana</label><input id="a-pass2" name="pass2" type="password" autocomplete="new-password" required>
        <button class="main" type="submit">Luo tili</button><div class="msg" role="alert"></div>
        <p class="switch">Onko sinulla jo tili? <button type="button" data-to="login">Kirjaudu</button></p></form>`;
    $('.switch button').addEventListener('click', e => show(e.target.dataset.to));
    $('form').addEventListener('submit', e => { e.preventDefault(); submit(); });
    if (note) setMsg(note.text, note.ok);
  }
  function setMsg(t, ok) { const m = $('.msg'); if (m) { m.textContent = t || ''; m.classList.toggle('ok', !!ok); } }
  const val = n => { const i = $(`[name=${n}]`); return i ? i.value : ''; };
  const NAME_RE = /^[A-Za-z0-9_ -]{3,16}$/, MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  async function submit() {
    const fail = (why, field) => { setMsg(MSG[why] || why); if (field) $(`[name=${field}]`).focus(); };
    const email = val('email').trim().toLowerCase(), pass = val('pass');
    if (screen === 'register' && !NAME_RE.test(val('name').trim())) return fail('bad_name', 'name');
    if (!MAIL_RE.test(email)) return fail('bad_email', 'email');
    if (screen === 'register') {
      if (pass.length < 6) return fail('short_pass', 'pass');
      if (pass !== val('pass2')) return fail('mismatch', 'pass2');
    } else if (!pass) return fail('wrong_login', 'pass');
    const btn = $('button.main'); btn.disabled = true; setMsg(screen === 'login' ? 'Kirjaudutaan…' : 'Luodaan tiliä…', true);
    try {
      const r = screen === 'login' ? await ISO.net.login(email, pass) : await ISO.net.register(val('name').trim(), email, pass);
      const remember = screen === 'register' || $('[name=remember]').checked;
      enter(r, remember);
    } catch (e) { btn.disabled = false; fail(e.message); }
  }
  // sisään huoneeseen: tilin nimi hahmolle; tunnus talteen, jos Muista minut
  function enter(r, remember) {
    if (remember && r.token) store.set(TOKEN, r.token); else store.del(TOKEN);
    const R = ISO.app && ISO.app.renderer, a = R && R.actors[0]; if (a) a.name = r.user.name;
    ISO.auth.user = r.user; root.hidden = true; root.innerHTML = '';
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (R) { R.dirty = true; ISO.app.draw(); }
    if (ISO.auth.onEnter) ISO.auth.onEnter(r.user);
  }
  function logout() { ISO.net.logout(); store.del(TOKEN); ISO.auth.user = null; show('login', { text: 'Kirjauduit ulos', ok: true }); }
  // alussa: muistettu tunnus -> automaattinen kirjautuminen, muuten kirjautumissivu
  async function start() {
    const t = store.get(TOKEN);
    if (!t) { show('login'); return; }
    screen = 'resume'; root.hidden = false; root.innerHTML = '<div class="card"><h1>SNOWSTORM</h1><h2>Kirjaudutaan…</h2></div>';
    try { enter(await ISO.net.resume(t), true); }
    catch (e) { if (e.message === 'session_expired') store.del(TOKEN); show('login', { text: MSG[e.message] || e.message }); }
  }
  ISO.auth = { show, logout, start, el: root, user: null, get screen() { return screen; }, MSG };
  start();
})(window.ISO = window.ISO || {});
