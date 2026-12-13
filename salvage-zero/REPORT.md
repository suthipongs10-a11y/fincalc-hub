# REPORT — SALVAGE ZERO test and fix log

Newest entry first. **Seen** = observed while the game ran in Studio. **Guess** = worked out
from the code or from numbers, not seen.

## 2026-12-13 — Build 33: 10-day run rework (written by the PC session, finished and uploaded by the cloud session)

**Not tested in game.** The PC session wrote this and ran out of usage before testing; the
cloud session read all of it, checked it (`stylua --check`, `selene`: 0 parse errors, no
undefined names, every `Config.*` key exists), made two small fixes and uploaded version 33.

What is in it:
- Run: 10 days (75 s day, 60 s night, about 23 minutes). Repair 12 scrap = 1%.
- LAUNCH starts a 40 s countdown with alien waves (also by day). Cloud fix: if the whole
  team is knocked out at once, the launch is aborted and must be pressed again.
- Nights: waves every 12 s that crawl out near the players (22-32 studs), wave size and
  cap grow per day and per extra player. Boss on nights 5 and 10.
- No free health regeneration (heals 1/s in the base by day, 30% at dawn, medkit).
  Death: team drops 25% of its scrap, respawn 8 s. Oxygen drains 1.3/s outside; crates
  rarely give food/O2 (10% each); start with 2 food and 1 canister.
- Daily events (new `src/server/Events.luau`), one a day, two from day 6: meteor shower
  (red warning circles, 30 damage, chunks worth 6 scrap), rogue security robot, survivor
  escort (35 scrap + food + O2), supply drop, oxygen leak, egg rush. HUD banner + objective.
  Cloud fix: a meteor landing after nightfall no longer leaves a chunk.
- Pets zap the nearest alien every 1.5 s (10/16/24/34 damage by rarity).

Not built from the brief: trader ship event, secret room event.

To test first (PC session or owner): a full 10-day run for script errors; can one player
reach 100% by day 8-10; is oxygen at 1.3/s too harsh for a full Cargo Bay trip; survivor
walking through the doors; robot staying in the Cargo Bay; launch countdown and abort.

## 2026-12-13 — Build 29: fixes for the build 20 test findings (cloud session)

**Not tested:** written and published from the cloud session, which cannot run the game.
Only `stylua --check src` passed. Everything below is unseen until the next Studio test.

- HOW TO PLAY panel no longer covers the trader panel: opening one closes the others.
- Creatures stop about 3 studs off the player, each on its own side (random `Angle`), so they
  surround instead of piling onto the player's spot.
- Boss scale 2.6 -> 1.8 (fits the doors), reach 1.5; brute 1.6 -> 1.4 to keep them apart.
- Boss body and legs are gold now (the purple skin texture is dropped for the boss).
- A hatched pet that every player already owns pays the team 20 scrap (`DUPLICATE_SCRAP`).
- Pet saving is skipped in Studio, so the DataStore errors no longer fill the red line.
- Version numbers jumped from 20 to 28: Studio saves during the PC tests took 21-27.
  `Config.BUILD` is 29 to match the published version.

