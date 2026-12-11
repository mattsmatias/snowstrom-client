# Kielet FI/EN: valinta kirjautumissivulla ja profiilissa, kaikki tekstit vaihtuvat, valinta muistetaan.
# Käynnistä ensin emulaattori:  (cd ../emu && PORT=8090 npx tsx src/server.ts)   sitten: python3 tests/lang_test.py
import asyncio, subprocess, sys, time, pathlib, random
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8892; EMU = 'ws://127.0.0.1:8090/ws'; passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print('FAIL', m)
URL = f'http://127.0.0.1:{PORT}/testi.html?server={EMU}'
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            pg = await (await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True)).new_page()
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL); await pg.wait_for_function("window.ISO && ISO.auth && ISO.auth.screen==='login'")
            ok(await pg.inner_text('#auth h2') == 'Kirjaudu sisään' and await pg.evaluate("document.documentElement.lang") == 'fi', 'oletus suomi')
            ok(await pg.evaluate("document.querySelectorAll('#auth .langpick button').length") == 2, 'kirjautumissivulla FI/EN-valitsin')
            await pg.fill('#auth [name=email]', 'x@y.fi')
            await pg.click('#auth .langpick [data-lang=en]')
            ok(await pg.inner_text('#auth h2') == 'Log in' and await pg.inner_text('#auth button.main') == 'Log in', 'EN: otsikko ja nappi')
            ok(await pg.inner_text('#auth label[for=a-email]') == 'Email' and 'Remember me' in await pg.inner_text('#auth .row'), 'EN: kentät')
            ok(await pg.input_value('#auth [name=email]') == 'x@y.fi', 'kielen vaihto säilyttää kirjoitetun tekstin')
            await pg.click('#auth button.main'); ok(await pg.inner_text('#auth .msg') == 'Wrong email or password', 'EN: virheilmoitus')
            await pg.click('#auth .langpick [data-lang=fi]'); ok(await pg.inner_text('#auth .msg') == 'Väärä sähköposti tai salasana', 'virheilmoitus vaihtuu kielen mukana')
            await pg.click('#auth .langpick [data-lang=en]')
            await pg.click('#auth .switch button'); await pg.wait_for_selector('#auth [name=name]')
            ok(await pg.inner_text('#auth h2') == 'Create account' and await pg.inner_text('#auth label[for=a-pass2]') == 'Confirm password', 'EN: rekisteröitymissivu')
            ok(await pg.evaluate("document.querySelector('#auth .langpick [data-lang=en]').getAttribute('aria-pressed')") == 'true', 'valittu kieli korostettu')
            tag = str(random.randint(1000, 9999)); name = f'Lang {tag}'
            await pg.fill('#auth [name=name]', name); await pg.fill('#auth [name=email]', f'lang{tag}@esimerkki.fi'); await pg.fill('#auth [name=pass]', 'salasana1'); await pg.fill('#auth [name=pass2]', 'salasana1')
            await pg.click('#auth button.main'); await pg.wait_for_function("ISO.online && ISO.online.active", timeout=10000)
            ok(await pg.get_attribute('#chatInput', 'placeholder') == 'Type a message…' and await pg.inner_text('#chatBar button') == 'Send', 'EN: viestikenttä pelissä')
            ok(await pg.inner_text('#pxCount') == 'Lobby · 1 player here', 'EN: huone ja pelaajamäärä ' + await pg.inner_text('#pxCount'))
            await pg.evaluate("ISO.profile.open(ISO.online.me)")
            ok(await pg.text_content('#profile .l-motto') == 'Motto' and await pg.text_content('#profile .l-badges') == 'Badges' and not await pg.query_selector('#profile .skin') and not await pg.query_selector('#profile .logout'), 'EN: profiilikortti (ei uloskirjautumista)')
            ok(not await pg.query_selector('#profile .langpick'), 'profiilissa ei kielivalitsinta (se on Asetuksissa)')
            await pg.keyboard.press('Escape'); await pg.click('#fbar .gear'); await pg.click('#friendPop .langpick [data-lang=fi]'); await pg.click('#fbar .gear')
            await pg.evaluate("ISO.profile.open(ISO.online.me)")
            ok(await pg.text_content('#profile .l-badges') == 'Merkit', 'FI: profiili vaihtuu heti')
            ok(await pg.get_attribute('#chatInput', 'placeholder') == 'Kirjoita viesti…' and await pg.inner_text('#pxCount') == 'Aula · 1 pelaaja paikalla', 'FI: viestikenttä ja pelaajamäärä vaihtuvat heti')
            await pg.keyboard.press('Escape'); await pg.click('#fbar .gear'); await pg.click('#friendPop .langpick [data-lang=en]'); await pg.click('#fbar .gear')
            await pg.evaluate("ISO.furniInfo.open(ISO.app.renderer.furni[0])")
            ok(await pg.inner_text('#furniCard .name') == 'Cat statue' and await pg.inner_text('#furniCard .turn') == 'Rotate ↻' and 'Angle' not in await pg.inner_text('#furniCard'), 'EN: huonekalukortti')
            await pg.fill('#chatInput', 'Hi!'); await pg.press('#chatInput', 'Enter'); await pg.fill('#chatInput', 'again'); await pg.press('#chatInput', 'Enter')
            await pg.wait_for_function("!document.getElementById('pxToast').hidden", timeout=3000)
            ok(await pg.inner_text('#pxToast') == 'Slow down a little', 'EN: palvelimen ilmoitus')
            # valinta muistetaan: uusi lataus englanniksi (kirjautuu tunnuksella)
            await pg.goto(URL); await pg.wait_for_function("ISO.online && ISO.online.active", timeout=10000)
            ok(await pg.evaluate("ISO.LANG") == 'en' and await pg.get_attribute('#chatInput', 'placeholder') == 'Type a message…', 'kieli muistetaan uudella latauksella')
            await pg.evaluate("ISO.auth.logout()"); await pg.wait_for_function("ISO.auth.screen==='login'")
            ok(await pg.inner_text('#auth .msg') == 'You logged out', 'EN: uloskirjautumisen viesti')
            ok(not errs, f'ei virheitä {errs}')
            await b.close()
    finally: srv.terminate()
    print(f'kielet: {passed} ok, {failed} virhettä'); sys.exit(1 if failed else 0)
asyncio.run(main())
