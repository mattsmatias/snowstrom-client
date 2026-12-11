/* Huonekalun tietokortti (Habbo-henkinen): huonekalun kosketus avaa kortin oikeaan alakulmaan.
 * - Kortissa: nimi, kuva nykyisestä kulmasta ja Käännä-nappi (seuraava kuvakulma, myötäpäivään 0 → 1 → 2 → 3 → 0).
 * - Sulkeutuu ruksista, Esc:llä, lattian kosketuksella tai kun hahmon profiili avataan. */
(function (ISO) {
  'use strict';
  const app = ISO.app, R = app.renderer;
  const css = `#furniCard{position:fixed;right:8px;bottom:var(--furni-bottom,130px);width:min(176px,48vw);z-index:7;border-radius:12px;background:rgba(14,18,28,.94);
      border:1px solid #3a4560;box-shadow:0 6px 20px rgba(0,0,0,.45);color:#e8ecf3;overflow:hidden;font-family:'Ubuntu',system-ui,sans-serif}
    #furniCard[hidden]{display:none!important}
    #furniCard header{display:flex;align-items:center;gap:6px;padding:5px 5px 5px 10px;background:linear-gradient(#8a5bd0,#6a3fb0);font-weight:700;font-size:14px}
    #furniCard header span{flex:1;min-width:0}
    #furniCard header button{flex:none;width:30px;height:30px;border-radius:8px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.18);color:#fff;font-size:18px;line-height:1;cursor:pointer}
    #furniCard .pic{display:flex;justify-content:center;align-items:flex-end;height:96px;padding:6px 0 4px;background:linear-gradient(#1b2335,#141a28)}
    #furniCard .pic img{height:88px;width:auto;image-rendering:auto;object-fit:contain}
    #furniCard .rows{padding:6px 10px 10px;font-size:13px}
    #furniCard .rot{color:#9fb0c8;font-size:12px}
    #furniCard .turn[hidden]{display:none}
    #furniCard .turn{display:block;width:100%;height:36px;margin-top:8px;border-radius:8px;border:1px solid #77b3d5;background:#2c6fa8;color:#fff;font:700 14px 'Ubuntu',system-ui,sans-serif;cursor:pointer}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const box = document.createElement('aside'); box.id = 'furniCard'; box.hidden = true; box.innerHTML = `<header><span class="name"></span><button type="button" class="close">×</button></header>
    <div class="pic"><img alt=""></div><div class="rows"><div class="rot"></div><button type="button" class="turn"></button></div>`;
  document.body.appendChild(box);
  const $ = q => box.querySelector(q);
  let current = null;
  function texts() { box.setAttribute('aria-label', ISO.t('f_aria')); $('.close').setAttribute('aria-label', ISO.t('f_close')); $('.turn').textContent = ISO.t('f_turn'); }
  texts(); ISO.onLang(() => { texts(); render(); });
  function layout() { const bar = document.getElementById('chatBar') || document.getElementById('tp'); const top = bar ? bar.getBoundingClientRect().top : innerHeight - 10;
    box.style.setProperty('--furni-bottom', Math.max(8, Math.round(document.documentElement.clientHeight - top + 8)) + 'px'); }
  function render() {
    const f = current; if (!f) return; const d = ISO.FURNI[f.id], r = ((f.rot % d.rots) + d.rots) % d.rots;
    $('.turn').hidden = !canRotate();                                    // online: vain Maestro (ISO.DEV_USERS) kääntää
    const nm = ISO.furniName(f.id); $('.name').textContent = nm; $('.pic img').src = d.base + (d.card ? 'kortti_' : 'rot_') + r + '.png';   // kortissa tarkka kuva (huoneessa pieni) $('.pic img').alt = nm;
    $('.rot').textContent = ISO.t('f_angle', { n: r + 1, m: d.rots, r: ISO.has('rot' + r) ? ISO.t('rot' + r) : d.rotNames[r] });
  }
  function open(f) { if (ISO.profile) ISO.profile.close(); current = f; box.hidden = false; layout(); render(); }
  function close() { box.hidden = true; current = null; }
  const canRotate = () => !(ISO.online && ISO.online.active) || ISO.online.isDev();
  function rotate(f) { if (!canRotate()) return; if (ISO.online && ISO.online.active && f.i !== undefined) { ISO.online.rot(f.i); return; } const d = ISO.FURNI[f.id]; f.rot = (f.rot + 1) % d.rots; R.dirty = true; app.draw(); if (f === current) render(); }
  $('.turn').addEventListener('click', () => current && rotate(current));
  $('.close').addEventListener('click', close);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) close(); });
  addEventListener('resize', () => { if (!box.hidden) layout(); });
  app.onFurniTap = f => { if (current === f && !box.hidden) close(); else open(f); };
  const prevTile = app.onTileSelect; app.onTileSelect = t => { if (!box.hidden) close(); if (prevTile) prevTile(t); };
  const prevActor = app.onActorTap; app.onActorTap = a => { if (!box.hidden) close(); if (prevActor) prevActor(a); };
  ISO.furniInfo = { open, close, rotate, refresh: render, get current() { return current; }, el: box };
})(window.ISO = window.ISO || {});
