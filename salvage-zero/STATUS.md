# STATUS — SALVAGE ZERO

_Last updated: 2026-12-12_

## Done

- Pipeline: Rojo build + Open Cloud upload works; owner tests on iPhone.
- **Slice 1 uploaded (place version 6), not yet play-tested by the owner:**
  - Zone 1 base + corridor + Zone 2 warehouse, built from code.
  - Day/night loop (150 s day, 90 s night, 30 days), station lights dim at night.
  - Oxygen (drains outside the base, refills inside) and hunger; team stock of
    scrap, food and O2 canisters.
  - 12 supply crates in the warehouse, refilled every morning.
  - Ship repair (10 scrap = 1%), launch at 100% = win; day 30 ends = lose; auto restart.
  - Night creatures that chase through the doors; HIT button to fight; +2 scrap per kill.
  - Phone HUD and an on-screen error overlay.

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
