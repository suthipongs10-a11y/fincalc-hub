# STATUS — SALVAGE ZERO

_Last updated: 2026-12-13_

## PC test of build 72 (2026-12-13)

No HUD error, toasts queue in order, all new toasts read as Thai. One note: repeated toasts
queue and can delay an important one by about 9 s. Details in the top entry of `REPORT.md`.
Studio is closed.

## PC test of build 69 (2026-12-13)

Aliens stay in the player's room: brute and boss no longer cross the Medical Bay wall, and
none spawned in another room in four nights, including the boss night. Details in the top
entry of `REPORT.md`. Studio is closed.

## PC test of build 66 (2026-12-13)

Aliens stay out of the outer walls and still surround in the open. Brutes and bosses still go
through the wall between the Cargo Bay and the Medical Bay and get stuck in the door; aliens
also spawn in the locked Medical Bay when the player stands by a wall. Two one-line ideas in
the top entry of `REPORT.md`. Studio is closed.

## PC test of build 63 (2026-12-13)

Turrets now shoot aliens next to a wall and still do not shoot into another room or the
corridor. Left: an alien standing just inside the wall (player flush against it) is ignored.
Details in the top entry of `REPORT.md`. Studio is closed.

## PC screenshots of build 60 (2026-12-13)

The stall, socket A and rack label fixes look right (`shots/b60-*`). New: turrets ignore
aliens within 3 studs of a wall in their own room (side effect of the through-wall fix); for
the cloud session. Studio is closed.

## PC test of build 57, turrets and blaster (2026-12-13)

**The published build 57 has a broken HUD** (`string.format` error). Fixed in `src/`; the
cloud session needs to upload again. With the fix: turrets, blaster and new-run reset pass.
Socket (16, -14) is inside the crane post, the trader stall faces the wall, and turrets delay
the ship (bot: 100% on day 10, was day 7). Screenshots in `shots/`; details in the top entry
of `REPORT.md`. Studio is closed.

## PC test of build 54, Medical Bay (2026-12-13)

One player in Studio: all seven items in the report pass. Fresh-save bot run won with the
ship at 100% on day 7 (earlier runs: day 9-10) - the Medical Bay makes the game easier.
Details in the top entry of `REPORT.md`. Studio is closed.

## PC test of build 49 (2026-12-13)

One player: spawn, knock-outs, shared lives, dawn revive, run end, boss +1 life and the
trader/pet leftovers all pass; no script errors in about 3 h of bot play. Not tested: two
players. To watch: Repair presses sometimes did nothing for the bot (cause unknown). Details
in the top entry of `REPORT.md`. Studio is closed.

## Direction agreed with the owner (2026-12-13)

The owner asked what Roblox players prefer and agreed to **favor things to do over prettier
objects** ("เราจะทำไปตามแนวทางที่คุณแนะนำ"). The current art level is enough. Priorities, in order:

1. **Fix what is broken first.** Builds 16-20 were never seen running; check them in Studio
   (creature kinds, sounds, knockback, shop panel, upgrades, boss night, daily events).
2. **Deeper eggs and pets** (the main hook): more kinds, special rare variants, pets that
   help in a fight.
3. **Shorter runs:** 30 days is about 2 hours. Aim for 15-20 minutes a run, or let players
   leave and rejoin mid-run. The owner has not yet chosen which.
4. **Permanent progress across runs** beyond pets (coins or permanent upgrades).
5. **Multiplayer:** never tested with more than one player; no 4-player cap is set.

Features should link into one loop (loot -> upgrade -> survive longer -> better eggs), not
sit side by side. The cover image and icon should still look good (use the concept art).

## Two sessions work on this branch

- **Cloud session** (owner's phone): can publish to Roblox (API key is on the cloud
  environment only), cannot run the game.
- **PC session** (Claude Code on the owner's Windows PC, `Roblox_Studio` MCP connected
  2026-12-13): can run the game in Studio and read the console, cannot publish.
