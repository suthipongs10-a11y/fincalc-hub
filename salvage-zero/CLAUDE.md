# CLAUDE.md — SALVAGE ZERO (30 Days in Space)

A Roblox co-op survival game (1–4 players): survive 30 days on a derelict space
station and repair the escape ship. Parked in the `fincalc-hub` repo; it has
nothing to do with FinCalc Hub or the other games here. Read this file +
`STATUS.md` only.

## How this project works (no Roblox Studio needed)

- The owner directs the work from a phone and tests in the Roblox mobile app.
- All code is Luau under `src/`, assembled into a place file by **Rojo**
  (`default.project.json`). The map is built from code at server start
  (`src/server/World.luau`), not placed by hand.
- `scripts/publish.sh` builds and uploads through Roblox Open Cloud
  (Place Publishing API) to Universe `10785786727`, Place `127016372037695`.
  The API key lives as a network secret on the `fincalc-hub-roblox` cloud
  environment (header `x-api-key` for `apis.roblox.com`); never put it in the repo.
- **Studio must not have the place open** during an upload ("Server is busy").
- Tools: `cargo install rojo --locked`, `cargo install stylua --locked --features luau`.
  GitHub release downloads are blocked in the cloud session, so install from crates.io.

## Art direction (owner's concept art)

`art/concept/01..10-*.jpg` are the owner's concept images (downsized) and the visual target:
chunky, blocky sci-fi with chamfered edges; palette of orange + warm grey + white with cyan
glow accents (green for safe/heal, purple for alien, red for danger); orange supply cases,
cyan cube canisters, yellow railings and hazard stripes, a ringed planet outside.
Zone order in the art: Home Hangar, Cargo Bay, Medical Bay, Research Lab, Robot Factory,
Alien Nest, Meteor Storm (event), Boss Raid (event), Reactor Core, Return to Earth (ending).
The owner's rule: anything that moves (doors, cranes, arms, lids, engines, creatures) is
built as its own model or part so it can be animated.

## 3D models

- Home Hangar set (ship, case + lid, lockers, stall, crane, planet, ...) lives in
  `art/hangar.py`; older props in `art/models.py`. Run `python3 art/hangar.py [names]`.
- Props live in `art/models.py` (part names carry color and material:
  `<Label>_<RRGGBB>[_Neon|_Metal|_Shiny]`); the game side is `src/server/Models.luau`
  (asset IDs, sizes) and `World.decorate` (placement). The crawler has its own script.
- Each model is a Python script in `art/` (`pip install trimesh numpy pillow scipy`) that
  writes `art/build/<name>.glb`: Y up, front is -Z, feet on Y = 0, parts named so the game
  can color them (Body, Legs, Eyes, Glow, Bone). A part may carry a texture instead.
- **Look at it before uploading:** `cd art/preview && npm install`, then
  `node art/preview/shot.js art/build/<name>.glb out.png` renders three views in headless
  Chromium. Keep the approved render in `art/previews/`.
- Upload with `art/upload.sh art/build/<name>.glb "Display Name"` (Open Cloud Assets API,
  creator user `12098859213`); it prints the asset ID. Load it in game with
  `InsertService:LoadAsset(id)` on the server, and move models with `Model:PivotTo`
  (welded parts did not follow an anchored root).
- No AI 3D generator is available: the owner's Higgsfield account had 0.1 credits on
  2026-12-12. Models are therefore built from code (stylized low-poly).

## Rules

- Mobile first: every action must work with touch (ProximityPrompt or HUD
  buttons). Keyboard shortcuts are extras.
- There is no way to run the game here. Before every upload run
  `stylua --check src` (syntax check), and keep the on-screen error overlay in
  `Hud.client.luau` so the owner can report runtime errors from a phone.
- Tuning numbers live in `src/shared/Config.luau`.
- Set `Config.BUILD` to the version number the upload will get; the HUD shows it bottom
  right, so the owner can tell a stale server (Roblox keeps old servers running).
- UI copy is English for now (see Pending decisions in STATUS.md).
- Update `STATUS.md` before ending a session. Commit messages: `SZ: short description`.
