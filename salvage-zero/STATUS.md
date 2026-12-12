# STATUS — SALVAGE ZERO

_Last updated: 2026-12-12_

## Done

- Pipeline: Rojo build + Open Cloud upload works; owner tests on iPhone.
- **Slice 1 play-tested by the owner on iPhone (version 6): loads, HUD and crates work.**
  - Zone 1 base + corridor + Zone 2 warehouse, built from code.
  - Day/night loop (150 s day, 90 s night, 30 days), station lights dim at night.
  - Oxygen (drains outside the base, refills inside) and hunger; team stock of
    scrap, food and O2 canisters.
  - 12 supply crates in the warehouse, refilled every morning.
  - Ship repair (10 scrap = 1%), launch at 100% = win; day 30 ends = lose; auto restart.
  - Night creatures that chase through the doors; HIT button to fight; +2 scrap per kill.
  - Phone HUD and an on-screen error overlay.
- **Art pass 1 uploaded (version 7), not yet seen by the owner:** ceiling lamp beams with
  point lights (red at night), wall trims and neon accents, door frames, storage racks,
  metal crates, bigger ship with landing pad, planet and moon, bloom and color grading.
  Fixes from the owner's screenshots: map too dark by day; ship label showed through walls.

- **3D model pipeline works (version 8 uploaded, not yet seen by the owner):** models are
  built from code with `art/*.py` (trimesh → GLB), uploaded with the Open Cloud Assets API
  (`assetType: Model`, creator user `12098859213`; the API key has `asset:write`), and loaded
  at runtime with `InsertService:LoadAsset`. First model: the crawler (asset `100719675920821`),
  used for night creatures, with a display specimen in the base. Unknown until the owner
  looks: whether the import kept part names (colors), orientation and scale.

## Not built yet (from the owner's design)

- Zones 3–7 (hospital, secret lab, robot factory, alien nest, station core) and unlocking.
- Random events (meteors, oxygen leak, survivor, alien egg, secret room, rogue
  robots, trader ship) and a boss every 5 days.
- Permanent progression (classes, alien pets, suits, blueprints, mothership
  upgrades, creature codex) — needs DataStore saves.
- Lobby / matchmaking for 1–4 players, monetization, retention hooks.

## Pending decisions

- UI language: English only, or English + Thai?
- Balance: day length, repair cost and creature strength are first guesses.
