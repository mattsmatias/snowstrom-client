# Yhteyden rasitustesti: kaksi pelaajaa, kaikki tavat joilla yhteys voi katketa tai sivu latautua uudelleen.
# Jokaisen jälkeen: molemmat näkevät toisensa täsmälleen kerran, oikeassa paikassa, ja viestit kulkevat – ilman käsin päivitystä.
# Emulaattori testikoukuilla:  (cd ../emu && TEST_HOOKS=1 PORT=8090 npx tsx src/server.ts)   sitten: python3 tests/reconnect_test.py
import asyncio, subprocess, sys, time, pathlib, random, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8894; EMU = 'ws://127.0.0.1:8090/ws'; passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print('FAIL', m)
URL = f'http://127.0.0.1:{PORT}/testi.html?server={EMU}'
hook = lambda path: urllib.request.urlopen('http://127.0.0.1:8090' + path, timeout=5).read()

async def register(ctx, name, email):
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_function("window.ISO && ISO.auth && ISO.auth.screen==='login'")
    await pg.click('#auth .switch button'); await pg.fill('#auth [name=name]', name); await pg.fill('#auth [name=email]', email)
    await pg.fill('#auth [name=pass]', 'salasana1'); await pg.fill('#auth [name=pass2]', 'salasana1'); await pg.click('#auth button.main')
    await pg.wait_for_function("ISO.online && ISO.online.active", timeout=10000)
    return pg, errs

def sees(name): return f"ISO.online.active && ISO.online.linkUp && ISO.app.renderer.actors.filter(a=>a.name==={name!r}).length===1 && ISO.app.renderer.actors.length===2"
async def both(A, B, an, bn, label, ms=20000):
    t0 = time.time()
    try:
        await A.wait_for_function(sees(bn), timeout=ms); await B.wait_for_function(sees(an), timeout=ms)
        okk = True
    except Exception: okk = False
    st = await A.evaluate("ISO.app.renderer.actors.map(a=>a.name)"), await B.evaluate("ISO.app.renderer.actors.map(a=>a.name)")
    ok(okk, f'{label}: molemmat näkevät toisensa kerran ({time.time()-t0:.1f} s) A={st[0]} B={st[1]}')
    ok(await A.evaluate("ISO.auth.el.hidden") and await B.evaluate("ISO.auth.el.hidden"), f'{label}: kumpikaan ei pudonnut kirjautumissivulle')
async def chat(A, B, text, label):
    await A.wait_for_timeout(1300); await A.fill('#chatInput', text); await A.press('#chatInput', 'Enter')
    try: await B.wait_for_function(f"[...document.querySelectorAll('.bubble .msg')].some(m=>m.textContent.includes({text!r}))", timeout=5000); okk = True
    except Exception: okk = False
    ok(okk, f'{label}: viesti kulkee')
async def same_pos(A, B, an, label):
    p1 = await A.evaluate("[ISO.online.me.x,ISO.online.me.y]")
    try: await B.wait_for_function(f"(()=>{{const a=ISO.app.renderer.actors.find(a=>a.name==={an!r});return a&&a.x==={p1[0]}&&a.y==={p1[1]}}})()", timeout=6000); okk = True
    except Exception: okk = False
    ok(okk, f'{label}: paikka sama molemmilla {p1}')