- Use one at a time. Before starting: `git pull`. When done: commit and push. Do not publish
  from Studio and do not hand-edit the place: the next upload from code overwrites it.
  While Studio has the place open, cloud uploads fail ("Server is busy").

## Latest (2026-12-13, PC session): build 34 tested for full runs, tuned, two events added, NOT uploaded

Details and tables are in the top entry of `REPORT.md`. The code in `src/` is newer than the
live build 34: **the cloud session must upload it** (set `Config.BUILD` to the new version).

- **Seen in Studio (bot runs at real day lengths):** build 34 as uploaded reached only about 9%
  ship a day (not winnable by day 10) and night 1 took 81 of 100 health. After tuning, two full
  runs were won on day 9 and day 8 with 0 knock-outs and no script errors; every event type, the launch
  countdown, launch abort, boss nights 5 and 10, the LOSE ending and the restart were seen working.
- **Numbers now:** day 90 s, night 60 s (about 25 minutes a run), repair 10 scrap per 1%, oxygen
  1.1/s outside, 2 aliens a wave on night 1 (late nights unchanged), two events a day from day 4,
  crate O2 chance 5%, meteor chunk 5 scrap.
- **Fixes:** toast with a backing that stays clear of the buttons, Thai toasts, a full incubator
  turns an extra egg into 8 scrap, the alien cap grows with the player count, the HUD no longer
  shows "Day 2, Night" at dawn, prompts that stand close together all show their button.
- **Still unseen:** 2-4 players, the HUD on a real phone, anything on a Thai-language phone.
- **Added later the same night (also not uploaded):** two new daily events. Trader ship: a
  shuttle hovers in the hangar for a day with three one-time offers (hull plates +5%, rare egg,
  field kit, blade level). Secret room: a wall panel in the Cargo Bay with a glowing purple seam
  opens onto a hidden cache (+40 scrap and a rare egg). Both seen working in Studio with one
  player, no errors; no full 10-day run with them in the pool yet (second entry of `REPORT.md`
  from the top is the balance run, the top entry is this).
- **Pet levels (also not uploaded):** hatching the same kind again adds a copy; 3 copies =
  level 2, 6 = level 3, zap damage x1.5 / x2. Owning 3 kinds gives +10 max health, all 6 kinds
  makes the pet zap twice as fast. Seen working in Studio; saving the new format could not be
  run there (no DataStore in Studio) and must be checked on the live game.
- **Crew rank (also not uploaded):** every run pays XP (1 per day reached, +10 for a win),
  kept on the account; each rank above 1 gives the team +4 starting scrap. Seen working in
  Studio for a lost run; saving could not be run in Studio.
- **Run 5 (everything above, real day lengths, bot): WIN on day 9, 0 knock-outs, no errors.**
  The new events and the rank bonus did not move the win day.
- **Not done: multiplayer test and the 4-player cap.** The PC session's tools start only a
  one-player test. Someone has to start a 2-4 player test by hand in Studio (Test tab,
  Clients and Servers), and set the server size to 4 in the place settings on the Roblox site.
- Next: upload (cloud session), owner's phone run, then `NEXT.md` task 7.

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

- **Egg and pet system v1 uploaded in version 12, not yet seen by the owner.** The owner
  agreed eggs should be the game's main hook ("คนน่าจะชอบนะสไตล์ไข่") and asked for many kinds.
  - 6 eggs / pets in `src/shared/Pets.luau`: Moss, Ember (Common), Frost, Void (Rare),
    Crystal (Epic), Star (Legendary); each pet gives one perk.
  - 2 eggs appear in the warehouse each morning; taking one sends it to the 3-slot incubator
    by the base's south wall; it hatches after 1-4 survived nights; every player in the
    server gets the pet. Pets are saved per account (DataStore `SZPets_v1`), follow the
    owner, and are equipped from the PETS button.
  - Models from `art/eggs.py`; preview in `art/previews/eggs_and_pets.png`.
  - Untested: DataStore saving, hatching, pet follow and the PETS screen have never run.

