# Snowstorm Avatar Engine – progress

Updated: 2026-12-07 (2) · Specs: "COMPLETE AVATAR ENGINE MASTER IMPLEMENTATION", "SPRITE PRODUCTION SOLUTION"
Restore point: branch `avatar-restore-2026-12-07` (mattsmatias/snowstrom-client, commit 7271a39)

## Real completion
| Measure | Value |
|---|---|
| Approved drawn PNGs (game size) | 183 (95 body/face parts + 87 garment pieces + snowball) |
| Missing PNGs (delivery list) | 631 (body 290, garment 292, faces 45, items 4) |
| Graphics completion | **22.5 %** (183 / 814) |
| Animations that render with real parts in all 8 views | 1 of 19 (idle) |
| System marked production-ready | **No** – see "Blockers" |

## Done (engine – works with the approved art)
- Modular body: 14 parts, joints, depth order, depth rules, body masks, mask cleaning
- 8 views: S/SE/E/NE/N drawn, SW/W/NW mirrored, S/N arms and hands mirrored; idle head turns ±1
- FigureData / FigureMap / figure strings: categories, ids, palettes, rarities, unlock types, ownership, LTD serials, compatibility, old strings
- Colour: 7 skin tones, hair palette, 2 colour regions per garment (protected outlines, logos, badges), rare colours, colour ownership
- Expressions: system and data (9 expressions → eyes/brows/mouth); neutral works, 8 wait for drawings
- Hand items: grip, anchor, depth, visibility, release frame; snowball works; cocoa and basketball wait for drawings
- Action combinations: layers, controlled parts, priority, compatible and blocked actions, head turn, interrupt and resume
- Avatar Generator in Avatar Studio: every parameter of spec 12, 1×/2×/4×/8× PNG, 8-view preview, playback
- Sprite templates and production pack (631 × template/guide/blank), tracking workbook
- Automatic QA `SAVPARTS.qa()`: 228 checks, 0 failures (2026-12-07)
- **New:** back-fill system: `fixes/<mode>/<base|garment>.<variant>.png` → `<part>_backfill.png`, drawn behind every part of its
  layer, so approved pixels never change. First fixes: torso E (body 159 px, parka 245 px). The side behind the arm was empty, so
  every pose with a moving arm had a hole. Verified: idle unchanged (QA 228/228), arms removed → torso whole, tint works.

