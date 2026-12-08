# Snowstorm Avatar Engine

A layered pixel-art avatar system in the style of Habbo's avatar rendering, using only Snowstorm's own drawings.
**Isolated:** the game does not use it yet. It loads only when an admin or moderator opens **Settings → Avatar Studio**.

## Files

```
avatar/
  engine.js        SAE – palettes, recolouring, the code-drawn test mannequin's skeleton, hero compatibility, measure()
  runtime.js       SAV – renders base figure + clothing + effects from the built assets, quality check (qa())
  studio.js        Avatar Studio (developer tool)
  importer.js      Avatar Studio: Sprite Import + missing-sprite table
  base/game/<anim>/<dir>/<anim>_<dir>_<nn>.png     game size, 64×110 (lying frames 96×110)
  base/master/<anim>/<dir>/<anim>_<dir>_<nn>.png   the user's original pixels, 1024×1720, not scaled
  effects/<anim>/{game,master}/<dir>/<anim>_<dir>_<nn>_<type>.png   snowball, trail, impact, steam, sparkle
  clothing/<folder>/<item>/{game,master}/<anim>/<dir>/<anim>_<dir>_<nn>.png  (+ _hide.png body masks)
  atlas/base.png, atlas/clothing.png               runtime atlases (game size, one request each)
  metadata/base.json        animations: frames, frameMs, loop, canvas, ground, events, releaseFrame, per-frame anchors
  metadata/clothing.json    items: slot, name, per animation and direction, hide masks
  metadata/audit.json       Phase 1 audit of the 29 drawings
  metadata/build_report.json
  metadata/master_atlas.json  where each original-size frame sits in atlas/master/*.png
  tools/                    build scripts (Python): build3.py, cloth_build.py, fit.py, pieces.py, audit.py, pack_masters.py, merge_imports.py
```

Directions: `n ne e se s sw w nw`. File names: `<anim>_<dir>_<nn>.png`, e.g. `snow_throw_e_01.png`.

## Technical standard (game size)

| | |
|---|---|
| Canvas | 64 × 110 px (fall, knocked_out, getup, hit: 96 × 110) |
| Ground anchor | (32, 104) – the feet's last row is y 103 (wide canvas: (48, 104)) |
| Standing height | 81 px in all 8 directions |
| Pixels | RGBA, alpha only 0 or 255, no anti-aliasing, 1 px outline, nearest-neighbour |
| Skin | stored on the key ramp `#ffe0c4 #f2c29b #d9997a #a8674f`, swapped exactly to 7 skin tones |

Master frames keep the drawings exactly as sent (only the background cleaned and the image moved onto the common canvas).
The game frames are made from them by `tools/build3.py`.

## Render order

`base → legs → shoes → torso → gloves → hair → hat → effects`. Garments carry body masks (`_hide.png`) that remove
the body parts they cover, so no arm or leg shows through. Effects are separate layers and can be hidden.

## Clothing rule

A garment is drawn only on a pose it has a drawing for. A standing-pose garment is never pasted on another pose: the
Studio shows "clothing variant missing" instead.

## Animations and what exists

See the Studio's quality check and `metadata/base.json`. Missing art is listed in the delivery report.

## Heights

The 81 px rule is for the **bare base figure** (no clothing) in the idle pose. The dressed figure is measured separately
(the beanie adds ~20 px); the Studio shows both.

## Quality checks per frame

Size, alpha 0/255 only, empty frame, canvas edge, loose pixels (not joined to the figure), palette, feet on the ground
line (standing animations), bare idle height 81 px, head width against the idle drawing of the same direction (±3 px –
proportions), anchors inside the canvas, file names, held items drawn into the body art, visual-review notes
(`base.json` → `review`).

## Sprite Import (Avatar Studio)

Tools → **Import sprite** or click a square in **Missing sprites**. Choose layer (base figure / garment slot / effect),
garment (or a new one), animation (or a new one), direction, frame number, frame duration, the game version (64×110,
lying 96×110) and/or the original image (the game version can be made from it: majority colour per cell, outline kept,
skin on the key ramp), an optional body mask for garments, and the anchor points (auto-detected, editable, or clicked on
the preview). The form validates the sprite before saving.

