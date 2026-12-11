/* Hahmon profiili (Habbo-henkinen tietokortti): hahmon kosketus avaa kortin näytön oikeaan reunaan.
 * - Kortti on oikeassa alakulmassa kirjoituspalkin yläpuolella (Habbon tietokortin tapaan).
 * - Kortissa: hahmon kuva (seisova, suunta 2, terävänä kokonaisilla näytön pikseleillä), nimi, motto ja asu.
 * - Oman hahmon motto on muokattava (enintään ISO.PROFILE.mottoMax merkkiä); tallennetaan tähän selaimeen, jos mahdollista.
 * - Sulkeutuu ruksista, Esc-näppäimellä tai kun lattiaa kosketetaan (hahmo kävelee kuten ennen).
 * - Teksti asetetaan textContentina / value-kenttänä (ei HTML:ää). */
(function (ISO) {
  'use strict';
  ISO.PROFILE = { mottoMax: 38, imgScale: 1.34 };
  const app = ISO.app, R = app.renderer;
  const css = `#profile{position:fixed;right:8px;bottom:var(--profile-bottom,130px);width:min(248px,calc(100vw - 16px));z-index:7;border-radius:12px;background:rgba(14,18,28,.94);
      border:1px solid #3a4560;box-shadow:0 6px 20px rgba(0,0,0,.45);color:#e8ecf3;overflow:hidden}
    #profile[hidden]{display:none!important}
    #profile header{display:flex;align-items:center;gap:6px;padding:5px 5px 5px 10px;background:linear-gradient(#2c6fa8,#245c8c);font-weight:700;font-size:14px}
    #profile header span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #profile header button{flex:none;width:30px;height:30px;border-radius:8px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.18);color:#fff;font-size:18px;line-height:1;cursor:pointer}
    #profile .pic{display:flex;justify-content:center;align-items:flex-end;aspect-ratio:20/17;box-sizing:border-box;padding:0 0 22.4%;background:#1b2a4a url(assets/ui/profile/tausta_talvi.png) 50% 100%/cover no-repeat}   /* jalat renkaan keskelle (25.8 %), käyttäjän pyynnöstä hieman alempana (~6 px) */
    #profile .bhead{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
    #profile .bcount{color:#8d9ab0;font-size:12px}
    #profile .badges{display:flex;gap:6px;margin-top:8px}
    #profile .badges img{width:40px;height:40px;display:block;image-rendering:auto;cursor:help}
    #profile .badges .slot{flex:none;width:40px;height:40px;box-sizing:border-box;border-radius:8px;background:#1a2130;border:1px solid #2c354a;box-shadow:inset 0 1px 0 rgba(0,0,0,.25)}
    #profile .sep{height:1px;background:#2a3348;margin:14px 0 12px}
    #badgeTip{position:fixed;z-index:30;width:max-content;max-width:min(220px,calc(100% - 16px));padding:7px 10px;border-radius:8px;background:rgba(14,18,28,.97);border:1px solid #4a5f86;
      box-shadow:0 2px 0 #0c101a,0 6px 16px rgba(0,0,0,.45);color:#dfe5ee;font:12px/1.35 'Ubuntu',system-ui,sans-serif;pointer-events:none}
    #badgeTip b{display:block;color:#fff;font-size:13px;margin-bottom:2px}
    #badgeTip[hidden]{display:none}
    #profile .friend{display:block;width:100%;height:34px;margin-top:8px;border-radius:8px;border:1px solid #6fbf8a;background:#2f8a52;color:#fff;font:700 13px 'Ubuntu',system-ui,sans-serif;cursor:pointer}
    #profile .mod2{display:flex;flex-direction:column;gap:6px;margin-top:6px}#profile .mod2[hidden]{display:none}
    #profile .mod2 button{width:100%;min-width:0;height:34px;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:8px;border:1px solid #3a4560;background:#26314a;color:#fff;font:700 12px 'Ubuntu',system-ui,sans-serif;cursor:pointer;padding:0 4px}
    #profile .mod2 button img{width:20px;height:20px;flex:none}#profile .mod2 button span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #profile .mod2 .mute.on{background:#6a4a1c;border-color:#c99a4a}#profile .mod2 .report{background:#5a2a32;border-color:#a8505e}
    #profile .friend:disabled{background:#26314a;border-color:#3a4560;color:#b9c6da;cursor:default}#profile .friend.accept{background:#c07a1c;border-color:#f0b35a}#profile .friend[hidden]{display:none}
    #profile .pic canvas{image-rendering:crisp-edges;image-rendering:pixelated}
    #profile .rows{padding:12px 12px 12px;font-size:13px;line-height:1.3}
    #profile .lbl{color:#a9b6ca;font-size:12px;text-transform:uppercase;letter-spacing:.06em;margin-top:6px}
    #profile .lbl:first-child{margin-top:0}
    #profile input,#profile .motto-view{width:100%;box-sizing:border-box;min-height:40px;margin-top:8px;padding:0 12px;border-radius:8px;border:1px solid #2f3a52;background:#1b2232;
      color:#eef2f8;font:15px 'Ubuntu',system-ui,sans-serif;box-shadow:inset 0 1px 0 rgba(0,0,0,.25)}
    #profile input{height:40px;outline:none}#profile input::placeholder{color:#76829a}#profile input:focus{border-color:#5f86b8}
    #profile .motto-view{display:flex;align-items:center;padding:9px 12px;overflow-wrap:anywhere}
    #profile .motto-view[hidden],#profile input[hidden]{display:none}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const box = document.createElement('aside'); box.id = 'profile'; box.hidden = true; box.innerHTML = `<header><span class="name"></span><button type="button" class="close">×</button></header>
    <div class="pic"><canvas width="1" height="1"></canvas></div>
    <div class="rows"><div class="lbl l-motto"></div><input class="motto" type="text" autocomplete="off"><div class="motto-view"></div>
    <div class="sep"></div><div class="bhead"><div class="lbl l-badges" style="margin:0"></div><div class="bcount"></div></div>
    <div class="badges"><img src="assets/ui/badges/beta.png" width="40" height="40" alt="Beta" decoding="async"><span class="slot"></span><span class="slot"></span><span class="slot"></span><span class="slot"></span></div>
    <button type="button" class="friend" hidden></button><div class="mod2" hidden><button type="button" class="mute"><img src="assets/ui/icons/mykista.png" alt="" aria-hidden="true"><span></span></button><button type="button" class="report"><img src="assets/ui/icons/ilmoita.png" alt="" aria-hidden="true"><span></span></button></div></div>`;
  document.body.appendChild(box);
  const $ = q => box.querySelector(q), mottoIn = $('.motto'); mottoIn.maxLength = ISO.PROFILE.mottoMax;
  function texts() {
    box.setAttribute('aria-label', ISO.t('p_aria')); $('.close').setAttribute('aria-label', ISO.t('p_close'));
    $('.l-motto').textContent = ISO.t('p_motto'); mottoIn.placeholder = ISO.t('p_motto_ph');
    $('.l-badges').textContent = ISO.t('p_badges'); { const n = box.querySelectorAll('.badges img').length; $('.bcount').textContent = ISO.t(n === 1 ? 'p_badge_n1' : 'p_badge_n', { n }); }
    const bi = $('.badges img'); bi.alt = ISO.t('badge_beta'); bi.removeAttribute('title'); bi.dataset.name = 'badge_beta'; bi.dataset.desc = 'badge_beta_desc';
  }
  texts(); ISO.onLang(() => { texts(); render(); });
  let current = null;
  const own = a => a === R.actors[0];                                     // testisivulla ensimmäinen hahmo on oma
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ei tallennusta */ } } };
  for (const a of R.actors) if (a.motto === undefined) { const m = own(a) && store.get('pikselihuone.motto'); a.motto = m || ''; }

  function drawPic(a) {
    const cv = $('.pic canvas'), f = ISO.skinFrame(a.skin, 'idle', 2); if (!f) return;
    const img = f.img, go = () => {
      // rajataan läpinäkyvät reunat pois ja piirretään 1:1, näytetään kokonaisella määrällä näytön pikseleitä per kuvapikseli
      const t = document.createElement('canvas'); t.width = img.naturalWidth; t.height = img.naturalHeight; const tg = t.getContext('2d'); tg.drawImage(img, 0, 0);
      const d = tg.getImageData(0, 0, t.width, t.height).data; let l = t.width, r = -1, top = t.height, b = -1;
      for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) if (d[(y * t.width + x) * 4 + 3]) { if (x < l) l = x; if (x > r) r = x; if (y < top) top = y; if (y > b) b = y; }
      if (r < 0) return; const w = r - l + 1, h = b - top + 1; cv.width = w; cv.height = h;
      const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, w, h); g.drawImage(t, l, top, w, h, 0, 0, w, h);
      const dpr = window.devicePixelRatio || 1, k = Math.max(1, Math.round(dpr * ISO.PROFILE.imgScale));
      cv.style.width = (w * k / dpr) + 'px'; cv.style.height = (h * k / dpr) + 'px';
    };
    img.complete && img.naturalWidth ? go() : img.addEventListener('load', go, { once: true });
  }
  function render() {
    const a = current; if (!a) return; const sk = ISO.SKINS[a.skin];
    $('.name').textContent = a.name || (sk ? ISO.skinName(a.skin) : ISO.t('p_char'));
    const mine = own(a); mottoIn.hidden = !mine; $('.motto-view').hidden = mine;
    if (mine) { if (document.activeElement !== mottoIn) mottoIn.value = a.motto || ''; } else $('.motto-view').textContent = a.motto || '–';
    drawPic(a);
    if (ISO.profileHook) ISO.profileHook(a, mine, box);                  // kaveripyyntö-nappi (src/social.js)
  }
  // paikka: oikea alakulma, kirjoituspalkin (tai paneelin) yläpuolella
  function layout() { const bar = document.getElementById('chatBar') || document.getElementById('tp'); const top = bar ? bar.getBoundingClientRect().top : innerHeight - 10;
    box.style.setProperty('--profile-bottom', Math.max(8, Math.round(document.documentElement.clientHeight - top + 8)) + 'px'); }
  addEventListener('resize', () => { if (!box.hidden) layout(); });
  function open(a) { current = a; box.hidden = false; layout(); render(); }
  // merkin tietolaatikko: nimi ja kuvaus (hiiri päällä tai napautus)
  const tip = Object.assign(document.createElement('div'), { id: 'badgeTip', hidden: true }); tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip);
  let tipFor = null;
  function showTip(img) {
    tipFor = img; tip.innerHTML = '<b></b><span></span>'; tip.firstChild.textContent = ISO.t(img.dataset.name); tip.lastChild.textContent = ISO.t(img.dataset.desc);
    tip.hidden = false; const r = img.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, vw = document.documentElement.clientWidth;
    tip.style.left = Math.round(Math.min(Math.max(8, r.left + r.width / 2 - w / 2), vw - w - 8)) + 'px';
    tip.style.top = Math.round(r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8) + 'px';
  }
  function hideTip() { tip.hidden = true; tipFor = null; }
  for (const img of box.querySelectorAll('.badges img')) {
    img.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showTip(img); });
    img.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideTip(); });
    img.addEventListener('click', () => tipFor === img ? hideTip() : showTip(img));
  }
  addEventListener('pointerdown', e => { if (tipFor && !(e.target.closest && e.target.closest('.badges'))) hideTip(); }, true);
  ISO.onLang(() => { if (tipFor) showTip(tipFor); });
  function close() { hideTip(); if (document.activeElement === mottoIn) mottoIn.blur(); box.hidden = true; current = null; }
  mottoIn.addEventListener('input', () => { if (!current) return; current.motto = mottoIn.value.slice(0, ISO.PROFILE.mottoMax); if (own(current)) { if (ISO.online && ISO.online.active) ISO.online.motto(current.motto); else store.set('pikselihuone.motto', current.motto); } });
  mottoIn.addEventListener('keydown', e => { if (e.key === 'Enter') mottoIn.blur(); });
  $('.close').addEventListener('click', close);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) close(); });
  // hahmon kosketus avaa profiilin; lattian kosketus sulkee sen ja toimii muuten kuten ennen
  app.onActorTap = a => { if (current === a && !box.hidden) close(); else open(a); };
  const prevTile = app.onTileSelect; app.onTileSelect = t => { if (!box.hidden) close(); if (prevTile) prevTile(t); };
  ISO.profile = { open, close, refresh: () => { if (current && !box.hidden) render(); }, get current() { return current; }, el: box };
})(window.ISO = window.ISO || {});
