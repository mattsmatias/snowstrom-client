/* Chat: kirjoittaminen ja puhekuplat (Habbo-tyyli).
 * - Kirjoituskenttä alhaalla; Enter tai "Lähetä" lähettää. Enintään ISO.CHAT.maxLength merkkiä.
 * - Kirjoittaessa puhujan pään yläpuolella näkyy "…"-kupla, joka seuraa hahmoa.
 * - Lähetetty viesti nousee kuplana puhujan pään yläpuolelle, ja kuplat seuraavat puhujaa sen liikkuessa.
 * - Habbo-tyyli: kuplat nousevat pehmeästi rivin ylöspäin ISO.CHAT.riseSeconds välein ja häviävät (häivytys) maxRows rivin jälkeen.
 *   Uusi kupla työntää vanhoja yhden rivin ylöspäin, ja kaikki kuplat nousevat rivin ylöspäin
 *   ISO.CHAT.riseSeconds välein. Kupla häviää, kun se on noussut ISO.CHAT.maxRows riviä.
 * - Kuplat ovat HTML-päällyskerros: teksti pysyy terävänä kaikilla zoomeilla, ja kuplat seuraavat
 *   huonetta, kun sitä siirretään tai zoomataan. Teksti asetetaan textContentina (ei HTML:ää).
 * - Puhuja: ISO.app.chatSpeaker() tai ensimmäinen hahmo. */
