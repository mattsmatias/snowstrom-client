# Skin-tiedostojen tarkistus: python3 tests/skin_assets_test.py
import pathlib, json, sys
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parent.parent; ok_n = fail_n = 0
def ok(c, m):
    global ok_n, fail_n
    if c: ok_n += 1
    else: fail_n += 1; print('FAIL', m)
skins = sorted(p for p in (ROOT / 'assets/skins').iterdir() if (p / 'skin.json').exists())
ok(len(skins) >= 1, f'skinejä {len(skins)}: {[p.name for p in skins]}')
js = (ROOT / 'src/skins.js').read_text()
for d in skins:
    meta = json.load(open(d / 'skin.json')); ax, ay = meta['anchor']; W0, H0 = meta['size']
    ok(f"id: '{meta['id']}'" in js and f"anchor: {{ x: {ax}, y: {ay} }}" in js and f"size: {{ w: {W0}, h: {H0} }}" in js, f"{meta['id']}: src/skins.js vastaa skin.json-tiedostoa (koko, kiinnityspiste)")
    nfr = meta.get('frames', {}); offs = meta.get('walk_offset', {})
    for st in meta['states']:
        n = nfr.get(st, 1)
        for i in range(8):
            names = [f'{st}_{i}.png'] if n == 1 else [f'{st}_{i}_{k}.png' for k in range(n)]
            ox, oy = offs.get(str(i), [0, 0]) if st == 'walk' else (0, 0)
            cents = []
            for name in names:
                f = d / name; ok(f.exists(), f'{d.name}/{name} olemassa')
                im = Image.open(f).convert('RGBA'); px = im.load(); W, H = im.size
                S = meta.get('walk_size', {}).get(str(i), W0) if st == 'walk' else W0
                ok((W, H) == (S, S), f'{d.name}/{name}: {S}×{S}')
                alph = {px[x, y][3] for y in range(H) for x in range(W)}; ok(alph <= {0, 255}, f'{d.name}/{name}: ei osittaista läpinäkyvyyttä (ei pehmennystä) {sorted(alph)}')
                rows = [y for y in range(H) if any(px[x, y][3] for x in range(W))]; bot = rows[-1]
                pts = [(x, y) for y in range(bot - 9, bot + 1) for x in range(W) if px[x, y][3]]
                cents.append((sum(p[0] + 0.5 for p in pts) / len(pts), sum(p[1] + 0.5 for p in pts) / len(pts)))
                ok(px[0, 0][3] == 0 and px[W - 1, H - 1][3] == 0, f'{d.name}/{name}: läpinäkyvä tausta')
            # kenkien keskikohta (animaatiossa kuvien keskiarvo) kiinnityspisteen + kohdistuksen kohdalla
            cx = sum(c[0] for c in cents) / len(cents); cy = sum(c[1] for c in cents) / len(cents)
            lim = (3, 2.5) if st == 'idle' else (7, 4)        # viistosti takaa toinen kenkä peittää toisen; kävellessä jalat liikkuvat
            ok(abs(cx - ax - ox) <= lim[0] and abs(cy - ay - oy) <= lim[1], f'{d.name}/{st}_{i}: kenkien keskikohta ({cx:.1f}, {cy:.1f}) kohdassa ({ax + ox}, {ay + oy})')
    src = json.load(open(d / 'lahde.json')); ok(sorted(src['direction_map'].values()) == list(range(8)), f'{d.name}: suuntakartta kattaa ISO.DIRS 0–7')
print(f'skin-tiedostot: {ok_n} ok, {fail_n} virhettä'); sys.exit(1 if fail_n else 0)
