# Kirjautuminen ja rekisteröityminen oikeilla tileillä paikallista emulaattoria vasten (memory store).
# Käynnistä ensin emulaattori:  (cd ../emu && PORT=8090 npx tsx src/server.ts)   sitten: python3 tests/auth_test.py
import asyncio, subprocess, sys, time, pathlib, random
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8890; EMU = 'ws://127.0.0.1:8090/ws'; passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print('FAIL', m)
async def run(p, label, vp, dpr, mobile):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = await b.new_context(viewport=vp, device_scale_factor=dpr, is_mobile=mobile, has_touch=mobile); pg = await ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    URL = f'http://127.0.0.1:{PORT}/testi.html?server={EMU}'
    await pg.goto(URL); await pg.wait_for_function("window.ISO && ISO.auth && ISO.auth.screen==='login'")
    msg = lambda: pg.inner_text('#auth .msg')
    ok(await pg.evaluate("!ISO.auth.el.hidden"), f'{label}: sivu alkaa kirjautumisesta')
    ok(await pg.evaluate("[...document.querySelectorAll('#auth input:not([type=checkbox])')].every(i=>i.getBoundingClientRect().height>=40)"), f'{label}: kentät tarpeeksi isoja kosketukselle')
    # rekisteröinti: sivun omat tarkistukset
    await pg.click('#auth .switch button'); await pg.wait_for_selector('#auth [name=name]')
    async def reg(n, e, p1, p2, wait=0):
        await pg.fill('#auth [name=name]', n); await pg.fill('#auth [name=email]', e); await pg.fill('#auth [name=pass]', p1); await pg.fill('#auth [name=pass2]', p2)
        await pg.click('#auth button.main')
        if wait: await pg.wait_for_function("(()=>{const m=document.querySelector('#auth .msg');return !document.querySelector('#auth')||document.getElementById('auth').hidden||(m&&!/Luodaan|Kirjaudutaan/.test(m.textContent))})()", timeout=8000)
        return await msg() if not await pg.evaluate("ISO.auth.el.hidden") else ''
    tag = f'{label[:3]}{random.randint(1000,9999)}'; name = f'Testi {tag}'; email = f'{tag}@esimerkki.fi'
    ok(await reg('Ab', email, 'salasana', 'salasana') == ISO_MSG['bad_name'], f'{label}: liian lyhyt nimi')
    ok(await reg(name, 'huono@', 'salasana', 'salasana') == ISO_MSG['bad_email'], f'{label}: huono sähköposti')
    ok(await reg(name, email, '12345', '12345') == ISO_MSG['short_pass'], f'{label}: lyhyt salasana')
    ok(await reg(name, email, 'salasana', 'salasanb') == ISO_MSG['mismatch'], f'{label}: salasanat eivät täsmää')
    # oikea rekisteröinti palvelimelle
    r = await reg(name, email, 'salasana1', 'salasana1', wait=1)
    ok(r == '' and await pg.evaluate("ISO.auth.el.hidden"), f'{label}: rekisteröinti onnistuu ja vie huoneeseen ({r})')
    ok(await pg.evaluate("ISO.auth.user && ISO.auth.user.name") == name and await pg.evaluate("ISO.app.renderer.actors[0].name") == name, f'{label}: hahmon nimi = tilin nimi')
    ok(await pg.evaluate("!!localStorage.getItem('snowstorm.token')") and 'salasana1' not in await pg.evaluate("JSON.stringify(localStorage)"), f'{label}: kirjautumistunnus tallessa, salasana ei')
    await pg.fill('#chatInput', 'Hei!'); await pg.press('#chatInput', 'Enter'); await pg.wait_for_timeout(150)
    ok(await pg.evaluate("document.querySelector('.bubble:not(.typing) b').textContent") == name + ':', f'{label}: tilin nimi puhekuplassa')
    # muista minut: uusi lataus kirjautuu tunnuksella automaattisesti
    await pg.goto(URL); await pg.wait_for_function("window.ISO && ISO.auth && (ISO.auth.user || ISO.auth.screen==='login')", timeout=10000)
    ok(await pg.evaluate("ISO.auth.user && ISO.auth.user.name") == name and await pg.evaluate("ISO.auth.el.hidden"), f'{label}: muistettu kirjautuminen toimii uudella latauksella')
    # profiilissa ei uloskirjautumista; uloskirjautuminen Asetuksista (kaverilistan ratas)
    await pg.evaluate("ISO.profile.open(ISO.app.renderer.actors[0])")
    ok(not await pg.query_selector('#profile .logout'), f'{label}: profiilissa ei Kirjaudu ulos -nappia')
    await pg.keyboard.press('Escape'); await pg.wait_for_selector('#fbar:not([hidden])')
    await pg.click('#fbar .gear'); await pg.click('#friendPop .out'); await pg.wait_for_timeout(200)
    ok(await pg.evaluate("!ISO.auth.el.hidden && ISO.auth.screen==='login' && !localStorage.getItem('snowstorm.token')") and await msg() == 'Kirjauduit ulos', f'{label}: uloskirjautuminen palaa kirjautumiseen ja poistaa tunnuksen')
    # kirjautuminen: väärä salasana, sitten oikea
    await pg.fill('#auth [name=email]', email); await pg.fill('#auth [name=pass]', 'vaara123'); await pg.click('#auth button.main')
    await pg.wait_for_function("document.querySelector('#auth .msg').textContent && !/Kirjaudutaan/.test(document.querySelector('#auth .msg').textContent)", timeout=8000)
    ok(await msg() == ISO_MSG['wrong_login'], f'{label}: väärä salasana -> virhe palvelimelta')
    await pg.uncheck('#auth [name=remember]'); await pg.fill('#auth [name=pass]', 'salasana1'); await pg.click('#auth button.main')
    await pg.wait_for_function("ISO.auth.el.hidden", timeout=8000)
    ok(await pg.evaluate("ISO.auth.user.name") == name and not await pg.evaluate("localStorage.getItem('snowstorm.token')"), f'{label}: kirjautuminen onnistuu; ilman Muista minut tunnusta ei tallenneta')
    # varattu nimi ja sähköposti (palvelin)
    await pg.evaluate("ISO.auth.logout()"); await pg.click('#auth .switch button'); await pg.wait_for_selector('#auth [name=name]')
    ok(await reg(name, 'toinen' + email, 'salasana1', 'salasana1', wait=1) == ISO_MSG['name_taken'], f'{label}: varattu nimi -> virhe palvelimelta')
    ok(await reg(name + 'x'[:0] + '2', email, 'salasana1', 'salasana1', wait=1) == ISO_MSG['email_taken'], f'{label}: varattu sähköposti -> virhe palvelimelta')
    await pg.screenshot(path=str(ROOT / 'shots' / f'tili_{label}.png'))
    ok(not errs, f'{label}: ei virheitä {errs}')
    await b.close()