(function (ISO) {
  'use strict';
  ISO.CHAT = { typingAbove: 1, typingWidth: 32, fontSize: 12, mouthAbove: 41, headScale: 0.67, maxLength: 100, riseSeconds: 3, maxRows: 5, riseSpeed: 10, rowHeight: 22, headAbove: 66, stackGap: 3, tailSpace: 0, typingGap: 8 };
  const app = ISO.app, R = app.renderer;
  const css = `#chatBar{position:fixed;left:8px;right:8px;display:flex;gap:6px;max-width:760px;margin:0 auto;z-index:6}
    #chatBar input{flex:1;min-width:0;height:44px;padding:0 12px;border-radius:10px;border:1px solid #3a4256;background:#f4f6fa;color:#141820;font:16px 'Ubuntu',system-ui,sans-serif;outline:none}
    #chatBar input:focus{border-color:#77b3d5;box-shadow:0 0 0 2px rgba(119,179,213,.35)}
    #chatBar button{height:44px;padding:0 14px;border-radius:10px;border:1px solid #77b3d5;background:#2c6fa8;color:#fff;font:700 15px 'Ubuntu',system-ui,sans-serif}
    #chatLayer{position:fixed;inset:0;pointer-events:none;z-index:4;overflow:hidden}
    /* Puhekupla käyttäjän UI-spritesheetistä (assets/ui/sprite2/kupla_<väri>_runko.png + _hanta.png):
       runko venyy tekstin mukaan (border-image, kulmat 16 kuvapikseliä), häntä keskellä alareunassa. Värit: valkoinen, sininen, pinkki. */
    .bubble{position:absolute;transform:translate(-50%,-100%);max-width:min(84vw,290px);width:max-content;box-sizing:border-box;
      display:flex;align-items:center;gap:4px;padding:0 3px 1px 1px;border-style:solid;border-width:6px 7px;border-color:transparent;
      border-image:var(--runko) 16 fill / 6px 7px stretch;color:#14171f;font:var(--chatfs,12px)/1.25 'Ubuntu',system-ui,sans-serif;overflow-wrap:anywhere;transition:opacity .4s;
      --runko:url("assets/ui/sprite2/kupla_valkoinen_runko.png");--hanta:url("assets/ui/sprite2/kupla_valkoinen_hanta.png")}
    .bubble.sininen{--runko:url("assets/ui/sprite2/kupla_sininen_runko.png");--hanta:url("assets/ui/sprite2/kupla_sininen_hanta.png")}
    .bubble.pinkki{--runko:url("assets/ui/sprite2/kupla_pinkki_runko.png");--hanta:url("assets/ui/sprite2/kupla_pinkki_hanta.png")}
    .bubble .head{flex:none;align-self:center;margin:-2px 0;image-rendering:crisp-edges;image-rendering:pixelated}
    .bubble .msg{min-width:0}
    .bubble b{font-weight:700;margin-right:3px}
    /* häntä: 38×22 kuvapikseliä samassa mittakaavassa (6/16), yläosa peittää rungon alareunan 7 kuvapikselin matkalta */
    .bubble.tail::after{content:"";position:absolute;left:calc(50% + var(--tx,0px));bottom:-11.6px;width:14px;height:8.3px;margin-left:-7px;
      background:var(--hanta) 0 0/100% 100% no-repeat;pointer-events:none}
    /* kirjoituskupla: valmis kuva (assets/ui/sprite2/kupla_kirjoittaa.png, 112×73) = puhekuplan pienoisversio, kolme pistettä keskellä,
       häntä keskellä alareunassa; hännän kärki hahmon pään yläpuolelle */
    .bubble.typing{display:block;padding:0;border:0;border-image:none;width:var(--typingw,32px);height:calc(var(--typingw,32px) * 73 / 112);
      background:url("assets/ui/sprite2/kupla_kirjoittaa.png") 0 0/100% 100% no-repeat;transform:translate(-50%,-100%);font-size:0;color:transparent;transition:none}
    .bubble.typing.tail::after{display:none}
    .bubble.pop{animation:bubIn .18s ease-out}
    @keyframes bubIn{from{opacity:0;scale:.86}to{opacity:1;scale:1}}
    .bubble{transform-origin:50% 0}   /* translate(-50%,-100%) siirtää kuplan ylös: alkuperäinen yläreuna = näkyvä alareuna (häntä) */
    .bubble.fade{opacity:0}
    .bubble[hidden]{display:none!important}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const layer = document.createElement('div'); layer.id = 'chatLayer'; document.body.appendChild(layer);
  // fonttikoko kiinteä (ISO.CHAT.fontSize)
  function setFontSize() { layer.style.setProperty('--chatfs', ISO.CHAT.fontSize + 'px'); layer.style.setProperty('--typingw', ISO.CHAT.typingWidth + 'px'); }
  setFontSize(); window.addEventListener('resize', setFontSize);
  const bar = document.createElement('form'); bar.id = 'chatBar';
  bar.innerHTML = `<input id="chatInput" type="text" autocomplete="off" enterkeyhint="send"><button type="submit"></button>`;
  function barTexts() { const i = bar.querySelector('input'); i.placeholder = ISO.t('c_placeholder'); i.setAttribute('aria-label', ISO.t('c_aria')); bar.querySelector('button').textContent = ISO.t('c_send'); }
  barTexts(); ISO.onLang(() => { barTexts(); for (const el of layer.querySelectorAll('.bubble.typing')) el.setAttribute('aria-label', ISO.t('c_typing')); });
  document.body.appendChild(bar);
  const input = bar.querySelector('input'); input.maxLength = ISO.CHAT.maxLength;
  function typingEl() { const el = document.createElement('div'); el.className = 'bubble tail typing'; el.style.zIndex = 2; el.textContent = '…'; el.setAttribute('role', 'img'); el.setAttribute('aria-label', ISO.t('c_typing')); el.hidden = true; layer.appendChild(el); return el; }
  const typing = typingEl();                // oman hahmon "…"
  const typingOthers = new Map();           // muiden pelaajien "…" (online): hahmo -> elementti

  // puhujan pään kuva kuplaan: rajataan hahmon edestä-kuvasta (suunta 3) pään alue sellaisenaan, 1 kuvapikseli = 1 CSS-pikseli
  // Rajaus: ylimmästä pikselistä leuan ääriviivaan asti, leveys pään leveimmän rivin mukaan (kaula = kapein rivi).
  const headCache = {};
  function headIcon(skinId) {
    if (!(skinId in headCache)) {
      const f = ISO.skinFrame(skinId, 'idle', 3); if (!f || !f.img.complete || !f.img.naturalWidth) return null;
      const src = document.createElement('canvas'); src.width = f.w; src.height = f.h;
      const sg = src.getContext('2d'); sg.drawImage(f.img, 0, 0); const d = sg.getImageData(0, 0, f.w, f.h).data;
      const row = y => { let l = f.w, r = -1; for (let x = 0; x < f.w; x++) if (d[(y * f.w + x) * 4 + 3]) { if (x < l) l = x; r = x; } return [l, r]; };
      let top = 0; while (top < f.h && row(top)[1] < 0) top++;
      let neck = top + 18, nw = 1e9;
      for (let y = top + 18; y <= top + 30 && y < f.h; y++) { const [l, r] = row(y); if (r >= 0 && r - l < nw) { nw = r - l; neck = y; } }
      let l = f.w, r = -1; for (let y = top; y <= neck; y++) { const [a, b] = row(y); if (b >= 0) { l = Math.min(l, a); r = Math.max(r, b); } }
      // leuka: keskeltä alaspäin niin kauan kuin on ihoa, sitten vielä leuan ääriviiva
      const cx = Math.floor((l + r) / 2), skin = y => { const i = (y * f.w + cx) * 4; return d[i + 3] && d[i] > 180 && d[i + 1] > 120 && d[i] > d[i + 2] + 40; };
      let bottom = neck; while (bottom + 1 < f.h && skin(bottom + 1)) bottom++; if (bottom + 1 < f.h) bottom++;
      const w = r - l + 1, h = bottom - top + 1, c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(src, l, top, w, h, 0, 0, w, h);
      headCache[skinId] = { url: c.toDataURL('image/png'), w, h };
    }
    // koko: kokonainen määrä näytön pikseleitä per kuvapikseli (terävä), noin 2/3 alkuperäisestä, jotta pää mahtuu kuplaan
    const hc = headCache[skinId], dpr = window.devicePixelRatio || 1, k = Math.max(1, Math.round(dpr * ISO.CHAT.headScale));
    const img = Object.assign(document.createElement('img'), { className: 'head', src: hc.url, alt: '' });
    img.style.width = (hc.w * k / dpr) + 'px'; img.style.height = (hc.h * k / dpr) + 'px';
    return img;
  }
  const speaker = () => (app.chatSpeaker && app.chatSpeaker()) || R.actors[0];
  const bubbles = [];                       // { el, wx, wy, row, born }
  // hahmon pään yläpuolinen piste maailmapuskurin koordinaateissa
  function headWorld(a) {
    const t = R.room && R.room.get(a.x, a.y), z = t ? t.z : 0;
    const c = ISO.tileAnchor(a.fx !== undefined ? a.fx : a.x, a.fy !== undefined ? a.fy : a.y, z, R.originX, R.originY);
    return { x: Math.round(c.x), y: Math.round(c.y) - ISO.CHAT.headAbove };
  }
  // suun kohta: suun rivi (ISO.CHAT.mouthAbove pikseliä kiinnityspisteen yläpuolella), x = kasvojen oikea reuna tällä rivillä
  const faceRight = {};
  function mouthWorld(a) {
    const t = R.room && R.room.get(a.x, a.y), z = t ? t.z : 0, s = ISO.SKINS[a.skin];
    const c = ISO.tileAnchor(a.fx !== undefined ? a.fx : a.x, a.fy !== undefined ? a.fy : a.y, z, R.originX, R.originY);
    const key = a.skin + ':' + a.dir;
    if (!(key in faceRight)) {
      const f = ISO.skinFrame(a.skin, 'idle', a.dir); let dx = 7;
      if (f && f.img.complete && f.img.naturalWidth) {
        const cv = document.createElement('canvas'); cv.width = f.w; cv.height = 1; const y = f.ay - ISO.CHAT.mouthAbove;
        cv.getContext('2d').drawImage(f.img, 0, y, f.w, 1, 0, 0, f.w, 1); const d = cv.getContext('2d').getImageData(0, 0, f.w, 1).data;
        for (let x = f.w - 1; x >= 0; x--) if (d[x * 4 + 3]) { dx = x - f.ax + 1; break; }
        faceRight[key] = dx;
      } else return { x: Math.round(c.x) + dx, y: Math.round(c.y) - ISO.CHAT.mouthAbove };
    }
    return { x: Math.round(c.x) + faceRight[key], y: Math.round(c.y) - ISO.CHAT.mouthAbove };
  }
  // maailmapuskurin piste -> CSS-pikselit
  function toCss(wx, wy) {
    const c = R.canvas, k = c.clientWidth ? c.width / c.clientWidth : 1, r = c.getBoundingClientRect();
    return { x: r.left + (R.ox + wx * R.scale) / k, y: r.top + (R.oy + wy * R.scale) / k };
  }
  let lastPlace = performance.now(), stackBase = null;
  function place() {
    const tnow = performance.now(), dt = Math.min(0.1, (tnow - lastPlace) / 1000); lastPlace = tnow;
    const a = speaker();
    typing.hidden = !(a && input.value.trim());                          // näkyy niin kauan kuin kentässä on tekstiä (myös kävellessä)
    const typingOf = who => who === a ? (typing.hidden ? null : typing) : typingOthers.get(who) || null;
    const putTyping = (el, who) => { const h = headWorld(who), p = toCss(h.x, h.y + ISO.CHAT.typingAbove); el.style.left = Math.round(p.x) + 'px'; el.style.top = Math.round(p.y) + 'px'; };
    if (!typing.hidden) putTyping(typing, a);                             // hännän kärki keskelle pään yläpuolelle
    for (const [who, el] of typingOthers) { if (!R.actors.includes(who) || !who.typing) { el.remove(); typingOthers.delete(who); } }
    for (const who of R.actors) if (who !== a && who.typing) {           // muut pelaajat kirjoittavat
      let el = typingOthers.get(who); if (!el) { el = typingEl(); el.hidden = false; typingOthers.set(who, el); }
      putTyping(el, who);
    }
    
    // Habbo-tyyli: KAIKKI kuplat ovat yhdessä pinossa (ei puhujakohtaisia pinoja, jotka menisivät päällekkäin).
    // Pinon pohja on korkeimman pään (tai sen "…"-kuplan) yläpuolella; uusin kupla alimpana, vanhemmat omilla riveillään sen yllä.
    // Vaakasuunnassa kupla on puhujan kohdalla (seuraa kävellessä) ja häntä osoittaa puhujaan. Liike liukuu pehmeästi.
    const vw = document.documentElement.clientWidth, k = Math.min(0.3, dt * ISO.CHAT.riseSpeed);   // enintään 30 % matkasta per kuva: hitaallakin laitteella ei hyppyjä
    let base = Infinity;
    for (const who of R.actors) {
      const h = headWorld(who), p = toCss(h.x, h.y), te = typingOf(who);
      base = Math.min(base, p.y - (te ? te.offsetHeight + ISO.CHAT.typingGap : 0));
    }
    if (base !== Infinity) stackBase = stackBase === null ? base : stackBase + (base - stackBase) * k;
    const order = [...bubbles].sort((p, q) => p.row - q.row);            // uusin ensin
    let cursor = (stackBase === null ? 200 : stackBase) - ISO.CHAT.tailSpace, prevRow = -1, limit = Infinity;
    for (const b of order) {
      const h = R.actors.includes(b.actor) ? headWorld(b.actor) : { x: b.wx, y: b.wy };   // puhuja poistunut: jää paikalleen
      b.wx = h.x; b.wy = h.y;
      const p = toCss(h.x, h.y);
      cursor -= Math.max(0, b.row - prevRow - 1) * ISO.CHAT.rowHeight;   // ajastettu nousu: tyhjä rivi uusimman alle
      const hgt = b.el.offsetHeight, target = cursor; cursor -= hgt + ISO.CHAT.stackGap; prevRow = b.row;
      if (b.y === undefined) b.y = target + hgt + ISO.CHAT.stackGap;          // uusi kupla liukuu alhaalta paikalleen (vanhat eivät hyppää)
      else b.y += (target - b.y) * k;
      if (Math.abs(target - b.y) < 0.25) b.y = target;
      if (b.y > limit) b.y = limit;                                         // ei koskaan uudemman kuplan päälle: työntyy ylös samaa tahtia
      limit = b.y - hgt - ISO.CHAT.stackGap;
      const half = b.el.offsetWidth / 2, x = Math.min(Math.max(p.x, half + 4), vw - half - 4);   // pysyy näytöllä
      b.el.style.left = Math.round(x) + 'px'; b.el.style.top = Math.round(b.y) + 'px';
      b.el.style.setProperty('--tx', Math.round(Math.max(-half + 10, Math.min(half - 10, p.x - x))) + 'px');   // häntä osoittaa puhujaan
      if (b.el.classList.contains('tail') !== (b.row === 0)) b.el.classList.toggle('tail', b.row === 0);
      if (b.y - b.el.offsetHeight < -4 && !b.gone) { b.gone = true; b.el.classList.add('fade'); setTimeout(() => b.el.remove(), 400); bubbles.splice(bubbles.indexOf(b), 1); }   // yläreunan yli: pois
    }
  }
  function say(text, who, at) {
    text = String(text).replace(/\s+/g, ' ').trim().slice(0, ISO.CHAT.maxLength); const a = who || speaker();
    if (!text || !a) return null;
    for (const b of bubbles) b.row++;                                    // vanhat ylös
    const el = document.createElement('div'); el.className = 'bubble tail pop ' + (a.bubble || 'valkoinen'); el.addEventListener('animationend', () => el.classList.remove('pop'), { once: true });
    const msg = document.createElement('span'); msg.className = 'msg';
    msg.append(Object.assign(document.createElement('b'), { textContent: (a.name || (ISO.SKINS[a.skin] ? ISO.skinName(a.skin) : ISO.t('p_char'))) + ':' }), document.createTextNode(text));
    const icon = headIcon(a.skin); if (icon) el.append(icon); el.append(msg);
    layer.appendChild(el); const h = headWorld(a), b = { el, actor: a, wx: h.x, wy: h.y, row: 0, born: performance.now(), text };
    bubbles.push(b); prune(); place();
    // suu liikkuu: kesto viestin pituuden mukaan (Habbo-tyyli)
    const now = performance.now(); a.talkStart = now; a.talkUntil = now + Math.min(4000, Math.max(900, 300 + text.length * 70));
    // hymiöt: :D tai :-D = nauru, :) tai :-) = hymy (nauru voittaa, jos molemmat)
    const expr = /:-?D/.test(text) ? 'laugh' : /:-?\)/.test(text) ? 'smile' : null;
    if (expr) { a.expr = expr; a.exprStart = now; a.exprUntil = now + ISO.TALK.exprMs; }
    R.dirty = true; app.draw();                                           // suu/ilme näkyy heti
    if (ISO.chatlog) ISO.chatlog.add({ name: a.name || (ISO.SKINS[a.skin] ? ISO.skinName(a.skin) : ISO.t('p_char')), text, t: at || Date.now() });
    return b;
  }
  function prune() {
    for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].row >= ISO.CHAT.maxRows) {
      const el = bubbles[i].el; el.classList.add('fade'); setTimeout(() => el.remove(), 400); bubbles.splice(i, 1);
    }
  }
  // kuplat nousevat rivin ylöspäin säännöllisesti
  let lastRise = performance.now();
  function tick(now) {
    if (bubbles.length && now - lastRise >= ISO.CHAT.riseSeconds * 1000) { for (const b of bubbles) b.row++; prune(); lastRise = now; }
    if (!bubbles.length) lastRise = now;
    // puhuva hahmo piirretään uudelleen, jotta suu liikkuu; vielä kerran puheen loputtua
    let talking = false; for (const a of R.actors) {
      if (a.talkUntil) { if (now < a.talkUntil) talking = true; else { a.talkUntil = 0; talking = true; } }
      if (a.expr) { if (now < a.exprUntil) talking = true; else { a.expr = null; talking = true; } }
    }
    if (talking) { R.dirty = true; app.draw(); }
    place(); requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  bar.addEventListener('submit', e => { e.preventDefault(); const t = input.value; input.value = '';   // kenttä tyhjäksi ensin: "…" piiloon ennen uutta kuplaa
    if (ISO.online && ISO.online.active) { if (!t.trim() || ISO.online.chat(t) === false) input.value = t; place(); return; }   // katkoksen aikana teksti jää kenttään   // online: kupla tulee palvelimelta kaikille
    if (say(t)) lastRise = performance.now(); else input.value = t; place(); });
  input.addEventListener('input', () => { place(); if (ISO.online && ISO.online.active) ISO.online.typing(!!input.value.trim()); });
  function said() { lastRise = performance.now(); }
  // pidä palkki paneelin yläpuolella
  // palkki testipaneelin ja kaverilistan (--fbar, src/friendbar.js) yläpuolelle
  function layout() { bar.style.bottom = 'calc(10px + var(--fbar, 0px) + env(safe-area-inset-bottom))'; }
  window.addEventListener('resize', layout); setTimeout(layout, 0); layout();
  { const tp = document.getElementById('tp'); if (tp && window.ResizeObserver) new ResizeObserver(layout).observe(tp); }   // paneelin korkeus muuttuu (rivitys)
  ISO.chat = { say, said, bubbles, place, input, layout, headData: s => { headIcon(s); return headCache[s] || null; }, headCss: a => { const h = headWorld(a); return toCss(h.x, h.y); } };
})(window.ISO = window.ISO || {});
