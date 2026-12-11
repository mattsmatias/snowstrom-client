# Hahmon profiili: python3 tests/profile_test.py
import asyncio, subprocess, sys, time, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8893; passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print('FAIL', m)
IDLE = "ISO.app.renderer.actors.every(a=>!a.step&&!(a.path&&a.path.length))"
async def tap_css(pg, x, y):
    await pg.mouse.click(x, y)
async def run(p, label, vp, dpr, mobile):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = await b.new_context(viewport=vp, device_scale_factor=dpr, is_mobile=mobile, has_touch=mobile); pg = await ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(f'http://127.0.0.1:{PORT}/testi.html'); await pg.wait_for_function('window.ISO && ISO.auth'); await pg.evaluate('ISO.auth.el.hidden = true'); await pg.wait_for_function("ISO.profile && ISO.skinFrame('neulepaita','idle',2)")
    await pg.evaluate("localStorage.clear()")
    # hahmon pikselin kohta (vartalo) CSS-pikseleinä
    body = """(()=>{const R=ISO.app.renderer,a=R.actors[0],c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY),k=R.canvas.width/R.canvas.clientWidth,r=R.canvas.getBoundingClientRect();
       return [r.left+(R.ox+c.x*R.scale)/k, r.top+(R.oy+(c.y-30)*R.scale)/k]})()"""
    x, y = await pg.evaluate(body)
    ok(await pg.evaluate("ISO.profile.el.hidden"), f'{label}: profiili kiinni aluksi')
    await pg.mouse.click(x, y); await pg.wait_for_timeout(150)
    st = await pg.evaluate("""(()=>{const e=ISO.profile.el,r=e.getBoundingClientRect();return {hidden:e.hidden,disp:getComputedStyle(e).display,name:e.querySelector('.name').textContent,skin:!!e.querySelector('.skin')||!!e.querySelector('.l-skin'),
       right:r.right,vw:document.documentElement.clientWidth,left:r.left,font:getComputedStyle(e).fontFamily.split(',')[0]}})()""")
    ok(not st['hidden'] and st['disp'] != 'none' and st['name'] == 'Neulepaita' and st['skin'] is False, f'{label}: hahmon kosketus avaa profiilin, ei Asu-kohtaa {st}')
    ok(st['vw'] - st['right'] <= 12 and st['left'] > st['vw'] / 3, f'{label}: profiili näytön oikeassa reunassa {st}')
    # merkin tietolaatikko: hiiri päällä -> nimi ja kuvaus; pois -> piiloon
    if not mobile:
        bb = await pg.locator('#profile .badges img').bounding_box(); await pg.mouse.move(bb['x'] + 20, bb['y'] + 20); await pg.wait_for_timeout(100)
        tip = await pg.evaluate("(()=>{const t=document.getElementById('badgeTip'),r=t.getBoundingClientRect(),b=document.querySelector('#profile .badges img').getBoundingClientRect();return {hidden:t.hidden,name:t.querySelector('b')&&t.querySelector('b').textContent,text:t.textContent,above:r.bottom<=b.top}})()")
        ok(not tip['hidden'] and tip['name'] == 'Beta' and 'Beta-testaaja' in tip['text'] and tip['above'], f'{label}: merkin päällä nimi ja kuvaus {tip}')
        await pg.mouse.move(5, 5); await pg.wait_for_timeout(100); ok(await pg.evaluate("document.getElementById('badgeTip').hidden"), f'{label}: tietolaatikko katoaa')
    else:
        await pg.tap('#profile .badges img'); await pg.wait_for_timeout(100)
        ok(await pg.evaluate("!document.getElementById('badgeTip').hidden && document.getElementById('badgeTip').textContent.includes('Beta-testaaja')"), f'{label}: merkin napautus näyttää nimen ja kuvauksen')
    hr = await pg.evaluate("(()=>{const p=document.querySelector('#profile .pic').getBoundingClientRect(),c=document.querySelector('#profile .pic canvas').getBoundingClientRect();return c.top-p.top})()")
    ok(hr >= 20, f'{label}: profiilikuvassa hahmon pää mahtuu (tilaa {hr:.0f} px)')
    ok('Ubuntu' in st['font'], f'{label}: profiilissa Ubuntu-fontti')
    ok(await pg.evaluate("ISO.app.renderer.actors[0].state") == 'idle' and await pg.evaluate("!ISO.app.renderer.actors[0].step"), f'{label}: hahmon kosketus ei liikuta hahmoa')
    # kuva: hahmon omat pikselit, kokonainen määrä näytön pikseleitä per kuvapikseli
    pic = await pg.evaluate("""(()=>{const c=ISO.profile.el.querySelector('.pic canvas'),r=c.getBoundingClientRect(),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
       const f=ISO.skinFrame('neulepaita','idle',2),s=document.createElement('canvas');s.width=f.w;s.height=f.h;const g=s.getContext('2d');g.drawImage(f.img,0,0);const sd=g.getImageData(0,0,f.w,f.h).data;
       const pal=new Set();let n=0;for(let i=0;i<sd.length;i+=4)if(sd[i+3]){pal.add(sd[i]<<16|sd[i+1]<<8|sd[i+2]);n++}
       let m=0,bad=0;for(let i=0;i<d.length;i+=4)if(d[i+3]){m++;if(d[i+3]!==255||!pal.has(d[i]<<16|d[i+1]<<8|d[i+2]))bad++}
       return {w:c.width,h:c.height,cw:r.width,k:r.width*devicePixelRatio/c.width,src:n,dst:m,bad,rend:getComputedStyle(c).imageRendering}})()""")
    ok(pic['dst'] == pic['src'] and pic['bad'] == 0 and abs(pic['k'] - round(pic['k'])) < 0.01 and pic['rend'] == 'pixelated', f'{label}: profiilikuva on hahmo sellaisenaan, terävä {pic}')
    # motto: muokattava, tallentuu, ei HTML
    await pg.fill('#profile .motto', '<b>Talvi</b> & lumi ❄')
    ok(await pg.evaluate("ISO.app.renderer.actors[0].motto") == '<b>Talvi</b> & lumi ❄' and await pg.evaluate("localStorage.getItem('pikselihuone.motto')") == '<b>Talvi</b> & lumi ❄', f'{label}: motto tallentuu')
    ok(await pg.get_attribute('#profile .motto', 'maxlength') == '38', f'{label}: moton enimmäispituus 38')
    # kirjoittaminen mottoon ei liikuta kameraa eikä tee kuplaa
    s0 = await pg.evaluate("ISO.app.renderer.scale"); await pg.type('#profile .motto', '+-0')
    ok(await pg.evaluate("ISO.app.renderer.scale") == s0 and await pg.evaluate("ISO.chat.bubbles.length") == 0, f'{label}: motto-kenttään kirjoitus ei zoomaa eikä lähetä viestiä')
    # sulkeminen ruksista
    await pg.click('#profile .close'); ok(await pg.evaluate("ISO.profile.el.hidden && getComputedStyle(ISO.profile.el).display==='none'"), f'{label}: ruksi sulkee')
    # uudestaan auki -> lattian kosketus sulkee ja kävelee
    await pg.mouse.click(x, y); await pg.wait_for_timeout(100)
    ok(await pg.evaluate("!ISO.profile.el.hidden"), f'{label}: avautuu uudestaan')
    ok(await pg.input_value('#profile .motto') == '<b>Talvi</b> & lumi ❄+-0', f'{label}: motto säilyy')
    fx, fy = await pg.evaluate("""(()=>{const R=ISO.app.renderer,c=R.tileCenter(0,3),k=R.canvas.width/R.canvas.clientWidth,r=R.canvas.getBoundingClientRect();return [r.left+c.x/k,r.top+c.y/k]})()""")
    await pg.mouse.click(fx, fy); await pg.wait_for_timeout(200)
    ok(await pg.evaluate("ISO.profile.el.hidden"), f'{label}: lattian kosketus sulkee profiilin')
    await pg.wait_for_function(IDLE, timeout=8000)
    ok(await pg.evaluate("[ISO.app.renderer.actors[0].x,ISO.app.renderer.actors[0].y]") == [0, 3], f'{label}: ja hahmo kävelee kuten ennen')
    # osuma on pikselitarkka: läpinäkyvä kohta hahmon kuvan vieressä ei avaa profiilia
    ex, ey = await pg.evaluate("""(()=>{const R=ISO.app.renderer,a=R.actors[0],c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY),k=R.canvas.width/R.canvas.clientWidth,r=R.canvas.getBoundingClientRect();
       return [r.left+(R.ox+(c.x+30)*R.scale)/k, r.top+(R.oy+(c.y-60)*R.scale)/k]})()""")
    ok(await pg.evaluate(f"(()=>{{const r=ISO.app.renderer.canvas.getBoundingClientRect(),k=ISO.app.renderer.canvas.width/ISO.app.renderer.canvas.clientWidth;return ISO.app.renderer.pickActor(({ex}-r.left)*k,({ey}-r.top)*k)===null}})()"), f'{label}: läpinäkyvä kohta ei osu hahmoon')
    hx, hy = await pg.evaluate(body)
    ok(await pg.evaluate(f"(()=>{{const r=ISO.app.renderer.canvas.getBoundingClientRect(),k=ISO.app.renderer.canvas.width/ISO.app.renderer.canvas.clientWidth;return ISO.app.renderer.pickActor(({hx}-r.left)*k,({hy}-r.top)*k)===ISO.app.renderer.actors[0]}})()"), f'{label}: hahmon pikseli osuu hahmoon')
    # kävelevän hahmon voi myös koskettaa
    await pg.evaluate("ISO.app.walk(ISO.app.renderer.actors[0],{x:0,y:0})"); await pg.wait_for_timeout(400)
    mx, my = await pg.evaluate("""(()=>{const R=ISO.app.renderer,a=R.actors[0],c=ISO.tileAnchor(a.fx,a.fy,0,R.originX,R.originY),k=R.canvas.width/R.canvas.clientWidth,r=R.canvas.getBoundingClientRect();
       return [r.left+(R.ox+Math.round(c.x)*R.scale)/k, r.top+(R.oy+(Math.round(c.y)-30)*R.scale)/k]})()""")
    await pg.mouse.click(mx, my); await pg.wait_for_timeout(100)
    ok(await pg.evaluate("!ISO.profile.el.hidden"), f'{label}: kävelevän hahmon kosketus avaa profiilin')
    await pg.keyboard.press('Escape'); ok(await pg.evaluate("ISO.profile.el.hidden"), f'{label}: Esc sulkee')
    if label == 'puhelin':
        await pg.mouse.click(*(await pg.evaluate(body))) if False else None
    await pg.wait_for_function(IDLE, timeout=8000); x, y = await pg.evaluate(body); await pg.mouse.click(x, y); await pg.wait_for_timeout(150)
    await pg.screenshot(path=str(ROOT / 'shots' / f'profiili_{label}.png'))
    ok(not errs, f'{label}: ei virheitä {errs}')
    await b.close()
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            await run(p, 'puhelin', {'width': 390, 'height': 844}, 3, True)
            await run(p, 'tietokone', {'width': 1280, 'height': 800}, 1, False)
    finally: srv.terminate()
    print(f'profiili: {passed} ok, {failed} virhettä'); sys.exit(1 if failed else 0)
asyncio.run(main())
