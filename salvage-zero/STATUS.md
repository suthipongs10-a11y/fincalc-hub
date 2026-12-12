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

- **3D model pipeline works and is confirmed by the owner's screenshots:** part names and
  colors survive the import. Lighting was toned down after the owner said version 8 was far
  too bright; version 9 brightness is approved ("สว่างพอดีแล้ว").
- **Crawler v2 (asset `118875360532278`) uploaded in version 10, not yet seen by the owner:**
  spider-like alien with arched legs, skin texture, glow sacs, bone spikes and mandibles.
  Unknown until the owner looks: whether the skin texture came through the import.
  A display specimen stands on a pedestal in the base.

- **Prop models uploaded in version 11, not yet seen by the owner** (owner asked for the ship,
  supply crate and decorations after seeing the crawler pipeline): escape ship, supply crate,
  oxygen tanks, control console, barrel, life-support generator, cargo container. Built by
  `art/models.py`, asset IDs in `src/server/Models.luau`, placed by `World.decorate`.
  The block ship and block crates remain as the fallback if a model fails to load.
  Unknown until the owner looks: whether the hex colors in part names survive the import,
  model orientation, and prop positions.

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
