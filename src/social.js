/* Muut pelaajat (Habbo-tyyli):
 * - Nimilappu: hiiri hahmon päällä -> käyttäjänimi tummassa lapussa pään yläpuolella (seuraa hahmoa).
 * - Kääntyminen: kun painat toista hahmoa, oma hahmo kääntyy katsomaan sitä (online: kaikki näkevät, px_dir).
 * - Kaverit (emulaattorin valmis kaverijärjestelmä: f_list, f_add, f_accept, f_del, f_req, f_new):
 *   toisen pelaajan profiilissa "Lisää kaveriksi" (tai Pyyntö lähetetty / Hyväksy kaveripyyntö / Kaverit + hyväksymismerkki);
 *   saaja näkee ilmoituksen "X haluaa olla kaverisi" ja napit Hyväksy / Hylkää. Avoimet pyynnöt näytetään myös kirjautuessa. */
(function (ISO) {
  'use strict';
  const app = ISO.app, R = app.renderer;
  const css = `#nameTag{position:fixed;z-index:7;transform:translate(-50%,-100%);padding:2px 7px 3px;border-radius:6px;background:rgba(10,12,18,.82);
      border:1px solid rgba(255,255,255,.18);color:#fff;font:700 12px/1.25 'Ubuntu',system-ui,sans-serif;white-space:nowrap;pointer-events:none}
    #nameTag[hidden],#friendReq[hidden]{display:none!important}
    #friendReq{position:fixed;left:50%;bottom:calc(64px + var(--fbar,0px) + env(safe-area-inset-bottom));transform:translateX(-50%);animation:frIn .18s ease-out;z-index:30;width:min(320px,calc(100% - 24px));box-sizing:border-box;padding:12px 14px;
      border-radius:12px;background:rgba(20,26,40,.97);border:1px solid #4a5f86;box-shadow:0 8px 24px rgba(0,0,0,.5);color:#eef2f8;font:14px/1.35 'Ubuntu',system-ui,sans-serif}
    @keyframes frIn{from{opacity:0;transform:translate(-50%,8px)}to{opacity:1;transform:translate(-50%,0)}}
    #friendReq .row{display:flex;gap:8px;margin-top:10px}
    #friendReq button{flex:1;height:38px;border-radius:9px;font:700 14px 'Ubuntu',system-ui,sans-serif;cursor:pointer;border:1px solid #3a4560;background:#26314a;color:#fff}
    #friendReq button.yes{background:#2f8a52;border-color:#6fbf8a}
    #friendReq button,#profile .friend{display:flex;align-items:center;justify-content:center;gap:6px}
    .ok-ic{width:20px;height:20px;flex:none;display:block}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const online = () => ISO.online && ISO.online.active;

  // ---- nimilappu ----
  const tag = Object.assign(document.createElement('div'), { id: 'nameTag', hidden: true }); document.body.appendChild(tag);
  let hoverA = null, raf = 0;
  function placeTag() {
    raf = 0; if (!hoverA || !R.actors.includes(hoverA)) { tag.hidden = true; hoverA = null; return; }
    const p = ISO.chat.headCss(hoverA); tag.style.left = Math.round(p.x) + 'px'; tag.style.top = Math.round(p.y - 4) + 'px';
    raf = requestAnimationFrame(placeTag);                               // seuraa kävellessä
  }
  app.onActorHover = a => {
    hoverA = a; cancelAnimationFrame(raf); raf = 0;
    if (!a) { tag.hidden = true; return; }
    tag.textContent = a.name || ISO.skinName(a.skin); tag.hidden = false; placeTag();
  };

  // ---- oma hahmo kääntyy katsomaan painettua hahmoa ----
  ISO.dirTowards = (from, to) => {
    const dx = to.x - from.x, dy = to.y - from.y; if (!dx && !dy) return null;
    const ang = Math.atan2(dy, dx); let best = 0, bd = Infinity;
    ISO.DIRS.forEach((d, i) => { const e = Math.abs(Math.atan2(Math.sin(ang - Math.atan2(d.dy, d.dx)), Math.cos(ang - Math.atan2(d.dy, d.dx)))); if (e < bd - 1e-9) { bd = e; best = i; } });
    return best;
  };
  const prevTap = app.onActorTap;
  app.onActorTap = a => {
    const me = R.actors[0];
    if (me && a !== me && !me.step && !(me.path && me.path.length)) {
      const d = ISO.dirTowards(me, a);
      if (d !== null && d !== me.dir) { me.dir = d; R.dirty = true; app.draw(); if (online()) ISO.online.dir(d); }
    }
    if (prevTap) prevTap(a);
  };

  // ---- kaverit ----
  const friends = new Map();            // pelaajan id -> 'ok' | 'in' | 'out'
  const info = new Map();               // pelaajan id -> { name, on } (kaverilista, src/friendbar.js)
  const subs = new Set(); const changed = () => { for (const fn of subs) fn(); };
  const shown = new Set(); const queue = [];
  const box = Object.assign(document.createElement('div'), { id: 'friendReq', hidden: true }); box.setAttribute('role', 'alertdialog'); document.body.appendChild(box);
  let cur = null;
  function showNext() {
    while (!cur && queue.length) { const q = queue.shift(); if (friends.get(q.id) === 'in' && here(q.id)) cur = q; }
    if (cur) { box.hidden = false; paintReq(); }
  }
  // pyytäjä lähti huoneesta tai pelistä: ponnahdus pois, pyyntö jää kaveripyyntöihin
  setInterval(() => { if (cur && !here(cur.id)) drop(cur.id); for (const q of [...queue]) if (!here(q.id)) drop(q.id); }, 500);
  function paintReq() {
    if (!cur) return;
    box.innerHTML = `<div class="txt">${ISO.t('fr_wants', { name: esc(cur.name) })}</div><div class="row"><button type="button" class="yes"></button><button type="button" class="no"></button></div>`;
    box.querySelector('.yes').innerHTML = '<img class="ok-ic" src="assets/ui/icons/hyvaksy.png" alt="" aria-hidden="true"><span></span>'; box.querySelector('.yes span').textContent = ISO.t('fr_yes'); box.querySelector('.no').innerHTML = '<img class="ok-ic" src="assets/ui/icons/hylkaa.png" alt="" aria-hidden="true"><span></span>'; box.querySelector('.no span').textContent = ISO.t('fr_no');
    box.querySelector('.yes').onclick = () => answer(true); box.querySelector('.no').onclick = () => answer(false);
  }
  // Ponnahdus näkyy vain, kun pyytäjä on samassa huoneessa. Muuten (tai kun hän lähtee) pyyntö odottaa
  // kaveripyynnöissä alhaalla (punainen numero) ja siihen vastataan sieltä.
  const here = id => !!(ISO.online && ISO.online.active && ISO.online.byId.has(id));
  const linked = () => !!(ISO.net.open && ISO.online && ISO.online.linkUp);
  function answer(yes) { if (cur) reply(cur.id, yes, cur.name); }
  /** vastaus pyyntöön (ponnahdus tai kaveripyyntölista). Katkoksen aikana ei lähetetä: pyyntö jää odottamaan */
  function reply(id, yes, name) {
    if (!linked()) { ISO.online && ISO.online.toast(ISO.t('o_reconnecting')); return false; }
    name = name || (info.get(id) || {}).name || '';
    if (yes) { ISO.net.send({ h: 'f_accept', id }); friends.set(id, 'ok'); info.set(id, { name, on: true }); ISO.online && ISO.online.toast(ISO.t('fr_new', { name })); }
    else { ISO.net.send({ h: 'f_del', id }); friends.delete(id); info.delete(id); }
    shown.delete(id); drop(id); changed(); refreshProfile(); return true;
  }
  /** ponnahdus pois tältä pelaajalta (vastattu, lähti huoneesta tai pelistä); pyyntö jää listaan, jos siihen ei vastattu */
  function drop(id) {
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].id === id) queue.splice(i, 1);
    if (cur && cur.id === id) { cur = null; box.hidden = true; setTimeout(showNext, 250); }
  }
  function ask(r) {
    if (shown.has(r.id) || !here(r.id)) return;      // ei huoneessa: vain kaveripyyntöihin
    shown.add(r.id); queue.push(r); showNext();
  }
  function refreshProfile() { if (ISO.profile) ISO.profile.refresh(); }
  ISO.net.on(pk => {
    switch (pk.h) {
      case 'f_list':
        friends.clear(); info.clear();
        for (const f of pk.list || []) { friends.set(f.id, f.status); info.set(f.id, { name: f.name, on: !!f.on }); }
        if (cur && friends.get(cur.id) !== 'in') drop(cur.id);   // vastattu jo muualla (toinen välilehti)
        refreshProfile(); changed(); break;
      case 'f_on': { const i = info.get(pk.id); if (i) { i.on = !!pk.on; changed(); } break; }
      case 'f_req': friends.set(pk.from.id, 'in'); if (!info.has(pk.from.id)) info.set(pk.from.id, { name: pk.from.name, on: true });
        ask({ id: pk.from.id, name: pk.from.name }); refreshProfile(); changed(); break;
      case 'f_new': friends.set(pk.id, 'ok'); info.set(pk.id, { name: pk.name, on: true }); ISO.online && ISO.online.toast(ISO.t('fr_new', { name: pk.name })); refreshProfile(); changed(); break;
      case 'notice':
        if (pk.key === 'f_sent') ISO.online && ISO.online.toast(ISO.t('fr_sent'));
        else if (pk.key === 'f_exists') ISO.online && ISO.online.toast(ISO.t('fr_exists'));
        else if (pk.key === 'f_now_friends') refreshProfile();
        else if (pk.key === 'f_not_found') ISO.online && ISO.online.toast(ISO.t('fr_notfound'));
        break;
      case '_closed': cur = null; box.hidden = true; queue.length = 0; changed(); break;   // ei näytetä samaa uudelleen yhdistämisen jälkeen
    }
  });
  // ---- mykistys (tässä selaimessa, tilikohtainen) ja ilmoitus moderaattoreille (palvelimen report-paketti) ----
  const muteKey = () => 'pikselihuone.muted.' + (ISO.auth.user ? ISO.auth.user.id : 0);
  let muted = new Set(), mutedFor = null;
  function loadMuted() { const k = muteKey(); if (k === mutedFor) return; mutedFor = k; try { muted = new Set(JSON.parse(localStorage.getItem(k) || '[]')); } catch (e) { muted = new Set(); } }
  const isMuted = id => { loadMuted(); return muted.has(id); };
  function setMuted(a, on) {
    loadMuted(); if (on) muted.add(a.id); else muted.delete(a.id);
    try { localStorage.setItem(muteKey(), JSON.stringify([...muted])); } catch (e) { /* - */ }
    if (on) { a.typing = false; for (const b of [...ISO.chat.bubbles]) if (b.actor === a) { b.el.remove(); ISO.chat.bubbles.splice(ISO.chat.bubbles.indexOf(b), 1); } ISO.chat.place(); }
    ISO.online.toast(ISO.t(on ? 'mu_on' : 'mu_off', { name: a.name })); refreshProfile();
  }
  const REASONS = ['bully', 'lang', 'scam', 'name', 'other'];
  const rp = Object.assign(document.createElement('div'), { className: 'fpop', id: 'reportBox', hidden: true }); rp.setAttribute('role', 'dialog'); document.body.appendChild(rp);
  function openReport(a) {
    rp.innerHTML = `<h3>${esc(ISO.t('rp_title', { name: a.name }))}</h3><form novalidate>
      <label style="display:block;font-size:13px;color:#a9bfdc;margin:8px 0 4px">${esc(ISO.t('rp_reason'))}</label>
      <select name="r" style="width:100%;height:40px;border-radius:8px;border:1px solid #3a4560;background:#eef3fb;color:#0e1b33;font:15px 'Ubuntu',system-ui,sans-serif">
      <option value="">${esc(ISO.t('rp_pick'))}</option>${REASONS.map(k => `<option value="${k}">${esc(ISO.t('rp_r_' + k))}</option>`).join('')}</select>
      <label style="display:block;font-size:13px;color:#a9bfdc;margin:10px 0 4px">${esc(ISO.t('rp_text'))}</label>
      <textarea name="t" maxlength="500" rows="3" style="width:100%;box-sizing:border-box;border-radius:8px;border:1px solid #3a4560;background:#eef3fb;color:#0e1b33;font:15px 'Ubuntu',system-ui,sans-serif;padding:8px;resize:vertical"></textarea>
      <button type="submit" class="act danger" disabled>${esc(ISO.t('rp_send'))}</button><button type="button" class="act cancel">${esc(ISO.t('rp_cancel'))}</button></form>`;
    rp.hidden = false; rp.style.left = '50%'; rp.style.top = '50%'; rp.style.transform = 'translate(-50%,-50%)'; rp.style.bottom = 'auto';
    const f = rp.querySelector('form'), sel = f.querySelector('select'), send = f.querySelector('[type=submit]');
    sel.onchange = () => { send.disabled = !sel.value; };
    f.querySelector('.cancel').onclick = () => { rp.hidden = true; };
    f.onsubmit = e => {
      e.preventDefault(); if (!sel.value) return;
      const text = f.querySelector('textarea').value.trim().slice(0, 500);
      ISO.net.send({ h: 'report', who: String(a.name).slice(0, 40), reason: ('pixeltown:' + sel.value).slice(0, 60), text: text || undefined });
      rp.hidden = true; ISO.online.toast(ISO.t('rp_done'));
    };
    sel.focus();
  }
  addEventListener('keydown', e => { if (e.key === 'Escape' && !rp.hidden) rp.hidden = true; });
  // profiilikortin nappi (toisen pelaajan kortissa, online)
  ISO.profileHook = (a, mine, card) => {
    const b = card.querySelector('.friend'), m2 = card.querySelector('.mod2');
    if (mine || !online() || !a.id) { b.hidden = true; m2.hidden = true; return; }
    // mykistetty: kaiutinkuvake = poista mykistys
    m2.hidden = false; const mb = m2.querySelector('.mute'), rb = m2.querySelector('.report'), mu = isMuted(a.id);
    mb.querySelector('span').textContent = ISO.t(mu ? 'mu_unmute' : 'mu_mute'); mb.querySelector('img').src = 'assets/ui/icons/' + (mu ? 'aani' : 'mykista') + '.png'; mb.classList.toggle('on', mu); mb.onclick = () => setMuted(a, !mu);
    rb.querySelector('span').textContent = ISO.t('rp_btn'); rb.onclick = () => openReport(a);
    const st = friends.get(a.id);   // jo kavereita ('ok'): ei kaverinappia
    b.hidden = st === 'ok'; b.disabled = st === 'ok' || st === 'out'; b.classList.toggle('accept', st === 'in');
    b.textContent = ''; if (st === 'ok' || st === 'in') b.insertAdjacentHTML('afterbegin', '<img class="ok-ic" src="assets/ui/icons/hyvaksy.png" alt="" aria-hidden="true">');
    b.append(ISO.t(st === 'ok' ? 'fr_ok' : st === 'out' ? 'fr_sent' : st === 'in' ? 'fr_accept' : 'fr_add'));
    b.onclick = () => {
      if (st === 'in') { ISO.net.send({ h: 'f_accept', id: a.id }); friends.set(a.id, 'ok'); info.set(a.id, { name: a.name, on: true }); changed(); const i = queue.findIndex(q => q.id === a.id); if (i >= 0) queue.splice(i, 1); if (cur && cur.id === a.id) { cur = null; box.hidden = true; showNext(); } }
      else { ISO.net.send({ h: 'f_add', id: a.id }); friends.set(a.id, 'out'); }
      refreshProfile();
    };
  };
  ISO.onLang(() => { if (hoverA) tag.textContent = hoverA.name || ISO.skinName(hoverA.skin); paintReq(); });
  function remove(id) { ISO.net.send({ h: 'f_del', id }); friends.delete(id); info.delete(id); refreshProfile(); changed(); }
  ISO.social = { friends, info, remove, reply, isMuted, openReport, onChange: fn => { subs.add(fn); return () => subs.delete(fn); }, get request() { return cur; } };
})(window.ISO = window.ISO || {});