async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            ca = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            cb = await b.new_context(viewport={'width': 1280, 'height': 800})
            t = str(random.randint(1000, 9999)); an, bn = f'Aaro {t}', f'Bella {t}'
            A, ae = await register(ca, an, f'aaro{t}@esimerkki.fi'); B, be = await register(cb, bn, f'bella{t}@esimerkki.fi')
            await both(A, B, an, bn, 'alku')
            # 1) sivun päivitys kolmesti peräkkäin (F5)
            for i in range(3):
                await A.reload(); await A.wait_for_function("ISO.online && ISO.online.active", timeout=10000)
            await both(A, B, an, bn, 'A päivittää 3 kertaa'); await chat(A, B, 'päivitys ok', 'A päivittää')
            # 2) molemmat päivittävät yhtä aikaa
            await asyncio.gather(A.reload(), B.reload())
            await A.wait_for_function("ISO.online && ISO.online.active", timeout=10000); await B.wait_for_function("ISO.online && ISO.online.active", timeout=10000)
            await both(A, B, an, bn, 'molemmat päivittävät yhtä aikaa'); await chat(B, A, 'yhtä aikaa ok', 'yhtäaikainen päivitys')
            # 3) päivitys kesken kävelyn
            await B.evaluate("ISO.online.walk({x:4,y:4})"); await B.wait_for_timeout(300); await B.reload(); await B.wait_for_function("ISO.online && ISO.online.active", timeout=10000)
            await both(A, B, an, bn, 'päivitys kesken kävelyn'); await same_pos(B, A, bn, 'päivitys kesken kävelyn')
            # 4) yhteys katkeaa äkisti kolmesti nopeasti peräkkäin
            for i in range(3):
                await A.evaluate("ISO.net.socket && ISO.net.socket.close()"); await A.wait_for_timeout(250)
            await both(A, B, an, bn, 'kolme nopeaa katkosta'); await chat(A, B, 'katkokset ok', 'nopeat katkokset')
            # 5) katkoksen aikana huone ja kaverilista eivät katoa, viesti jää kenttään
            await A.evaluate("ISO.NET.deadMs=60000; window.__s=ISO.net.socket; window.__s.onmessage=null; window.__s.onclose=null; window.__s.close()")
            st = await A.evaluate("(()=>{ISO.net.dead();return [ISO.online.active, ISO.app.renderer.actors.length]})()")
            ok(st[0] and st[1] == 2, f'katkoksen aikana huone ja toinen pelaaja pysyvät näkyvissä {st}')
            await A.fill('#chatInput', 'odottava viesti'); await A.press('#chatInput', 'Enter')
            v = await A.input_value('#chatInput'); ok(v == 'odottava viesti' or await A.evaluate("ISO.online.linkUp"), f'katkoksen aikana viesti ei katoa ({v!r})')
            await A.evaluate("ISO.NET.deadMs=8000"); await both(A, B, an, bn, 'katkoksen jälkeen')
            # 6) palvelin katkaisee kaikki yhteydet kerralla (verkko / palvelimen uudelleenkäynnistys)
            hook('/test/dropall'); await A.wait_for_timeout(300)
            await both(A, B, an, bn, 'palvelin katkaisi kaikki'); await chat(B, A, 'kaikki takaisin', 'palvelimen katkaisu')
            # 7) puolikuolleet yhteydet: palvelin pudottaa hiljaiset, selaimet eivät huomaa -> palaavat itse
            await A.evaluate("ISO.NET.deadMs=1500"); await B.evaluate("ISO.NET.deadMs=1500")
            hook('/test/ghost'); await A.wait_for_timeout(11000)
            await A.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await B.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            await both(A, B, an, bn, 'puolikuolleet yhteydet', 25000)
            await A.evaluate("ISO.NET.deadMs=8000"); await B.evaluate("ISO.NET.deadMs=8000")
            # 8) hukkunut viesti: B ei saa tietoa A:n tulosta -> tarkistus korjaa ilman päivitystä
            await B.evaluate("(()=>{const h=ISO.net.on;window.__drop=true;const orig=WebSocket.prototype.dispatchEvent;})()")
            await B.evaluate(f"(()=>{{const a=ISO.app.renderer.actors.find(a=>a.name==={an!r});ISO.online.byId.delete(a.id);ISO.app.setActors(ISO.app.renderer.actors.filter(x=>x!==a))}})()")
            ok(await B.evaluate("ISO.app.renderer.actors.length") == 1, 'simuloitu hukkunut viesti: B ei näe A:ta')
            await B.evaluate("ISO.online.syncNow()")
            await both(A, B, an, bn, 'tarkistus palauttaa puuttuvan pelaajan', 5000)
            # haamu: B näkee pelaajan, jota ei ole -> tarkistus poistaa
            await B.evaluate("(()=>{const g={id:987654,name:'Haamu',skin:'neulepaita',x:2,y:2,dir:2,state:'idle',net:true};ISO.online.byId.set(g.id,g);ISO.app.setActors([...ISO.app.renderer.actors,g])})()")
            await B.evaluate("ISO.online.syncNow()"); await B.wait_for_timeout(800)
            ok(await B.evaluate("!ISO.app.renderer.actors.some(a=>a.name==='Haamu')"), 'tarkistus poistaa haamupelaajan')
            # väärä paikka korjautuu
            await B.evaluate(f"(()=>{{const a=ISO.app.renderer.actors.find(a=>a.name==={an!r});a.x=0;a.y=0}})()"); await B.evaluate("ISO.online.syncNow()")
            await same_pos(A, B, an, 'tarkistus korjaa väärän paikan')
            # 9) huoneeseen tulo hukkuu (px_enter ei vastaa) -> uusi yritys
            await A.evaluate("ISO.ONLINE.enterMs=1500; const s=ISO.net.send; window.__skip=1; ISO.net.send=pk=>{ if(pk.h==='px_enter'&&window.__skip){window.__skip=0;return;} s(pk); }; ISO.net.socket.close()")
            await both(A, B, an, bn, 'hukkunut huoneeseen tulo uusitaan', 15000)
            # 10) viimeinen tarkistus: liike ja viestit molempiin suuntiin
            await A.evaluate("ISO.online.walk({x:1,y:1})"); await A.wait_for_timeout(1500); await same_pos(A, B, an, 'lopuksi')
            await chat(A, B, 'loppu A', 'lopuksi A->B'); await chat(B, A, 'loppu B', 'lopuksi B->A')
            ok(not ae and not be, f'ei JS-virheitä {ae} {be}')
            await b.close()
    finally: srv.terminate()
    print(f'yhteys: {passed} ok, {failed} virhettä'); sys.exit(1 if failed else 0)
asyncio.run(main())