## Sprite production (2026-12-07)
- **Pixel Sprite Editor** (Avatar Studio → Pixel Sprite Editor, `sprite_editor.js`):
  - layers: body part, garment piece and body mask, side by side
  - tools: pencil, eraser, fill, picker, paste; undo/redo; restore the original
  - approved palette only (`data/Palette.json`, outline #1b2235), pixel grid, joint, faint idle figure as context
  - mirror around the joint, or start from the mirrored counterpart
  - copy pixel areas from any approved part, garment piece, idle figure or pose reference
  - live whole figure (bare/dressed) and animation playback 1×–8× (nearest-neighbour preview, never stored as an original)
  - fit view (body showing through the garment = magenta)
  - automatic checks before approval: size, alpha 0/255, palette, joint, fit
- **Batch Production**: every deliverable in production order (P0 fixes → P1 walk, run, pickup, carry, aim, throw → P2 → P3;
  body part before its garment piece), live status (missing / waiting for approval / approved) and the real completion %.
  After approval it lists the matching garment pieces and animations.
- **Saving**: drafts go live in the engine at once (PartLibrary/GarmentParts drafts, browser). Export ZIP → `python3 tools/import_drawn.py`
  → `tools/part_split.py` (registers, packs the atlas) → `tools/part_plan.py`. Tested round trip. A drawn part that is not approved
  stays on the delivery list (status `drawn`). Game-size PNG is the production asset; no original-size version is needed or claimed.
- Hand items (cocoa, basketball) are not body parts: Sprite Import.

## Garment templates (2026-12-07)
`data/GarmentTemplates.json` holds the templates:
- approved geometry: tpl_parka, tpl_cargo, tpl_mittens, tpl_sneakers, tpl_beanie, tpl_hair_messy
- planned (new silhouettes, need their own pieces): hoodie, t-shirt, sweater, jeans, shorts, gloves, winter boots, cap

Each template lists:
- pieces (GarmentParts lib), joints, views and mirrors, pose variants
- body masks, shading (the drawn luminance) and colour regions
- pattern layer: a piece-local tile, so it moves with each piece in every view and pose
- logo layer: an anchor on each piece's own protected badge
- protected outline

FigureData sets carry `template`, `pattern` and `logo`. Parka variants on tpl_parka, with no new sprites:
ch-300 white, ch-301 black, ch-302 red, ch-303 blue, ch-304 two-tone (blue/yellow), ch-305 Snowstorm pattern + crown logo (LTD 500).
The renderer (parts.js) applies the pattern and logo per piece, inside the colour regions; the protected outline stays.
Tested in S/E/W stand and E aim. Walk and throw miss their body anatomies and show them as missing, with no stand-ins.

## Graphics count (8 views, 2026-12-07)
| | Approved | Fix | Draft | Missing | Shared | Mirrored |
|---|---|---|---|---|---|---|
| Body + face variants | 101 | 2 | 6 | 327 | – | 238 |
| Garment pieces (test outfit) | 96 | – | 6 | 287 | 10 | 217 |
| Hand items | 1 | – | – | 4 | – | 2 (+3 hidden) |
To deliver: **632** = 2 fixes + 333 body/face (6 drafts included) + 293 garment pieces (6 drafts included) + 4 items.

Earlier figures:
- 631: V2
- 623: the aim on the idle torso and face
- 750 in the Nitro study: 5 drawn views only, approved + missing; not a delivery count
- 632 now: +9 for the far foot of the aim step (footL.*.flat_fwd and its sneaker in 5 views)

## Garment production with templates (own drawings per silhouette, 8 views, mirrors excluded)
Test outfit, measured: parka 148, cargo 109, mittens 35, sneakers 51, beanie 23, hair 23.
Planned templates estimated from their closest measured silhouette:
- hoodie, t-shirt, sweater = 148 each (parka)
- jeans, shorts = 109 each (cargo)
- gloves = 45 (mittens without sharing)
- boots = 51 (sneakers)
- cap = 23 (beanie)
All 14 templates: 1170 sprites, average 83.6 per silhouette.
| Garments | One silhouette each (now) | Templates, all fit the 14 | Templates, +1 silhouette per 10 garments |
|---|---|---|---|
| 10 | 836 | 836 (if all 10 differ) | 836 |
| 50 | 4 179 | 1 170 | 1 588 |
| 100 | 8 357 | 1 170 | 2 006 |
| 500 | 41 786 | 1 170 | 5 349 |
A variant on an existing template needs a FigureData entry only (colours, pattern, logo, rarity, price, unlock, LTD).
The body parts (333 to deliver) are needed once, whatever the number of garments.

## Snowball aim, E view (2026-12-07) – drafts, not approved
- **Pose:** the approved idle head, face, skin and upright torso + pelvis (owner's decision). The aim frames also set
  shoulderL/hipL forward (`joints` in the action frame).
- **Body parts:** the limbs are cut pixel for pixel from the approved aim drawing snow_aim_e_00 and attached to the idle body.
  - armR.e.throw_windup, handR.e.grip_ball (ball removed, cup closed, `anchors.snowball` = where the ball sits)
  - armL.e.aim_point, handL.e.open, legL.e.step_fwd
  - footL.e.flat_fwd = the approved footR.e.flat, same anatomy and view
- **Engine fixes:**
  - a drawn limb carries its child joints (arm → wrist, leg → ankle)
  - a far limb whose joint the idle drawing does not show uses the near side's joint
  - hand items use the hand's own anchor
- **Garments:**
  - Auto Fit drafts: parka sleeves for both arms, mittens for both hands, cargo leg
  - sneaker for the far foot: a copy of the approved near-foot piece
- **Verdict:**
  - The bare aim pose works (arms and hand in the approved drawing style).
  - The dressed drafts work technically (no missing parts, no skin showing, removal and tint work, the ball sits in the hand).
  - They are not the approved style: the sleeves lack quilting, cuffs and puffiness, the back sleeve is a plain wedge, and the
    mittens and the cargo leg are shapeless.
  - All are drafts (`drawn.approved = false`) and stay on the delivery list.
- **W:** the mirror of E swaps sides, so a right-handed throw in W needs E far-side variants
  (armL.e.throw_windup, handL.e.grip_ball, armR.e.aim_point, handR.e.open, legR.e.step_fwd, footR.e.flat_fwd). They are not drawn,
  so W shows them as missing, with no stand-ins.
- **Delivery list now:** 632 PNGs. The aim uses the idle torso and face, so twist_back, squint and angry are no longer needed for it;
  6 + 5 drawn drafts are still listed.

## Idle E dressed: the last 2 pixels (exact cause)
Whole sprite vs modular, dressed idle E. Both pixels are body-outline pixels at a garment edge, decided by the automatic
body-mask cleaning in tools/part_split.py:
- (23,70): back outline of the bare torso just below the parka hem. The approved drawing shows it; the cleaning hides it as a
  crumb under 6 px that the garment cuts off.
- (36,102): outline of the bare far foot next to the sneaker. The approved drawing hides it; the cleaning gives it back
  because it sits between two visible pixels.
Bare idle and every other view are pixel-identical; QA accepts body-only differences (228/228). Removing these two needs
per-pixel mask exceptions, which only these two pixels would use.

## Auto Fit Garment (2026-12-07, Pixel Sprite Editor)
`data/GarmentFitProfiles.json`: profiles slim / regular / oversized / winter_jacket / cargo_pants / gloves / shoes / headwear, with
thickness and cover per garment and part.
How it works:
- grows the body silhouette by the garment thickness (whole pixels) and draws the outline #1b2235
- carries the colours from an approved piece of the same garment and part, by position across and along the limb
- makes the body mask
Drafts are never approved automatically.
Leave-one-out test on the approved pieces: each piece is fitted around its approved body part, with colours from another view.
| Garment | Pieces | Silhouette IoU | Exact colour | Skin through |
|---|---|---|---|---|
| parka_white | 24 | 0.46 | 4 % | 0 |
| cargo_black | 22 | 0.70 | 14 % | 0 |
| mittens_black | 11 | 0.32 | 18 % | 0 |
| sneakers_white | 14 | 0.46 | 6 % | 0 |
| beanie_navy | 8 | 0.55 | 3 % | 0 |
| hair_messy_black | 8 | 0.71 | 7 % | 0 |
Verdict: a usable starting block (right frame, joint, outline, coverage, palette, no skin showing), but not the approved style.
Quilting seams, cuffs, puffy shape, the badge, hair strands and the beanie knit are not reproduced. Every draft needs finishing by hand.

## Back-fills done
| Part | Pixels | Note |
|---|---|---|
| torso.e.upright (body / parka) | 159 / 244 | side behind the arm |
| torso.se.upright (body / parka) | 82 / 182 | both sides behind the arms |
| torso.ne.upright (body / parka) | 140 / 242 | both sides + hem corner |
| pelvis.se.stand / pelvis.ne.stand | 61 / 64 | shorts behind the hands |
| S, N | 0 | arms at the sides, outlines intact |
A parka back-fill is kept only where the parka's own sleeves hide it in the approved drawing, so idle stays pixel-identical.
Left open: 14 px (SE) and 20 px (NE) of parka side lie under the bare hand in the approved drawing. Filling them would hide the
hand when the jacket is worn without mittens, so they wait for the sleeve/torso drawings.
Scan of all other parts (S/SE/E/NE/N): no enclosed holes. The open edges are joint seams covered by the neighbouring part.

## Reuse of approved art (measured, tools/reuse_report.py)
- 40 approved animation frames, best whole-pixel match with the idle parts: legR 83 % (snow_pickup_e_00), head 77 %, torso 64 %.
  The cut threshold is 90 %, so no frame can be cut into parts without changing the anatomy.
  - 18 frames: three-quarter angle, not the idle profile
  - 21 frames: older drawing style
  - 13 frames: item drawn into the hands
- They are useful as copy sources: the editor can copy pixel areas from them (e.g. a hand shape or a shoe sole) into a new part.
- Mirroring already in use: SW/W/NW, S/N arms and hands. S/N legs and feet differ in shading (77–95 %), so they are not mirrored.
- 7 anatomy merges and shared mittens already applied (−185 files). No further reuse found without loss of anatomy or quality.

## Measured performance (headless Chromium 158, 2 cores, software rendering, idle compose)
| Avatars | Cold compose | Per avatar | Cached | Draw 1 frame (128×220 each) |
|---|---|---|---|---|
| 1 | 10 ms | 10 ms | 0 ms | 0.04 ms |
| 10 | 71 ms | 7.1 ms | 0 ms | 0.2 ms |
| 25 | 117 ms | 4.7 ms | 0.1 ms | 0.13 ms |
| 50 | 189 ms | 3.8 ms | 0.1 ms | 0.2 ms |
| 100 | 307 ms | 3.1 ms | 0.2 ms | 0.35 ms |
Memory: `performance.memory` is not available in this browser – not measured. Not tested on a real phone.

## Blockers (honest)
1. **Missing art (631 PNGs).** New body parts, garment variants, faces and items must be drawn at the approved quality.
   Programmatic pixel drawing was tried on 2026-12-07 (arm windup, grip hand). The result was clearly below the approved art, so it was
   rejected and not integrated. Programmatic work is used only where it reaches the approved level: filling hidden pixels from the
   part's own colours and structure (back-fills).
2. **Original-size (1024×1720) versions** of new parts cannot be made without scaling (forbidden). Back-fills: game size only, `masterPending`.
3. **Game integration (spec 16)** is gated on "avatar system and test outfit pass QA in all animations". That needs blocker 1 solved.
   Not started on purpose. The game, lobby and arenas are unchanged.

## Next steps (in order)
1. Produce the first test pack (6 parts) in the Pixel Sprite Editor → approve → export → import → contact sheets.
2. P1 in Batch Production order: walk → run → pickup → carry → aim/throw (body parts, then garment pieces).
3. Close the 14 + 20 px parka gaps when the matching sleeve drawings exist.

## Fixes made
- 2026-12-07 torso.e.upright back-fill (body + parka_white), regions = primary/protected, master pending
- 2026-12-07 torso.se/ne.upright, pelvis.se/ne.stand back-fills (tools/backfill_rows.py); garment back-fill limited to what the garment's own pieces hide
