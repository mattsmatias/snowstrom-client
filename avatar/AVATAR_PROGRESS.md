# Snowstorm Avatar Engine – progress

Updated: 2026-12-07 · Spec: "SNOWSTORM – COMPLETE AVATAR ENGINE MASTER IMPLEMENTATION"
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
1. Possible back-fills: SE/NE torso edges cut at the arm (body + parka), check S/N/legs/feet the same way.
2. When the artist delivers the first test pack (6 parts): import, validate, contact sheets.
3. Then P1 walk → run → pickup → aim/throw, as the art arrives.

## Fixes made
- 2026-12-07 torso.e.upright back-fill (body + parka_white), regions = primary/protected, master pending