async def bad_server(p):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = await b.new_page()
    await pg.goto(f'http://127.0.0.1:{PORT}/testi.html?server=ws://127.0.0.1:9/ws'); await pg.wait_for_function("window.ISO && ISO.auth && ISO.auth.screen==='login'")
    await pg.fill('#auth [name=email]', 'a@b.fi'); await pg.fill('#auth [name=pass]', 'x'); await pg.click('#auth button.main')
    await pg.wait_for_function("!/Kirjaudutaan/.test(document.querySelector('#auth .msg').textContent)", timeout=15000)
    ok(await pg.inner_text('#auth .msg') == ISO_MSG['no_connection'] and await pg.is_enabled('#auth button.main'), 'ei palvelinta -> selkeä virhe, nappi taas käytössä')
    await b.close()
async def main():
    global ISO_MSG
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = await b.new_page()
            await pg.goto(f'http://127.0.0.1:{PORT}/testi.html?server={EMU}'); await pg.wait_for_function("window.ISO && ISO.auth")
            ISO_MSG = await pg.evaluate("ISO.auth.MSG"); await b.close()
            await run(p, 'puhelin', {'width': 390, 'height': 844}, 3, True)
            await run(p, 'tietokone', {'width': 1280, 'height': 800}, 1, False)
            await bad_server(p)
    finally: srv.terminate()
    print(f'tilit: {passed} ok, {failed} virhettä'); sys.exit(1 if failed else 0)
asyncio.run(main())
