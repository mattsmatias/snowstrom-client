/* Kielet: suomi (fi) ja englanti (en). Valinta tallentuu selaimeen (pikselihuone.lang); oletus suomi.
 * - ISO.t('avain', { n: 3 }) palauttaa tekstin valitulla kielellä; {n} korvataan arvolla.
 * - ISO.setLang('en') vaihtaa kielen heti: jokainen osa, joka on rekisteröitynyt ISO.onLang(fn):llä, päivittää tekstinsä.
 * - Kielivalinta näkyy kirjautumis- ja rekisteröitymissivulla sekä oman hahmon profiilikortissa. */
(function (ISO) {
  'use strict';
  const KEY = 'pikselihuone.lang';
  ISO.LANGS = ['fi', 'en'];
  ISO.T = {
    fi: {
      // kirjautuminen
      a_login_title: 'Kirjaudu sisään', a_register_title: 'Luo tili', a_email: 'Sähköposti', a_pass: 'Salasana', a_pass2: 'Vahvista salasana',
      a_name: 'Käyttäjänimi', a_remember: 'Muista minut', a_login_btn: 'Kirjaudu', a_register_btn: 'Luo tili',
      a_no_account: 'Eikö sinulla ole tiliä?', a_to_register: 'Rekisteröidy', a_have_account: 'Onko sinulla jo tili?', a_to_login: 'Kirjaudu',
      a_logging_in: 'Kirjaudutaan…', a_creating: 'Luodaan tiliä…', a_logged_out: 'Kirjauduit ulos', a_dlg_login: 'Kirjaudu', a_dlg_register: 'Rekisteröidy',
      bad_name: 'Käyttäjänimessä 3–16 merkkiä: kirjaimia, numeroita, välilyönti, _ tai -',
      bad_email: 'Tarkista sähköpostiosoite', short_pass: 'Salasanassa vähintään 6 merkkiä',
      email_taken: 'Sähköpostilla on jo tili – kirjaudu sisään', name_taken: 'Käyttäjänimi on jo käytössä',
      wrong_login: 'Väärä sähköposti tai salasana', slow_down: 'Liian monta yritystä – odota hetki',
      session_expired: 'Kirjautuminen vanheni – kirjaudu uudelleen', banned: 'Tili on estetty', maintenance: 'Huoltokatko – yritä myöhemmin',
      origin: 'Palvelin ei hyväksy yhteyttä tästä osoitteesta', no_connection: 'Palvelimeen ei saada yhteyttä', timeout: 'Palvelin ei vastaa',
      error: 'Palvelimella tapahtui virhe – yritä uudelleen', mismatch: 'Salasanat eivät täsmää',
      lang: 'Kieli',
      // chat
      c_placeholder: 'Kirjoita viesti…', c_send: 'Lähetä', c_aria: 'Viesti', c_typing: 'kirjoittaa',
      // profiili
      p_aria: 'Hahmon profiili', p_close: 'Sulje profiili', p_motto: 'Motto', p_motto_ph: 'Kirjoita motto…', p_outfit: 'Asu', p_logout: 'Kirjaudu ulos', p_char: 'Hahmo',
      skin_neulepaita: 'Neulepaita',
      // huonekalut
      f_aria: 'Huonekalu', f_close: 'Sulje', f_turn: 'Käännä ↻', f_angle: 'Kulma {n}/{m} ({r})',
      rar_common: 'COMMON', rar_rare: 'RARE', rar_ltd: 'LTD', rar_common_sub: '', rar_rare_sub: 'Harvinainen', rar_ltd_sub: 'Limited Edition',
      furni_kissapatsas: 'Kissapatsas', rot0: 'edestä', rot1: 'oikealle', rot2: 'takaa', rot3: 'vasemmalle',
      // online
      o_count1: '{room} · <b>{n}</b> pelaaja paikalla', o_count: '{room} · <b>{n}</b> pelaajaa paikalla', o_lost: 'Yhteys katkesi – yhdistetään uudelleen…',
      o_slow: 'Hidasta vähän', o_code: 'Koodia ei voi lähettää', o_link: 'Linkkejä ei voi lähettää', o_repeat: 'Älä toista samaa viestiä', o_full: 'Huone on täynnä', o_max: 'Enintään {n} merkkiä',
      room_aula: 'Aula',
      o_reconnecting: 'Yhteys katkesi – yhdistetään uudelleen…', o_restart: 'Palvelin päivittyy – palaat peliin hetken kuluttua…', o_back: 'Yhteys palasi', o_elsewhere: 'Kirjauduit toisessa ikkunassa tai laitteessa', o_gave_up: 'Palvelimeen ei saada yhteyttä – kirjaudu uudelleen',
      p_badges: 'Merkit', p_badge_n1: '{n} merkki', p_badge_n: '{n} merkkiä', badge_beta: 'Beta', badge_beta_desc: 'Beta-testaaja – mukana Pixeltownin alusta asti',
      fr_add: 'Lisää kaveriksi', fr_sent: 'Kaveripyyntö lähetetty', fr_accept: 'Hyväksy kaveripyyntö', fr_ok: 'Kaverit',
      fr_wants: '<b>{name}</b> haluaa olla kaverisi', fr_yes: 'Hyväksy', fr_no: 'Hylkää', fr_new: '{name} on nyt kaverisi',
      fr_exists: 'Olette jo kavereita tai pyyntö on jo lähetetty', fr_notfound: 'Pelaajaa ei löytynyt',
      fb_list: 'Kaverit', fb_none: 'Ei vielä kavereita – lisää kaveri oikealta', fb_online: 'Paikalla', fb_offline: 'Ei paikalla', fb_here: 'Samassa huoneessa',
      fb_profile: 'Näytä profiili', fb_remove: 'Poista kavereista', fb_remove_sure: 'Paina uudelleen: poista', fb_add: 'Lisää kaveri', fb_add_ph: 'Käyttäjänimi',
      fb_send: 'Lähetä kaveripyyntö', fb_settings: 'Asetukset', fb_self: 'Et voi lisätä itseäsi',
      mu_mute: 'Mykistä', mu_unmute: 'Poista mykistys', mu_on: '{name} mykistetty – et näe hänen viestejään', mu_off: '{name}: mykistys poistettu',
      rp_btn: 'Ilmoita', rp_title: 'Ilmoita pelaajasta {name}', rp_reason: 'Syy', rp_text: 'Lisätietoja (valinnainen)', rp_send: 'Lähetä ilmoitus', rp_cancel: 'Peruuta',
      rp_done: 'Ilmoitus lähetetty moderaattoreille – kiitos!', rp_pick: 'Valitse syy',
      rp_r_bully: 'Kiusaaminen tai häirintä', rp_r_lang: 'Sopimaton kieli', rp_r_scam: 'Huijaus tai tunnusten kalastelu', rp_r_name: 'Sopimaton nimi tai motto', rp_r_other: 'Muu syy',
      fb_req_title: 'Kaveripyynnöt', fb_req_none: 'Ei uusia kaveripyyntöjä', fb_came: '{name} tuli paikalle', fb_prev: 'Edelliset kaverit', fb_next: 'Seuraavat kaverit',
      fb_open_list: 'Kaverilista', fb_requests: 'Kaveripyynnöt', fb_waiting: 'Odottaa hyväksyntää', fb_count: 'Kaverit ({n})', fb_news: 'Uutiset', n_empty: 'Ei uutisia vielä', n_fail: 'Uutisia ei saatu ladattua',
      h_title: 'Keskusteluhistoria', h_open: 'Näytä keskusteluhistoria', h_close: 'Sulje historia', h_empty: 'Ei vielä viestejä tässä huoneessa',
    },
    en: {
      a_login_title: 'Log in', a_register_title: 'Create account', a_email: 'Email', a_pass: 'Password', a_pass2: 'Confirm password',
      a_name: 'Username', a_remember: 'Remember me', a_login_btn: 'Log in', a_register_btn: 'Create account',
      a_no_account: "Don't have an account?", a_to_register: 'Sign up', a_have_account: 'Already have an account?', a_to_login: 'Log in',
      a_logging_in: 'Logging in…', a_creating: 'Creating account…', a_logged_out: 'You logged out', a_dlg_login: 'Log in', a_dlg_register: 'Sign up',
      bad_name: 'Username: 3–16 characters – letters, numbers, space, _ or -',
      bad_email: 'Check the email address', short_pass: 'Password needs at least 6 characters',
      email_taken: 'This email already has an account – log in', name_taken: 'That username is taken',
      wrong_login: 'Wrong email or password', slow_down: 'Too many attempts – wait a moment',
      session_expired: 'Your login expired – please log in again', banned: 'This account is banned', maintenance: 'Maintenance break – try again later',
      origin: 'The server does not accept connections from this address', no_connection: 'Cannot reach the server', timeout: 'The server is not responding',
      error: 'Something went wrong on the server – try again', mismatch: 'Passwords do not match',
      lang: 'Language',
      c_placeholder: 'Type a message…', c_send: 'Send', c_aria: 'Message', c_typing: 'typing',
      p_aria: 'Character profile', p_close: 'Close profile', p_motto: 'Motto', p_motto_ph: 'Write a motto…', p_outfit: 'Outfit', p_logout: 'Log out', p_char: 'Character',
      skin_neulepaita: 'Knit sweater',
      f_aria: 'Furniture', f_close: 'Close', f_turn: 'Rotate ↻', f_angle: 'Angle {n}/{m} ({r})',
      rar_common: 'COMMON', rar_rare: 'RARE', rar_ltd: 'LTD', rar_common_sub: '', rar_rare_sub: 'Rare', rar_ltd_sub: 'Limited Edition',
      furni_kissapatsas: 'Cat statue', rot0: 'front', rot1: 'right', rot2: 'back', rot3: 'left',
      o_count1: '{room} · <b>{n}</b> player here', o_count: '{room} · <b>{n}</b> players here', o_lost: 'Connection lost – reconnecting…',
      o_slow: 'Slow down a little', o_code: 'Code cannot be sent', o_link: 'Links cannot be sent', o_repeat: "Don't repeat the same message", o_full: 'The room is full', o_max: 'Max {n} characters',
      room_aula: 'Lobby',
      o_reconnecting: 'Connection lost – reconnecting…', o_restart: 'The server is updating – you will be back in a moment…', o_back: 'Connection restored', o_elsewhere: 'You logged in from another window or device', o_gave_up: 'Cannot reach the server – please log in again',
      p_badges: 'Badges', p_badge_n1: '{n} badge', p_badge_n: '{n} badges', badge_beta: 'Beta', badge_beta_desc: 'Beta tester – here since the start of Pixeltown',
      fr_add: 'Add friend', fr_sent: 'Friend request sent', fr_accept: 'Accept friend request', fr_ok: 'Friends',
      fr_wants: '<b>{name}</b> wants to be your friend', fr_yes: 'Accept', fr_no: 'Decline', fr_new: '{name} is now your friend',
      fr_exists: 'You are already friends or a request is pending', fr_notfound: 'Player not found',
      fb_list: 'Friends', fb_none: 'No friends yet – add one on the right', fb_online: 'Online', fb_offline: 'Offline', fb_here: 'In this room',
      fb_profile: 'Show profile', fb_remove: 'Remove friend', fb_remove_sure: 'Tap again to remove', fb_add: 'Add friend', fb_add_ph: 'Username',
      fb_send: 'Send friend request', fb_settings: 'Settings', fb_self: 'You cannot add yourself',
      mu_mute: 'Mute', mu_unmute: 'Unmute', mu_on: '{name} muted – you will not see their messages', mu_off: '{name} unmuted',
      rp_btn: 'Report', rp_title: 'Report {name}', rp_reason: 'Reason', rp_text: 'Details (optional)', rp_send: 'Send report', rp_cancel: 'Cancel',
      rp_done: 'Report sent to the moderators – thank you!', rp_pick: 'Pick a reason',
      rp_r_bully: 'Bullying or harassment', rp_r_lang: 'Inappropriate language', rp_r_scam: 'Scam or phishing', rp_r_name: 'Inappropriate name or motto', rp_r_other: 'Other',
      fb_req_title: 'Friend requests', fb_req_none: 'No new friend requests', fb_came: '{name} came online', fb_prev: 'Previous friends', fb_next: 'Next friends',
      fb_open_list: 'Friend list', fb_requests: 'Friend requests', fb_waiting: 'Waiting for reply', fb_count: 'Friends ({n})', fb_news: 'News', n_empty: 'No news yet', n_fail: 'Could not load the news',
      h_title: 'Chat history', h_open: 'Show chat history', h_close: 'Close history', h_empty: 'No messages in this room yet',
    },
  };
  let stored = null; try { stored = localStorage.getItem(KEY); } catch (e) { /* - */ }
  ISO.LANG = ISO.LANGS.includes(stored) ? stored : 'fi';
  document.documentElement.lang = ISO.LANG;
  ISO.t = (k, v) => { let s = (ISO.T[ISO.LANG] && ISO.T[ISO.LANG][k]) ?? ISO.T.fi[k] ?? k; if (v) for (const n in v) s = s.split('{' + n + '}').join(v[n]); return s; };
  ISO.has = k => k in ISO.T.fi;
  ISO.skinName = id => ISO.has('skin_' + id) ? ISO.t('skin_' + id) : (ISO.SKINS && ISO.SKINS[id] ? ISO.SKINS[id].name : id);
  ISO.furniName = id => ISO.has('furni_' + id) ? ISO.t('furni_' + id) : (ISO.FURNI && ISO.FURNI[id] ? ISO.FURNI[id].name : id);
  ISO.roomName = room => room && ISO.has('room_' + room.id) ? ISO.t('room_' + room.id) : room ? room.name : '';
  const fns = new Set();
  ISO.onLang = fn => { fns.add(fn); return () => fns.delete(fn); };
  ISO.setLang = l => {
    if (!ISO.LANGS.includes(l) || l === ISO.LANG) return;
    ISO.LANG = l; document.documentElement.lang = l; try { localStorage.setItem(KEY, l); } catch (e) { /* - */ }
    for (const fn of [...fns]) fn(l);
  };
  // pieni FI | EN -valitsin (kirjautumissivu, profiilikortti)
  const css = `.langpick{display:inline-flex;border:1px solid #3d5a84;border-radius:8px;overflow:hidden}
    .langpick button{min-width:38px;height:30px;border:0;background:transparent;color:#b9cbe4;font:700 13px 'Ubuntu',system-ui,sans-serif;cursor:pointer;padding:0 8px}
    .langpick button[aria-pressed=true]{background:#2c6fa8;color:#fff}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  ISO.langPicker = () => {
    const el = document.createElement('div'); el.className = 'langpick'; el.setAttribute('role', 'group');
    const paint = () => { el.setAttribute('aria-label', ISO.t('lang')); for (const b of el.children) b.setAttribute('aria-pressed', b.dataset.lang === ISO.LANG); };
    for (const l of ISO.LANGS) { const b = document.createElement('button'); b.type = 'button'; b.dataset.lang = l; b.textContent = l.toUpperCase(); b.addEventListener('click', () => ISO.setLang(l)); el.appendChild(b); }
    paint(); ISO.onLang(paint); return el;
  };
})(window.ISO = window.ISO || {});
