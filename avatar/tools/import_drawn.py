"""Import parts drawn in the Avatar Studio Pixel Sprite Editor.

    python3 tools/import_drawn.py snowstorm_drawn_parts_YYYY-MM-DD.zip
    python3 tools/part_split.py      # registers them in PartLibrary / GarmentParts and packs the parts atlas
    python3 tools/part_plan.py       # updates the delivery list (approved = ready, not approved = still on the list)

Only drawn/game/*.png and drawn/manifest.json are taken from the ZIP. Entries are merged by (owner, id): a newer export of the same
part replaces the older one. Approved cut parts are never replaced (part_split refuses)."""
import json, os, sys, zipfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main(path):
    z = zipfile.ZipFile(path)
    names = z.namelist()
    if 'drawn/manifest.json' not in names: sys.exit('no drawn/manifest.json in the ZIP')
    new = json.loads(z.read('drawn/manifest.json'))
    os.makedirs(os.path.join(ROOT, 'drawn', 'game'), exist_ok=True)
    mp = os.path.join(ROOT, 'drawn', 'manifest.json')
    man = json.load(open(mp)) if os.path.exists(mp) else {'format': 'snowstorm-drawn-parts', 'version': 1, 'entries': []}
    byk = {(e['owner'], e['id']): e for e in man['entries']}
    n = 0
    for e in new.get('entries', []):
        files = [e['file']] + ([e['hide']] if e.get('hide') else [])
        if any(not (f.startswith('drawn/game/') and f.endswith('.png') and '..' not in f and '/' not in f[len('drawn/game/'):]) for f in files):
            print('skipped (bad path):', e.get('id')); continue
        for f in files:
            with open(os.path.join(ROOT, f), 'wb') as o: o.write(z.read(f))
        byk[(e['owner'], e['id'])] = e; n += 1
    man['entries'] = sorted(byk.values(), key=lambda q: (q['owner'], q['id']))
    json.dump(man, open(mp, 'w'), indent=1, ensure_ascii=False)
    print(f'{n} parts imported, {len(man["entries"])} in drawn/manifest.json. Next: tools/part_split.py, tools/part_plan.py')


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
