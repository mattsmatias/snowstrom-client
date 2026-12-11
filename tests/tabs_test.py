# PC-testaus: kaksi eri tiliä saman selaimen kahdessa välilehdessä (yhteinen localStorage).
# Katkoksen jälkeen kumpikin välilehti palaa OMALLA tilillään. python3 tests/tabs_test.py (emulaattori portissa 8090)
import asyncio, subprocess, sys, time, pathlib, random
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8893; EMU = 'ws://127.0.0.1:8090/ws'; passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print('FAIL', m)
URL = f'http://127.0.0.1:{PORT}/testi.html?server={EMU}'
async def register(pg, name, email):
    await pg.goto(URL); await pg.wait_for_function("window.ISO && ISO.auth && ISO.auth.screen==='login'")
    await pg.click('#auth .switch button'); await pg.fill('#auth [name=name]', name); await pg.fill('#auth [name=email]', email)
    await pg.fill('#auth [name=pass]', 'salasana1'); await pg.fill('#auth [name=pass2]', 'salasana1'); await pg.click('#auth button.main')
    await pg.wait_for_function("ISO.online && ISO.online.active", timeout=10000)
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            ctx = await b.new_context(viewport={'width': 1280, 'height': 800})   # yksi selain = yhteinen tallennus
            t = str(random.randint(1000, 9999)); an, bn = f'Tab A {t}', f'Tab B {t}'
            A = await ctx.new_page(); await register(A, an, f'taba{t}@esimerkki.fi')
            # (uusi välilehti kirjautuisi muistetulla tilillä A:ksi; käyttäjä kirjautuu toisella tilillä:)
            await A.evaluate("localStorage.removeItem('snowstorm.token')")
            B = await ctx.new_page(); await register(B, bn, f'tabb{t}@esimerkki.fi')
            ok(await A.evaluate("localStorage.getItem('snowstorm.token')") == await B.evaluate("sessionStorage.getItem('snowstorm.tabToken')"), 'muistettu tunnus on nyt B:n')
            ok(await A.evaluate("ISO.auth.user.name") == an and await B.evaluate("ISO.auth.user.name") == bn, 'kaksi tiliä kahdessa välilehdessä')
            await A.wait_for_function("ISO.app.renderer.actors.length===2", timeout=5000)
            # A:n yhteys katkeaa -> palaa omalla tilillään (ei B:n tallennetulla tunnuksella)
            await A.evaluate("ISO.net.socket.close()")
            await A.wait_for_function("!document.getElementById('pxToast').hidden", timeout=3000)
            await A.wait_for_function("ISO.online.active && ISO.app.renderer.actors.length===2", timeout=12000)
            ok(await A.evaluate("ISO.auth.user.name") == an and await A.evaluate("ISO.online.me.name") == an, 'välilehti A palaa omalla tilillään')
            await B.wait_for_timeout(1500)
            ok(await B.evaluate("ISO.online.active && ISO.auth.el.hidden && ISO.auth.user.name") == bn, 'välilehti B ei putoa ulos')
            ok(await B.evaluate(f"ISO.app.renderer.actors.some(a=>a.name==={an!r})") and await A.evaluate(f"ISO.app.renderer.actors.some(a=>a.name==={bn!r})"), 'molemmat näkevät toisensa')
            # sama B:lle
            await B.evaluate("ISO.net.socket.close()")
            await B.wait_for_function("ISO.online.active && ISO.app.renderer.actors.length===2", timeout=12000)
            await A.wait_for_timeout(1500)
            ok(await B.evaluate("ISO.auth.user.name") == bn and await A.evaluate("ISO.online.active && ISO.auth.user.name") == an, 'välilehti B palaa omalla tilillään, A pysyy')
            # välilehden päivitys: kumpikin pysyy omana tilinään
            await A.reload(); await A.wait_for_function("ISO.online && ISO.online.active", timeout=10000)
            ok(await A.evaluate("ISO.auth.user.name") == an, 'välilehden A päivitys: edelleen A')
            await B.wait_for_timeout(1500); ok(await B.evaluate("ISO.online.active && ISO.auth.user.name") == bn, 'B pysyy B:nä A:n päivityksen jälkeen')
            # uusi välilehti: muistettu tili (B) -> kirjautuu B:nä (sama tili kahdesti: vanha B-välilehti saa ilmoituksen)
            C = await ctx.new_page(); await C.goto(URL); await C.wait_for_function("ISO.online && ISO.online.active", timeout=10000)
            ok(await C.evaluate("ISO.auth.user.name") == bn, 'uusi välilehti kirjautuu muistetulla tilillä')
            await b.close()
    finally: srv.terminate()
    print(f'välilehdet: {passed} ok, {failed} virhettä'); sys.exit(1 if failed else 0)
asyncio.run(main())