- **Concept art received (2026-12-12):** 10 images, saved downsized in `art/concept/`. The owner
  asked whether the game can get close to them. Answer given: shapes, palette and layout yes;
  painterly lighting, reflections and prop density no. Proposed next step: rebuild the base
  as the Home Hangar of image 01, after the owner confirms versions 10-12 look right in game.

- **Home Hangar rebuild uploaded in version 13, not yet seen by the owner** (owner said
  "ลุยต่อได้เลย" to rebuilding the base after concept image 01). 19 models from
  `art/hangar.py` (preview `art/previews/hangar.png`): new escape ship on a green landing
  ring, scaffold, suit lockers, banners, trader stall, yellow railings, lamps, kiosk,
  overhead crane, cyan canisters, toolbox, spool, cones, ringed planet. The base's north
  wall is now an open frame (invisible barrier) facing the planet; walls are warm grey with
  an orange band. Moving pieces are separate models: supply-case lid (swings open on loot,
  shuts at dawn, `World.setCrateLid`), trader bot (bobs), crane load (sways).
  Unknown until the owner looks: everything in versions 10-13 in game — orientation and
  position of each model, lid hinge direction, whether the planet shows at that distance.
  The trader stall and lockers are scenery only (no shop or suits yet).

- **Owner's screenshots of 2026-12-12 confirm versions 10-12 in game** (they were taken on a
  server still running version 12, so the Home Hangar is still unseen): crawler v2 stands
  correctly with its texture, prop colors survive, eggs appear in the warehouse, the
  incubator signs and the PETS screen work, no error text. Version 14 adds a build number
  on the HUD to spot stale servers.

- **Home Hangar confirmed in game by the owner's screenshots (build 14):** new ship, landing
  ring, scaffold, railings, crane, orange cases with lids, planet visible. Not yet shown in a
  screenshot: lockers, trader stall close up, a case lid opening.
- **Cargo Bay uploaded in version 15, not yet seen by the owner** (owner said "ไปต่อครับ"):
  warehouse dressed after concept image 02 with models from `art/cargo.py` (preview
  `art/previews/cargo.png`): tinted shipping containers stacked on the end walls
  (`Models.place(..., tint)` recolors `Tint_*` parts), tipped forklift, concrete barriers,
  green beacons, a canister floating over a pedestal, a gantry beam whose claw (separate
  model) travels back and forth, pillars with orange bands, hazard stripes at both doors.

- **Cargo Bay confirmed in game by the owner's screenshots (build 15).** Still not shown in
  any screenshot: a supply-case lid opening, the suit lockers.
- **Gameplay pass uploaded in version 16 while the owner slept, nothing in it seen in game
  yet** (owner chose "make it fun first" over building zone 3):
  - Three creature kinds (`Config.CREATURE_KINDS`): crawler, runner (small, fast, weak,
    green glow, from day 1) and brute (big, slow, 3x health, 2x damage, red glow, 3x scrap,
    from day 3). Same crawler model, scaled and re-tinted.
  - Combat feedback: swing / hit / death sounds (built-in `rbxasset://sounds/*`), floating
    damage numbers, knockback with a 0.35 s stun, a glow burst on death.
  - Trader stall works: prompt "Trade" opens a shop panel (`Config.SHOP`): food 6, O2
    canister 8, medkit (full heal) 12 scrap.
  - The canister floating over the cargo bay pedestal can be taken once a day (+1 O2).
  - Unknown until the owner plays a night: whether the built-in sounds play on iPhone
    (errors that mention "sound" are hidden from the red overlay), scaled creatures'
    height above the floor, knockback feel, shop panel layout on a phone.

- **How to play (version 17, not yet seen by the owner):** the owner said he was still
  confused about how to play. A HOW TO PLAY / "วิธีเล่น" button under PETS opens a 7-step
  guide (shown on joining; Thai when the Roblox language is Thai, with a TH/EN switch), and a
  one-line objective under the clock says what to do now. The rest of the HUD is English.
