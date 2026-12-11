/* Kaverilista (palkki ruudun alareunassa, viestikentän alla) – online-tilassa.
 * - Jokainen kaveri omana laattanaan: pää (hahmon oma pääkuva), nimi ja pallo: vihreä = paikalla, harmaa = ei paikalla.
 *   Paikalla olevat ensin, sitten aakkosjärjestys. Paljon kavereita: palkki vierii vaakasuunnassa.
 * - Laatan painallus: valikko (Paikalla / Samassa huoneessa / Ei paikalla, Näytä profiili, Poista kavereista – vahvistus).
 * - Oikealla: Lisää kaveri (käyttäjänimi -> kaveripyyntö) ja Asetukset (kieli, kirjaudu ulos).
 * - Palkin korkeus kerrotaan muuttujassa --fbar, jonka mukaan viestikenttä ja testipaneeli nousevat sen yläpuolelle. */
(function (ISO) {
  'use strict';
  const app = ISO.app, R = app.renderer;
  const css = `#fbar{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:6;max-width:760px;margin:0 auto;display:flex;gap:8px;align-items:center;
      padding:6px;box-sizing:border-box;border-radius:12px;background:linear-gradient(#262d40,#1a2030);border:1px solid #444d66;box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 4px 14px rgba(0,0,0,.4);font-family:'Ubuntu',system-ui,sans-serif}
    #fbar[hidden]{display:none!important}
    #fbar .list{flex:1;min-width:0;display:flex;gap:8px;overflow-x:auto;overflow-y:visible;scrollbar-width:none;padding-top:14px;margin-top:-14px}
    #fbar .list::-webkit-scrollbar{display:none}
    #fbar .chip{flex:none;position:relative;display:flex;align-items:center;gap:8px;height:44px;min-width:128px;max-width:210px;padding:0 14px 0 50px;box-sizing:border-box;
      border-radius:9px;background:linear-gradient(#3a4258,#2c3346);border:1px solid #535d78;box-shadow:inset 0 1px 0 rgba(255,255,255,.08);color:#fff;font:700 15px/1 'Ubuntu',system-ui,sans-serif;cursor:pointer;text-align:left}
    #fbar .chip:hover{border-color:#7b88a8}
    #fbar .chip.off{color:#aeb6c8}
    #fbar .chip.off .head{filter:grayscale(.55) brightness(.85)}
    #fbar .chip .head{position:absolute;left:9px;bottom:3px;image-rendering:pixelated;image-rendering:crisp-edges;pointer-events:none}
    #fbar .chip .dot{position:absolute;left:3px;bottom:3px;z-index:1;width:9px;height:9px;border-radius:50%;background:#7c8496;border:2px solid #1a2030;box-sizing:content-box}
    #fbar .chip:not(.off) .dot{background:#4fd65a}
    #fbar .chip .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #fbar .empty{color:#9aa4ba;font-size:13px;padding:0 8px;align-self:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #fbar .icon{flex:none;width:50px;height:44px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:linear-gradient(#3a4258,#2c3346);border:1px solid #535d78;color:#fff;cursor:pointer;padding:0}
    #fbar .icon[aria-expanded=true]{background:#2c6fa8;border-color:#77b3d5}
    #fbar .icon svg{width:24px;height:24px}
    #fbar .icon img{width:32px;height:32px;display:block}
    @media (max-width:520px){#fbar{gap:5px;padding:5px}#fbar .icon{width:40px}#fbar .icon img{width:28px;height:28px}#fbar .chip{min-width:110px}}
    .fpop .frow{display:flex;align-items:center;gap:8px;width:100%;min-height:36px;padding:4px 6px;margin:2px 0;border-radius:8px;border:0;background:transparent;color:#eef2f8;font:14px 'Ubuntu',system-ui,sans-serif;text-align:left;cursor:pointer;box-sizing:border-box}
    .fpop .frow:hover{background:#26314a}.fpop .frow .dot{flex:none;width:9px;height:9px;border-radius:50%;background:#7c8496}.fpop .frow.on .dot{background:#4fd65a}
    .fpop .frow .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}.fpop .frow .st{margin:0;font-size:12px}
    .fpop .sec{margin:10px 0 2px;color:#9fb0c8;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
    .fpop .req{display:flex;align-items:center;gap:6px;margin:4px 0}.fpop .req .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;font-weight:700}
    .fpop .req button{display:flex;align-items:center;gap:4px;height:30px;padding:0 10px;border-radius:7px;border:1px solid #3a4560;background:#26314a;color:#fff;font:700 12px 'Ubuntu',system-ui,sans-serif;cursor:pointer}.fpop .req .yes{background:#2f8a52;border-color:#6fbf8a}
    .fpop .scroll{max-height:min(50vh,360px);overflow-y:auto;margin:0 -4px;padding:0 4px}
    .fpop .news{margin:8px 0 12px}.fpop .news time{color:#8392ab;font-size:12px}.fpop .news h4{margin:2px 0 4px;font-size:15px}.fpop .news p{margin:0;color:#dfe5ee;white-space:pre-line}
    .fpop{position:fixed;z-index:22;width:min(260px,calc(100% - 16px));box-sizing:border-box;padding:12px;border-radius:12px;background:rgba(20,26,40,.98);border:1px solid #4a5f86;
      box-shadow:0 8px 24px rgba(0,0,0,.5);color:#eef2f8;font:14px/1.35 'Ubuntu',system-ui,sans-serif}
    .fpop[hidden]{display:none!important}
    .fpop h3{margin:0 0 2px;font-size:16px}
    .fpop .st{color:#9fb0c8;font-size:13px;margin-bottom:10px}.fpop .st.on{color:#7fe08f}
    .fpop button.act{display:block;width:100%;height:36px;margin-top:6px;border-radius:8px;border:1px solid #3a4560;background:#26314a;color:#fff;font:700 14px 'Ubuntu',system-ui,sans-serif;cursor:pointer}
    .fpop button.act.main{background:#2c6fa8;border-color:#77b3d5}.fpop button.act.danger{background:#7a2b34;border-color:#c25a66}
    .fpop input{width:100%;box-sizing:border-box;height:40px;padding:0 10px;border-radius:8px;border:1px solid #3a4560;background:#eef3fb;color:#0e1b33;font:16px 'Ubuntu',system-ui,sans-serif;outline:none}
    .fpop .row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 8px}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const ICON_ADD = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M1.5 20c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5z"/><path d="M19 7v8M15 11h8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  const ICON_GEAR = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10.3 2h3.4l.5 2.6c.6.2 1.2.5 1.7.9l2.5-.9 1.7 3-2 1.7c.1.6.1 1.3 0 1.9l2 1.7-1.7 3-2.5-.9c-.5.4-1.1.7-1.7.9l-.5 2.6h-3.4l-.5-2.6c-.6-.2-1.2-.5-1.7-.9l-2.5.9-1.7-3 2-1.7c-.1-.6-.1-1.3 0-1.9l-2-1.7 1.7-3 2.5.9c.5-.4 1.1-.7 1.7-.9zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"/></svg>';
  const bar = Object.assign(document.createElement('nav'), { id: 'fbar', hidden: true });
  const ic = n => `<img src="assets/ui/icons/${n}.png" alt="" aria-hidden="true">`;
  bar.innerHTML = `<button type="button" class="icon flist" aria-expanded="false">${ic('kaverilista')}</button><div class="list" role="list"></div>` +
    `<button type="button" class="icon add" aria-expanded="false">${ICON_ADD}</button><button type="button" class="icon news" aria-expanded="false">${ic('uutiset')}</button><button type="button" class="icon gear" aria-expanded="false">${ic('asetukset')}</button>`;
  document.body.appendChild(bar);
  const list = bar.querySelector('.list'), addBtn = bar.querySelector('.add'), gearBtn = bar.querySelector('.gear'), listBtn = bar.querySelector('.flist'), newsBtn = bar.querySelector('.news');
  const pop = Object.assign(document.createElement('div'), { className: 'fpop', id: 'friendPop', hidden: true }); pop.setAttribute('role', 'dialog'); document.body.appendChild(pop);
  let popFor = null;   // 'add' | 'gear' | friend id

  function headImg(skin) {
    const d = ISO.chat.headData(skin || 'neulepaita'); if (!d) return null;
    const img = Object.assign(document.createElement('img'), { className: 'head', src: d.url, alt: '' });
    const dpr = devicePixelRatio || 1, k = Math.max(1, Math.round(dpr * 1.34));   // kokonaisia näyttöpikseleitä per kuvapikseli: terävä
    img.style.width = (d.w * k / dpr) + 'px'; img.style.height = (d.h * k / dpr) + 'px'; return img;
  }
  function sorted() {
    return [...ISO.social.info].filter(([id]) => ISO.social.friends.get(id) === 'ok')
      .sort(([, a], [, b]) => (b.on - a.on) || a.name.localeCompare(b.name, ISO.LANG));
  }
  function render() {
    list.textContent = '';
    const fr = sorted();
    if (!fr.length) { list.appendChild(Object.assign(document.createElement('div'), { className: 'empty', textContent: ISO.t('fb_none') })); }
    for (const [id, f] of fr) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (f.on ? '' : ' off'); b.dataset.id = id; b.setAttribute('role', 'listitem');
      b.setAttribute('aria-label', f.name + ', ' + ISO.t(f.on ? 'fb_online' : 'fb_offline'));
      const h = headImg('neulepaita'); if (h) { b.appendChild(h); b.style.paddingLeft = Math.round(parseFloat(h.style.width) + 15) + 'px'; }   // nimi pään oikealle puolelle
      b.appendChild(Object.assign(document.createElement('span'), { className: 'dot' }));
      b.appendChild(Object.assign(document.createElement('span'), { className: 'nm', textContent: f.name }));
      b.addEventListener('click', () => popFor === id ? closePop() : openFriend(id, b));
      list.appendChild(b);
    }
    if (typeof popFor === 'number') { const b = list.querySelector(`[data-id="${popFor}"]`); if (b && ISO.social.info.has(popFor)) openFriend(popFor, b); else closePop(); }
  }
  // ---- valikot ----
  function place(anchor) {
    const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, vw = document.documentElement.clientWidth;
    pop.style.left = Math.round(Math.min(Math.max(8, r.left + r.width / 2 - w / 2), vw - w - 8)) + 'px';
    pop.style.bottom = Math.round(innerHeight - r.top + 8) + 'px';
  }
  function show(kind, anchor, html) {
    popFor = kind; pop.innerHTML = html; pop.hidden = false; place(anchor);
    addBtn.setAttribute('aria-expanded', kind === 'add'); gearBtn.setAttribute('aria-expanded', kind === 'gear'); listBtn.setAttribute('aria-expanded', kind === 'list'); newsBtn.setAttribute('aria-expanded', kind === 'news');
  }
  function closePop() { pop.hidden = true; popFor = null; for (const b of [addBtn, gearBtn, listBtn, newsBtn]) b.setAttribute('aria-expanded', 'false'); }
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  function openFriend(id, anchor) {
    const f = ISO.social.info.get(id); if (!f) return;
    const actor = ISO.online.byId.get(id), here = !!actor;
    const st = here ? ISO.t('fb_here') : ISO.t(f.on ? 'fb_online' : 'fb_offline');
    show(id, anchor, `<h3>${esc(f.name)}</h3><div class="st${f.on ? ' on' : ''}">${esc(st)}</div>` +
      (here ? `<button type="button" class="act main prof">${esc(ISO.t('fb_profile'))}</button>` : '') +
      `<button type="button" class="act danger del">${esc(ISO.t('fb_remove'))}</button>`);
    const prof = pop.querySelector('.prof'); if (prof) prof.onclick = () => { closePop(); ISO.profile.open(actor); };
    const del = pop.querySelector('.del');
    del.onclick = () => { if (del.dataset.sure) { closePop(); ISO.social.remove(id); } else { del.dataset.sure = 1; del.textContent = ISO.t('fb_remove_sure'); } };
  }
  function openAdd() {
    show('add', addBtn, `<h3>${esc(ISO.t('fb_add'))}</h3><form><input name="n" type="text" maxlength="16" autocomplete="off" placeholder="${esc(ISO.t('fb_add_ph'))}" aria-label="${esc(ISO.t('fb_add_ph'))}">` +
      `<button type="submit" class="act main">${esc(ISO.t('fb_send'))}</button></form>`);
    const inp = pop.querySelector('input'); inp.focus();
    pop.querySelector('form').onsubmit = e => {
      e.preventDefault(); const n = inp.value.trim(); if (!n) return;
      if (ISO.auth.user && n.toLowerCase() === String(ISO.auth.user.name).toLowerCase()) { ISO.online.toast(ISO.t('fb_self')); return; }
      ISO.net.send({ h: 'f_add', name: n }); closePop();
    };
  }
  function openGear() {
    show('gear', gearBtn, `<h3>${esc(ISO.t('fb_settings'))}</h3><div class="row"><span>${esc(ISO.t('lang'))}</span></div><button type="button" class="act danger out">${esc(ISO.t('p_logout'))}</button>`);
    pop.querySelector('.row').appendChild(ISO.langPicker());
    pop.querySelector('.out').onclick = () => { closePop(); ISO.auth.logout(); };
  }
  // koko kaverilista: kaveripyynnöt (hyväksy / hylkää), kaverit tiloineen, lähetetyt pyynnöt
  function openList() {
    const all = [...ISO.social.info].map(([id, f]) => ({ id, ...f, st: ISO.social.friends.get(id) }));
    const ins = all.filter(f => f.st === 'in'), outs = all.filter(f => f.st === 'out');
    const oks = all.filter(f => f.st === 'ok').sort((a, b) => (b.on - a.on) || a.name.localeCompare(b.name, ISO.LANG));
    let h = `<h3>${esc(ISO.t('fb_count', { n: oks.length }))}</h3><div class="scroll">`;
    if (ins.length) h += `<div class="sec">${esc(ISO.t('fb_requests'))}</div>` + ins.map(f => `<div class="req" data-id="${f.id}"><span class="nm">${esc(f.name)}</span><button type="button" class="yes"><img class="ok-ic" src="assets/ui/icons/hyvaksy.png" alt="" aria-hidden="true">${esc(ISO.t('fr_yes'))}</button><button type="button" class="no">${esc(ISO.t('fr_no'))}</button></div>`).join('');
    if (!oks.length && !ins.length) h += `<div class="st">${esc(ISO.t('fb_none'))}</div>`;
    h += oks.map(f => { const here = ISO.online.byId.has(f.id); return `<button type="button" class="frow${f.on ? ' on' : ''}" data-id="${f.id}"><span class="dot"></span><span class="nm">${esc(f.name)}</span><span class="st">${esc(ISO.t(here ? 'fb_here' : f.on ? 'fb_online' : 'fb_offline'))}</span></button>`; }).join('');
    if (outs.length) h += `<div class="sec">${esc(ISO.t('fb_waiting'))}</div>` + outs.map(f => `<div class="frow"><span class="dot"></span><span class="nm">${esc(f.name)}</span></div>`).join('');
    show('list', listBtn, h + '</div>');
    for (const row of pop.querySelectorAll('button.frow')) row.onclick = () => openFriend(+row.dataset.id, listBtn);
    for (const rq of pop.querySelectorAll('.req')) {
      const id = +rq.dataset.id;
      rq.querySelector('.yes').onclick = () => { ISO.net.send({ h: 'f_accept', id }); ISO.social.friends.set(id, 'ok'); const i = ISO.social.info.get(id); if (i) i.on = true; render(); openList(); };
      rq.querySelector('.no').onclick = () => ISO.social.remove(id);
    }
  }
  // uutiset: assets/news.json [{ date, fi: { title, text }, en: { title, text } }], uusin ensin
  let news = null;
  async function openNews() {
    show('news', newsBtn, `<h3>${esc(ISO.t('fb_news'))}</h3><div class="scroll"></div>`);
    const box = pop.querySelector('.scroll');
    try { if (!news) news = await (await fetch('assets/news.json', { cache: 'no-cache' })).json(); }
    catch (e) { box.innerHTML = `<div class="st">${esc(ISO.t('n_fail'))}</div>`; return; }
    if (popFor !== 'news') return;
    const items = [...news].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    box.innerHTML = items.length ? items.map(n => { const t = n[ISO.LANG] || n.fi || {}; const d = new Date(n.date);
      return `<article class="news"><time datetime="${esc(n.date)}">${esc(isNaN(d) ? n.date : d.toLocaleDateString(ISO.LANG === 'fi' ? 'fi-FI' : 'en-GB'))}</time><h4>${esc(t.title || '')}</h4><p>${esc(t.text || '')}</p></article>`; }).join('')
      : `<div class="st">${esc(ISO.t('n_empty'))}</div>`;
  }
  listBtn.addEventListener('click', () => popFor === 'list' ? closePop() : openList());
  newsBtn.addEventListener('click', () => popFor === 'news' ? closePop() : openNews());
  addBtn.addEventListener('click', () => popFor === 'add' ? closePop() : openAdd());
  gearBtn.addEventListener('click', () => popFor === 'gear' ? closePop() : openGear());
  addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) closePop(); });
  addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !bar.contains(e.target)) closePop(); }, true);
  addEventListener('resize', () => { closePop(); layout(); });

  // ---- näkyvyys ja paikka ----
  function layout() {
    const on = !bar.hidden; document.documentElement.style.setProperty('--fbar', on ? (bar.offsetHeight + 8) + 'px' : '0px');
    if (ISO.chat && ISO.chat.layout) ISO.chat.layout();
  }
  function texts() { listBtn.setAttribute('aria-label', ISO.t('fb_open_list')); listBtn.title = ISO.t('fb_open_list'); newsBtn.setAttribute('aria-label', ISO.t('fb_news')); newsBtn.title = ISO.t('fb_news');
    addBtn.setAttribute('aria-label', ISO.t('fb_add')); addBtn.title = ISO.t('fb_add'); gearBtn.setAttribute('aria-label', ISO.t('fb_settings')); gearBtn.title = ISO.t('fb_settings'); list.setAttribute('aria-label', ISO.t('fb_list')); }
  function sync() {
    const on = !!(ISO.online && ISO.online.active);
    if (bar.hidden === on) { bar.hidden = !on; if (!on) closePop(); layout(); }
    if (on) { render(); if (popFor === 'list') openList(); }
  }
  texts(); ISO.onLang(() => { texts(); render(); if (popFor === 'add') openAdd(); else if (popFor === 'gear') openGear(); else if (popFor === 'list') openList(); else if (popFor === 'news') openNews(); });
  ISO.social.onChange(sync);
  ISO.net.on(pk => { if (pk.h === 'px_room' || pk.h === 'px_join' || pk.h === 'px_left' || pk.h === '_closed') setTimeout(sync, 0); });
  const prevLogout = ISO.auth.logout; ISO.auth.logout = () => { prevLogout(); setTimeout(sync, 0); };
  ISO.friendbar = { el: bar, render, sync, closePop, get popFor() { return popFor; } };
})(window.ISO = window.ISO || {});