**Not changed (owner's decisions, see section 2 and 3 below):** idle second half of the day,
harmless nights, free death, surplus food and oxygen, the 30-day limit never mattering.

## 2026-12-13 10:46 — Build 20: bot play test (2 days and 2 nights, then night 5 boss)

**How it was tested:** PC session, Roblox Studio play test driven by code through the Studio
MCP. A client-side bot walked the character with `Humanoid:MoveTo` and pressed the real
ProximityPrompts. It opened crates, took eggs and the pedestal canister, went back to the base,
bought at the trader, repaired the ship, ate when hunger was under 45, and pressed HIT when an
alien came within 12 studs. A server script logged the state every 5 s and every hit taken.
Days 1-2 ran at the real lengths (150 s day, 90 s night). For the boss, `Main` was patched in
the Studio place only to start at day 5 with a 25 s day. The patch was removed afterwards and
the place matches `src/` byte for byte again. Nothing was published.

### 1. Broken or errors

- **Seen: no script errors.** The only red text came from the DataStore, which happens only in
  Studio:
  - `DataStoreService: StudioAccessToApisNotAllowed: Studio access to APIs is not allowed. API: GetAsync, Data Store: SZPets_v1`
  - `DataStoreService: StudioAccessToApisNotAllowed: Cannot write to DataStore from studio if API access is not enabled. API: SetAsync, Data Store: SZPets_v1`
  - `Pet save failed: 403: Cannot write to DataStore from studio if API access is not enabled.`

  The live game does not have this problem. In Studio it fills the red error line on the HUD.
- **Seen, working:**
  - all 12 crates (one tap each, lid and toast)
  - eggs go to the incubator and hatch at dawn ("Moss Egg hatched! Mossling joined your collection")
  - pedestal canister
  - trader purchases (blade level 1 cost 15, level 2 cost 30)
  - ship repair (88 scrap gave +7%, 3 scrap left)
  - supply drop event (+25 scrap, +1 food)
  - eating, kill scrap
  - boss on night 5 with 660 HP, boss bar, boss kill
- **Seen, a hatched egg can be wasted:** on night 2 a second Ember egg hatched as
  "Emberpup (already owned)" and gave nothing. It took one of the 3 incubator slots for a night.
- **Seen in an earlier test today, still open:**
  - the HOW TO PLAY panel draws over the trader panel
  - all aliens pile onto the player's exact spot, so the boss hides the character
  - the boss is bigger than the doors
  - the boss body is not gold

### 2. Balance numbers (seen in the logs unless marked)

| What | Seen |
|---|---|
| Crates per day | 12 crates, 4-9 scrap each: 88 scrap on day 1, about 75 on day 2 |
| Night kills | +32 scrap on night 1, +32 on night 2 (about 16 kills a night) |
| Ship progress | 7% on day 1 and 7% on day 2 (after buying a blade level each day) |
| Damage taken, nights 1-2 | 6 hits of 6 HP in 180 s. Health regenerates, so it never fell below 94 |
| Oxygen | lowest 68. Canisters went 1 → 11 without being used |
| Food | 2 → 9 in two days, 2 eaten. Surplus about +3.5 a day |
| Boss, night 5, blade level 3 | Boss went 660 → 44 in 6 s, then the player died (5 hits of 18). Respawned 6.5 s later and finished it. Night income +68 scrap |
| Boss, night 5, no upgrades | Player died at boss 380/660, respawned, killed it 15 s later |

**What the numbers mean (guess, from the numbers above):**
- **Oxygen and food are not a threat.** O2 canisters, food, and the medkit at the trader have no
  reason to be bought, because health refills by itself and the team ends up with spares.
- **Nights 1-2 are not dangerous.** Only 2-3 aliens at a time (`maxCount` = 3 + day/2), each
  hit is small, and health comes back between hits.
- **The boss does not threaten the run.** Dying costs only a 6 s respawn next to the boss, so
  every player beats it by dying once and coming back. Its damage (18 a second) is the only
  real danger in the game so far.
- **The 30-day limit never matters.** About 110 scrap a cycle is about 11% of ship a day, so
  the ship is ready around day 9-10, after about 40 minutes. The LOSE outcome (day 30) cannot
  happen to a player who repairs.

### 3. When the player has nothing to do (seen in the bot's timings)

- **Second half of each day:** the whole Cargo Bay (12 crates, eggs, canister) takes about
  40 s. With walking, trading and repairing, everything is done about 65 s into a 150 s day.
  On day 2 the bot stood idle for **86 s (57% of the day)** until night.
- **Nights:** the player waits in the base while aliens walk about 110 studs from the Cargo
  Bay, and at most 3 are alive. There is a kill every 5-6 s, with standing still in between.
  Little danger, little choice.
- **Pets after hatching:** nothing to do with them except equip them. A duplicate egg gives
  nothing.
- **Guess:** once the ship is ready (around day 10) players can launch right away, so nothing
  is planned for days 11-30.

### Fixed in this session
- Nothing (report only, as asked).

### Not fixed yet
- Everything in sections 1-3.