- The owner asked whether others can be invited: the experience is still Private; he was
  told to set it Public in Creator Hub (his decision, not done from here).

- **Bigger hangar (version 18, not yet seen by the owner):** after looking at another
  Roblox game the owner asked whether ours is too cramped ("ของเขาสวย ดูไม่รกดี หรือของเรามัน
  แคบไป"). Base enlarged from 70 x 70 to 110 x 96 (east wall and door unchanged), all walls
  raised from 14 to 20 studs (door openings stay 11.5), ship moved to the middle-west, props
  pushed to the walls, one railing pair and nothing else removed. Offered but not done: a
  sun-style key light with shadows, and textured surfaces.

- **Confirmed by the owner's screenshot (build 19):** opening a crate gives scrap ("+6 Scrap
  +1 O2", SCRAP 20), the case lid swings open, the objective line and HOW TO PLAY button show.
  His earlier "everything stays 0" was most likely the hold-to-open prompts; all prompts are
  now one tap, and one Repair tap spends all usable scrap.
- **Long gameplay batch (version 20, nothing in it seen in game yet)** after the owner said
  "ทำแบบยาวๆให้สนุกได้เลย":
  - Team upgrades at the trader for the current run: Sharper Blade (+8 damage) and Armor
    Plating (+20 max health), 5 levels each, cost 15 x (level + 1).
  - Boss on every 5th night (`Config.BOSS_EVERY`): giant gold crawler, 12x health, boss bar
    on the HUD, 30 scrap.
  - Daily events from day 2 (`Config.EVENT_*`): supply drop in the base (+25 scrap, +1
    food), oxygen leak (base stops refilling O2 until the red vent on the south wall is
    sealed), egg rush (4 eggs).
  - Still unverified from version 16: creature kinds, sounds, knockback, the shop panel.
- **Studio play test of build 20 (2026-12-13, through the Studio MCP, day/night sped up only
  for the test and restored):** no script errors. Works: shop (all 5 items, upgrade prices
  rise, armor max health kept after respawn, blade damage), runner/crawler/brute sizes and
  floor height, sounds load, damage numbers, kill scrap, boss HP, boss bar, boss kill +30,
  oxygen leak (vent, drain, seal), egg rush. Problems found, not fixed yet: the HOW TO PLAY
  panel covers the shop panel; all creatures pile on the player's spot, so the boss hides the
  character; the boss is wider and taller than the doors; the boss body is not gold.
- **Bot play test of build 20 (2026-12-13), details in `REPORT.md`:** 2 real days and nights
  played by code (crates, eggs, pedestal canister, trader, repair, supply drop, fighting), then
  a night-5 boss. No script errors. Main balance findings: oxygen and food never run short
  (11 spare canisters by day 2); nights 1-2 deal almost no damage; a solo player dies once to
  the boss but respawns in 6 s and kills it (death has no cost); about 11% ship a day, so the
  ship is ready around day 9-10 and the 30-day limit never matters; each day is finished about
  65 s into 150 s (86 s idle on day 2); duplicate eggs hatch into nothing.
  Still untested: sounds and layout on an iPhone, more than one player.

- **Build 29 (cloud session, untested):** fixes for the Studio test findings, listed in
  `REPORT.md`. The balance findings are waiting for the owner's decision.

## Not built yet (from the owner's design)

- Zones 3–7 (hospital, secret lab, robot factory, alien nest, station core) and unlocking.
- Random events still missing: meteors, survivor, secret room, rogue robots, trader ship
  (supply drop, oxygen leak and egg rush exist; the boss is a scaled crawler for now).
- Permanent progression beyond pets (classes, suits, blueprints, mothership upgrades,
  creature codex).
- Lobby / matchmaking for 1–4 players, monetization, retention hooks.

## Pending decisions

- UI language: English only, or English + Thai?
- Balance: tuned once from bot runs (see `REPORT.md`); needs the owner's feel on a phone.
