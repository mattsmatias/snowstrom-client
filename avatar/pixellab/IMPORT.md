# PixelLab garment import

## 1. Export from PixelLab
Use the **same base character** (the bald base figure) and the same animation set. Export as **Paperdoll** (ZIP with
`layers/paperdoll.json`). One ZIP may hold several slots / variants. 144×144 canvas, all 8 directions.

## 2. Import
```
python3 tools/pixellab_import.py ~/Downloads/winter_pack.zip --id winter2 --dry-run   # check only
python3 tools/pixellab_import.py ~/Downloads/winter_pack.zip --id winter2             # copy + register + build
```
The tool:
- copies the ZIP to `pixellab/source/packs/<id>.zip` (never changed afterwards; not deployed, see `.vercelignore`)
- detects the category of every slot: bottoms→`lg`, shoes→`sh`, top→`ch`, hands→`gl`, hair→`hr`, head→`hat`
- detects directions, animations (matched to the game actions by prompt) and frame counts
- checks compatibility: canvas 144×144, 8 directions, and the pack's base layer must be **pixel-identical** to the
  canonical base in every frame – otherwise the garment would not line up and the import is refused
- lists missing frames per garment (`report.json → packs`)
- registers the sets in `pixellab/catalog.json` with status **pending** and runs `tools/pixellab_build.py`, which builds
  one atlas per garment and writes `FigureData.json` (sets, palettes, recolour ramp) and `FigureMap.json` (frame rects)

## 3. Review and approve
Avatar Studio → PixelLab → **Vaatteet / Garments**: pending sets can be worn and checked in every animation and direction
(missing frames are listed). Approve → *Export catalog* → save over `pixellab/catalog.json` → rebuild. Or:
```
python3 tools/pixellab_import.py --approve pl_ch_red_parka --rarity rare --price 40 --colors 1,2,3,12
python3 tools/pixellab_import.py --reject  pl_ch_red_parka
python3 tools/pixellab_import.py --list
```
Only `approved` sets appear in the Locker and can be sold. `pending` / `rejected` never do.

## Colour variants
Controlled palette swap: the build finds the garment's **main material** (the largest hue family, outlines and white
details excluded) and stores it as `recolor` in FigureData. At runtime only those exact colours are moved to the chosen
palette colour (FigureData palette `fabric` / `hair`), keeping their light-to-dark order. Skin colours, outlines, logos
and white details are never touched. Allowed colours per set: `colors` in catalog.json (ids of the palette).

## Hair under headwear
For a hair + headwear pair from the same pack the build derives a fitted hair layer from PixelLab's own outfit composite
(0 px difference). A new headwear without a fitted version shows the original hair under it; the Studio flags the pair.

## Regenerated frames of the base figure (source/regen/)
A single animation direction regenerated in PixelLab (for example `snow_aim` SW) goes to `source/regen/<name>/`:
the exported GIF unchanged, `base/NN.png` (its frames 1:1), one folder per canonical garment layer
(`<slot>__<variant>/NN.png`, fitted to the new pose) and `regen.json` (animation number, direction, where the garments
came from). The build replaces only those frames of `paperdoll_outfit.zip`; the ZIP stays untouched. Garment packs
imported later need their own fitted frames for such a direction.
