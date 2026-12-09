/* Snowstorm Locker (SALOCKER) – avatar customisation for players, built on the PixelLab avatar system (pixellab.js).
 * Winter-night look: avatar on an ice pedestal in a snowy scene, rotate buttons, icon category tabs,
 * rarity chips (All / Basic / Rare / LTD), one card per item + a colour palette, and "My Outfits" (10 slots).
 * Only approved PixelLab sets are shown; there is no placeholder clothing. Currency: the game's Crowns (SAVE.crowns).
 *
 *   SALOCKER.open({ inventory, crowns, store, onSave, test })
 *     inventory.owns(setId, colourId) -> bool       (default: free sets in non-rare colours = starter wardrobe)
 *     crowns: number | () => number                 (default: SAVE.crowns when the game is running)
 *     store: { load(): outfits[], save(outfits) }   (saved outfits, 10 slots; default: this browser – cosmetic preference only)
 *     onSave(figureString)                          (default: SAVE.avatarFigure + persist() when the game is running)
 * Clothing cannot be bought here yet: the server has no clothing purchase message, so locked items say so instead of
 * pretending. Effects use the game's own effect purchase / equip (real Crowns, server) when the game is running.
 */
(function () {
  'use strict';
  const fi = () => typeof LANG !== 'undefined' ? LANG === 'fi' : (document.documentElement.lang || 'fi') === 'fi';
  const T = (f, e) => fi() ? f : e;
  const DIRS = ['s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se'];         // turn order for the rotate buttons
  // [id, fi, en, category]  – icon tabs in the order of the reference layout
  const TABS = [
    ['hair', 'Hiukset', 'Hair', 'hr'], ['headwear', 'Päähineet', 'Headwear', 'hat'], ['tops', 'Yläosat', 'Tops', 'ch'],
    ['bottoms', 'Alaosat', 'Bottoms', 'lg'], ['shoes', 'Kengät', 'Shoes', 'sh'], ['acc', 'Asusteet', 'Accessories', 'ac'],
    ['gloves', 'Hanskat', 'Gloves', 'gl'], ['body', 'Iho', 'Skin', 'hd'], ['fx', 'Efektit', 'Effects', 'fx']];
  const MAX_OUTFITS = 10;
  const LS = 'snowstorm_locker_outfits_v1';
  let ov = null, opt = {}, st = null, raf = 0, base = '', ui = 'ui/';

  // ---- art in CSS / SVG (no new bitmaps): icicles, pines, street lamp, ice tiles, pedestal ----
  const svg = s => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
  const PINES = svg(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="150" shape-rendering="crispEdges"><g fill="#16335e"><path d="M30 20l16 30h-8l14 26h-9l16 30H6l16-30h-9l14-26h-8z"/><path d="M200 34l13 24h-6l11 22h-7l13 26h-48l13-26h-7l11-22h-6z"/></g><g fill="#e6f3ff"><path d="M30 20l7 13h-14zM24 50h12l-4 4h-6zM200 34l6 11h-12zM196 58h10l-3 3h-5z"/><path d="M14 104h34v2H14zM180 104h26v2h-26z"/></g><path fill="#22457a" d="M28 106h6v10h-6zM198 106h5v8h-5z"/></svg>`);
  const LAMP = svg(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="150" shape-rendering="crispEdges"><path fill="#1b2a44" d="M18 30h4v120h-4zM12 140h16v6H12z"/><path fill="#26385a" d="M12 18h16v14H12zM14 14h12v4H14z"/><path fill="#ffe38a" d="M14 20h12v10H14z"/><path fill="#fff6c8" d="M16 22h8v6h-8z"/><path fill="#e8f4ff" d="M12 12h16v3H12z"/></svg>`);
  const PEDESTAL = svg(`<svg xmlns="http://www.w3.org/2000/svg" width="180" height="70" shape-rendering="crispEdges"><path fill="#7fc0ec" d="M10 20h160v34H10z"/><path fill="#b9e3ff" d="M18 10h144v12H18zM10 18h160v6H10z"/><path fill="#e9f7ff" d="M24 12h132v4H24zM10 18h20v2H10zM150 18h20v2h-20z"/><path fill="#4f97cf" d="M10 46h160v8H10zM26 54h128v8H26z"/><path fill="#cfeeff" d="M30 26h8v14h-8zM70 30h6v8h-6zM120 26h10v12h-10z"/><path fill="#ffffff" d="M14 54h8v6h-8zM40 54h6v10h-6zM92 54h6v8h-6zM150 54h8v6h-8z"/></svg>`);
  const TILES = svg(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32" shape-rendering="crispEdges"><path fill="#cfe2f6" d="M0 0h64v32H0z"/><path fill="#b4cfeb" d="M0 16L32 0l32 16-32 16z"/><path fill="#e6f1fc" d="M30 1h4v2h-4zM2 15h4v2H2zM58 15h4v2h-4zM30 29h4v2h-4z"/></svg>`);
  const GLASSES_SRC = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12" shape-rendering="crispEdges"><path fill="#e8f2ff" d="M1 2h9v7H1zM14 2h9v7h-9zM10 4h4v2h-4z"/><path fill="#2a3b58" d="M3 4h5v3H3zM16 4h5v3h-5z"/></svg>`);
  const MALE = '♂', FEMALE = '♀';

  const css = `#lkOv{position:fixed;inset:0;z-index:100001;background:rgba(4,10,24,.72);display:flex;align-items:center;justify-content:center;padding:12px;font-family:'Ubuntu',system-ui,sans-serif;color:#e6f1ff}
#lkOv *{box-sizing:border-box}
#lkOv button{font-family:inherit}
#lkOv .lkwin{position:relative;width:min(100%,1120px);height:min(100%,800px);display:grid;grid-template-columns:minmax(230px,25%) 1fr;gap:12px;padding:16px 14px 14px;border-radius:18px;
 background:radial-gradient(120% 80% at 50% 0%,#17305d 0%,#0c1c3a 60%,#091530 100%);border:3px solid #5aa7e6;box-shadow:0 0 0 3px #10264d,0 0 26px rgba(90,167,230,.45),inset 0 0 0 2px #1d3d72}
#lkOv .x{position:absolute;right:-12px;top:-12px;width:38px;height:38px;border:0;background:none;padding:0;cursor:pointer;z-index:3}
#lkOv .x img{width:100%;height:100%}
#lkOv .pane{background:linear-gradient(#132a52,#0f2245);border:2px solid #2d5b98;border-radius:14px;box-shadow:inset 0 0 0 1px #0a1a36}
/* left column */
#lkOv .lkl{display:flex;flex-direction:column;gap:10px;min-height:0}
#lkOv .stage{position:relative;flex:1;min-height:250px;border-radius:14px;overflow:hidden;border:2px solid #2d5b98;
 background:${PINES} left 0 bottom 28%/100% auto no-repeat,radial-gradient(60% 30% at 78% 22%,rgba(255,226,140,.28),transparent 70%),linear-gradient(#0f2650 0%,#1b3f78 55%,#2a5a96 100%)}
#lkOv .stage .snow{position:absolute;inset:0;background-image:radial-gradient(#fff 1px,transparent 1.5px),radial-gradient(#dff0ff 1px,transparent 1.5px);background-size:38px 38px,57px 57px;background-position:0 0,19px 23px;opacity:.55;animation:lkSnow 9s linear infinite}
@keyframes lkSnow{to{background-position:0 380px,19px 593px}}
#lkOv .stage .lamp{position:absolute;right:10%;top:8%;width:28px;height:62%;background:${LAMP} center top/100% auto no-repeat;image-rendering:pixelated}
#lkOv .stage .floor{position:absolute;left:0;right:0;bottom:0;height:30%;background:${TILES} 0 0/48px 24px;image-rendering:pixelated;box-shadow:inset 0 10px 14px rgba(15,38,80,.45)}
#lkOv .stage .ped{position:absolute;left:50%;bottom:6%;width:72%;max-width:190px;aspect-ratio:180/70;transform:translateX(-50%);background:${PEDESTAL} center/100% 100% no-repeat;image-rendering:pixelated}
#lkOv .stage canvas{position:absolute;left:50%;bottom:50%;transform:translateX(-50%);image-rendering:pixelated;image-rendering:crisp-edges;height:var(--ch,264px);width:auto}
#lkOv .rotrow{display:flex;justify-content:center;gap:42px;margin-top:-4px}
#lkOv .rot{width:56px;height:38px;border-radius:10px;border:2px solid #5aa7e6;background:linear-gradient(#1d3f78,#13305f);color:#fff;font:700 22px 'Ubuntu',sans-serif;cursor:pointer;box-shadow:0 3px 0 #0a1a36}
#lkOv .rot:active{transform:translateY(2px);box-shadow:0 1px 0 #0a1a36}
#lkOv .save{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;padding:13px 10px;border-radius:14px;border:2px solid #7fd0ff;background:linear-gradient(#3b86d6,#245fae);color:#fff;font:700 20px 'Ubuntu',sans-serif;cursor:pointer;box-shadow:0 4px 0 #123a72,inset 0 2px 0 rgba(255,255,255,.25);text-shadow:0 2px 0 #123a72}
#lkOv .save:active{transform:translateY(2px);box-shadow:0 2px 0 #123a72}
#lkOv .save i{font-style:normal;font-size:24px}
/* right column */
#lkOv .lkr{display:flex;flex-direction:column;gap:10px;min-width:0;min-height:0}
#lkOv .top{display:flex;gap:8px;align-items:stretch}
#lkOv .gender{flex:none;display:flex;padding:3px;gap:3px;border-radius:12px;background:#0b1a35;border:2px solid #2d5b98}
#lkOv .gender button{width:44px;border:0;border-radius:9px;background:transparent;color:#8fb2da;font:700 24px 'Ubuntu',sans-serif;cursor:pointer}
#lkOv .gender button.on{background:linear-gradient(#5fbff2,#3a8fd4);color:#fff;box-shadow:inset 0 0 0 2px #bfe8ff}
#lkOv .gender button.fem{color:#e78bc8}
#lkOv .gender button:disabled{cursor:not-allowed;opacity:.55}
#lkOv .tabs{flex:1;display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;padding:3px 2px}
#lkOv .tabs::-webkit-scrollbar{display:none}
#lkOv .tab{position:relative;flex:1 0 62px;max-width:96px;height:62px;border-radius:12px;border:2px solid #2d5b98;background:linear-gradient(#183563,#112a51);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
#lkOv .tab.on{border-color:#7fd8ff;background:linear-gradient(#245191,#183c72);box-shadow:0 0 0 2px #2f8fd6,0 0 14px rgba(127,216,255,.55)}
#lkOv .tab canvas,#lkOv .tab img,#lkOv .tab .ic{image-rendering:pixelated;width:46px;height:46px;object-fit:contain}
#lkOv .tab .ic{display:block;background:center/contain no-repeat}
#lkOv .tab .glyph{font-size:28px;line-height:1}
#lkOv .row2{display:flex;align-items:center;gap:10px;justify-content:space-between}
#lkOv .cr{display:flex;align-items:center;gap:6px;padding:4px 12px 4px 6px;border-radius:20px;background:#0b1a35;border:2px solid #2d5b98;color:#ffe08a;font:700 16px 'Ubuntu',sans-serif}
#lkOv .cr img{width:24px;height:24px}
#lkOv .rar{display:flex;gap:6px;padding:4px;border-radius:14px;background:#0b1a35;border:2px solid #2d5b98}
#lkOv .rar button{min-width:62px;padding:6px 12px;border-radius:10px;border:2px solid #3a6aa8;background:#142c55;color:#dce9fb;font:600 16px 'Ubuntu',sans-serif;cursor:pointer}
#lkOv .rar button.on{background:linear-gradient(#4aa3ea,#2f78c6);border-color:#bfe8ff;color:#fff}
#lkOv .rar button.r-rare{border-color:#4f86e0}
#lkOv .rar button.r-ltd{border-color:#d4a72c;color:#ffd77a;background:#2a2410}
#lkOv .rar button.r-ltd.on{background:linear-gradient(#e0b43c,#b88a1c);color:#2a1d00;border-color:#ffe7a0}
#lkOv .gridbox{flex:1;min-height:0;padding:10px;display:flex;flex-direction:column;gap:10px}
#lkOv .pal{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;border-radius:12px;background:#0b1a35;border:2px solid #2d5b98}
#lkOv .pal[hidden]{display:none}
#lkOv .pal .pl{font:700 15px 'Ubuntu',sans-serif;color:#cfe3ff;margin-right:4px}
#lkOv .pal .sw{position:relative;width:34px;height:34px;border-radius:50%;border:3px solid #0b1a35;background:var(--c);box-shadow:0 0 0 2px #3a6aa8;cursor:pointer;padding:0}
#lkOv .pal .sw.on{box-shadow:0 0 0 3px #8fe0ff,0 0 12px rgba(143,224,255,.7)}
#lkOv .pal .sw.lk{filter:saturate(.7) brightness(.85)}
#lkOv .pal .sw img{position:absolute;image-rendering:pixelated;pointer-events:none}
#lkOv .pal .sw img.rc{width:18px;right:-8px;top:-9px}
#lkOv .pal .sw img.lk{width:13px;right:-5px;bottom:-5px}
#lkOv .grid{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px;align-content:start;padding:2px;scrollbar-width:thin;scrollbar-color:#3a6aa8 transparent}
#lkOv .card{position:relative;aspect-ratio:1;border-radius:12px;border:2px solid #2a548f;background:linear-gradient(#183563,#10264b);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:6px}
#lkOv .card:hover{border-color:#4f8ad0}
#lkOv .card.on{border-color:#8fe0ff;box-shadow:0 0 0 2px #3aa0e6,0 0 16px rgba(143,224,255,.6)}
#lkOv .card canvas,#lkOv .card > img{image-rendering:pixelated;width:86%;height:86%;object-fit:contain}
#lkOv .card.locked canvas,#lkOv .card.locked > img{filter:saturate(.75) brightness(.8)}
#lkOv .card .ok{position:absolute;right:-4px;bottom:-4px;width:24px;height:24px;border-radius:50%;background:#3aa0e6;border:2px solid #dff4ff;color:#fff;font:700 14px/20px 'Ubuntu',sans-serif;text-align:center}
#lkOv .card .crown{position:absolute;right:5px;top:5px;width:24px;height:auto;image-rendering:pixelated}
#lkOv .card .ltd{position:absolute;right:4px;top:4px;padding:1px 6px;border-radius:7px;border:2px solid #f2c94c;background:#2a2410;color:#ffd77a;font:700 11px 'Ubuntu',sans-serif;letter-spacing:.04em}
#lkOv .card .lock{position:absolute;left:5px;bottom:5px;width:18px;height:auto;image-rendering:pixelated}
#lkOv .card .price{position:absolute;left:50%;bottom:3px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;font:700 11px 'Ubuntu',sans-serif;color:#ffe08a;white-space:nowrap}
#lkOv .card .price img{width:13px;height:13px}
#lkOv .empty{grid-column:1/-1;padding:40px 14px;text-align:center;color:#9dbbe0;font-size:15px;line-height:1.5}
#lkOv .outfits{flex:none;padding:10px 12px 12px}
#lkOv .outfits h3{margin:0 0 8px;font:700 18px 'Ubuntu',sans-serif;color:#fff;padding-bottom:7px;border-bottom:2px solid #22487f}
#lkOv .orow{display:flex;gap:10px;overflow-x:auto;padding:2px 2px 4px;scrollbar-width:thin;scrollbar-color:#3a6aa8 transparent}
#lkOv .ocard{position:relative;flex:none;width:86px;height:112px;border-radius:12px;border:2px solid #2a548f;background:linear-gradient(#183563,#10264b);cursor:pointer;display:flex;align-items:flex-end;justify-content:center;padding:4px}
#lkOv .ocard.on{border-color:#8fe0ff;box-shadow:0 0 0 2px #3aa0e6,0 0 14px rgba(143,224,255,.55)}
#lkOv .ocard canvas{image-rendering:pixelated;width:100%;height:100%;object-fit:contain}
#lkOv .ocard .del{position:absolute;right:-6px;top:-6px;width:22px;height:22px;border-radius:50%;border:2px solid #dff4ff;background:#c8323c;color:#fff;font:700 12px/16px 'Ubuntu',sans-serif;cursor:pointer;padding:0;display:none}
#lkOv .ocard:hover .del,#lkOv .ocard.on .del{display:block}
#lkOv .ocard.add{align-items:center;flex-direction:column;justify-content:center;gap:6px;border-style:dashed;color:#9dc4ee;font:700 30px 'Ubuntu',sans-serif}
#lkOv .ocard.add img{width:26px;height:auto;image-rendering:pixelated;opacity:.85}
#lkOv .ocard.add[disabled]{cursor:default;opacity:.55}
#lkOv .toast{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);background:#0b1a35;border:2px solid #5aa7e6;color:#fff;padding:8px 16px;border-radius:12px;font-size:14px;pointer-events:none;z-index:5}
@media (max-width:760px){
 #lkOv{padding:0}
 #lkOv .lkwin{width:100%;height:100%;border-radius:0;border-width:0;box-shadow:none;grid-template-columns:1fr;grid-template-rows:auto 1fr;padding:10px 8px calc(8px + env(safe-area-inset-bottom));gap:8px}
 #lkOv .x{right:6px;top:6px;width:34px;height:34px}
 #lkOv .lkl{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto auto;gap:6px}
 #lkOv .stage{grid-row:1/3;min-height:0;height:min(36vh,300px)}
 #lkOv .rotrow{grid-column:2;gap:10px;margin:0;align-self:start;padding-top:40px}
 #lkOv .save{grid-column:2;align-self:end;font-size:17px;padding:11px 6px}
 #lkOv .top{gap:6px}
 #lkOv .gender button{width:34px;font-size:20px}
 #lkOv .tab{flex:0 0 54px;height:54px}#lkOv .tab canvas,#lkOv .tab img,#lkOv .tab .ic{width:38px;height:38px}
 #lkOv .row2{gap:6px}#lkOv .rar button{min-width:0;padding:5px 9px;font-size:14px}#lkOv .cr{font-size:14px}
 #lkOv .grid{grid-template-columns:repeat(auto-fill,minmax(70px,1fr));gap:7px}
 #lkOv .gridbox{padding:7px}
 #lkOv .pal{gap:6px;padding:6px 8px}#lkOv .pal .sw{width:28px;height:28px}
 #lkOv .outfits{padding:8px}#lkOv .outfits h3{font-size:15px;margin-bottom:6px;padding-bottom:5px}
 #lkOv .ocard{width:64px;height:84px}}`;

  const P = () => window.SAPL;
  const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const inGame = () => typeof SAVE !== 'undefined' && SAVE;
  const crowns = () => typeof opt.crowns === 'function' ? opt.crowns() : opt.crowns != null ? opt.crowns : inGame() ? SAVE.crowns : null;
  const sets = () => P().R.FD.sets.filter(s => s.status === 'approved');
  const pal = cat => P().paletteOf(cat);
  const colour = (cat, id) => { const p = pal(cat); return p && p.colors.find(c => c.id === id); };
  const rarityOf = (s, colId) => { const c = colour(s.cat, colId); return c && c.rarity === 'rare' && s.rarity === 'common' ? 'rare' : s.rarity; };
  function owns(setId, colId) {
    if (opt.inventory && opt.inventory.owns) return opt.inventory.owns(setId, colId);
    const s = P().R.setById[setId]; if (!s) return false;
    const c = colour(s.cat, colId);
    return (s.price || 0) === 0 && s.rarity === 'common' && !(c && c.rarity);       // starter wardrobe: free sets in basic colours
  }
  const store = () => opt.store || { load() { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch (e) { return []; } }, save(o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) { /* private mode */ } } };
  const EFX = () => (typeof EFFECTS !== 'undefined' ? EFFECTS : []);
  const fxOwnedG = id => typeof fxOwned === 'function' ? fxOwned(id) : false;
  const itemName = (s, c) => { const co = colour(s.cat, c); return `${fi() && s.nameFi || s.name}${co && co.id !== 1 ? ' · ' + (fi() && co.nameFi || co.name) : ''}`; };

  function startFigure() {
    let f = null;
    if (opt.figure) f = P().parseFigure(opt.figure);
    else if (inGame() && SAVE.avatarFigure) f = P().parseFigure(SAVE.avatarFigure);
    if (!f || P().validate(f, owns).length) f = JSON.parse(JSON.stringify(P().DEFAULT));
    return f;
  }

  async function open(o = {}) {
    if (ov) return;
    opt = o; base = o.base != null ? o.base : window.SAPL_BASE != null ? window.SAPL_BASE : 'avatar/'; ui = o.ui || (base === '' ? '../ui/' : base.replace(/avatar\/$/, '') + 'ui/');   // '' = pages inside avatar/
    await P().load(base);
    if (!document.getElementById('lkCss')) { const s = document.createElement('style'); s.id = 'lkCss'; s.textContent = css; document.head.appendChild(s); }
    st = { tab: 'hair', dir: 1, fig: startFigure(), saved: store().load().slice(0, MAX_OUTFITS), rar: 'all', fx: inGame() ? (SAVE.fxOn || null) : null, t0: performance.now(), anim: 'idle' };
    await P().ensure(st.fig); for (const s of sets()) await P().ensure({ [s.cat]: s.id });
    ov = el(`<div id="lkOv" role="dialog" aria-label="${T('Pukukaappi', 'Locker')}"><div class="lkwin">
      <button class="x" data-a="close" aria-label="${T('Sulje', 'Close')}"><img src="${ui}x.png" alt=""></button>
      <div class="lkl">
        <div class="stage"><div class="snow"></div><div class="lamp"></div><div class="floor"></div><div class="ped"><canvas id="lkCv" width="112" height="132"></canvas></div></div>
        <div class="rotrow"><button class="rot" data-a="rotl" aria-label="${T('Käännä vasemmalle', 'Turn left')}">‹</button><button class="rot" data-a="rotr" aria-label="${T('Käännä oikealle', 'Turn right')}">›</button></div>
        <button class="save" data-a="save"><i>✔</i>${T('Tallenna asu', 'Save Outfit')}</button>
      </div>
      <div class="lkr">
        <div class="top"><div class="gender" role="group" aria-label="${T('Vartalo', 'Body')}"><button class="on" aria-pressed="true" title="${T('Poika', 'Male')}">${MALE}</button><button class="fem" disabled title="${T('Tulossa myöhemmin', 'Coming later')}">${FEMALE}</button></div><div class="tabs" id="lkTabs" role="tablist"></div></div>
        <div class="row2"><span class="cr" title="${T('Kruunut', 'Crowns')}"><img src="${ui}ic_crown.png" alt=""><span id="lkCr"></span></span><div class="rar" id="lkRar"></div></div>
        <div class="gridbox pane"><div class="grid" id="lkGrid"></div><div class="pal" id="lkPal" hidden></div></div>
        <div class="outfits pane"><h3 id="lkOt"></h3><div class="orow" id="lkOut"></div></div>
      </div></div></div>`);
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick);
    renderTabs(); render(); raf = requestAnimationFrame(loop);
  }
  function close() { cancelAnimationFrame(raf); if (ov) ov.remove(); ov = null; }

  // ---------- pictures ----------
  function figCanvas(fig, dir = 's', o = {}) {
    const full = document.createElement('canvas'); full.width = full.height = 144; const fg = full.getContext('2d');
    P().draw(fg, fig, Object.assign({ action: 'idle', dir, frame: 0, x: P().R.M.ground.x, y: P().R.M.ground.y, items: false }, o));
    return full;
  }
  function bbox(cv) {
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (d[(y * cv.width + x) * 4 + 3]) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x0, y0, x1, y1 };
  }
  // crop (x0,y0,w,h) of a 144 px figure canvas into a square canvas, integer scale, centred
  function crop(src, b, size) {
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    if (!b) return cv;
    const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1, s = Math.max(1, Math.floor((size - 2) / Math.max(w, h)));
    g.drawImage(src, b.x0, b.y0, w, h, Math.floor((size - w * s) / 2), Math.floor((size - h * s) / 2), w * s, h * s);
    return cv;
  }
  // head (with hair / headwear): the top of the figure, square
  function headThumb(fig, size = 64) {
    const full = figCanvas(fig, 's'), b = bbox(full); if (!b) return crop(full, null, size);
    const h = Math.min(46, b.y1 - b.y0 + 1), bb = bbox(cropRows(full, b.y0, b.y0 + h));
    return crop(full, bb ? { x0: bb.x0, y0: b.y0, x1: bb.x1, y1: b.y0 + h - 1 } : b, size);
  }
  function cropRows(src, ya, yb) { const c = document.createElement('canvas'); c.width = c.height = 144; c.getContext('2d').drawImage(src, 0, ya, 144, yb - ya, 0, ya, 144, yb - ya); return c; }
  function itemThumb(cat, setId, col, size = 64) {
    const skin = st.fig.skin;
    if (cat === 'hr' || cat === 'hat') return headThumb({ skin, hd: 'pl_base', [cat]: setId, colors: { [cat]: col } }, size);
    const full = figCanvas({ skin, [cat]: setId, colors: { [cat]: col } }, 's', { hidden: new Set(['hd']) });
    return crop(full, bbox(full), size);
  }
  function outfitThumb(fig, size = 80) { const full = figCanvas(fig, 's'); return crop(full, bbox(full), size); }

  function drawPreview(now) {
    const cv = document.getElementById('lkCv'); if (!cv) return;
    const g = cv.getContext('2d'), M = P().R.M, fig = st.peek || st.fig;
    g.clearRect(0, 0, cv.width, cv.height);
    const fr = P().frameAt(st.anim, now - st.t0, 0, DIRS[st.dir]);
    if (fr.done) { st.anim = 'idle'; st.t0 = now; }
    // canvas 112×132 shows the figure 1:1; CSS scales it up crisply (integer-looking pixels)
    const stg = cv.parentNode.parentNode, want = Math.max(132, Math.min(stg.clientHeight * 0.8, 132 * 2.6));        // integer-ish upscale that fits the stage
    if (Math.abs((st.ch || 0) - want) > 1) { st.ch = want; cv.style.setProperty('--ch', Math.round(want) + 'px'); }
    P().draw(g, fig, { action: st.anim, dir: DIRS[st.dir], frame: fr.frame, x: cv.width / 2 + (M.ground.x - 72), y: cv.height - 2, scale: 1, items: false });
    if (st.fx && typeof FXIMG !== 'undefined' && FXIMG[st.fx] && FXIMG[st.fx].complete) {   // the game's own effect art, above the head
      const im = FXIMG[st.fx], w = 30, h = w * im.height / im.width, bob = Math.sin(now / 400) * 1.5;
      g.imageSmoothingEnabled = true; g.drawImage(im, cv.width / 2 - w / 2, cv.height - 2 - 98 - h + bob, w, h); g.imageSmoothingEnabled = false;
    }
  }
  function loop(now) { raf = requestAnimationFrame(loop); drawPreview(now); }

  // ---------- rendering ----------
  function renderTabs() {
    const box = document.getElementById('lkTabs'); box.innerHTML = '';
    for (const [id, f, e, cat] of TABS) {
      const b = el(`<button class="tab${st.tab === id ? ' on' : ''}" data-tab="${id}" role="tab" aria-selected="${st.tab === id}" title="${fi() ? f : e}" aria-label="${fi() ? f : e}"></button>`);
      const s = sets().find(x => x.cat === cat);
      if (s) b.appendChild(itemThumb(cat, s.id, cat === 'hat' ? 3 : cat === 'ch' ? 1 : 1, 48));
      else if (cat === 'hd') b.appendChild(headThumb({ skin: st.fig.skin, hd: 'pl_base' }, 48));
      else if (cat === 'gl') b.appendChild(el(`<img src="${ui}ic_mitten.png" alt="">`));
      else if (cat === 'ac') b.appendChild(el(`<img src="${GLASSES_SRC}" alt="">`));
      else if (cat === 'fx') b.appendChild(el(`<img src="${ui}g_flake.png" alt="">`));
      box.appendChild(b);
    }
  }
  function render() {
    const c = crowns(); document.getElementById('lkCr').textContent = c == null ? '—' : c;
    ov.querySelectorAll('.tab').forEach(b => { const on = b.dataset.tab === st.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    const cat = TABS.find(t => t[0] === st.tab)[3];
    const rar = document.getElementById('lkRar');
    rar.style.visibility = cat === 'fx' || cat === 'hd' ? 'hidden' : 'visible';         // effects / skin have no rarity tiers
    rar.innerHTML = ['all', 'common', 'rare', 'ltd'].map(r => `<button class="r-${r}${st.rar === r ? ' on' : ''}" data-rar="${r}">${{ all: T('Kaikki', 'All'), common: 'Basic', rare: 'Rare', ltd: 'LTD' }[r]}</button>`).join('');
    const grid = document.getElementById('lkGrid'); grid.innerHTML = ''; grid.scrollTop = 0;
    if (cat === 'hd') renderSkin(grid); else if (cat === 'fx') renderFx(grid); else renderCat(grid, cat);
    renderOutfits();
  }
  function emptyText(cat) {
    if (cat === 'gl' || cat === 'ac') return T('Tähän kategoriaan ei ole vielä vaatteita. Ne tulevat seuraavissa vaatepaketeissa.', 'No items in this category yet. They will come with the next clothing packs.');
    const r = { common: 'Basic', rare: 'Rare', ltd: 'LTD' }[st.rar];
    return r ? T(`Tässä kategoriassa ei ole ${r}-vaatteita.`, `No ${r} items in this category.`) : T('Ei vaatteita.', 'No items.');
  }
  // one card per item; its colours are picked from the palette under the cards (rarity / lock per colour)
  const curCol = cat => (st.fig.colors || {})[cat] || 1;
  const firstOwned = s => s.colors.find(c => owns(s.id, c)) || s.colors[0];
  const setRar = s => s.colors.some(c => rarityOf(s, c) === 'ltd') ? 'ltd' : s.rarity === 'common' ? 'common' : s.rarity;
  function renderCat(grid, cat) {
    const list = sets().filter(s => s.cat === cat && (st.rar === 'all' || s.colors.some(c => rarityOf(s, c) === st.rar)));
    const showNone = cat !== 'gl' && cat !== 'ac' && cat !== 'hr' && (st.rar === 'all' || st.rar === 'common');
    if (showNone) grid.appendChild(el(`<div class="card${st.fig[cat] ? '' : ' on'}" data-none="${cat}" title="${T('Ei mitään', 'None')}" aria-label="${T('Ei mitään', 'None')}"><span style="font:700 30px 'Ubuntu';color:#6d8fbd">⦸</span>${st.fig[cat] ? '' : '<span class="ok">✔</span>'}</div>`));
    if (!list.length) { grid.appendChild(el(`<div class="empty">${emptyText(cat)}</div>`)); renderPalette(null); return; }
    for (const s of list) {
      const on = st.fig[cat] === s.id, c = on ? curCol(cat) : firstOwned(s), own = s.colors.some(x => owns(s.id, x)), nm = esc(fi() && s.nameFi || s.name), rar = setRar(s);
      const card = el(`<div class="card${on ? ' on' : ''}${own ? '' : ' locked'}" data-set="${s.id}" data-col="${c}" title="${nm}" aria-label="${nm}"></div>`);
      card.appendChild(itemThumb(cat, s.id, c, 72));
      if (rar === 'rare') card.appendChild(el(`<img class="crown" src="${ui}crown.png" alt="Rare">`));
      if (rar === 'ltd') card.appendChild(el(`<span class="ltd">LTD</span>`));
      if (!own) card.appendChild(el(`<img class="lock" src="${ui}lock.png" alt="${T('Lukittu', 'Locked')}">`));
      if (on) card.appendChild(el('<span class="ok">✔</span>'));
      grid.appendChild(card);
    }
    renderPalette(st.fig[cat] ? P().R.setById[st.fig[cat]] : null);
  }
  // swatch colour for "as drawn" (no hex in the palette): the item's own average body colour
  const drawnHex = {};
  function asDrawn(s) {
    if (drawnHex[s.id]) return drawnHex[s.id];
    const cv = itemThumb(s.cat, s.id, 1, 48), d = cv.getContext('2d').getImageData(0, 0, 48, 48).data; let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const l = (d[i] + d[i + 1] + d[i + 2]) / 3; if (l < 50 || l > 235) continue; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    return (drawnHex[s.id] = n ? `rgb(${r / n | 0},${g / n | 0},${b / n | 0})` : '#888');
  }
  function renderPalette(s) {
    const box = document.getElementById('lkPal');
    if (!s || s.colors.length < 2) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    const cur = curCol(s.cat);
    box.innerHTML = `<span class="pl">${T('Väri', 'Colour')}</span>` + s.colors.map(c => {
      const co = colour(s.cat, c), own = owns(s.id, c), rar = rarityOf(s, c), nm = esc(co ? (fi() && co.nameFi || co.name) : c);
      if (st.rar !== 'all' && rar !== st.rar) return '';
      return `<button class="sw${c === cur ? ' on' : ''}${own ? '' : ' lk'}" data-pcol="${c}" data-pset="${s.id}" style="--c:${co && co.hex || asDrawn(s)}" title="${nm}${own ? '' : ' – ' + T('lukittu', 'locked')}" aria-label="${nm}">${rar === 'rare' ? `<img class="rc" src="${ui}crown.png" alt="">` : ''}${own ? '' : `<img class="lk" src="${ui}lock.png" alt="">`}</button>`;
    }).join('');
  }
  function renderSkin(grid) {
    for (const t of Object.keys(P().SKIN)) {
      const nm = T({ base: 'Perus', porcelain: 'Posliini', light: 'Vaalea', warm: 'Lämmin', tan: 'Ruskettunut', brown: 'Ruskea', deep: 'Tumma' }[t], t[0].toUpperCase() + t.slice(1));
      const card = el(`<div class="card${st.fig.skin === t ? ' on' : ''}" data-skin="${t}" title="${esc(nm)}" aria-label="${esc(nm)}"></div>`);
      card.appendChild(headThumb({ skin: t, hd: 'pl_base' }, 72)); if (st.fig.skin === t) card.appendChild(el('<span class="ok">✔</span>'));
      grid.appendChild(card);
    }
  }
  function renderFx(grid) {
    const all = EFX();
    grid.appendChild(el(`<div class="card${!st.fx ? ' on' : ''}" data-fxsel="" title="${T('Ei efektiä', 'No effect')}"><img src="${ui}fx_none.png" alt="">${!st.fx ? '<span class="ok">✔</span>' : ''}</div>`));
    if (!all.length) { grid.appendChild(el(`<div class="empty">${T('Efektit ladataan pelistä. Avaa pukukaappi pelissä nähdäksesi omat efektisi.', 'Effects come from the game. Open the Locker in the game to see your effects.')}</div>`)); return; }
    for (const e of all) {
      const own = fxOwnedG(e.id), on = st.fx === e.id, nm = esc(fi() ? e.fi : e.en);
      const card = el(`<div class="card${on ? ' on' : ''}${own ? '' : ' locked'}" ${own ? `data-fxsel="${e.id}"` : `data-fx="${e.id}"`} title="${nm}" aria-label="${nm}"><img src="${ui}fx_${e.id}.png" alt=""></div>`);
      if (!own) { card.appendChild(el(`<img class="lock" src="${ui}lock.png" alt="">`)); card.appendChild(el(`<span class="price"><img src="${ui}ic_crown.png" alt="">${e.cost}</span>`)); }
      if (on) card.appendChild(el('<span class="ok">✔</span>'));
      grid.appendChild(card);
    }
  }
  function renderOutfits() {
    document.getElementById('lkOt').textContent = `${T('Omat asut', 'My Outfits')} (${st.saved.length}/${MAX_OUTFITS})`;
    const row = document.getElementById('lkOut'); row.innerHTML = '';
    const cur = P().figureString(st.fig);
    st.saved.forEach((o, i) => {
      const t = el(`<div class="ocard${o.figure === cur ? ' on' : ''}" data-wearsaved="${i}" title="${esc(o.name || '')}" aria-label="${T('Pue asu', 'Wear outfit')} ${i + 1}"><button class="del" data-delsaved="${i}" aria-label="${T('Poista asu', 'Delete outfit')}">✕</button></div>`);
      t.appendChild(outfitThumb(P().parseFigure(o.figure), 96)); row.appendChild(t);
    });
    const full = st.saved.length >= MAX_OUTFITS;
    row.appendChild(el(`<button class="ocard add" data-a="addoutfit"${full ? ' disabled' : ''} aria-label="${T('Tallenna nykyinen asu uuteen paikkaan', 'Save the current outfit to a new slot')}"><img src="${ui}lock.png" alt="">${full ? '' : '+'}</button>`));
  }

  function toast(msg) { const w = ov.querySelector('.lkwin'), t = el(`<div class="toast">${esc(msg)}</div>`); w.appendChild(t); setTimeout(() => t.remove(), 2200); }
  function persistFigure() {
    const s = P().figureString(st.fig);
    if (opt.onSave) opt.onSave(s, st.fx);
    else if (inGame()) { SAVE.avatarFigure = s; if (typeof persist === 'function') persist(); }
    return s;
  }

  async function onClick(ev) {
    const b = ev.target.closest('[data-a],[data-tab],[data-rar],[data-set],[data-none],[data-skin],[data-fxsel],[data-delsaved],[data-wearsaved],[data-fx],[data-pcol]'); if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === 'close') return close();
    if (a === 'rotl') st.dir = (st.dir + 7) % 8;
    if (a === 'rotr') st.dir = (st.dir + 1) % 8;
    if (a === 'save') {
      if (P().validate(st.fig, owns).length) { toast(T('Asussa on lukittuja vaatteita', 'The outfit has locked items')); return; }
      persistFigure(); st.anim = 'wave'; st.t0 = performance.now(); toast(T('Asu tallennettu', 'Outfit saved'));
    }
    if (a === 'addoutfit') {
      if (P().validate(st.fig, owns).length) { toast(T('Asussa on lukittuja vaatteita', 'The outfit has locked items')); return; }
      if (st.saved.length >= MAX_OUTFITS) { toast(T('Kaikki 10 paikkaa käytössä – poista ensin yksi', 'All 10 slots are used – delete one first')); return; }
      st.saved.push({ name: T('Asu', 'Outfit') + ' ' + (st.saved.length + 1), figure: P().figureString(st.fig), fx: st.fx, at: Date.now() });
      store().save(st.saved); toast(T('Asu lisätty omiin asuihin', 'Added to My Outfits'));
    }
    if (b.dataset.tab) st.tab = b.dataset.tab;
    if (b.dataset.rar) st.rar = b.dataset.rar;
    if (b.dataset.none) { st.fig[b.dataset.none] = null; persistFigure(); }
    if (b.dataset.skin) { st.fig.skin = b.dataset.skin; await P().ensure(st.fig); persistFigure(); renderTabs(); }
    if (b.dataset.set || b.dataset.pcol) {
      const s = P().R.setById[b.dataset.set || b.dataset.pset], c = +(b.dataset.pcol || b.dataset.col);
      if (!owns(s.id, c)) {
        const co = colour(s.cat, c);
        toast(T(`Lukittu: ${co && co.rarity === 'rare' ? 'harvinainen väri' : s.rarity.toUpperCase()} – kauppa avautuu palvelimen kautta myöhemmin`, `Locked: ${co && co.rarity === 'rare' ? 'rare colour' : s.rarity.toUpperCase()} – the shop opens through the server later`));
        // preview only, not equipped
        const prev = JSON.parse(JSON.stringify(st.fig)); prev[s.cat] = s.id; (prev.colors = prev.colors || {})[s.cat] = c; await P().ensure(prev);
        st.peek = prev; clearTimeout(st.peekT); st.peekT = setTimeout(() => { st.peek = null; }, 1800);
      } else { st.fig[s.cat] = s.id; (st.fig.colors = st.fig.colors || {})[s.cat] = c; await P().ensure(st.fig); persistFigure(); }
    }
    if (b.dataset.fxsel !== undefined) { st.fx = b.dataset.fxsel || null; if (inGame()) { SAVE.fxOn = st.fx; if (typeof persist === 'function') persist(); } }
    if (b.dataset.fx && inGame()) setTimeout(() => { st.fx = SAVE.fxOn || st.fx; render(); }, 50);   // the game's own handler bought / equipped it
    if (b.dataset.delsaved) { ev.stopPropagation(); st.saved.splice(+b.dataset.delsaved, 1); store().save(st.saved); }
    else if (b.dataset.wearsaved) { const o = st.saved[+b.dataset.wearsaved]; st.fig = P().parseFigure(o.figure); st.fx = o.fx || null; await P().ensure(st.fig); persistFigure(); st.anim = 'victory'; st.t0 = performance.now(); toast(T('Asu puettu', 'Outfit on')); }
    render();
  }

  window.SALOCKER = { open, close, state: () => st };
})();
