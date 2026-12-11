# Kuvakaappaukset huoneista: python3 tests/shots.py [huone ...]
import asyncio, subprocess, sys, time, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; PORT = '8814'
rooms = sys.argv[1:] or ['5x5', '8x8', '10x15', 'L', 'L2', 'kulma']
srv = subprocess.Popen([sys.executable, '-m', 'http.server', PORT, '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(f'http://127.0.0.1:{PORT}/index.html'); await pg.wait_for_timeout(300)
        for r in rooms:
            await pg.evaluate(f"ISO.app.loadRoom('{r}')"); await pg.mouse.move(2, 798); await pg.wait_for_timeout(80)
            await pg.screenshot(path=str(ROOT / 'shots' / f'seinat_{r}.png'))
            print(r, 'zoom', await pg.evaluate('ISO.app.renderer.scale'), 'seiniä', await pg.evaluate('ISO.app.renderer.walls.length'))
        print('errors', errs); await b.close()
asyncio.run(main()); srv.terminate()
