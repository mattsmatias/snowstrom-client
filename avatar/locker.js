/* Snowstorm Locker (SALOCKER) – avatar customisation for players, built on the PixelLab avatar system (pixellab.js).
 * Snowstorm's own look (ice panels, blue title bar, teal buttons, Ubuntu). Only approved PixelLab sets are shown; there is
 * no placeholder clothing. Currency: the game's Crowns (SAVE.crowns), nothing else.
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
  const TABS = [
    ['body', 'Vartalo', 'Body', 'hd'], ['hair', 'Hiukset', 'Hair', 'hr'], ['headwear', 'Päähineet', 'Headwear', 'hat'], ['tops', 'Yläosat', 'Tops', 'ch'],
    ['bottoms', 'Alaosat', 'Bottoms', 'lg'], ['shoes', 'Kengät', 'Shoes', 'sh'], ['gloves', 'Hanskat', 'Gloves', 'gl'], ['acc', 'Asusteet', 'Accessories', 'ac'],
    ['fx', 'Efektit', 'Effects', 'fx'], ['saved', 'Tallennetut', 'Saved Outfits', null]];
  const MAX_OUTFITS = 10;
  const LS = 'snowstorm_locker_outfits_v1';
  let ov = null, opt = {}, st = null, raf = 0, base = '', ui = 'ui/';

  const css = `#lkOv{position:fixed;inset:0;z-index:100001;background:rgba(8,16,32,.62);display:flex;align-items:center;justify-content:center;padding:12px;font-family:'Ubuntu',system-ui,sans-serif;color:#173a63}
#lkOv *{box-sizing:border-box}
#lkOv .lkwin{width:min(100%,980px);height:min(100%,680px);display:flex;flex-direction:column;background:#eef3f7;border:3px solid #2f4757;border-radius:14px;box-shadow:0 5px 0 #2f4757;overflow:hidden}
#lkOv .lkbar{position:relative;flex:none;height:48px;display:flex;align-items:center;justify-content:center;gap:10px;background:linear-gradient(#3a6fd0,#2a54a8);border-bottom:3px solid #1b3a78}
#lkOv .lkbar b{font:400 25px 'Ubuntu Condensed','Ubuntu',sans-serif;color:#fff;text-shadow:0 2px 0 #1b3a78;letter-spacing:.02em}
#lkOv .lkbar .cr{position:absolute;left:12px;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:5px;background:#173a63;border:2px solid #0f2747;border-radius:20px;padding:2px 10px 2px 4px;color:#ffe08a;font:600 15px 'Ubuntu',sans-serif}
#lkOv .lkbar .cr img{width:22px;height:22px}
#lkOv .lkbar .x{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:32px;height:32px;border:0;background:none;padding:0;cursor:pointer}
#lkOv .lkbar .x img{width:100%;height:100%}
#lkOv .lkmain{flex:1;display:flex;min-height:0;background:linear-gradient(#dff1fb 0%,#f2f9fd 55%,#fff 100%)}
#lkOv .lkprev{width:300px;flex:none;display:flex;flex-direction:column;align-items:center;padding:10px;border-right:3px solid #c4dbe9;gap:8px}
#lkOv .stagebox{position:relative;width:100%;flex:1;min-height:200px;border-radius:12px;background:radial-gradient(ellipse 60% 14% at 50% 86%,rgba(23,58,99,.16),transparent 70%),linear-gradient(#bfe6f5,#e9f6fc);border:2px solid #9cc7de;overflow:hidden;display:flex;align-items:center;justify-content:center}
#lkOv .stagebox canvas{image-rendering:pixelated;image-rendering:crisp-edges;max-width:100%;max-height:100%}
#lkOv .rot{position:absolute;top:50%;transform:translateY(-50%);width:38px;height:38px;border-radius:50%;border:2px solid #0d6f78;background:#1fb9c2;color:#fff;font:700 18px 'Ubuntu',sans-serif;cursor:pointer;box-shadow:0 3px 0 #0d6f78}
#lkOv .rot.l{left:6px}#lkOv .rot.r{right:6px}
#lkOv .btns{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;width:100%}
#lkOv .b{border:2px solid #0d6f78;background:#1fb9c2;color:#fff;border-radius:9px;padding:7px 6px;font:500 14px 'Ubuntu',sans-serif;cursor:pointer;box-shadow:0 3px 0 #0d6f78;text-shadow:0 1px 0 #0d6f78}
#lkOv .b.o{border-color:#a24c06;background:#ff8a1f;box-shadow:0 3px 0 #a24c06;text-shadow:0 1px 0 #a24c06}
#lkOv .b.n{border-color:#2f4757;background:#5b7a93;box-shadow:0 3px 0 #2f4757;text-shadow:none}
#lkOv .b:disabled{opacity:.45;cursor:default}
#lkOv .cur{width:100%;font-size:12px;line-height:1.35;background:#fff;border:2px solid #c4dbe9;border-radius:9px;padding:6px 8px}
#lkOv .cur b{color:#2a54a8}
#lkOv .lkright{flex:1;display:flex;flex-direction:column;min-width:0}
#lkOv .tabs{flex:none;display:flex;gap:4px;padding:8px 8px 0;overflow-x:auto;scrollbar-width:none}
#lkOv .tab{flex:none;border:2px solid #2f4757;border-bottom:0;border-radius:9px 9px 0 0;background:#c9dcea;color:#2f4757;padding:6px 10px;font:500 13px 'Ubuntu',sans-serif;cursor:pointer}
#lkOv .tab.on{background:#fff;color:#2a54a8}
#lkOv .tab small{display:inline-block;min-width:18px;margin-left:4px;padding:0 4px;border-radius:8px;background:#2a54a8;color:#fff;font-size:11px}
#lkOv .panel{flex:1;display:flex;flex-direction:column;min-height:0;background:#fff;border-top:2px solid #2f4757}
#lkOv .filters{flex:none;display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:8px}
#lkOv .chip{border:2px solid #9cc7de;background:#eef7fc;color:#173a63;border-radius:14px;padding:3px 10px;font:500 12px 'Ubuntu',sans-serif;cursor:pointer}
#lkOv .chip.on{background:#2a54a8;border-color:#1b3a78;color:#fff}
#lkOv .search{flex:1;min-width:120px;border:2px solid #9cc7de;border-radius:14px;padding:4px 10px;font:14px 'Ubuntu',sans-serif;color:#173a63}
#lkOv .grid{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(108px,1fr));gap:8px;padding:4px 8px 10px;align-content:start}
#lkOv .card{position:relative;border:2px solid #9cc7de;border-radius:11px;background:linear-gradient(#f5fbff,#e1f0f8);padding:6px 6px 5px;cursor:pointer;text-align:center;min-height:132px;display:flex;flex-direction:column;align-items:center;gap:3px}
#lkOv .card.on{border-color:#1fb9c2;box-shadow:0 0 0 2px #1fb9c2 inset}
#lkOv .card.locked{background:linear-gradient(#eef1f4,#dde3e8);color:#6a7d8c}
#lkOv .card canvas{image-rendering:pixelated;width:80px;height:80px}
#lkOv .card .nm{font:500 12px/1.2 'Ubuntu',sans-serif}
#lkOv .card .rar{position:absolute;left:5px;top:5px;font:700 9px 'Ubuntu',sans-serif;padding:1px 5px;border-radius:6px;color:#fff;background:#5b7a93}
#lkOv .rar.rare{background:#7a4ac8}#lkOv .rar.ltd{background:#d4a72c}
#lkOv .card .lock{position:absolute;right:5px;top:4px;font-size:13px}
#lkOv .card .own{position:absolute;right:5px;top:5px;width:16px;height:16px}
#lkOv .cols{display:flex;gap:4px;flex-wrap:wrap;justify-content:center}
#lkOv .col{width:16px;height:16px;border-radius:5px;border:2px solid #fff;box-shadow:0 0 0 1px #9cc7de;cursor:pointer;position:relative}
#lkOv .col.on{box-shadow:0 0 0 2px #2a54a8}
#lkOv .col.lk::after{content:'🔒';position:absolute;right:-6px;top:-8px;font-size:9px}
#lkOv .empty{grid-column:1/-1;padding:28px 12px;text-align:center;color:#5b7a93;font-size:14px;line-height:1.5}
#lkOv .slot{border:2px dashed #9cc7de;border-radius:11px;padding:6px;display:flex;flex-direction:column;align-items:center;gap:4px;min-height:150px;background:#f5fbff}
#lkOv .slot.full{border-style:solid;cursor:pointer}
#lkOv .slot .row{display:flex;gap:4px}
#lkOv .slot .s{font-size:11px;padding:2px 7px;border-radius:7px;box-shadow:0 2px 0 #0d6f78}
#lkOv .toast{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);background:#173a63;color:#fff;padding:7px 14px;border-radius:10px;font-size:13px;pointer-events:none}
#lkOv .tag{display:inline-block;font:600 10px 'Ubuntu',sans-serif;background:#ffe08a;color:#6a4a00;border-radius:6px;padding:1px 6px;margin-left:6px;vertical-align:middle}
@media (max-width:720px){#lkOv{padding:0}#lkOv .lkwin{height:100%;border-radius:0;border-width:0}
 #lkOv .lkmain{flex-direction:column}#lkOv .lkprev{width:100%;flex:none;border-right:0;border-bottom:3px solid #c4dbe9;padding:6px 8px;gap:6px}
 #lkOv .stagebox{flex:none;min-height:0;height:30vh}#lkOv .btns{grid-template-columns:1fr 1fr 1fr}#lkOv .b{padding:6px 4px;font-size:13px}
 #lkOv .cur{display:none}#lkOv .grid{grid-template-columns:repeat(auto-fill,minmax(96px,1fr))}#lkOv .filters{padding:6px}
 #lkOv .lkbar b{font-size:21px}}`;

  const P = () => window.SAPL;
  const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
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

  function startFigure() {
    let f = null;
    if (opt.figure) f = P().parseFigure(opt.figure);
    else if (inGame() && SAVE.avatarFigure) f = P().parseFigure(SAVE.avatarFigure);
    if (!f || P().validate(f, owns).length) f = JSON.parse(JSON.stringify(P().DEFAULT));
    return f;
  }

  async function open(o = {}) {
    if (ov) return;
    opt = o; base = o.base != null ? o.base : window.SAPL_BASE != null ? window.SAPL_BASE : 'avatar/'; ui = o.ui || (base.replace(/avatar\/$/, '') + 'ui/');
    await P().load(base);
    if (!document.getElementById('lkCss')) { const s = document.createElement('style'); s.id = 'lkCss'; s.textContent = css; document.head.appendChild(s); }
    st = { tab: 'tops', dir: 0, fig: startFigure(), saved: store().load().slice(0, MAX_OUTFITS), rar: 'all', own: 'all', q: '', fx: inGame() ? (SAVE.fxOn || null) : null, t0: performance.now(), anim: 'idle', toast: null };
    await P().ensure(st.fig); for (const s of sets()) await P().ensure({ [s.cat]: s.id });
    ov = el(`<div id="lkOv" role="dialog" aria-label="Locker"><div class="lkwin">
      <div class="lkbar"><span class="cr"><img src="${ui}ic_crown.png" alt=""><span id="lkCr"></span></span><b>${T('PUKUKAAPPI', 'LOCKER')}</b><button class="x" data-a="close" aria-label="${T('Sulje', 'Close')}"><img src="${ui}x.png" alt=""></button></div>
      <div class="lkmain"><div class="lkprev"><div class="stagebox"><canvas id="lkCv" width="288" height="288"></canvas><button class="rot l" data-a="rotl" aria-label="${T('Käännä', 'Turn')}">‹</button><button class="rot r" data-a="rotr" aria-label="${T('Käännä', 'Turn')}">›</button></div>
        <div class="side2" style="width:100%;display:flex;flex-direction:column;gap:6px"><div class="btns"><button class="b o" data-a="save">${T('Tallenna asu', 'Save Outfit')}</button><button class="b" data-a="random">${T('Satunnainen', 'Random')}</button><button class="b n" data-a="reset">${T('Palauta', 'Reset')}</button></div>
        <div class="cur" id="lkCur"></div></div></div>
      <div class="lkright"><div class="tabs" id="lkTabs"></div><div class="panel"><div class="filters" id="lkFil"></div><div class="grid" id="lkGrid"></div></div></div></div></div></div>`);
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick); ov.addEventListener('input', onInput);
    render(); raf = requestAnimationFrame(loop);
  }
  function close() { cancelAnimationFrame(raf); if (ov) ov.remove(); ov = null; }

  // ---------- rendering ----------
  function thumb(fig, scale = 2, hideBody) {
    const cv = document.createElement('canvas'); cv.width = 80; cv.height = 80; const g = cv.getContext('2d');
    const full = document.createElement('canvas'); full.width = full.height = 144; const fg = full.getContext('2d');
    P().draw(fg, fig, { action: 'idle', dir: 's', frame: 0, x: P().R.M.ground.x, y: P().R.M.ground.y, hidden: hideBody ? new Set(['hd']) : null, items: false });
    const d = fg.getImageData(0, 0, 144, 144).data; let x0 = 144, y0 = 144, x1 = 0, y1 = 0;
    for (let y = 0; y < 144; y++) for (let x = 0; x < 144; x++) if (d[(y * 144 + x) * 4 + 3]) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    if (x1 < x0) return cv;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, s = Math.max(1, Math.min(scale, Math.floor(78 / Math.max(w, h))));
    g.imageSmoothingEnabled = false; g.drawImage(full, x0, y0, w, h, Math.floor((80 - w * s) / 2), Math.floor((80 - h * s) / 2), w * s, h * s);
    return cv;
  }
  function drawPreview(now) {
    const cv = document.getElementById('lkCv'); if (!cv) return;
    const g = cv.getContext('2d'), M = P().R.M, sc = 2;
    g.clearRect(0, 0, cv.width, cv.height);
    const fr = P().frameAt(st.anim, now - st.t0, 0, DIRS[st.dir]);
    if (fr.done) { st.anim = 'idle'; st.t0 = now; }
    P().draw(g, st.fig, { action: st.anim, dir: DIRS[st.dir], frame: fr.frame, x: cv.width / 2 + (M.ground.x - 72) * sc, y: cv.height - 26, scale: sc, items: false });
    if (st.fx && typeof FXIMG !== 'undefined' && FXIMG[st.fx] && FXIMG[st.fx].complete) {   // the game's own effect art, above the head
      const im = FXIMG[st.fx], w = 70, h = w * im.height / im.width, bob = Math.sin(now / 400) * 3;
      g.imageSmoothingEnabled = true; g.drawImage(im, cv.width / 2 - w / 2, cv.height - 26 - 92 * sc - h + bob, w, h); g.imageSmoothingEnabled = false;
    }
  }
  function loop(now) { raf = requestAnimationFrame(loop); drawPreview(now); }

  function tabCount(cat) { if (cat === 'fx') return EFX().length; if (!cat) return st.saved.length; if (cat === 'hd') return Object.keys(P().SKIN).length; return sets().filter(s => s.cat === cat).length; }
  function render() {
    const c = crowns(); document.getElementById('lkCr').textContent = c == null ? '—' : c;
    document.getElementById('lkTabs').innerHTML = TABS.map(([id, f, e, cat]) => `<button class="tab${st.tab === id ? ' on' : ''}" data-tab="${id}">${fi() ? f : e}<small>${tabCount(cat)}</small></button>`).join('');
    const tab = TABS.find(t => t[0] === st.tab), cat = tab[3];
    const fil = document.getElementById('lkFil');
    // effects have no rarity tiers: that view shows only the filters it supports (owned / locked + search)
    fil.innerHTML = (cat && cat !== 'hd') ? `${cat === 'fx' ? '' : ['all', 'common', 'rare', 'ltd'].map(r => `<button class="chip${st.rar === r ? ' on' : ''}" data-rar="${r}">${{ all: T('Kaikki', 'All'), common: 'Basic', rare: 'Rare', ltd: 'LTD' }[r]}</button>`).join('')}
      ${['all', 'owned', 'locked'].map(r => `<button class="chip${st.own === r ? ' on' : ''}" data-own="${r}">${{ all: T('Omat + lukitut', 'Owned + locked'), owned: T('Omat', 'Owned'), locked: T('Lukitut', 'Locked') }[r]}</button>`).join('')}
      <input class="search" data-k="q" placeholder="${T('Hae…', 'Search…')}" value="${esc(st.q)}">` : '';
    const grid = document.getElementById('lkGrid'); grid.innerHTML = '';
    if (!cat && st.tab === 'saved') renderSaved(grid);
    else if (cat === 'hd') renderBody(grid);
    else if (cat === 'fx') renderFx(grid);
    else renderCat(grid, cat);
    renderCurrent();
  }
  function renderCur(cat) { const s = P().R.setById[st.fig[cat]]; if (!s) return T('ei mitään', 'nothing'); const c = colour(cat, (st.fig.colors || {})[cat] || 1); return `${esc(fi() && s.nameFi || s.name)}${c && c.id !== 1 ? ' · ' + esc(fi() && c.nameFi || c.name) : ''}`; }
  function renderCurrent() {
    const b = document.getElementById('lkCur'); if (!b) return;
    b.innerHTML = `<b>${T('Nykyinen asu', 'Current outfit')}</b><br>${[['hat', T('Päähine', 'Headwear')], ['hr', T('Hiukset', 'Hair')], ['ch', T('Yläosa', 'Top')], ['lg', T('Alaosa', 'Bottoms')], ['sh', T('Kengät', 'Shoes')]].map(([c, l]) => `${l}: ${renderCur(c)}`).join('<br>')}<br>${T('Iho', 'Skin')}: ${esc(st.fig.skin)}${st.fx ? `<br>${T('Efekti', 'Effect')}: ${esc(st.fx)}` : ''}`;
  }
  // filters work per colour variant: a set is listed when at least one of its colours passes rarity + owned/locked,
  // the card shows such a colour (rarity label, lock) and only the matching colour swatches
  const passes = (s, c) => (st.rar === 'all' || rarityOf(s, c) === st.rar) &&
    (st.own === 'all' || (st.own === 'owned') === owns(s.id, c));
  const filtered = () => st.rar !== 'all' || st.own !== 'all';
  function emptyText(cat) {
    if (cat === 'gl' || cat === 'ac') return T('Tähän kategoriaan ei ole vielä vaatteita. Ne tulevat seuraavissa vaatepaketeissa.', 'No items in this category yet. They will come with the next clothing packs.');
    if (st.q.trim() && !filtered()) return T('Ei hakutuloksia.', 'No results.');
    const r = { common: 'Basic', rare: 'Rare', ltd: 'LTD' }[st.rar];
    if (st.own === 'owned') return r ? T(`Sinulla ei ole vielä ${r}-vaatteita tässä kategoriassa.`, `You don't own any ${r} items in this category yet.`) : T('Sinulla ei ole vielä vaatteita tässä kategoriassa.', "You don't own any items in this category yet.");
    if (st.own === 'locked') return r ? T(`Kaikki tämän kategorian ${r}-vaatteet ovat jo sinun.`, `You already own every ${r} item in this category.`) : T('Kaikki tämän kategorian vaatteet ovat jo sinun.', 'You already own every item in this category.');
    return r ? T(`Tässä kategoriassa ei ole ${r}-vaatteita.`, `No ${r} items in this category.`) : T('Ei hakutuloksia.', 'No results.');
  }
  function renderCat(grid, cat) {
    const q = st.q.trim().toLowerCase();
    let list = sets().filter(s => s.cat === cat);
    if (q) list = list.filter(s => (s.name + ' ' + (s.nameFi || '')).toLowerCase().includes(q));
    const cards = [];
    for (const s of list) {
      const cols = s.colors.filter(c => passes(s, c));
      if (!cols.length) continue;
      const worn = st.fig[cat] === s.id ? ((st.fig.colors || {})[cat] || 1) : null;
      const cid = cols.includes(worn) ? worn : (cols.find(c => owns(s.id, c)) || cols[0]);
      cards.push({ s, cid, cols, rar: rarityOf(s, cid), own: owns(s.id, cid) });
    }
    // "None" is a basic, always-owned choice: shown only where such a choice fits the filters
    const showNone = cat !== 'gl' && cat !== 'ac' && (st.rar === 'all' || st.rar === 'common') && st.own !== 'locked' && !q;
    const none = showNone ? `<div class="card${st.fig[cat] ? '' : ' on'}" data-none="${cat}"><canvas width="80" height="80"></canvas><span class="nm">${T('Ei mitään', 'None')}</span></div>` : '';
    if (!cards.length) { grid.innerHTML = (filtered() || q ? '' : none) + `<div class="empty">${emptyText(cat)}</div>`; return; }
    grid.innerHTML = none;
    for (const { s, cid, cols, rar, own } of cards) {
      const on = st.fig[cat] === s.id && ((st.fig.colors || {})[cat] || 1) === cid;
      const card = el(`<div class="card${on ? ' on' : ''}${own ? '' : ' locked'}" data-set="${s.id}" data-col="${cid}"><span class="rar ${rar}">${{ common: 'BASIC', rare: 'RARE', ltd: 'LTD' }[rar]}</span>${own ? '' : '<span class="lock">🔒</span>'}<span class="nm">${esc(fi() && s.nameFi || s.name)}</span><div class="cols">${cols.map(c => { const co = colour(cat, c); return `<span class="col${c === cid ? ' on' : ''}${owns(s.id, c) ? '' : ' lk'}" data-set="${s.id}" data-col="${c}" title="${esc(co ? (fi() && co.nameFi || co.name) : c)}" style="background:${co && co.hex ? co.hex : 'conic-gradient(#ccc 0 25%,#fff 0 50%,#ccc 0 75%,#fff 0)'}"></span>`; }).join('')}</div></div>`);
      card.insertBefore(thumb(Object.assign({ skin: st.fig.skin, colors: { [cat]: cid } }, { [cat]: s.id }), 3, true), card.children[own ? 1 : 2]);
      grid.appendChild(card);
    }
  }
  function renderBody(grid) {
    for (const t of Object.keys(P().SKIN)) {
      const card = el(`<div class="card${st.fig.skin === t ? ' on' : ''}" data-skin="${t}"><span class="rar common">BASIC</span><span class="nm">${esc(T({ base: 'Perus', porcelain: 'Posliini', light: 'Vaalea', warm: 'Lämmin', tan: 'Ruskettunut', brown: 'Ruskea', deep: 'Tumma' }[t], t[0].toUpperCase() + t.slice(1)))}</span></div>`);
      card.insertBefore(thumb({ skin: t, hd: 'pl_base' }, 2), card.children[1]); grid.appendChild(card);
    }
  }
  function renderFx(grid) {
    const all = EFX(), q = st.q.trim().toLowerCase();
    const list = all.filter(e => (st.own === 'all' || (st.own === 'owned') === fxOwnedG(e.id)) && (!q || (e.fi + ' ' + e.en).toLowerCase().includes(q)));
    if (st.own !== 'locked' && !q) grid.appendChild(el(`<div class="card${!st.fx ? ' on' : ''}" data-fxsel=""><canvas width="80" height="80"></canvas><span class="nm">${T('Ei efektiä', 'No effect')}</span></div>`));
    if (!all.length) { grid.appendChild(el(`<div class="empty">${T('Efektit ladataan pelistä. Avaa pukukaappi pelissä nähdäksesi omat efektisi.', 'Effects come from the game. Open the Locker in the game to see your effects.')}</div>`)); return; }
    if (!list.length) { grid.appendChild(el(`<div class="empty">${q ? T('Ei hakutuloksia.', 'No results.') : st.own === 'owned' ? T('Sinulla ei ole vielä efektejä.', "You don't own any effects yet.") : T('Kaikki efektit ovat jo sinun.', 'You already own every effect.')}</div>`)); return; }
    for (const e of list) {
      const own = fxOwnedG(e.id), c = crowns();
      const card = el(`<div class="card${st.fx === e.id ? ' on' : ''}${own ? '' : ' locked'}" ${own ? `data-fxsel="${e.id}"` : `data-fx="${e.id}"`}><span class="rar common">FX</span>${own ? '' : '<span class="lock">🔒</span>'}<img src="${ui}fx_${e.id}.png" alt="" style="width:64px;height:64px;object-fit:contain"><span class="nm">${esc(fi() ? e.fi : e.en)}</span>${own ? '' : `<span class="nm" style="color:${c != null && c >= e.cost ? '#2a54a8' : '#a24c06'}"><img src="${ui}ic_crown.png" alt="" style="width:14px;vertical-align:-2px"> ${e.cost}</span>`}</div>`);
      grid.appendChild(card);
    }
  }
  function renderSaved(grid) {
    for (let i = 0; i < MAX_OUTFITS; i++) {
      const o = st.saved[i];
      if (!o) { grid.appendChild(el(`<div class="slot"><span style="margin-top:44px;color:#5b7a93;font-size:12px">${T('Tyhjä paikka', 'Empty slot')} ${i + 1}</span></div>`)); continue; }
      const f = P().parseFigure(o.figure), ok = !P().validate(f, owns).length;
      const s = el(`<div class="slot full"><b style="font-size:12px">${esc(o.name || T('Asu', 'Outfit') + ' ' + (i + 1))}</b><div class="row"><button class="b s" data-wearsaved="${i}"${ok ? '' : ' disabled'}>${T('Pue', 'Wear')}</button><button class="b n s" data-delsaved="${i}">${T('Poista', 'Delete')}</button></div>${ok ? '' : `<small style="color:#a24c06">${T('sisältää lukittuja vaatteita', 'has locked items')}</small>`}</div>`);
      s.insertBefore(thumb(f, 1), s.children[1]); grid.appendChild(s);
    }
  }

  function toast(msg) { const t = el(`<div class="toast">${esc(msg)}</div>`); ov.querySelector('.lkwin').style.position = 'relative'; ov.querySelector('.lkwin').appendChild(t); setTimeout(() => t.remove(), 2200); }
  function persistFigure() {
    const s = P().figureString(st.fig);
    if (opt.onSave) opt.onSave(s, st.fx);
    else if (inGame()) { SAVE.avatarFigure = s; if (typeof persist === 'function') persist(); }
    return s;
  }

  async function onClick(ev) {
    const b = ev.target.closest('[data-a],[data-tab],[data-rar],[data-own],[data-set],[data-none],[data-skin],[data-fxsel],[data-wearsaved],[data-delsaved],[data-fx]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'close') return close();
    if (a === 'rotl') st.dir = (st.dir + 7) % 8;
    if (a === 'rotr') st.dir = (st.dir + 1) % 8;
    if (a === 'reset') { st.fig = JSON.parse(JSON.stringify(P().DEFAULT)); st.fig.skin = 'base'; toast(T('Asu palautettu', 'Outfit reset')); }
    if (a === 'random') {
      const f = { skin: Object.keys(P().SKIN)[Math.floor(Math.random() * 7)], hd: 'pl_base', colors: {} };
      for (const cat of ['hr', 'hat', 'ch', 'lg', 'sh', 'gl']) {
        const opts = []; for (const s of sets().filter(s => s.cat === cat)) for (const c of s.colors) if (owns(s.id, c)) opts.push([s.id, c]);
        if (!opts.length || (cat === 'hat' && Math.random() < 0.3)) continue;
        const [sid, c] = opts[Math.floor(Math.random() * opts.length)]; f[cat] = sid; f.colors[cat] = c;
      }
      st.fig = f; await P().ensure(f); st.anim = 'victory'; st.t0 = performance.now();
    }
    if (a === 'save') {
      const errs = P().validate(st.fig, owns);
      if (errs.length) { toast(T('Asussa on lukittuja vaatteita', 'The outfit has locked items')); return; }
      if (st.saved.length >= MAX_OUTFITS) { toast(T('Kaikki 10 paikkaa käytössä – poista ensin yksi', 'All 10 slots are used – delete one first')); st.tab = 'saved'; render(); return; }
      st.saved.push({ name: T('Asu', 'Outfit') + ' ' + (st.saved.length + 1), figure: P().figureString(st.fig), fx: st.fx, at: Date.now() });
      store().save(st.saved); persistFigure(); st.anim = 'wave'; st.t0 = performance.now(); toast(T('Asu tallennettu', 'Outfit saved'));
    }
    if (b.dataset.tab) { st.tab = b.dataset.tab; st.q = ''; }
    if (b.dataset.rar) st.rar = b.dataset.rar;
    if (b.dataset.own) st.own = b.dataset.own;
    if (b.dataset.none) { st.fig[b.dataset.none] = null; persistFigure(); }
    if (b.dataset.skin) { st.fig.skin = b.dataset.skin; persistFigure(); }
    if (b.dataset.set) {
      const s = P().R.setById[b.dataset.set], c = +b.dataset.col;
      if (!owns(s.id, c)) {
        const co = colour(s.cat, c);
        toast(T(`Lukittu: ${co && co.rarity === 'rare' ? 'harvinainen väri' : s.rarity.toUpperCase()} – kauppa avautuu palvelimen kautta myöhemmin`, `Locked: ${co && co.rarity === 'rare' ? 'rare colour' : s.rarity.toUpperCase()} – the shop opens through the server later`));
        // preview only, not equipped
        const prev = JSON.parse(JSON.stringify(st.fig)); prev[s.cat] = s.id; (prev.colors = prev.colors || {})[s.cat] = c; await P().ensure(prev);
        st.peek = prev; setTimeout(() => { st.peek = null; }, 1800);
      } else { st.fig[s.cat] = s.id; (st.fig.colors = st.fig.colors || {})[s.cat] = c; await P().ensure(st.fig); persistFigure(); }
    }
    if (b.dataset.fxsel !== undefined) { st.fx = b.dataset.fxsel || null; if (inGame()) { SAVE.fxOn = st.fx; if (typeof persist === 'function') persist(); } }
    if (b.dataset.fx && inGame()) setTimeout(() => { st.fx = SAVE.fxOn || st.fx; render(); }, 50);   // the game's own handler bought / equipped it
    if (b.dataset.wearsaved) { const o = st.saved[+b.dataset.wearsaved]; st.fig = P().parseFigure(o.figure); st.fx = o.fx || null; await P().ensure(st.fig); persistFigure(); toast(T('Asu puettu', 'Outfit on')); }
    if (b.dataset.delsaved) { st.saved.splice(+b.dataset.delsaved, 1); store().save(st.saved); }
    render();
  }
  function onInput(ev) { if (ev.target.dataset.k === 'q') { st.q = ev.target.value; const pos = ev.target.selectionStart; render(); const i = ov.querySelector('.search'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } } }

  // preview shows a locked item for a moment without equipping it
  const _draw = drawPreview;
  drawPreview = function (now) { if (st && st.peek) { const keep = st.fig; st.fig = st.peek; _draw(now); st.fig = keep; } else _draw(now); };

  window.SALOCKER = { open, close, state: () => st };
})();
