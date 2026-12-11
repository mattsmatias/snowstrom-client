# Chat ja puhekuplat testisivulla: python3 tests/chat_test.py
import asyncio, subprocess, sys, time, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8899; passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print('FAIL', m)
async def run(p, label, vp, dpr, mobile):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = await b.new_context(viewport=vp, device_scale_factor=dpr, is_mobile=mobile, has_touch=mobile); pg = await ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(f'http://127.0.0.1:{PORT}/testi.html'); await pg.wait_for_function('window.ISO && ISO.auth'); await pg.evaluate('ISO.auth.el.hidden = true'); await pg.wait_for_function("ISO.chat && ISO.skinFrame('neulepaita','idle',3)")
    inp = pg.locator('#chatInput')
    bb = await pg.locator('#chatBar').bounding_box(); tp = await pg.locator('#tp').bounding_box()
    vh = await pg.evaluate('innerHeight')
    ok(tp['y'] + tp['height'] <= bb['y'] and bb['height'] >= 40 and vh - (bb['y'] + bb['height']) < 30 and tp['y'] < 30, f'{label}: kirjoituspalkki alareunassa, testipaneeli ylhäällä {bb} / {tp}')
    for _ in range(3):   # pitkä huoneen nimi rivittää paneelin: palkki pysyy silti yläpuolella
        await pg.click('#tp button[data-room]'); await pg.wait_for_timeout(120)
        bb = await pg.locator('#chatBar').bounding_box(); tp = await pg.locator('#tp').bounding_box()
        ok(tp['y'] + tp['height'] <= bb['y'], f'{label}: palkki ei peitä paneelia ({await pg.evaluate("ISO.app.renderer.room.id")})')
    await pg.evaluate("ISO.app.loadRoom('5x5');ISO.app.renderer.actors[0].x=2;ISO.app.renderer.actors[0].y=2;ISO.app.setActors(ISO.app.renderer.actors)")
    # kirjoitusindikaattori
    await inp.click(); await inp.type('Moi')
    await pg.wait_for_timeout(100)
    ty = await pg.evaluate("(()=>{const t=document.querySelector('.bubble.typing');return {hidden:t.hidden,text:t.textContent,r:t.getBoundingClientRect().toJSON()}})()")
    ok(not ty['hidden'] and ty['text'] == '…', f'{label}: kirjoittaessa "…"-kupla näkyy {ty}')
    tm = await pg.evaluate("""(()=>{const R=ISO.app.renderer,a=R.actors[0],c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY),k=R.canvas.width/R.canvas.clientWidth,
       t=document.querySelector('.bubble.typing').getBoundingClientRect(),hx=(R.ox+c.x*R.scale)/k,top=(R.oy+(c.y-66)*R.scale)/k,eye=(R.oy+(c.y-48)*R.scale)/k;
       return {h:t.height,w:t.width,bottom:t.bottom,left:t.left,right:t.right,cx:t.left+t.width/2,hx,top,eye,bi:getComputedStyle(document.querySelector('.bubble.typing')).backgroundImage}})()""")
    ok(tm['h'] <= 22 and tm['w'] <= 34, f'{label}: "…" on pieni ({tm["w"]:.0f}×{tm["h"]:.0f})')
    ok(abs(tm['bottom'] - tm['top']) <= 3 and abs(tm['cx'] - tm['hx']) <= 1.5 and 'kupla_kirjoittaa' in tm['bi'], f'{label}: "…" keskellä pään yllä, häntä kohti päätä, spritekupla {tm}')
    fnt = await pg.evaluate("""(async()=>{await document.fonts.ready;const e=document.querySelector('.bubble:not(.typing)')||document.querySelector('.bubble.typing'),cs=getComputedStyle(e);
      await document.fonts.load('700 12px Ubuntu');await document.fonts.load('12px Ubuntu');
      return {loaded:[...document.fonts].filter(f=>f.family.replace(/"/g,'')==='Ubuntu'&&f.status==='loaded').map(f=>f.weight),family:cs.fontFamily}})()""")
    ok('400' in fnt['loaded'] and '700' in fnt['loaded'] and fnt['family'].startswith('Ubuntu'), f'{label}: Ubuntu-fontti käytössä (normaali ja lihava) {fnt}')
    allf = await pg.evaluate("""[...document.querySelectorAll('#tp button,#tpInfo,#chatInput,#chatBar button,.bubble,body')].map(e=>getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g,'').trim())""")
    ok(set(allf) == {'Ubuntu'}, f'{label}: kaikki sivun tekstit Ubuntu-fontilla {sorted(set(allf))}')
    # zoom/kamera eivät reagoi kirjoitettaessa
    s0 = await pg.evaluate("ISO.app.renderer.scale"); cam0 = await pg.evaluate("[ISO.app.renderer.camX,ISO.app.renderer.camY]")
    await inp.type('+-0'); await pg.keyboard.press('ArrowLeft')
    ok(await pg.evaluate("ISO.app.renderer.scale") == s0 and await pg.evaluate("[ISO.app.renderer.camX,ISO.app.renderer.camY]") == cam0, f'{label}: kirjoittaminen ei zoomaa eikä liikuta kameraa')
    await inp.fill('Moi kaikki!'); await inp.press('Enter'); await pg.wait_for_timeout(400)
    bs = await pg.evaluate("[...document.querySelectorAll('.bubble:not(.typing)')].map(e=>({t:e.textContent,r:e.getBoundingClientRect().toJSON(),tail:e.classList.contains('tail')}))")
    ok(len(bs) == 1 and bs[0]['t'] == 'Neulepaita:Moi kaikki!' and bs[0]['tail'], f'{label}: viesti näkyy kuplassa nimen kanssa {bs}')
    # suu liikkuu puhuessa: talk- ja idle-kuva vuorottelevat näytöllä, lopuksi suu kiinni
    seen = set()
    for _ in range(12):
        seen.add(await pg.evaluate("""(()=>{const R=ISO.app.renderer,a=R.actors[0],f1=ISO.skinFrame('neulepaita','talk',a.dir),c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY);
          const cv=document.createElement('canvas');cv.width=f1.w;cv.height=f1.h;const g=cv.getContext('2d');g.drawImage(f1.img,0,0);const s=g.getImageData(0,0,f1.w,f1.h).data,
          b=R.buffer.getContext('2d').getImageData(c.x-f1.ax,c.y-f1.ay,f1.w,f1.h).data;let d=0;for(let i=0;i<s.length;i+=4)if(s[i+3]&&(s[i]!==b[i]||s[i+1]!==b[i+1]||s[i+2]!==b[i+2]))d++;return d===0?'talk':'idle'})()"""))
        await pg.wait_for_timeout(70)
    ok(seen == {'talk', 'idle'}, f'{label}: suu aukeaa ja sulkeutuu puhuessa ({seen})')
    await pg.wait_for_function("ISO.app.renderer.actors[0].talkUntil===0", timeout=6000)
    st = await pg.evaluate("ISO.app.renderer.constructor.actorState ? 'x' : ISO.app.renderer.actors[0].state")
    ok(await pg.evaluate("ISO.app.renderer.actors[0].talkUntil===0"), f'{label}: puhe loppuu itsestään')
    h = await pg.evaluate("document.querySelector('.bubble:not(.typing)').getBoundingClientRect().height")
    hh = await pg.evaluate("document.querySelector('.bubble:not(.typing) img.head').getBoundingClientRect().height")
    ok(h <= max(28, hh + 12), f'{label}: kupla on pieni ({h:.0f} px korkea, pää {hh:.0f} px)')
    sp = await pg.evaluate("""(()=>{const e=document.querySelector('.bubble:not(.typing)'),cs=getComputedStyle(e),af=getComputedStyle(e,'::after');
       return {bi:cs.borderImageSource,tail:af.backgroundImage,cls:e.className}})()""")
    ok('kupla_valkoinen_runko' in sp['bi'] and 'kupla_valkoinen_hanta' in sp['tail'] and 'valkoinen' in sp['cls'], f'{label}: puhekupla on spritesheetin valkoinen kupla (runko venyy, häntä alhaalla) {sp}')
    ok(await pg.evaluate("[...document.querySelectorAll('#chatLayer img')].length>=0 && performance.getEntriesByType('resource').some(r=>r.name.includes('kupla_valkoinen_hanta'))"), f'{label}: kuplan häntäkuva latautuu')
    hd = await pg.evaluate("""new Promise(res=>{const im=document.querySelector('.bubble:not(.typing) img.head');if(!im)return res(null);const go=()=>{
      const r=im.getBoundingClientRect(),c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const g=c.getContext('2d');g.drawImage(im,0,0);const d=g.getImageData(0,0,im.naturalWidth,im.naturalHeight).data;
      const f=ISO.skinFrame('neulepaita','idle',3),s=document.createElement('canvas');s.width=f.w;s.height=f.h;const sg=s.getContext('2d');sg.drawImage(f.img,0,0);const src=sg.getImageData(0,0,f.w,f.h).data;
      const pal=new Set();for(let i=0;i<src.length;i+=4)if(src[i+3])pal.add(src[i]<<16|src[i+1]<<8|src[i+2]);
      let opaque=0,bad=0,semi=0;for(let i=0;i<d.length;i+=4){if(d[i+3]===255){opaque++;if(!pal.has(d[i]<<16|d[i+1]<<8|d[i+2]))bad++;}else if(d[i+3])semi++;}
      res({w:im.naturalWidth,h:im.naturalHeight,cw:r.width,ch:r.height,rend:getComputedStyle(im).imageRendering,opaque,bad,semi});};im.complete?go():im.onload=go;})""")
    dpr = await pg.evaluate("devicePixelRatio"); kk = hd['cw'] * dpr / hd['w'] if hd else 0
    ok(hd and (hd['w'], hd['h']) == (30, 27) and abs(kk - round(kk)) < 1e-6 and abs(hd['ch'] * dpr / hd['h'] - kk) < 1e-6 and hd['rend'] == 'pixelated',
       f'{label}: kuplassa puhujan koko pää leuan ääriviivaan asti (30×27), kokonainen määrä näytön pikseleitä per kuvapikseli ({kk:g}) {hd}')
    bub = await pg.evaluate("(()=>{const e=document.querySelector('.bubble:not(.typing)'),b=e.getBoundingClientRect(),h=e.querySelector('img.head').getBoundingClientRect();return [h.top>=b.top+0.5,h.bottom<=b.bottom-0.5,h.height]})()")
    ok(bub[0] and bub[1], f'{label}: pää mahtuu kuplan sisään {bub}')
    pos = await pg.evaluate("""(()=>{const e=document.querySelector('.bubble:not(.typing)'),b=e.getBoundingClientRect(),h=e.querySelector('img.head').getBoundingClientRect();
       return {dl:h.left-b.left,dt:h.top-b.top,db:b.bottom-h.bottom}})()""")
    ok(pos['dl'] >= 0 and abs(pos['dt'] - pos['db']) <= 1.5, f'{label}: pää kuplan vasemmassa reunassa pystysuunnassa keskellä {pos}')
    ok(hd and hd['opaque'] > 200 and hd['bad'] == 0 and hd['semi'] == 0, f'{label}: pään kuva on hahmon omia pikseleitä sellaisenaan {hd}')
    ok(await inp.input_value() == '' and await pg.evaluate("(()=>{const t=document.querySelector('.bubble.typing');return t.hidden&&getComputedStyle(t).display==='none'&&t.getBoundingClientRect().width===0})()"), f'{label}: kenttä tyhjenee ja "…" katoaa oikeasti näkyvistä')
    head = await pg.evaluate("""(()=>{const R=ISO.app.renderer,a=R.actors[0],c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY),k=R.canvas.width/R.canvas.clientWidth;
       return {x:(R.ox+c.x*R.scale)/k, top:(R.oy+(c.y-64)*R.scale)/k}})()""")
    r = bs[0]['r']; cx = r['x'] + r['width'] / 2
    ok(abs(cx - head['x']) < 2 and r['y'] + r['height'] <= head['top'] + 4 * 1 + 6, f'{label}: kupla hahmon pään yläpuolella (kupla x {cx:.0f}, ala {r["y"]+r["height"]:.0f}; pää x {head["x"]:.0f}, yläreuna {head["top"]:.0f})')
    # toinen viesti työntää ensimmäisen ylös
    await inp.fill('Toinen viesti'); await inp.press('Enter'); await pg.wait_for_timeout(450)
    bs2 = await pg.evaluate("[...document.querySelectorAll('.bubble:not(.typing)')].map(e=>({t:e.textContent,y:e.getBoundingClientRect().y,tail:e.classList.contains('tail')}))")
    ok(len(bs2) == 2 and bs2[0]['y'] < bs2[1]['y'] - 20 and not bs2[0]['tail'] and bs2[1]['tail'], f'{label}: uusi kupla alas, vanha nousee rivin ylös {bs2}')
    # pitkä viesti rivittyy: kuplat eivät mene päällekkäin
    await inp.fill('Tämä on pitkä viesti, joka rivittyy kahdelle tai useammalle riville kuplassa'); await inp.press('Enter')
    await inp.fill('Lyhyt'); await inp.press('Enter'); await pg.wait_for_timeout(450)
    rs = await pg.evaluate("[...document.querySelectorAll('.bubble:not(.typing)')].map(e=>{const r=e.getBoundingClientRect();return [r.top,r.bottom]})")
    ov = [i for i in range(len(rs) - 1) if rs[i][1] > rs[i + 1][0] + 0.5]
    ok(not ov, f'{label}: kuplat eivät ole päällekkäin (myös monirivinen) {rs}')
    # hymiöt: :) hymy, :D nauru (näytöllä piirretty kuva)
    which = """(()=>{const R=ISO.app.renderer,a=R.actors[0],c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY);for(const st of ['laugh','smile','talk','idle']){
      const f=ISO.skinFrame('neulepaita',st,a.dir);const cv=document.createElement('canvas');cv.width=f.w;cv.height=f.h;const g=cv.getContext('2d');g.drawImage(f.img,0,0);
      const s=g.getImageData(0,0,f.w,f.h).data,b=R.buffer.getContext('2d').getImageData(c.x-f.ax,c.y-f.ay,f.w,f.h).data;let d=0;for(let i=0;i<s.length;i+=4)if(s[i+3]&&(s[i]!==b[i]||s[i+1]!==b[i+1]||s[i+2]!==b[i+2]))d++;if(d===0)return st}return '?'})()"""
    await pg.wait_for_function("ISO.app.renderer.actors[0].talkUntil===0", timeout=6000)
    await inp.fill('Moi :)'); await inp.press('Enter'); seen = set()
    for _ in range(10): seen.add(await pg.evaluate(which)); await pg.wait_for_timeout(80)
    ok(seen == {'smile'}, f'{label}: :) -> hymy koko ajan ({seen})')
    await pg.evaluate("ISO.app.renderer.actors[0].exprUntil=0"); await pg.wait_for_timeout(100)
    await inp.fill('Hah :D'); await inp.press('Enter'); seen = set()
    for _ in range(14): seen.add(await pg.evaluate(which)); await pg.wait_for_timeout(60)
    ok(seen == {'laugh', 'smile'}, f'{label}: :D -> nauru (suu auki / hymy vuorotellen) ({seen})')
    await pg.wait_for_function("ISO.app.renderer.actors[0].expr===null && ISO.app.renderer.actors[0].talkUntil===0", timeout=8000); await pg.wait_for_timeout(100)
    ok(await pg.evaluate(which) == 'idle', f'{label}: ilme loppuu itsestään (~3 s), takaisin normaaliksi')
    ok(await pg.evaluate("[...document.querySelectorAll('.bubble:not(.typing)')].pop().textContent") == 'Neulepaita:Hah :D', f'{label}: hymiö näkyy kuplassa')
    await inp.fill('ei hymiötä'); await inp.press('Enter')
    ok(await pg.evaluate("ISO.app.renderer.actors[0].expr") is None, f'{label}: tavallinen viesti ei tee ilmettä')
    # HTML ei tulkitu
    await inp.fill('<b>lihava</b> & <img src=x>'); await inp.press('Enter'); await pg.wait_for_timeout(300)
    last = await pg.evaluate("(()=>{const e=[...document.querySelectorAll('.bubble:not(.typing)')].pop();return [e.textContent,e.querySelectorAll('.msg img').length,e.querySelectorAll('.msg b').length]})()")
    ok(last == ['Neulepaita:<b>lihava</b> & <img src=x>', 0, 1], f'{label}: teksti näytetään sellaisenaan, ei HTML:nä {last}')
    # tyhjä viesti ei tee kuplaa, pituusraja
    n0 = await pg.evaluate('ISO.chat.bubbles.length'); await inp.fill('   '); await inp.press('Enter'); n = await pg.evaluate('ISO.chat.bubbles.length')
    ok(n == n0 and n >= 1, f'{label}: tyhjä viesti ei tee kuplaa ({n0} -> {n})')
    ok(await inp.get_attribute('maxlength') == '100', f'{label}: viestin enimmäispituus 100')
    # kuplat seuraavat zoomia
    y0 = await pg.evaluate("document.querySelector('.bubble:not(.typing)').getBoundingClientRect().y")
    sc0 = await pg.evaluate("ISO.app.renderer.scale"); await pg.click('#tp button[data-z="-1"]'); await pg.wait_for_timeout(450)
    sc1 = await pg.evaluate("ISO.app.renderer.scale")
    y1 = await pg.evaluate("document.querySelector('.bubble:not(.typing)').getBoundingClientRect().y")
    hd = await pg.evaluate("""(()=>{const R=ISO.app.renderer,a=R.actors[0],c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY),k=R.canvas.width/R.canvas.clientWidth;return (R.oy+(c.y-66)*R.scale)/k})()""")
    rows = await pg.evaluate("ISO.chat.bubbles[0].row")
    last = await pg.evaluate("(()=>{const b=ISO.chat.bubbles[ISO.chat.bubbles.length-1];return [b.row,b.el.getBoundingClientRect().bottom]})()")
    ok(sc1 != sc0 and last[0] == 0 and abs(last[1] - hd) < 3,
       f'{label}: kuplat seuraavat huonetta zoomatessa (zoom {sc0} -> {sc1}, uusin kupla alareuna {last[1]:.0f}, pään yläpuoli {hd:.0f})')
    await pg.click('#tp button[data-z="1"]')
    # Habbo-nousu oletusasetuksilla: rivi ylös 3 s välein, pehmeästi, ja kupla häviää ~15 s kuluessa
    cfg = await pg.evaluate("[ISO.CHAT.riseSeconds, ISO.CHAT.maxRows]")
    ok(cfg[0] * cfg[1] <= 16, f'{label}: kupla häviää noin {cfg[0]*cfg[1]} s kuluttua (Habbo-tyyli)')
    await inp.fill('Nousen'); await inp.press('Enter'); await pg.wait_for_timeout(100)
    tops = []
    t0 = await pg.evaluate("ISO.chat.bubbles.find(b=>b.text==='Nousen').el.getBoundingClientRect().top")
    for _ in range(16):
        await pg.wait_for_timeout(250); tops.append(await pg.evaluate("(()=>{const b=ISO.chat.bubbles.find(b=>b.text==='Nousen');return b?b.el.getBoundingClientRect().top:null})()"))
    seen = [t for t in tops if t is not None]
    steps = [round(t0 - t) for t in seen]
    ok(seen and seen[-1] < t0 - 15 and len(set(steps)) >= 3, f'{label}: kupla nousee ajan myötä pehmeästi ({steps})')
    # nousu ajan myötä ja häviäminen
    await pg.evaluate("ISO.CHAT.riseSeconds=0.2")
    await pg.wait_for_timeout(2600)
    n = await pg.evaluate("document.querySelectorAll('.bubble:not(.typing)').length")
    ok(n == 0, f'{label}: kuplat nousevat ja häviävät ajan myötä ({n} jäljellä)')
    await pg.evaluate("ISO.CHAT.riseSeconds=6")
    # puhuminen kävellessä: kupla jää kohtaan, jossa puhuttiin; "…" seuraa hahmoa
    await pg.evaluate("ISO.app.walk(ISO.app.renderer.actors[0],{x:4,y:2})"); await pg.wait_for_timeout(200)
    await inp.fill('Kävelen'); await inp.press('Enter')
    x0 = await pg.evaluate("document.querySelector('.bubble:not(.typing)').getBoundingClientRect().x")
    await pg.wait_for_function("ISO.app.renderer.actors.every(a=>!a.step&&!(a.path&&a.path.length))", timeout=8000)
    x1 = await pg.evaluate("document.querySelector('.bubble:not(.typing)').getBoundingClientRect().x")
    ok(abs(x1 - x0) > 5, f'{label}: kupla liikkuu hahmon mukana ({x0:.0f} -> {x1:.0f})')
    # Habbo: puhu, kävele alemmas, puhu uudestaan -> yksi pino, uusin alimpana uuden pään yllä, vanha sen yläpuolella, x jää puhekohtaan
    await pg.evaluate("ISO.CHAT.riseSeconds=60"); await pg.evaluate("ISO.app.walk(ISO.app.renderer.actors[0],{x:0,y:0})")
    await pg.wait_for_function("ISO.app.renderer.actors.every(a=>!a.step&&!(a.path&&a.path.length))", timeout=8000)
    await inp.fill('Ylhäällä'); await inp.press('Enter'); await pg.wait_for_timeout(100)
    xa = await pg.evaluate("ISO.chat.bubbles[ISO.chat.bubbles.length-1].el.getBoundingClientRect().x")
    await pg.evaluate("ISO.app.walk(ISO.app.renderer.actors[0],{x:4,y:4})")
    # "…" seuraa hahmoa kävellessä, myös kun kenttä ei ole valittuna
    await inp.fill('kirjoitan'); await pg.evaluate("document.activeElement.blur()")
    tys = []
    for _ in range(5): tys.append(await pg.evaluate("(()=>{const t=document.querySelector('.bubble.typing');return t.hidden?null:[t.getBoundingClientRect().x,t.getBoundingClientRect().y]})()")); await pg.wait_for_timeout(250)
    ok(all(tys) and len({tuple(map(round, t)) for t in tys}) >= 3, f'{label}: "…" näkyy ja seuraa hahmoa kävellessä {tys}')
    await pg.wait_for_function("ISO.app.renderer.actors.every(a=>!a.step&&!(a.path&&a.path.length))", timeout=8000)
    xa2 = await pg.evaluate("[...ISO.chat.bubbles].find(b=>b.text==='Ylhäällä').el.getBoundingClientRect().x")
    hx = await pg.evaluate("(()=>{const R=ISO.app.renderer,a=R.actors[0],c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY),k=R.canvas.width/R.canvas.clientWidth;return (R.ox+c.x*R.scale)/k})()")
    cxa = await pg.evaluate("(()=>{const r=[...ISO.chat.bubbles].find(b=>b.text==='Ylhäällä').el.getBoundingClientRect();return r.x+r.width/2})()")
    ok(abs(cxa - hx) < 2, f'{label}: kupla seurasi hahmoa uuteen paikkaan (kuplan keskikohta {cxa:.0f}, pää {hx:.0f})')
    await inp.fill('Alhaalla'); await inp.press('Enter'); await pg.wait_for_timeout(450)
    st = await pg.evaluate("""(()=>{const R=ISO.app.renderer,a=R.actors[0],c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY),k=R.canvas.width/R.canvas.clientWidth,hy=(R.oy+(c.y-66)*R.scale)/k;
      const bs=ISO.chat.bubbles.slice().sort((p,q)=>p.row-q.row).map(b=>{const r=b.el.getBoundingClientRect();return [b.text,r.top,r.bottom]});return {hy,bs}})()""")
    bs = st['bs']
    ok(bs[0][0] == 'Alhaalla' and abs(bs[0][2] - st['hy']) < 3, f'{label}: uusin kupla uuden pään yläpuolella {bs[0]} / {st["hy"]:.0f}')
    ok(all(bs[i][1] >= bs[i + 1][2] - 0.5 for i in range(len(bs) - 1)), f'{label}: kaikki kuplat yhdessä pinossa, ei päällekkäin, vanhemmat ylempänä')
    # kupla pysyy näytöllä reunallakin
    vw = await pg.evaluate("document.documentElement.clientWidth")
    ok(all(await pg.evaluate("ISO.chat.bubbles.map(b=>{const r=b.el.getBoundingClientRect();return r.left>=0&&r.right<=document.documentElement.clientWidth})")), f'{label}: kuplat pysyvät näytöllä')
    await inp.fill(''); await pg.evaluate("ISO.CHAT.riseSeconds=6")
    await pg.screenshot(path=str(ROOT / 'shots' / f'chat_{label}.png'))
    ok(not errs, f'{label}: ei virheitä {errs}')
    await b.close()
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            await run(p, 'puhelin', {'width': 390, 'height': 844}, 3, True)
            await run(p, 'tietokone', {'width': 1280, 'height': 800}, 1, False)
    finally: srv.terminate()
    print(f'chat: {passed} ok, {failed} virhettä'); sys.exit(1 if failed else 0)
asyncio.run(main())
