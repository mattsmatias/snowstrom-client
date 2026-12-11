/* Keskusteluhistoria (Habbo-tyyli): viestikentän vieressä oleva nappi avaa listan huoneen viesteistä.
 * - Online: huoneeseen tullessa palvelin lähettää huoneen viimeiset viestit (enintään 100), ja uudet lisätään perään.
 * - Rivi: kellonaika, nimi ja viesti. Lista vierii loppuun, kun uusi viesti tulee (ellei käyttäjä ole selannut ylös).
 * - Sulkeutuu napista, ×:stä tai Esc:llä. Säilyttää enintään ISO.CHATLOG.max viestiä. */
(function (ISO) {
  'use strict';
  ISO.CHATLOG = { max: 200 };
  const list = [];
  const css = `#chatBar .hist{flex:none;width:44px;padding:0;display:flex;align-items:center;justify-content:center;background:#1b2130;border-color:#3a4256}
    #chatBar .hist[aria-expanded=true]{background:#2c6fa8;border-color:#77b3d5}
    #chatBar .hist svg{width:22px;height:22px}
    #chatLog{position:fixed;left:8px;right:8px;max-width:520px;margin:0 auto;z-index:8;display:flex;flex-direction:column;max-height:min(46vh,420px);
      border-radius:12px;background:rgba(14,18,28,.96);border:1px solid #3a4560;box-shadow:0 8px 24px rgba(0,0,0,.45);color:#e8ecf3;font-family:'Ubuntu',system-ui,sans-serif}
    #chatLog[hidden]{display:none!important}
    #chatLog header{flex:none;display:flex;align-items:center;gap:6px;padding:6px 6px 6px 12px;border-bottom:1px solid #2a3348;font-weight:700;font-size:14px}
    #chatLog header span{flex:1}
    #chatLog header button{width:32px;height:32px;border-radius:8px;border:1px solid #3a4560;background:#1b2130;color:#fff;font-size:18px;line-height:1;cursor:pointer}
    #chatLog ol{list-style:none;margin:0;padding:6px 12px 10px;overflow-y:auto;overscroll-behavior:contain;font-size:14px;line-height:1.4}
    #chatLog li{padding:3px 0;overflow-wrap:anywhere}
    #chatLog time{color:#8392ab;font-size:12px;margin-right:6px;font-variant-numeric:tabular-nums}
    #chatLog b{color:#9fd3ff;margin-right:4px}
    #chatLog .empty{color:#8392ab;font-style:italic}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const bar = document.getElementById('chatBar');
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'hist'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'chatLog');
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>';
  if (bar) bar.prepend(btn);
  const box = document.createElement('section'); box.id = 'chatLog'; box.hidden = true;
  box.innerHTML = '<header><span class="title"></span><button type="button" class="close">×</button></header><ol></ol>';
  document.body.appendChild(box);
  const ol = box.querySelector('ol');
  const hhmm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  function row(m) {
    const li = document.createElement('li'), tm = document.createElement('time');
    tm.dateTime = new Date(m.t).toISOString(); tm.textContent = hhmm(m.t);
    li.append(tm, Object.assign(document.createElement('b'), { textContent: m.name + ':' }), document.createTextNode(m.text));
    return li;
  }
  function renderAll() {
    ol.textContent = '';
    if (!list.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = ISO.t('h_empty'); ol.appendChild(li); return; }
    for (const m of list) ol.appendChild(row(m));
    ol.scrollTop = ol.scrollHeight;
  }
  function texts() { box.querySelector('.title').textContent = ISO.t('h_title'); box.setAttribute('aria-label', ISO.t('h_title')); box.querySelector('.close').setAttribute('aria-label', ISO.t('h_close'));
    btn.setAttribute('aria-label', ISO.t(box.hidden ? 'h_open' : 'h_close')); btn.title = ISO.t('h_title'); if (!list.length) renderAll(); }
  function layout() { const b = bar && bar.getBoundingClientRect(); box.style.bottom = (b ? Math.round(innerHeight - b.top + 8) : 70) + 'px'; }
  function add(m) {
    list.push(m); if (list.length > ISO.CHATLOG.max) list.shift();
    if (box.hidden) return;
    const atEnd = ol.scrollHeight - ol.scrollTop - ol.clientHeight < 40;
    if (ol.querySelector('.empty')) ol.textContent = '';
    ol.appendChild(row(m)); while (ol.children.length > ISO.CHATLOG.max) ol.firstChild.remove();
    if (atEnd) ol.scrollTop = ol.scrollHeight;
  }
  function set(items) { list.length = 0; for (const m of items.slice(-ISO.CHATLOG.max)) list.push({ name: m.name, text: m.text, t: m.t }); if (!box.hidden) renderAll(); }
  function open() { if (ISO.profile) ISO.profile.close(); if (ISO.furniInfo) ISO.furniInfo.close(); box.hidden = false; btn.setAttribute('aria-expanded', 'true'); layout(); renderAll(); texts(); }
  function close() { box.hidden = true; btn.setAttribute('aria-expanded', 'false'); texts(); }
  btn.addEventListener('click', () => box.hidden ? open() : close());
  box.querySelector('.close').addEventListener('click', close);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) close(); });
  addEventListener('resize', () => { if (!box.hidden) layout(); });
  if (bar && window.ResizeObserver) new ResizeObserver(() => { if (!box.hidden) layout(); }).observe(bar);
  texts(); ISO.onLang(() => { texts(); if (!box.hidden) renderAll(); });
  ISO.chatlog = { add, set, open, close, list, el: box, button: btn };
})(window.ISO = window.ISO || {});
