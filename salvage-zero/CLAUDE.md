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

## 3D models

- Build with a Python script in `art/` (`pip install trimesh numpy`) into `art/build/*.glb`,
  with named parts (the game colors parts by name).
- Upload: `POST https://apis.roblox.com/assets/v1/assets` (multipart: `request` JSON with
  `assetType: "Model"` and `creationContext.creator.userId: "12098859213"`, plus
  `fileContent=@file.glb;type=model/gltf-binary`), then poll `assets/v1/operations/{id}`
  for the `assetId`. Load it in game with `InsertService:LoadAsset(id)` on the server.

## Rules

- Mobile first: every action must work with touch (ProximityPrompt or HUD
  buttons). Keyboard shortcuts are extras.
- There is no way to run the game here. Before every upload run
  `stylua --check src` (syntax check), and keep the on-screen error overlay in
  `Hud.client.luau` so the owner can report runtime errors from a phone.
- Tuning numbers live in `src/shared/Config.luau`.
- UI copy is English for now (see Pending decisions in STATUS.md).
- Update `STATUS.md` before ending a session. Commit messages: `SZ: short description`.
