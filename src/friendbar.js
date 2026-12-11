/* Kaverilista (palkki ruudun alareunassa, viestikentän alla) – online-tilassa.
 * Järjestys: [Kaverilista] [◀] kaverikortit [▶] [Kaveripyynnöt] [Uutiset] [Asetukset]
 * - Kaverikortit: samankokoiset (ISO.FBAR.cardW × 40 px), tasaisin välein. Paikalla: vihreä piste ja kirkas pää;
 *   ei paikalla: harmaa piste, himmennetty pää ja nimi. Paikalla olevat ensin, sitten aakkosissa.
 * - Selaus: nuolinapit näkyvät, kun kaikki eivät mahdu. Näkyvissä on aina vain kokonaisia kortteja (ei leikkautumista).
 * - Kortin painallus avaa pelaajan profiilin (myös jos kaveri ei ole samassa huoneessa).
 * - Kaveripyynnöt (oma pikselikuvake, punainen numero = saapuneet pyynnöt): hyväksy / hylkää ja kaverin lisäys nimellä.
 * - Kaverilista: kaikki kaverit tiloineen (poisto valikosta) ja odottavat lähetetyt pyynnöt.
 * - Uutiset: assets/news.json; keltainen piste, kun on lukemattomia uutisia. Asetukset: kieli, kirjaudu ulos.
 * - Kaveri tulee paikalle: pieni ilmoitus alapalkin yläpuolella.
 * - Kaikki napit samaa tyyliä (.pbtn): kulmat 8 px, reunus, pikselivarjo, korkeus 40 px; hiiri päällä = vaaleampi,
 *   painettu = painuu alas. Kuvakkeet 28 × 28 px.
 * - Palkin korkeus muuttujassa --fbar: viestikenttä nousee sen yläpuolelle. */