Imports are kept in the browser (IndexedDB) and show in the Studio at once. **Imported sprites → Export import package**
downloads one JSON file. To make them part of the game files:

```
python3 tools/merge_imports.py store snowstorm_avatar_import_YYYY-MM-DD.json
python3 tools/build3.py && python3 tools/cloth_build.py && python3 tools/merge_imports.py apply && python3 tools/pack_masters.py
```

## Missing-sprite table

Every animation (the spec's list + any imported) × 8 directions × every frame. Green = ready, red = missing,
yellow = needs fixing (hover for the reason), blue = mirrored. Choose the base figure or a garment as the target.

## Figure system (FigureData / FigureMap)

`data/` holds the catalogue and the animation data, built by `tools/figure_build.py` from the asset metadata:

| File | Contents | Edited by |
|---|---|---|
| FigureData.json | categories (hd, hr, hat, ch, lg, sh, gl, sc, ac), sets with unique ids, parts → graphics libraries, palettes (skin = key swap, hair / fabric = tint), colourable regions (luminance band + reference), hidden body regions, compatibility (excludes / requires), rarity (common / rare / ltd + limit, series), unlock (free / shop / event / achievement / admin) | Avatar Studio → FigureData / FigureMap (source of truth, never overwritten by the build) |
| FigureMap.json | libraries (base_figure + one per garment): per action → direction → frame → atlas key, game file, original, body mask; placement mode (canvas / anchor); versions | regenerated from the assets; Studio adds libraries and exports |
| AvatarGeometry.json | canvas, ground, body parts, attachment points per action/direction/frame, depth order per direction, mask regions | regenerated |
| AvatarActions.json | the 19 actions: code, type, loop, hand item, can move, follow-up, priority, required / drawn frames | regenerated |
| AvatarAnimations.json | frames, durations, base-figure pose per frame, release frames, events, hand items, layer-order overrides | regenerated |

Figure string: `<category>-<set id>-<colour id>` joined with `.`, e.g. `hd-100-1.hr-101-2.hat-200-3.ch-300-1.lg-400-2.sh-500-1.gl-600-2`.
`figure.js` parses, validates (syntax, categories, sets, colours, rare colours, compatibility, mandatory hd, ownership,
LTD serials) and resolves it; it runs in the browser and in Node (`node tools/figure_test.js`), so the server can use the
same checks. The runtime draws a figure string with `SAV.render({ figure })`: FigureData → parts → FigureMap → atlas,
colours by palette, depth from AvatarGeometry + AvatarAnimations. A new garment is data + imported sprites only.

## Body Part & Pose System (modular figure – studio only)
Whole sprites keep working unchanged. On top of them the figure can be built from parts:

- `data/BodyParts.json` – 14 parts on a joint skeleton: head, eyes, brows, mouth, torso, pelvis, armL/armR, handL/handR,
  legL/legR, footL/footR (L/R = the character's own side). Pivot joint per part, depth order per view (8 views),
  garment coverage (`covers`) and how pixels of an existing whole layer are assigned when it is cut (`fold`). Rules: no
  scaling, no free rotation, mirroring only where the shading allows, reuse when view + anatomy + joints match.
- `data/PartLibrary.json` – body-part variants `<part>.<view>.<anatomy>` (e.g. `armR.s.hang`) with game + original
  pictures, origin, pivot, face mode (`separate` / `baked`), underpaint flag, master scale.
- `data/GarmentParts.json` – garment pieces keyed by **body-part variant**, not by frame, plus body masks per base
  variant. A pose that uses `armR.s.hang` gets every garment's `armR.s.hang` piece.
- `data/Poses.json` – poses (view, joint positions, a variant per part), `frameMap` (animation frame → pose; studio
  only), and the variant `plan` used for the piece-count comparison.
- `parts.js` (SAVPARTS) – renders a pose: base parts → body masks → skin recolour → garment layers (tint + recolour),
  same order as the whole-sprite renderer. `compare()` counts different pixels against the whole sprite.
- `parts_editor.js` – Avatar Studio → **Body Part / Pose**: Body Part Editor (variants, pivot by click, where used,
  garment pieces per variant, PNG import of variants and garment pieces with quality check, no scaling), Pose Editor
  (variant per part, joints 1 px at a time incl. arrow keys, with/without the joints below, bare/dressed, game/original,
  compare with the whole sprite, map to animation frames, draft + export), piece-count comparison.
- `tools/part_split.py` + `tools/part_cuts.json` – lossless split of whole sprites into variants (game and original
  size, base + garments + body masks). Every pixel goes to exactly one piece; recomposition is checked to be identical
  (`metadata/parts_report.json`). Only exception, flagged: skin underpaint under separate face parts in the head piece.
  Build order: … → figure_build.py → part_split.py.

Test pose `idle_s_look_se`: body S + head SE (head turn, as in Habbo), made of existing drawings only. Self-test:
idle S from parts = whole sprite with 0 different pixels (bare and dressed, game and original size).

### Finishing round (all 8 idle views, garments, Part Library, templates, QA)
- `tools/part_cuts.json` v2 – cut regions for all 8 idle views (filters `notshorts`, `interior`, `gameOnly`); joints measured
  from the cut parts (neck = spine on the shoulder line, `head` = where the head sits). Face parts (eyes, brows, mouth) are
  separate in S, SE, SW; eyes + brows in E, W (the closed mouth is the profile line); N/NE/NW have none. Hidden parts in side
  views (far leg / foot / hand) are `empty` variants. Bare split: 0 different pixels in every view, game and original size.
- Garments: all 6 test pieces split in all 8 views (`@near` fold). Body masks cleaned when split: holes under hems / above
  shoes given back, outline crumbs hidden, trousers never hide arms/hands/feet; `BodyParts.depthRules` draw arms and hands in
  front of the trousers. The whole-sprite masks are unchanged.
- Head turns: `idle_<v>_look_<v±1>` (16), seated by `seat_head`; 2 flagged for review (E+NE, W+SW: front of the neck missing).
- Mirror rule: `mirror_<sw|w|nw>_from_<se|e|ne>` poses; renderer mirrors variants, garment pieces and masks losslessly.
- `tools/part_plan.py` → `data/PartPlan.json` (748 variants: view, pose, joint, frame, pivot, used by, reference, status) and
  `metadata/parts_needed.csv` (the delivery list). `tools/reuse_report.py` → `metadata/reuse_report.json`.
- Avatar Studio → Body Part / Pose → **Part Library** (filters by view, group, status, priority; template export; import by
  template – the joint comes from the template size). Templates: `template_<id>.png` (×8 sheet) + `guide_<id>.png` (1:1).
- `SAVPARTS.qa()` – the quality matrix (bare, dressed, garments alone, skin, hair/hat, seams, head turns, mirror, depth),
  summarised in the studio self-test.

## Avatar Engine Optimization V2 (studio only)

Pipeline: `tools/part_split.py` (parts, garment pieces, colour-region masks, hand items, atlases) → `tools/part_plan.py`
(PartPlan.json, parts_needed.csv, share/composition/expressions/hand items into GarmentParts, AvatarActions, AvatarAnimations).

- **Delivery list:** 798 → 631 PNG files (A anatomy merges −130, B S/N arm+hand mirroring −44, C shared mittens −11, expressions +18).
  Merges and their reasons are in `PartPlan.json → merges`. Legs and feet are not mirrored in S/N: their shading differs.
- **Action combination:** `AvatarActions.actions[a].composition` = layer (base/overlay), controlled parts, priority,
  compatible/blocked actions, head turn, interrupt/resume, item. `SAVPARTS.combinable(a, b)`, `SAVPARTS.frameParts(o)`.
- **Expressions:** `AvatarAnimations.expressions` → eyes/brows/mouth only; the head is never changed. Missing faces are listed, never substituted.
- **Hand items:** `AvatarAnimations.handItems` (grip, hands, release frame, hidden/mirrored views). Drawn on top of the hand
  each frame, never baked into body parts. Snowball = cropped from drawing 26 (`items/snowball/`); cocoa and basketball wait for drawings.
- **Colour regions:** `FigureData` set parts carry `regions` (primary, secondary); masks R = primary, G = secondary, B = protected
  (outlines, logos, badges never tinted). Old strings keep working: `ch-300-1` = `ch-300-1-1`.
- **Avatar Generator** (Avatar Studio → Avatar Generator): figure string, body/head direction, action + secondary action,
  frame and playback, expression, hand item, skin and clothing colours, 1×/2×/4×/8× nearest-neighbour PNG, transparent
  background, 8-direction preview and export. `SAVPARTS.compose(o)` has an LRU cache (300 pictures).
- **QA:** `SAVPARTS.qa()` adds symmetry, share, combine, expression, item, regions, export, cache and figure groups (228 checks).

## Back-fills (hidden pixels of cut parts)
Parts are cut from approved whole drawings, so a part lacks the pixels another part covered (the torso side behind a hanging arm).
`fixes/<mode>/<base|garment>.<variant>.png` holds only those pixels. `tools/part_split.py` writes them as `<part>_backfill.png`
(plus `_backfill_regions.png` for garments), next to the part, and records `backfill` in PartLibrary/GarmentParts. The renderer
draws them behind every part of their layer, so approved pixels never change (QA: bare/dressed idle = approved sprite).
Notes: `fixes/fixes.json`. Status and next steps: `AVATAR_PROGRESS.md`.

## Pixel Sprite Editor and Batch Production (studio only)
Avatar Studio → Pixel Sprite Editor. Batch Production lists every missing PNG in production order. Opening one gives a frame of the
exact size with the joint, the approved palette, the body / garment / mask layers and a live figure and animation. Approved drafts are
exported as a ZIP and brought into the project with `python3 tools/import_drawn.py <zip>`, then `tools/part_split.py` and
`tools/part_plan.py`. Drawn parts live in `drawn/` (game size only; `drawn/manifest.json`). Cut edges of approved parts are filled with
`tools/backfill_rows.py` → `fixes/`.

## Garment templates
`data/GarmentTemplates.json`: one template per approved silhouette. A FigureData set with `template`, plus optional
`pattern` and `logo`, makes a new garment from it with no new sprites. Patterns are tiles in each piece's own pixel grid, and
logos go on the piece's badge anchor, so both follow every view and pose. A new silhouette needs a new template and its own pieces.

## PixelLab avatar system (phase 1, studio only)
`tools/pixellab_build.py` reads the original PixelLab exports in `pixellab/source/` (never changed, not deployed – see
`.vercelignore`) and writes `pixellab/atlas/*.png`, `pixellab/pixellab.json` and `pixellab/report.json`. Runtime: `pixellab.js`
(SAPL – nearest neighbour, integer scale, skin swap, fitted hair under headwear, deterministic `frameAt`, `release`). Studio:
Avatar Studio → **PixelLab** (`pixellab_studio.js`, Studio 2.0 fix tools). Edits → *Save fixes.json* → save over
`pixellab/fixes.json` → `python3 tools/pixellab_build.py`. Garment packs: `tools/pixellab_import.py` (see `pixellab/IMPORT.md`),
approval in `pixellab/catalog.json`. Generated: `pixellab/FigureData.json`, `pixellab/FigureMap.json`.
Locker: `locker.js` (SALOCKER). Lobby test: `lobby_test.js` (SALOBBY) + `pixellab/lobby_snapshot.json` (`tools/lobby_snapshot.py`).
Standalone dev page: `avatar/pixellab_test.html`. Reports: `pixellab/RAPORTTI.md` (phase 1), `pixellab/RAPORTTI_VAIHE2.md` (phase 2).