(function (ISO) {
  'use strict';
  ISO.FBAR = { cardW: 120, gap: 6, arrowW: 26, toastMs: 3500 };
  const css = `.pbtn{box-sizing:border-box;height:40px;border-radius:8px;border:1px solid #535d78;background:linear-gradient(#384057,#2b3245);color:#fff;
      box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 2px 0 #0c101a;cursor:pointer;font:700 14px 'Ubuntu',system-ui,sans-serif;transition:background-color .08s,filter .08s;-webkit-tap-highlight-color:transparent}
    .pbtn:hover{background:linear-gradient(#444d66,#353d54);border-color:#6f7b98}
    .pbtn:active,.pbtn.down{transform:translateY(2px);box-shadow:inset 0 2px 0 rgba(0,0,0,.35),0 0 0 #0c101a}
    .pbtn:focus-visible{outline:2px solid #8fc8ff;outline-offset:1px}
    .pbtn[aria-expanded=true]{background:linear-gradient(#3a6ea6,#2c5a8c);border-color:#7fb4e2}
    .pbtn img.ic{width:28px;height:28px;display:block;pointer-events:none}
    #chatBar{gap:6px!important}#chatBar input{height:40px!important;border-radius:8px!important}
    #chatBar .pbtn{height:40px;border-radius:8px;border-width:1px}#chatBar .pbtn.hist{width:40px;padding:0;display:flex;align-items:center;justify-content:center}#chatBar .pbtn.hist img{width:28px;height:28px}
    #chatBar .pbtn[type=submit]{padding:0 14px;background:linear-gradient(#3a76b4,#2c5f97);border-color:#7fb4e2}#chatBar .pbtn[type=submit]:hover{background:linear-gradient(#4785c4,#346aa4)}
    #fbar{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:6;max-width:760px;margin:0 auto;display:flex;gap:6px;align-items:center;
      padding:6px;box-sizing:border-box;border-radius:12px;background:linear-gradient(#252c3f,#1a2030);border:1px solid #444d66;box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 4px 14px rgba(0,0,0,.4);font-family:'Ubuntu',system-ui,sans-serif}
    #fbar[hidden]{display:none!important}
    #fbar .icon{flex:none;position:relative;width:40px;padding:0;display:flex;align-items:center;justify-content:center}
    #fbar .arrow{flex:none;width:var(--aw);padding:0;display:flex;align-items:center;justify-content:center}
    #fbar .arrow img{width:12px;height:16px;display:block;pointer-events:none}
    #fbar .arrow:disabled{opacity:.35;cursor:default}#fbar .arrow:disabled:active{transform:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 2px 0 #0c101a}
    #fbar .arrow[hidden]{display:none}
    #fbar .area{flex:1;min-width:0;display:flex;align-items:center;gap:6px}
    #fbar .vp{overflow:hidden;flex:none;padding:3px 0 3px;margin:-3px 0}
    #fbar .track{display:flex;gap:var(--gap);transition:transform .22s ease-out;will-change:transform}
    #fbar .chip{flex:none;position:relative;width:var(--cw);display:flex;align-items:center;gap:6px;padding:0 8px 0 36px;text-align:left;font-size:13px}
    #fbar .chip .head{position:absolute;left:5px;bottom:4px;height:28px;width:auto;image-rendering:pixelated;image-rendering:crisp-edges;pointer-events:none}
    #fbar .chip .dot{position:absolute;left:4px;bottom:3px;z-index:1;width:8px;height:8px;border-radius:50%;background:#808898;border:2px solid #1a2030}
    #fbar .chip.on .dot{background:#47d651}
    #fbar .chip .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
    #fbar .chip.off{color:#8b93a6}
    #fbar .chip.off .head{filter:grayscale(.8) brightness(.6);opacity:.85}
    #fbar .empty{color:#9aa4ba;font-size:13px;padding:0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #fbar .badge{position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;background:#e0423b;border:2px solid #1a2030;
      color:#fff;font:700 11px/14px 'Ubuntu',system-ui,sans-serif;text-align:center;pointer-events:none}
    #fbar .ndot{position:absolute;top:3px;right:3px;width:9px;height:9px;border-radius:50%;background:#ffd23f;border:2px solid #1a2030;pointer-events:none}
    #fbar .badge[hidden],#fbar .ndot[hidden]{display:none}
    #fbToast{position:fixed;left:50%;transform:translateX(-50%);z-index:9;display:flex;align-items:center;gap:8px;padding:6px 12px 6px 8px;border-radius:8px;background:rgba(20,26,40,.96);
      border:1px solid #4a5f86;box-shadow:0 2px 0 #0c101a,0 6px 16px rgba(0,0,0,.4);color:#eef2f8;font:13px/1.3 'Ubuntu',system-ui,sans-serif;pointer-events:none;max-width:calc(100% - 24px);
      transition:opacity .25s,translate .25s}
    #fbToast.hide{opacity:0;translate:0 6px}
    #fbToast .dot{flex:none;width:8px;height:8px;border-radius:50%;background:#47d651}
    .fpop{position:fixed;z-index:22;width:min(270px,calc(100% - 16px));box-sizing:border-box;padding:12px;border-radius:12px;background:rgba(20,26,40,.98);border:1px solid #4a5f86;
      box-shadow:0 8px 24px rgba(0,0,0,.5);color:#eef2f8;font:14px/1.35 'Ubuntu',system-ui,sans-serif}
    .fpop[hidden]{display:none!important}
    .fpop h3{margin:0 0 8px;font-size:16px}
    .fpop .st{color:#9fb0c8;font-size:13px;margin-bottom:8px}.fpop .st.on{color:#7fe08f}
    .fpop button.act{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;margin-top:6px}
    .fpop button.act.main{background:linear-gradient(#3a76b4,#2c5f97);border-color:#7fb4e2}.fpop button.act.danger{background:linear-gradient(#8a3440,#6e2731);border-color:#c25a66}
    .fpop input{width:100%;box-sizing:border-box;height:40px;padding:0 10px;border-radius:8px;border:1px solid #3a4560;background:#eef3fb;color:#0e1b33;font:16px 'Ubuntu',system-ui,sans-serif;outline:none}
    .fpop .row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 8px}
    .fpop .frow{display:flex;align-items:center;gap:8px;width:100%;min-height:36px;padding:4px 6px;margin:2px 0;border-radius:8px;border:0;background:transparent;color:#eef2f8;font:14px 'Ubuntu',system-ui,sans-serif;text-align:left;cursor:pointer;box-sizing:border-box}
    .fpop .frow:hover{background:#26314a}.fpop .frow .dot{flex:none;width:8px;height:8px;border-radius:50%;background:#808898}.fpop .frow.on .dot{background:#47d651}
    .fpop .frow .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}.fpop .frow .st{margin:0;font-size:12px}
    .fpop .sec{margin:10px 0 2px;color:#9fb0c8;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
    .fpop .req{display:flex;align-items:center;gap:6px;margin:4px 0}.fpop .req .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;font-weight:700}
    .fpop .req button{height:32px;padding:0 10px;display:flex;align-items:center;gap:4px;font-size:12px}.fpop .req .ok-ic{width:18px;height:18px}.fpop .req .yes{background:linear-gradient(#36a05e,#2a8049);border-color:#6fbf8a}
    .fpop .scroll{max-height:min(50vh,360px);overflow-y:auto;margin:0 -4px;padding:0 4px}
    .fpop .news{margin:8px 0 12px}.fpop .news time{color:#8392ab;font-size:12px}.fpop .news h4{margin:2px 0 4px;font-size:15px}.fpop .news p{margin:0;color:#dfe5ee;white-space:pre-line}
    .fpop form{margin:0}.fpop .sep{height:1px;background:#2e3850;margin:12px 0 10px}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const ic = n => `<img class="ic" src="assets/ui/icons/${n}.png" alt="" aria-hidden="true">`;
  const bar = Object.assign(document.createElement('nav'), { id: 'fbar', hidden: true });
  bar.style.setProperty('--cw', ISO.FBAR.cardW + 'px'); bar.style.setProperty('--gap', ISO.FBAR.gap + 'px'); bar.style.setProperty('--aw', ISO.FBAR.arrowW + 'px');
  bar.innerHTML = `<button type="button" class="pbtn icon flist" aria-expanded="false">${ic('kaverilista')}</button>` +
    `<div class="area"><button type="button" class="pbtn arrow prev" hidden><img src="assets/ui/icons/nuoli_vasen.png" alt=""></button>` +
    `<div class="vp"><div class="track" role="list"></div></div><button type="button" class="pbtn arrow next" hidden><img src="assets/ui/icons/nuoli_oikea.png" alt=""></button></div>` +
    `<button type="button" class="pbtn icon add" aria-expanded="false">${ic('kaveripyynnot')}<span class="badge" hidden></span></button>` +
    `<button type="button" class="pbtn icon news" aria-expanded="false">${ic('uutiset')}<span class="ndot" hidden></span></button>` +
    `<button type="button" class="pbtn icon gear" aria-expanded="false">${ic('asetukset')}</button>`;
  document.body.appendChild(bar);
  const $ = q => bar.querySelector(q);
  const area = $('.area'), vp = $('.vp'), track = $('.track'), prevBtn = $('.prev'), nextBtn = $('.next');
  const listBtn = $('.flist'), addBtn = $('.add'), newsBtn = $('.news'), gearBtn = $('.gear'), badge = $('.badge'), ndot = $('.ndot');
  const pop = Object.assign(document.createElement('div'), { className: 'fpop', id: 'friendPop', hidden: true }); pop.setAttribute('role', 'dialog'); document.body.appendChild(pop);
  const toast = Object.assign(document.createElement('div'), { id: 'fbToast', className: 'hide' }); toast.setAttribute('role', 'status'); document.body.appendChild(toast);
  let popFor = null, first = 0, perPage = 1;
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  // kosketus: painettu-efekti myös puhelimessa (:active ei aina näy)
  const pressable = b => { b.addEventListener('pointerdown', () => b.classList.add('down')); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => b.classList.remove('down')); };
  for (const b of bar.querySelectorAll('.pbtn')) pressable(b);
  // viestikentän napit samaan tyyliin (historia, Lähetä)
  for (const b of document.querySelectorAll('#chatBar button')) { b.classList.add('pbtn'); pressable(b); }

  function headImg(skin) {
    const d = ISO.chat.headData(skin || 'neulepaita'); if (!d) return null;
    return Object.assign(document.createElement('img'), { className: 'head', src: d.url, alt: '' });
  }
  const friendsSorted = () => [...ISO.social.info].filter(([id]) => ISO.social.friends.get(id) === 'ok')
    .sort(([, a], [, b]) => (b.on - a.on) || a.name.localeCompare(b.name, ISO.LANG));
  function render() {
    track.textContent = '';
    const fr = friendsSorted();
    if (!fr.length) track.appendChild(Object.assign(document.createElement('div'), { className: 'empty', textContent: ISO.t('fb_none') }));
    for (const [id, f] of fr) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pbtn chip ' + (f.on ? 'on' : 'off'); b.dataset.id = id; b.setAttribute('role', 'listitem');
      b.setAttribute('aria-label', f.name + ', ' + ISO.t(f.on ? 'fb_online' : 'fb_offline')); b.title = f.name;
      const h = headImg('neulepaita'); if (h) b.appendChild(h);
      b.appendChild(Object.assign(document.createElement('span'), { className: 'dot' }));
      b.appendChild(Object.assign(document.createElement('span'), { className: 'nm', textContent: f.name }));
      pressable(b); b.addEventListener('click', () => openProfile(id));
      track.appendChild(b);
    }
    const ins = [...ISO.social.friends.values()].filter(s => s === 'in').length;
    badge.hidden = !ins; badge.textContent = ins > 9 ? '9+' : String(ins);
    paging();
  }
  // selaus: vain kokonaisia kortteja näkyvissä
  function paging() {
    const fr = track.querySelectorAll('.chip').length, cw = ISO.FBAR.cardW, g = ISO.FBAR.gap;
    const avail = area.clientWidth; if (!avail) return;
    const all = fr * (cw + g) - g;
    if (!fr || all <= avail) { prevBtn.hidden = nextBtn.hidden = true; vp.style.width = fr ? all + 'px' : 'auto'; first = 0; track.style.transform = ''; return; }
    prevBtn.hidden = nextBtn.hidden = false;
    const inner = avail - 2 * (ISO.FBAR.arrowW + 6);
    perPage = Math.max(1, Math.floor((inner + g) / (cw + g)));
    vp.style.width = (perPage * (cw + g) - g) + 'px';
    first = Math.max(0, Math.min(first, fr - perPage));
    track.style.transform = `translateX(${-first * (cw + g)}px)`;
    prevBtn.disabled = first === 0; nextBtn.disabled = first >= fr - perPage;
  }
  prevBtn.addEventListener('click', () => { first -= perPage; paging(); });
  nextBtn.addEventListener('click', () => { first += perPage; paging(); });
  // kaverin profiili: samassa huoneessa oleva hahmo, muuten kaverin tiedoista tehty kortti
  function openProfile(id) {
    closePop();
    const f = ISO.social.info.get(id); if (!f) return;
    const actor = ISO.online.byId.get(id) || { id, name: f.name, skin: 'neulepaita', motto: '', away: true };
    ISO.profile.open(actor);
  }
  // ---- ikkunat ----
  function place(anchor) {
    const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, vw = document.documentElement.clientWidth;
    pop.style.left = Math.round(Math.min(Math.max(8, r.left + r.width / 2 - w / 2), vw - w - 8)) + 'px';
    pop.style.bottom = Math.round(innerHeight - r.top + 8) + 'px';
  }
  function show(kind, anchor, html) {
    popFor = kind; pop.innerHTML = html; pop.hidden = false; place(anchor);
    for (const [b, k] of [[addBtn, 'add'], [gearBtn, 'gear'], [listBtn, 'list'], [newsBtn, 'news']]) b.setAttribute('aria-expanded', kind === k);
    for (const b of pop.querySelectorAll('button:not(.frow)')) { b.classList.add('pbtn'); pressable(b); }
  }
  function closePop() { pop.hidden = true; popFor = null; for (const b of [addBtn, gearBtn, listBtn, newsBtn]) b.setAttribute('aria-expanded', 'false'); }
  function openFriend(id, anchor) {
    const f = ISO.social.info.get(id); if (!f) return;
    const here = ISO.online.byId.has(id);
    show(id, anchor, `<h3>${esc(f.name)}</h3><div class="st${f.on ? ' on' : ''}">${esc(ISO.t(here ? 'fb_here' : f.on ? 'fb_online' : 'fb_offline'))}</div>` +
      `<button type="button" class="act main prof">${esc(ISO.t('fb_profile'))}</button><button type="button" class="act danger del">${esc(ISO.t('fb_remove'))}</button>`);
    pop.querySelector('.prof').onclick = () => openProfile(id);
    const del = pop.querySelector('.del');
    del.onclick = () => { if (del.dataset.sure) { closePop(); ISO.social.remove(id); } else { del.dataset.sure = 1; del.textContent = ISO.t('fb_remove_sure'); } };
  }
  // kaveripyynnöt: saapuneet (hyväksy / hylkää) + kaverin lisäys nimellä
  function openAdd() {
    const ins = [...ISO.social.info].filter(([id]) => ISO.social.friends.get(id) === 'in');
    const ok = '<img class="ok-ic" src="assets/ui/icons/hyvaksy.png" alt="" aria-hidden="true">';
    show('add', addBtn, `<h3>${esc(ISO.t('fb_req_title'))}</h3>` +
      (ins.length ? ins.map(([id, f]) => `<div class="req" data-id="${id}"><span class="nm">${esc(f.name)}</span><button type="button" class="yes">${ok}${esc(ISO.t('fr_yes'))}</button><button type="button" class="no"><img class="ok-ic" src="assets/ui/icons/hylkaa.png" alt="" aria-hidden="true">${esc(ISO.t('fr_no'))}</button></div>`).join('')
        : `<div class="st">${esc(ISO.t('fb_req_none'))}</div>`) +
      `<div class="sep"></div><form><input name="n" type="text" maxlength="16" autocomplete="off" placeholder="${esc(ISO.t('fb_add_ph'))}" aria-label="${esc(ISO.t('fb_add_ph'))}">` +
      `<button type="submit" class="act main">${esc(ISO.t('fb_send'))}</button></form>`);
    for (const rq of pop.querySelectorAll('.req')) {
      const id = +rq.dataset.id;
      rq.querySelector('.yes').onclick = () => { ISO.net.send({ h: 'f_accept', id }); ISO.social.friends.set(id, 'ok'); const i = ISO.social.info.get(id); if (i) i.on = true; render(); openAdd(); };
      rq.querySelector('.no').onclick = () => { ISO.social.remove(id); openAdd(); };
    }
    const inp = pop.querySelector('input'); if (!ins.length) inp.focus();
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
  // koko kaverilista: kaverit tiloineen (painallus: valikko, jossa profiili ja poisto) ja odottavat lähetetyt pyynnöt
  function openList() {
    const all = [...ISO.social.info].map(([id, f]) => ({ id, ...f, st: ISO.social.friends.get(id) }));
    const outs = all.filter(f => f.st === 'out');
    const oks = all.filter(f => f.st === 'ok').sort((a, b) => (b.on - a.on) || a.name.localeCompare(b.name, ISO.LANG));
    let h = `<h3>${esc(ISO.t('fb_count', { n: oks.length }))}</h3><div class="scroll">`;
    if (!oks.length) h += `<div class="st">${esc(ISO.t('fb_none'))}</div>`;
    h += oks.map(f => { const here = ISO.online.byId.has(f.id); return `<button type="button" class="frow${f.on ? ' on' : ''}" data-id="${f.id}"><span class="dot"></span><span class="nm">${esc(f.name)}</span><span class="st">${esc(ISO.t(here ? 'fb_here' : f.on ? 'fb_online' : 'fb_offline'))}</span></button>`; }).join('');
    if (outs.length) h += `<div class="sec">${esc(ISO.t('fb_waiting'))}</div>` + outs.map(f => `<div class="frow"><span class="dot"></span><span class="nm">${esc(f.name)}</span></div>`).join('');
    show('list', listBtn, h + '</div>');
    for (const row of pop.querySelectorAll('button.frow')) row.onclick = () => openFriend(+row.dataset.id, listBtn);
  }
  // uutiset: assets/news.json [{ date, fi: { title, text }, en: { title, text } }], uusin ensin; keltainen piste = lukemattomia
  let news = null; const SEEN = 'pikselihuone.newsSeen';
  const newest = () => news && news.length ? news.map(n => String(n.date)).sort().pop() : '';
  async function loadNews() { try { news = await (await fetch('assets/news.json', { cache: 'no-cache' })).json(); } catch (e) { news = null; } newsDot(); }
  function newsDot() { let seen = ''; try { seen = localStorage.getItem(SEEN) || ''; } catch (e) { /* - */ } ndot.hidden = !(newest() > seen); }
  async function openNews() {
    show('news', newsBtn, `<h3>${esc(ISO.t('fb_news'))}</h3><div class="scroll"></div>`);
    const box = pop.querySelector('.scroll');
    if (!news) await loadNews();
    if (popFor !== 'news') return;
    if (!news) { box.innerHTML = `<div class="st">${esc(ISO.t('n_fail'))}</div>`; return; }
    try { localStorage.setItem(SEEN, newest()); } catch (e) { /* - */ } newsDot();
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
  addEventListener('resize', () => { closePop(); layout(); paging(); });
  if (window.ResizeObserver) new ResizeObserver(() => paging()).observe(area);

  // ---- kaveri tuli paikalle: pieni ilmoitus alapalkin yläpuolella ----
  let toastT = 0;
  function cameOnline(name) {
    toast.innerHTML = '<span class="dot"></span><span></span>'; toast.lastChild.textContent = ISO.t('fb_came', { name });
    const cb = document.getElementById('chatBar'), top = cb ? cb.getBoundingClientRect().top : innerHeight - 120;
    toast.style.bottom = Math.round(innerHeight - top + 8) + 'px';
    toast.classList.remove('hide'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.add('hide'), ISO.FBAR.toastMs);
  }
  ISO.net.on(pk => {
    if (pk.h === 'f_on' && pk.on && ISO.social.friends.get(pk.id) === 'ok') { const f = ISO.social.info.get(pk.id); if (f && ISO.online && ISO.online.active) cameOnline(f.name); }
    if (pk.h === 'px_room' || pk.h === 'px_join' || pk.h === 'px_left' || pk.h === '_closed') setTimeout(sync, 0);
  });

  // ---- näkyvyys ja paikka ----
  function layout() {
    const on = !bar.hidden; document.documentElement.style.setProperty('--fbar', on ? (bar.offsetHeight + 8) + 'px' : '0px');
    if (ISO.chat && ISO.chat.layout) ISO.chat.layout();
  }
  function texts() {
    const lab = (b, k) => { b.setAttribute('aria-label', ISO.t(k)); b.title = ISO.t(k); };
    lab(listBtn, 'fb_open_list'); lab(newsBtn, 'fb_news'); lab(addBtn, 'fb_req_title'); lab(gearBtn, 'fb_settings'); lab(prevBtn, 'fb_prev'); lab(nextBtn, 'fb_next');
    track.setAttribute('aria-label', ISO.t('fb_list'));
  }
  function sync() {
    const on = !!(ISO.online && ISO.online.active);
    if (bar.hidden === on) { bar.hidden = !on; if (!on) closePop(); layout(); if (on && !news) loadNews(); }
    if (on) { render(); if (popFor === 'list') openList(); else if (popFor === 'add') { const i = pop.querySelector('input'); const v = i ? i.value : '', f = document.activeElement === i; openAdd(); const j = pop.querySelector('input'); if (j) { j.value = v; if (f) j.focus(); } } }
  }
  texts(); ISO.onLang(() => { texts(); render(); if (popFor === 'add') openAdd(); else if (popFor === 'gear') openGear(); else if (popFor === 'list') openList(); else if (popFor === 'news') openNews(); });
  ISO.social.onChange(sync);
  const prevLogout = ISO.auth.logout; ISO.auth.logout = () => { prevLogout(); setTimeout(sync, 0); };
  ISO.friendbar = { el: bar, render, sync, closePop, paging, get popFor() { return popFor; }, get first() { return first; }, get perPage() { return perPage; } };
})(window.ISO = window.ISO || {});
