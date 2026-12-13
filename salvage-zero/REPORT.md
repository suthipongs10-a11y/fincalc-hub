# REPORT — SALVAGE ZERO test and fix log

Newest entry first. **Seen** = observed while the game ran in Studio. **Guess** = worked out
from the code or from numbers, not seen.

## 2026-12-13 — Build 75: repeated toasts are not queued (cloud session, untested)

From the build 72 test: a toast equal to the one showing, or to the last one waiting, is
dropped, so pressing a refused prompt six times no longer delays the next message by 8.8 s.
**For the PC session (small):** "Need N scrap" six times then another toast: the other one
shows within about 2 s; two different toasts still both show.

## 2026-12-13 — PC test of build 72, toast queue and Thai toasts (Studio, one player)

`Hud.client.luau` and `Config.luau` in the place matched `src/`. **All three asked checks PASS.**
No errors in the console.

1. **No HUD error at start: PASS.** HUD loaded, "build 72" shown.
2. **4 toasts fired at once: PASS.** All four, in order, about 1.8 s each and 3.8 s for the last.
   8 at once: the first, then 4 to 8; 2 and 3 are dropped (the limit of 5 waiting, as written).
3. **Thai: PASS** for all 16 new rules, after switching with the TH button (real clicks).
   - From real presses and events (11): need scrap for the Medical Bay, unlocked, fully healed,
     med station recharging, grew a clone, tip about the door, built a turret, upgraded a
     turret, bought the BLASTER, knocked out with time to return, back at the base.
   - Sent through the Toast remote with the server's wording (5): is down, revived, knocked out
     with no lives, whole crew down, vat needs a day.
   ![](shots/b72-01-thai-toast.png)
   What is odd in the picture: nothing overlaps. ("Alex" is a made-up name.)
   Estimated text size of the longest new Thai toasts (TextService, not seen on a phone):
   20 px on a 667 px wide screen, 22-23 on 844, 27-28 on 932. English is 13-15 on 667.

### Note for the cloud session (nothing changed here)
- Repeated toasts queue too. 6 x "Need 999 scrap" followed by another toast: the other one
  appeared **8.8 s** later. From numbers, not seen with two players: a "X is down!" toast behind
  such a queue could show after the revive window has passed (the green beam is still there).
  Idea, untested: do not queue a text equal to the one showing or last in the queue.

**Not tested:** a real revive between two players, a real phone, a Thai-locale device (only the
TH button), the live game.

## 2026-12-13 — Build 72: toast queue and Thai for the new toasts (cloud session, untested)

Build 69 passed its tests. This build only touches `Hud.client.luau`:
- Toasts no longer overwrite each other: they queue (at most 5 waiting), each shows 1.6 s
  while others wait and 3.5 s when it is the last.
- Thai rules in `TOAST_TH` for the revive / lives, Medical Bay, turret and blaster toasts.
**For the PC session:** no HUD error at start (the last HUD edit from the cloud broke build
57); fire 4 toasts at once and see all four in order; with a Thai locale (or the TH switch)
check the new toasts read as Thai; screenshot of one.

## 2026-12-13 — PC test of build 69, aliens stay in the player's room (Studio, one player)

The place's 11 scripts matched `src/`; no console errors. **Items 3 and 4 of the build 66 test
now PASS.**

1. **Shared wall x = 175, brute and boss: PASS.** Player at (173, -13), (172, -13), (177, -13),
   (178, -13) and (172, 0); 12 surround directions each for crawler, brute and boss, the game's
   own movement. No alien left the player's room, none nearer than 2.3 studs to the floor edge,
   all within hit range of the player (furthest: crawler 3.6, brute 4.9, boss 5.2 studs).
   Same result at the Cargo Bay corner and south wall, the Medical Bay corner, two base
   corners, the corridor (55, 2) and open floor (where they still surround).
2. **Where aliens first appear: PASS.** All in the player's room, `medOpen` false:

   | night | player | aliens | outside the player's room |
   |---|---|---|---|
   | 1 | (173, -20) | 6 | 0 |
   | 3 | (173, -20) | 18 | 0 |
   | 4 | (33, -46), base corner | 24 | 0 |
   | 5 | (173, -13), boss night | 10 | 0 |

   Build 66 had 9 of 25 in the locked Medical Bay at (173, -20).
3. **Real boss night (not posed this time): PASS.** The night 5 boss appeared in the Cargo Bay
   at (167, 11); over the night it and the brute were never on the wall plane or in another
   room, and both ended on the player (0.4 studs).

Unchanged: by a wall many aliens walk onto the player and overlap (5 of 12 at a wall, 8 of 12
in a corner).

From the code, not seen: if `spawnPointNear` finds no spot in 16 tries it still picks a random
point in the Cargo Bay, whichever room the player is in.

**Not tested:** turrets, spawning with the player in the Medical Bay, the live game.

## 2026-12-13 — Build 69: aliens stay in the player's room (cloud session, untested)

Both one-line fixes proposed in the build 66 test, applied as written:
- `step`: the surround spot is used only if it is in the player's own room
  (`room(side, 1.5) == room(target, 0)`), so brutes and bosses no longer cross the shared
  wall at x = 175 and jitter in the closed Medical Bay door.
- `spawnPointNear`: `room(at, 0)`, so a player against a wall no longer makes aliens spawn
  in the next room (the locked Medical Bay).
**For the PC session:** repeat items 3 and 4 of the build 66 test (player at (173, -13) and
(177, -13) with brute and boss; a night at (173, -20) counting where aliens first appear).

## 2026-12-13 — PC test of build 66, aliens and walls (Studio, one player)

The place's 11 scripts matched `src/`; no console errors. **Outer walls and corners: PASS. The
wall between the Cargo Bay and the Medical Bay: FAIL for brute and boss.**

How: (a) aliens with the game's own movement, 12 surround directions each for crawler, brute
and boss, player held 2 studs inside the floor edge, one spot at a time; (b) real nights 2-6.

1. **Outer walls and corners: PASS.** Base south and east walls, three base corners, Cargo Bay
   south wall and corner, Medical Bay corner: every alien stayed at least 2.2 studs inside the
   floor edge, also while walking. Real nights 2 (base corner) and 3 (base south wall):
   crawler, runner, brute, none closer than 2.0.
2. **Surround in the open: PASS.** 12 of 12 around the player: crawler 2.7-3.5 studs, brute
   4.1-4.9, boss 4.4-5.2. By a wall, the aliens whose spot is refused walk onto the player
   (5 of 12 at a wall, 8 of 12 in a corner), so they overlap there.
3. **Shared wall x = 175: FAIL (brute, boss).** Player at (173, -13) or (177, -13). The spot
   4.5-4.8 studs away is more than 1.5 studs inside the *other* room, so it passes the check.
   The alien walks through the solid wall, is then routed back to the door, and jitters on the
   wall plane at about (175, -2.6), inside the closed door: one brute crossed x = 175 53 times
   in 8 s. It is 10.7 studs from the player, past its hit range (5 x reach = 7 to 7.5) but
   inside the player's HIT range, so the player can kill it safely. Real night 5: brutes were
   on that plane in 214 of 415 samples. Crawlers are fine. The player has to be within about
   1-3 studs of the wall.
   ![](shots/b66-01-boss-stuck-in-medical-door.png)
   (Posed with a test boss; the real night 5 boss was removed by my own test setup.)
4. **Found on the way (older than build 66): aliens spawn in the next room.** With the player
   within 3 studs of a wall, `spawnPointNear` gets `room(at) = nil` and accepts any room. Night
   6, player at (173, -20): 9 of 25 aliens first appeared in the **locked** Medical Bay.

### For the cloud session (both one line, not changed here, untested ideas)
- `step`: take the side spot only if it is in the player's room:
  `room(side, 1.5) == room(target, 0)`.
- `spawnPointNear`: `local here = room(at, 0)`.

**Not tested:** turrets and the live game this time.

## 2026-12-13 — Build 66: aliens no longer stand inside a wall (cloud session, untested)

From the build 63 test: with the player against a wall, an alien's "surround" spot
(3.2 x reach from the player) could be inside the wall, where turrets do not shoot it.
`Creatures.step` now uses that spot only if it is at least 1.5 studs inside a room
(`room(side, 1.5)`), otherwise the alien walks straight at the player.
**For the PC session:** player against a wall and in a corner at night: no alien (crawler,
brute, boss) ends up in or behind the wall; they still surround in the open.

## 2026-12-13 — PC test of build 63, turrets near walls (Studio, one player)

The place's 11 scripts matched `src/`. No console errors. All three turrets built by real
presses (level 1). **Both asked checks pass; one smaller case remains.**

1. **Alien near a wall in the turret's room is shot: PASS.** Held alien, damage in 3 s:
   base south wall 2 studs 30, 0.5 studs 30; base east wall 2 studs 30; base north wall 2 and
   0.5 studs 20; Cargo Bay south wall 2 and 0.5 studs 30. (Build 60: 0 at 2 studs.)
   One real night with the player 2 studs from the south wall: 5 aliens came within 3 studs
   of a wall and turrets fired into that strip 7 times.
2. **Alien in another room or the corridor is not shot: PASS.** No real socket has another
   room within its range of 32, so for this check only I set `TURRET_RANGE = 80` in my Studio
   copy, then put it back (checksum equals `src/`; nothing uploaded). No shots and 0 damage:
   corridor at (40, 0), (45, -3), (72, 3); Medical Bay at (177, -13), (177, 0); outside the
   base east wall (37, -28). Controls in the same room were shot: (173, -13) 30, (-60, 0) 60.
3. **Remaining, for the cloud session: aliens standing inside the wall are still ignored.**
   With the player against the south wall (z = -46), an alien moving by the game's own code
   stopped at z = -48.8, its stand spot past the floor edge (-48), and took **0**. Held tests:
   z = -47.9 shot; -48.5 and -49.2 not; past the east edge (36, -28) not.
   How often (calculated, not measured): the stand spot is 3.2 studs from the player at a
   random angle, so for a player flush against a wall about 3 aliens in 10. A possible fix is
   to keep the stand spot inside the room in `step()`; widening `roomAt` would make rooms
   overlap at the shared walls.

**Not tested:** brute and boss (they stand further out), turret levels 2-3 here, the live game.

## 2026-12-13 — Build 63: turrets shoot aliens that stand near a wall (cloud session, untested)

From the build 60 test: `Creatures.room` leaves a 3-stud margin at the walls, so a turret
ignored an alien within 3 studs of a wall in its own room. New `Creatures.roomAt(p)` (no
margin) is what `Defenses.luau` compares now.
**For the PC session:** alien 2 studs from a wall in the turret's room is shot; alien just
behind the wall in the next room (and one in the corridor) is not.

## 2026-12-13 — PC session: screenshots of build 60

Studio, one player; the place's 11 scripts matched `src/` (nothing edited or uploaded). No
console errors. The three build 57 problems are fixed (stall, socket A, rack label). **One new
problem from the through-wall fix, for the cloud session:**

> **Turrets ignore aliens near a wall in their own room.** `Creatures.room` leaves a 3 stud
> margin, so a spot closer than that to a wall belongs to no room and no longer matches the
> turret's. Seen with the (4, -28) turret and the base wall at z = -48: a held alien at z = -40
> and -44 took 72 damage in 3 s, at z = -46 it took **0**. Aliens walk there when the player
> stands by a wall (`step()` does not keep them inside `room()`). Not changed here.

Stills with the game HUD hidden. The capture tool skips `AlwaysOnTop` billboards, so I drew
SHOP, BLASTER and the Trade prompt without it, and hid the ceiling beams in 07 (my client only).

**b60-01** trader stall from the room
![](shots/b60-01-stall-from-room.png)
Fixed: counter, awning, goods and trader bot face the room. Minor: the small sign box on top
of the stall sits left of centre; SHOP floats well above it.

**b60-02** stall, rack and incubators
![](shots/b60-02-stall-and-rack-wide.png)
SHOP and BLASTER do not overlap. Nothing else wrong.

**b60-03** stall from the side, along the east wall
![](shots/b60-03-stall-side-wall-gap.png)
Does not stick into the wall: model x 27.1 to 33.7, wall from x = 34. From this angle SHOP
covers part of the "EGG INCUBATOR" sign (minor).

**b60-04** standing in front with the Trade prompt
![](shots/b60-04-trade-prompt.png)
The prompt (x = 26.5, in front of the model) is not covered: it showed from all five spots
tried in front of and beside the stall. From behind the player it sits over the trader bot.

**b60-05** socket A at its new spot (4, -28), empty
![](shots/b60-05-socket-a-empty.png)
Clear: no part within a 6 x 6 stud box. Away from the crane, ship ring, spawn pad and walkway.
The crane arm still crosses the "ZONE 1 - BASE" sign (as before).

**b60-06** socket A, level 3
![](shots/b60-06-socket-a-level3.png)
Gun fully visible (200 -> 45 scrap by real presses). Nothing overlaps.

**b60-07** base from above
![](shots/b60-07-base-overhead.png)
Socket A (top, right of the ship) and the turned stall (right) overlap nothing.

**b60-08** weapon rack label
![](shots/b60-08-blaster-label.png)
The label reads well. It floats about 2 studs above the rack top, and the rack is a thin slab
standing free on the floor, not against a wall.

**Not tested:** that turrets no longer shoot through walls, buying at the rack, a night, the
live game.

## 2026-12-13 — Build 60: fixes from the build 57 screenshots (cloud session, untested)

Version 59 was the PC session's HUD fix uploaded as-is (it still said "build 57").
Build 60, from the screenshots in `shots/`:
- Turret socket A moved out of the crane, from (16, -14) to (4, -28).
- Trader stall turned to face the room (`stallCF` yaw 90 -> -90).
- Turrets only shoot a target in their own room (`Creatures.room`), not through a wall.
- "BLASTER" label over the weapon rack.
Not changed: turret prices (owner: no tuning yet); the gantry beam end near the door sign.

**For the PC session:** screenshots of the stall from the room (does the model now stick out
past the east wall or cover the Trade prompt?), socket A at its new spot, the rack label.

## 2026-12-13 — PC test of build 57, turrets and blaster (Studio, one player)

> **URGENT for the cloud session: the live build 57 has a broken HUD. Upload again.**
> `Hud.client.luau:403 invalid argument #2 to 'format'` stops the HUD script while it loads:
> the screen shows "Label" instead of the clock, scrap and objective, and HOW TO PLAY is
> missing. Cause: help line 9 was pasted inside the `string.format` of line 8 (th and en).
> **Fixed here** (the line moved out of the call) and pushed; not uploaded.

Items 2-6 pass. Item 1 fails on the published build.

1. **Smoke: FAIL as published, PASS with the fix (seen).** After the fix: no errors, HUD
   normal, help line 9 shows and the panel still fits.
   - Three sockets and the rack exist, none on the spawn pad (x 3..13, z 11..21) or on the
     z = 0 walkway. SHOP label visible.
   - **Socket (16, -14) sits inside the crane post** (`CranePost` at (16.6, -15), solid): the
     gun is inside the post (b57-04).
   - Minor: an egg spawn spot at (106, -10) touches the edge of socket (106, -13).
   - The rack prompt (30, 33) and trader prompt (26.5, 20) ranges overlap (14 studs apart).
2. **Socket: PASS (seen).** At 34 scrap: "Need 35 scrap", nothing built. With scrap: 200 ->
   165 -> 115 -> 45 (35, 50, 70), one, two, three barrels, "Upgrade (50 scrap)" then
   "Upgrade (70 scrap)", prompt off at level 3. All three sockets built to level 3 by real
   presses (1000 -> 535).
3. **Night: PASS, with one finding.** Turrets turn, shoot and kill; kills pay scrap (one turret,
   first night: 12 aliens, +24 scrap).
   - **Turrets have no line-of-sight check.** An alien held behind the base's east wall at
     (45, -4) and (45, -5.5) took 72 damage in 3 s from the (16, -14) turret; the line crosses
     the wall at (34, 3, -8). Low impact in normal play: aliens only walk in the rooms and the
     door corridor, which that socket mostly sees through the door. The other two sockets are
     too far from a wall with aliens behind it.
4. **Blaster: PASS.** (HIT sent through the same remote as the button.) Before buying, an alien
   25 studs away takes 0. At 59 scrap: "Need 60 scrap". Buying: 200 -> 140, prompt off.
   Alien at 25 or 39 studs: 14 damage, one beam; at 43: 0. Alien in melee range: 20 damage
   (blade), no beam, and a second alien at 25 studs takes 0. Two far aliens: only the nearer.
5. **New run: PASS (seen).** Lost on purpose with 3 turrets and the blaster; 27 s later: day 1,
   no guns, three "Build turret (35 scrap)" prompts, rack prompt on, `Blaster` false.
6. **Bot run with turrets: ship 100% on day 10, 0 knock-outs, 5 lives at the end.** No script
   errors.
   - All 3 turrets built on day 1; all level 3 by day 4 (465 scrap).
   - Ship: day 3 3%, day 5 10%, day 7 50%, day 8 79%, day 9 95%, 100% at the start of night 10.
   - The run ended LOSE only because my bot never presses LAUNCH at night (a bot limit, not a
     game bug).
   - **Balance:** 465 scrap is 46.5% of the ship. The build 54 bot run without turrets had the
     ship at 100% on day 7, also with 0 knock-outs. So for this bot the turrets cost three days
     and saved nothing. One run each with random events, and the bot maxes turrets first; a
     weaker player who gets knocked out may well gain from them.
   - Trader "Rare Egg" presses answered "Too far from the trader" again (reported before).

### For the cloud session, in order
1. Upload the HUD fix.
2. Move socket (16, -14) clear of the crane post.
3. Turn the trader stall to face the room (b57-14).
4. Consider turret cost against ship repair (item 6).
5. Optional: line-of-sight check for turrets (item 3); a label on the weapon rack.

### Screenshots (`shots/`, 1226 x 764)

Studio stills, game HUD hidden. To get the pictures I drew the SHOP label without
`AlwaysOnTop` (the capture tool skips those), and for 11-12 hid the ceiling beams and lamps.
This only changed my test client.

**b57-01** socket A (16, -14), empty
![](shots/b57-01-socket-a-empty.png)
Problem: the crane post stands on the socket. The crane arm also covers part of the "ZONE 1 - BASE" sign.

**b57-02** socket B (-10, 26), empty
![](shots/b57-02-socket-b-empty.png)
Nothing overlaps or floats.

**b57-03** socket C (106, -13), empty
![](shots/b57-03-socket-c-empty.png)
Nothing on the pad. The moving gantry claw passes over this area (lowest point near the socket
5.2 studs, gun top about 4.5: no contact).

**b57-04** socket A, level 3
![](shots/b57-04-socket-a-level3.png)
Problem: the gun is inside the crane post; all three barrels are hidden and it looks broken.

**b57-05** socket B, level 3
![](shots/b57-05-socket-b-level3.png)
Looks right. No level mark other than the barrels.

**b57-06** socket C, level 3
![](shots/b57-06-socket-c-level3.png)
Looks right, clear of the shelves and supply cases.

**b57-07** weapon rack, trader stall, SHOP label
![](shots/b57-07-rack-shop.png)
The SHOP label shows. The rack is a small dark box with no label, easy to miss next to the stall.

**b57-14, b57-14b** the trader stall from the room, and from the side
![](shots/b57-14-stall-from-room.png)
![](shots/b57-14b-stall-side.png)
Problem: the stall is turned around. Its counter, awning and trader bot face the east wall
(a narrow gap), so from the room you see only a plain purple slab.

**b57-08** Medical Bay door from the Cargo Bay, closed
![](shots/b57-08-medbay-door-closed.png)
The end of the yellow gantry beam runs into the wall just left of the door sign.

**b57-09** the same door, open
![](shots/b57-09-medbay-door-open.png)
Opening is clear. The egg in front is a random egg spawn (no collision).

**b57-10, b57-10b** inside the Medical Bay
![](shots/b57-10-medbay-inside-wide.png)
![](shots/b57-10b-medbay-inside-door-side.png)
Heal pad, clone vat, three beds, six crates: nothing overlaps or blocks. The room looks much
plainer than the others (flat beds, box-shaped vat).

**b57-11** base from above
![](shots/b57-11-base-overhead.png)
Only socket A collides with something (crane post).

**b57-12** Cargo Bay from above
![](shots/b57-12-warehouse-overhead.png)
The gantry beam crosses the whole room above socket C. Containers look close to the shelves,
but their bounding boxes do not overlap (measured).

**b57-13** turret firing at night
![](shots/b57-13-turret-firing-night.png)
The turret faces its target and the beam reaches it. Aliens pass through each other and the
player. Aids for this still: the aliens had extra health and the 0.15 s beam was held longer on
my client.

**Green revive beam: not captured.** The game only creates it with two or more players
(`Main.server.luau`, `others`), and Studio here has one. I did not fake it.

## 2026-12-13 — Build 57: turrets and blaster (cloud session, UNTESTED)

Written by reading, never run. New module `src/server/Defenses.luau`; numbers in `Config.luau`.
- Three turret sockets (dark pad, yellow ring, post): two in the base at (16, -14) and
  (-10, 26), one in the Cargo Bay at (106, -13). Prompt "Build turret (35 scrap)", then
  "Upgrade" 50 and 70. The gun (`TurretGun` model) turns to its target and zaps the nearest
  creature within 32 studs once a second for 10 / 16 / 24. Gone on a new run.
- Weapon rack in the base at (30, 33), next to the trader stall: "Blaster" 60 scrap, once
  per run (`GameState.Blaster`). A HIT that reaches nothing in melee then shoots the nearest
  creature within 40 studs for 14 (+ half the blade bonus).
- Help text line 9. Build 54 added a floating SHOP label over the trader (also untested).

**Test order for the PC session (Sonnet):**
1. Smoke: no errors; the three sockets and the rack exist and do not sit inside props, the
   spawn pad or a walkway (give coordinates of anything they overlap). SHOP label visible.
2. Socket: under 35 scrap refused; with scrap: -35, gun appears, prompt says "Upgrade (50
   scrap)"; level 2 and 3 cost 50 and 70 and add a barrel; no prompt at level 3.
3. At night a turret turns, shoots, kills (scrap is paid for its kills), and never shoots
   through to the other room in a way that looks wrong (note what you see).
4. Blaster: refused without scrap; bought: -60, prompt gone; HIT with no alien in melee range
   shoots one within 40 studs; HIT with one in melee range hits as before.
5. New run: guns gone, sockets back to "Build turret", rack prompt back, `Blaster` false.
6. One full 10-day bot run that builds turrets when it can: day of 100%, knock-outs, lives.

## 2026-12-13 — PC test of build 54, the Medical Bay (Studio, one player)

Studio opened on the published place: all 10 scripts equal `src/` by checksum. No game code
was changed.

1. **Smoke: PASS (seen).** No script errors at start. The closed `MedDoor` is in the middle
   of the Cargo Bay's east wall with the "ZONE 3 - MEDICAL BAY" sign above it; a box check of
   the doorway found only wall, door posts and the door. (A supply crate stands on the same
   line 14 studs in front of the door; you walk around it.) The build 54 SHOP label shows
   above the stall.
2. **Unlock and crates: PASS (seen).** Scrap 39: toast "Need 40 scrap...", stays shut.
   Scrap 100 -> 60: door sank (y 5.8 -> -7.2, no collision), prompt gone, walked through.
   Medical crates: 12 opened over two days, every one gave 1 food or 1 O2 (plus scrap).
3. **Med Station: PASS (seen).** HP 30 -> 100; second press the same day refused (HP stayed
   40); day 3: HP 31 -> 100.
4. **Clone Vat: PASS (seen).** Scrap 49: "Need 50 scrap". Scrap 120 -> 70, `Lives` 3 -> 4.
   Second press the same day refused. Next day works again (100 -> 50, `Lives` +1).
5. **Night in the Medical Bay: PASS (seen).** Aliens spawned inside the room, others already
   in the Cargo Bay walked in through the door (and followed the player out through it);
   none crossed a wall or left the rooms; hits lowered their health.
6. **New run: PASS (seen).** After a forced loss: `MedOpen` false, door back (y 5.8,
   collides), unlock prompt back, 6 medical crates refilled.
7. **Full 10-day bot run: DONE, WIN (seen).** Fresh save, one run. The bot unlocked the door
   on day 2, opened med crates while looting, used the Med Station on days 4, 5 and 6, and
   never needed the Clone Vat (`Lives` never fell below 3).

   | | This run (build 54) | Earlier fresh-save runs |
   |---|---|---|
   | Ship 100% | **day 7** | day 9 (build 34), day 10 (build 49) |
   | Knock-outs / lives used | 0 / 0 (4 at the end after the night 5 boss) | 0-2 |
   | Lowest HP / O2 / food | 16 / 24 / 39 | |
   | Left at the win | food 16, O2 canisters 20 | run 5 (build 34): 13 canisters |

   No errors, and all 5 repair presses of this run worked. One run only, with random events,
   so treat "earlier" as likely, not measured.
   - **For the cloud session (balance, not changed):** the Medical Bay makes the game easier:
     6 more crates a day is more scrap than the 40 it costs, and food and O2 pile up unused.
     The owner's friend found the game hard, so this may be wanted.
   - A second run in the same server was stopped on day 3 (only the day 2 "TIP" toast was
     checked again).

Studio is closed, scripts were equal to `src/` when it closed, nothing was uploaded. Not
tested: two players, a real phone, saving (no DataStore in Studio).

## 2026-12-13 — Build 53: Zone 3, the Medical Bay (cloud session, UNTESTED)

Written by reading, never run. The owner's friend found the game hard; the owner chose not
to tune yet. New zone east of the Cargo Bay (`Config.MEDBAY`, x 175-245), sharing its east wall.
- Door in the middle of the Cargo Bay's east wall (`MedDoor`, red stripe). Prompt "Unlock
  (40 scrap)" at `World.MED_DOOR`; the door sinks into the floor; `GameState.MedOpen`.
  Closed again on a new run.
- Inside: Med Station (full heal, each player once a day), Clone Vat (+1 team life for 50
  scrap, once a day), 6 medical crates (scrap + always 1 food or 1 O2), four beds.
- `Config.DOOR_PLANES` gained 175 and `Creatures.room` knows "medbay", so aliens follow
  players in through the door. One cargo stack moved off the east wall's middle.
- Day 2 tip toast if the door is still locked; help text line 8.

**Test order for the PC session (Sonnet):**
1. Smoke: no errors at start; the east wall of the Cargo Bay has a closed door with a sign
   above it; nothing blocks the doorway (cargo stacks, crates, pillars).
2. Unlock with under 40 scrap (toast, stays shut) and with 40+ (scrap -40, door sinks, can
   walk through, prompt gone). The 6 medical crates open and give food or O2 every time.
3. Med Station: heals to full once, second press the same day is refused, works again next day.
4. Clone Vat: -50 scrap, `Lives` +1, refused a second time the same day and without scrap.
5. Night with the player inside the Medical Bay: aliens spawn in the room or walk in through
   the door (not through walls), and can be hit.
6. New run: door closed, prompt back, crates refilled.
7. One full 10-day bot run: is the day of 100% later or earlier than before, lives used.

## 2026-12-13 — Build 52: wording when knocked out with no lives (cloud session, untested)

From the PC test of build 49: alone with 0 lives the toast and objective no longer promise a
respawn ("NO LIVES LEFT! The run is lost in n s unless someone revives you"; new player
attribute `DownLast`). No balance change: bot wins on day 6-8, but the owner has not finished
a run on a phone yet. Open: Repair/LAUNCH presses that did nothing for the bot (not reproduced).

## 2026-12-13 — PC test of build 49 (Studio, one player)

Studio opened on the published place: all 10 scripts equal `src/` by checksum, nothing synced.

1. **Smoke test: PASS (seen).** `CharacterAutoLoads` false, the player spawned at the base
   (HP 100/100, `Down` 0, O2 100, `Lives` 3, day 1 running). No errors or warnings in the
   first 36 s. HUD shows "SHIP 0%   LIVES 3" and "build 49".

2. **Knocked out, alone: PASS (seen).** Health set to 0 four times with scrap set to 100.

   | Knock-out | Lives | Scrap | Back after | After |
   |---|---|---|---|---|
   | 1 (day 1) | 3 -> 2 | 100 -> 75 | 8.8 s | HP 100, O2 100 (was 20), hunger 99 (was 20), at the base |
   | 2 (day 1) | 2 -> 1 | 100 -> 75 | 8.8 s | same |
   | 3 (night 1) | 1 -> 0 | 100 -> 75 | 8.9 s | HP 100, hunger 99 |
   | 4 (night 1) | 0 | 100 (not taken) | - | `Outcome` = "LOSE" after 8.4 s |

   Toasts "You were knocked out! Back in 8 s", "... is back at the base: -1 life (n left), the
   team dropped 25 scrap", "The whole crew is down and no lives are left"; objective "YOU ARE
   DOWN! ..." and "LIVES n" in the HUD. No green beam alone (as written). No errors.
   **For the cloud session (wording, not changed):** alone with 0 lives the toast and the
   objective still say "Back in 8 s" / "Wait for a revive, or back at the base in 8 s",
   but what happens after 8 s is the loss of the run.
3. **Run end: PASS (seen).** New character 16.3 s after the LOSE, one character model,
   `Lives` 3, `Down` 0, no `DownBeacon`, scrap 0, day 1 of a new run, "+1 XP".
   **Down at dawn: PASS (seen).** Knocked out with 4 s of night 1 left (`Lives` 3, scrap 100):
   up again after 4.6 s at dawn, `Lives` 3, scrap 100, HP 100 - free, and no second
   charge 9 s later.
4. **Boss gives +1 life: PASS (seen).** 13 boss kills (night 5 and night 10) over 9 runs,
   each one raised `Lives` by 1 (seen 0 -> 1, 2 -> 3, 3 -> 4, 4 -> 5). Back to 3 on a new run.
5. **Full 10-day bot runs: done, 8 finished runs in one server (about 3 h 15 min)** plus a
   9th stopped on day 8. No script errors or warnings, no bot errors.

   | Run | Result | Ship 100% | Knock-outs | Lives at end | Lowest HP / O2 / food | Note |
   |---|---|---|---|---|---|---|
   | 1 | lose | day 10, not launched | 2 | 3 | 12 / 25 / 5 | some crate presses failed |
   | 2 | lose | no (23%) | 2 | 3 | 0 / 0 / 0 | crate presses failed (91 give-ups) |
   | 3 | lose | no (30%) | 4 | 1 | 5 / 25 / 0 | crate presses failed (93 give-ups) |
   | 4 | win | day 8 | 0 | 4 | 9 / 25 / 39 | |
   | 5 | lose | no (32%) | 0 | 5 | 14 / 0 / 28 | 164 repair presses did nothing |
   | 6 | win | day 8 | 1 | 3 | 17 / 0 / 37 | 192 repair presses did nothing until day 7 |
   | 7 | win | day 8 | 0 | 4 | 28 / 29 / 39 | |
   | 8 | win | day 6 | 1 | 3 | 20 / 26 / 39 | pets and rank carried over |
   | 9 | stopped | 93% on day 7 | 0 | 4 | 10 / 43 / 39 | |

   - **Balance:** when the bot's presses worked, the ship was done on day 6-8 and lives never
     ran low. Runs 2, 3, 5 were lost because presses failed, so they say little about balance.
     Run 8 won on day 6, earlier than the day 8-10 target.
   - 4 of the 5 daytime knock-outs were on meteor-shower days (the bot does not dodge).
   - Progress carried over: XP 110 after 8 runs, rank-up toasts, starting scrap 20 at rank 6,
     pet bonus for 3 kinds; 5 of 6 kinds after 8 runs (Starwisp never hatched).
   - **Open question, not reproduced:** in runs 5 and 6 pressing Repair often did nothing
     (scrap over 100, ship unchanged, no toast). Afterwards the prompt showed from all 24
     test positions around the ship, so it is not hidden by the hull. The bot presses from
     code (`InputHoldBegin`), so this may be only the bot. Run 1 also never logged a launch
     press although the ship was at 100%. **Owner: tell us if Repair or LAUNCH ever does
     nothing on the phone.**
6. **Two players: NOT TESTED** - the owner has to start it by hand (the MCP cannot).
7. **Trader and pet leftovers: PASS (seen)**, with a temporary Studio-only patch (trader every
   day, short days, five pet kinds given, only the Star egg), removed afterwards.
   - Blade upgrade from the trader: scrap 100 -> 80, `WeaponLevel` 0 -> 1, pod sold.
   - At dusk the ship climbed (y 10 -> 55 -> 82 -> 95), then ship and pods were gone,
     `TraderUp` false, toast "The trader ship has left".
   - 6th kind hatched: toast "All 6 kinds ... zaps twice as fast"; time between pet zaps
     went from 1.58 s to 0.78 s.

No game code was changed (only the bot's logger in `tools/bot/` now records lives). Studio
scripts equal `src/` again and Studio is closed. Nothing was uploaded.

## 2026-12-13 — Build 49: knocked out, revive, shared team lives (cloud session, UNTESTED)

Written by reading, never run. `Players.CharacterAutoLoads` is now false: `Main.server.luau`
spawns every character itself (`respawn`), so a mistake here means nobody spawns at all.
- Knocked out with teammates: a green beam (`DownBeacon`) marks the spot for `REVIVE_WINDOW`
  (20 s). A teammate taps Revive: up on the spot, half health, free.
- Not revived (or alone, after `RESPAWN_TIME` 8 s): back at the base, team loses 1 of its
  `Lives` (start 3, +1 per boss killed) and 25% of its scrap.
- No lives left: the player stays down (`Down` attribute = -1) until a teammate revives or
  dawn (free). No lives and nobody standing: `Outcome = "LOSE"`.
- HUD: "SHIP x%   LIVES n", objective line while down, help text line 6.
- The 30 s death-penalty cooldown from build 48 is gone (lives replace it).

## 2026-12-13 — Build 48: multiplayer fixes from a code review (cloud session, UNTESTED)

The game has never run with 2+ players. A read-only review looked for bugs that need 2-4
players; these were fixed by reading, not by running. One player plays as before.
- "Reset Character" is disabled, and one player's knock-outs cost the team scrap at most once
  per `DEATH_PENALTY_COOLDOWN` (30 s): a reset was a free refill that drained the team.
- A DataStore read that fails (4 tries) no longer lets a blank save overwrite the real one
  (pets in `Eggs.luau`, rank in `Progress.luau`): that player is not saved this session.
- Crew-rank starting scrap is capped for the team (`RANK_START_SCRAP_MAX` = 40).
- Creature and boss health grow 25% per extra player; crate scrap and food/O2 chance grow
  50% per extra player (guesses, `Config.luau`).
- Survivor label goes back to "HELP!" when its leader falls; a mid-day joiner sees the event banner.

Not fixed (from the same review): XP and hatches go to whoever is present at the end/dawn
(late joiners get them, leavers do not); toasts overwrite each other with many players;
`EquipPet` has no rate limit. Server size is still 50: the API key lacks the scope, the owner
sets Maximum Visitor Count to 4 in Creator Hub.

## 2026-12-13 (PC session, late night) — Run 5: full 10-day bot run with everything new. **WIN on day 9**

**How it was tested.** Same bot as runs 1-3 (now kept in `tools/bot/`), taught to push the hidden
door, open the cache and buy from the trader ship (hull plates when it has 30 scrap, field kit
under 60% health, rare egg with 60+ scrap). Real day and night lengths, one player, all 8 events
in the pool, unpatched code (Studio scripts equal `src/` by checksum). The bot joined 58 s late,
so day 1 was mostly lost. **Seen: WIN, launch pressed on day 9 with 37 s of day left, 0
knock-outs, no script errors or warnings.** Nothing published.

| Day | Events | Scrap gained (day) | Min O2 | Idle s (of 90) | Night damage | Night min HP | Ship % at dusk |
|---|---|---|---|---|---|---|---|
| 1 | eggs | 33 (joined 58 s late) | 73 | 1 | 28 | 71 | 1 |
| 2 | secret | 111 | 38 | 26 | 45 | 74 | 13 |
| 3 | leak | 66 | 62 | 6 | 142 | 27 | 21 |
| 4 | supply, meteors | 89 | 65 | 39 | 231 | 30 | 30 |
| 5 | trader, survivor | 120 | 57 | 12 | 277 (boss) | 42 | 44 |
| 6 | robot, eggs | 129 | 63 | 35 | 218 | 46 | 60 |
| 7 | secret, meteors | 190 | 35 | 6 | 324 | 45 | 78 |
| 8 | survivor, leak | 116 | 64 | 7 | 498 | 50 | 94 |
| 9 | robot, supply | 207 | 65 | 6 | launch | 47 | 100 |

- **The win day did not move** (day 9, as in run 2; run 3 was day 8). The hidden cache came up
  twice (+80 scrap and a Star Egg and a Frost Egg), the trader once (hull plates bought: 30
  scrap for 5%).
- Secret room: the bot found the door 19 s into the day and opened the cache 1 s later, both
  times. Trader: the rare egg was refused three times because the incubator was full (the
  intended refusal, seen), then the hull plates were bought.
- Pets in this one run: 5 of 6 kinds (Star came from the cache), Mossling 5 copies, Frostbit 4,
  Emberpup 3; the +10 max health goal was reached on night 3.
- End of run: "Run over: +19 XP (rank 2, 9/15)" then "RANK UP! Rank 2" (9 days + 10 for the win).
- 15 medkits were bought at night, 13 oxygen canisters were left unused (as in runs 2 and 3).
- Hunger reached 0 on day 8 while the bot was out looting with no food in stock (bot habit:
  it buys food only when it is home with none left).
- **Guess:** the pet collection fills quickly: 5 kinds in one run means all 6 within two or
  three runs. Level 3 (6 copies) takes longer. If the owner wants a longer chase, raise
  `Pets.LEVEL_COPIES` or lower the rare-egg rewards.
- **Wording to fix later:** the purple stall's refusal says "Too far from the trader", which now
  reads like the trader ship. Not changed in this session.

## 2026-12-13 (PC session, late night) — Crew rank: permanent progress across runs (not uploaded)

**What changed.** New `src/server/Progress.luau`. Every run, won or lost, pays XP to the players
who are there at the end: 1 per day reached plus 10 for a win (`Config.XP_PER_DAY`, `XP_WIN`).
XP is saved to the account (DataStore `SZProgress_v1`, skipped in Studio) and is never spent.
Rank thresholds are `Config.RANK_XP` (rank 2 at 10 XP, rank 10 at 320). Each rank above 1 adds
4 scrap to the start of every run the player is in (`RANK_START_SCRAP`; rank 10 = 36 scrap).
A player who joins on the first morning still brings the bonus, once per run. The HUD shows
"RANK 2  0/15 XP" under the How-to-play button.

**How it was tested.** Studio, one player, two play sessions with 8 s days and 4 s nights (Studio
copy of `Config` only; removed afterwards, Studio scripts equal `src/` by checksum). The run was
left to end as a loss on night 10. No script errors, console empty. Nothing published.

**Seen:**
- End of run: toast "Run over: +10 XP (rank 2, 0/15)", 4 s later "RANK UP! Rank 2: your team
  starts every run with +4 scrap"; player attributes XP 10, Runs 1, Wins 0.
- Next run: scrap started at 4, toast "Crew rank bonus: the team starts with +4 scrap" 6.5 s
  after "DAY 1" (in the first try the three toasts replaced each other at once; they are now
  spaced, seen in the second session).
- Rank line on the HUD (screenshot).

**Not seen:** XP after a win (+10), saving and loading on a live server (no DataStore in
Studio), two players' bonuses adding up, a player joining on the first morning, Thai texts.

**Multiplayer (NEXT.md task 7) was not done.** The Studio MCP can only start a one-player play
test; the "Clients and Servers" test with 2-4 players has to be started by hand in Studio, and
the server size (4) is a setting of the place on the Roblox site, not something in `src/`.

## 2026-12-13 (PC session, late night) — Pet levels and collection bonuses (not uploaded)

**What changed.** Hatching a kind of pet again is no longer wasted: every hatch is one more copy.
1 copy = level 1, 3 copies = level 2, 6 copies = level 3 (`Pets.LEVEL_COPIES`); the pet's zap
damage is x1 / x1.5 / x2 (`Pets.LEVEL_DAMAGE`). A hatch at the top level pays the team 20 scrap as
before. Collection goals, kept on the account: 3 kinds owned = +10 max health; all 6 kinds = the
pet zaps twice as fast (`Config.COLLECTION_*`). The PETS panel shows level, copies to the next
level, the zap damage at that level and the two goals. The save keeps the old `owned` list and
adds `copies`; an old save loads as 1 copy of each pet.

**How it was tested.** Studio play test, one player, 8 days with 40 s days and 6 s nights and a
changed egg pool (Studio copy only; removed afterwards, Studio scripts equal `src/` by checksum).
A client script fetched the eggs each day. No script errors, console empty. Nothing published.
Studio has no DataStore, so loading and saving the new save format was **not** run.

**Seen** (toasts and player attributes):
- First hatch: "joined your collection". Third kind: "3 kinds of pet collected: +10 max health
  for good", and max health went 100 -> 110.
- Same kind again: "Mossling: 2/3 copies to level 2", then "grew to level 2", "4/6", "5/6",
  "grew to level 3", then "(top level): +20 scrap" and the scrap arrived.
- PETS panel (screenshot): "Mossling Lv 2, Common 5/6 to Lv 3, zaps aliens (15)", other pets
  "Lv 1, 1/3 to Lv 2", goals "[DONE] +10 max health  [5/6] zaps twice as fast". The goals line
  first overlapped the title; it now has its own line (seen in a second screenshot).

**Not seen:** the higher zap damage on an alien (only the number on the card), the all-6-kinds
bonus (no Star Egg came), the Thai toast texts on screen, saving/loading on a live server,
two players hatching the same egg with different copy counts.

**Guess:** a level 3 Common pet zaps for 20, the same as a level 1 Epic for 24: levels make
common pets useful but do not replace rarity.

## 2026-12-13 (PC session, night) — Two new events: trader ship and secret room (not uploaded)

**How it was tested.** Studio play test through the Studio MCP, one player. For the test only, the
Studio copy of `Config` had the event list cut to the two new events, the trader allowed from day
1, 60 s days and 8 s nights; that patch was removed afterwards and the Studio scripts equal `src/`
again (checksums compared). A client script walked the character and pressed the real
ProximityPrompts with a top-down camera. Four days ran. No script errors, no warnings, `LastError`
empty. Nothing was published. This was a function test, not a balance run: no full 10-day run was
played with the new events in the pool.

### Trader ship (`Events.luau`, event id `trader`). **Seen.**
- A part-built shuttle (its own model, moved with `PivotTo`) comes down into the hangar in 3.5 s
  and hovers at (-47, 11, 30) with a slow bob. Three offer pods appear under it, each its own
  model with a floating cube, a name/price label and a "Buy" prompt.
- Offers are 3 of 4, each sold once: Hull Plates +5% ship (30 scrap), Rare Egg (25), Field Kit
  = full heal, +2 food, +2 O2 (14), Blade Upgrade +1 level (20, not offered at blade level 5).
- Bought all three on day 1: scrap 150 -> 136 -> 106 -> 81, food 2 -> 4, O2 1 -> 3, ship 0 -> 5%,
  an egg went into the incubator; each pod then showed "SOLD" and its prompt was off; one toast
  per purchase. At nightfall the ship was gone and `TraderUp` was false.
- **Not seen:** the fly-away at dusk (only that it was gone next morning), the blade offer, the
  "not enough scrap", "ship already repaired" and "incubator full" refusals (code paths only).
- Not offered before day 3 (`Config.TRADER_FROM_DAY`).

### Secret room (`World.luau` + `Events.luau`, event id `secret`). **Seen.**
- The Cargo Bay south wall now has an 8 x 8 gap at its middle, filled by a wall-coloured panel
  (its own model); behind it is a small purple-lit room with a cache chest (lid is its own part).
  While the event is on, a thin purple seam glows on the panel: the only hint besides the banner.
- "Push" prompt at the panel: the panel sinks into the floor in 1.2 s, toast "found a hidden
  room!". "Open" prompt at the cache: +40 scrap and a rare egg (toast "+40 Scrap +Void Egg");
  scrap 81 -> 121.
- Pressing the cache prompt from outside while the wall was closed did nothing (the server
  checks that the player stands inside the room).
- The door stayed open through the night and the next morning while the player stood inside;
  it closed the morning after, when nobody alive was inside. The event came up again on day 4
  with the door closed and the seam lit.
- Never on day 1. An unopened cache is gone at nightfall.
- **Not seen:** the full-incubator branch of the cache (+8 scrap instead of the egg).
- **Fault found in the test, not in the game:** the character died that night in the secret room
  (it stood there idle with 8 s nights). Aliens do reach the room through the open door.

### HUD
Banner texts, objective lines and How-to-play list for both events in English and Thai; Thai
toast rules for the six new toasts. **Seen** in English (screenshots: trader banner/objective,
"STRANGE SIGNAL" banner, "Find the hidden door" objective). Thai texts were not seen on screen.

### Guess, to check in a full run
- The two events add scrap to a run (cache +40; hull plates are 5% for 30 scrap against 50 at
  the ship), so the win day may move earlier than day 8-9. With 8 events in the pool each one
  comes up about once or twice a run.
- The seam may be hard to notice on a phone; the objective line names the purple seam.

## 2026-12-13 (PC session, evening) — Build 34: full 10-day bot runs, tuning, fixes

**How it was tested.** Roblox Studio play test driven through the Studio MCP. A client-side bot
walked with `Humanoid:MoveTo`, pressed the real ProximityPrompts (`InputHoldBegin`), pressed HIT
when an alien was within 10.5 studs, ate under 40 hunger, used a canister under 25 oxygen, bought
upgrades (blade to level `ceil(day/2)` max 4, armor to `day//2` max 3), bought a medkit at night
under 35% health, repaired with the rest, pressed LAUNCH at 100%. It stands and fights in the base
at night; it does not dodge meteors. A server script logged every phase. All days and nights ran
at the real lengths except the end-game check (run 4). Nothing was published. The Studio place
holds the same code as `src/` again (checksums compared after the last test).

### Run 1 — build 34 as uploaded (75 s day, repair 12, O2 1.3/s). **Seen.**
No script errors or warnings. The bot joined 53 s late, so day 1 was not looted. Data is good for
days 1-7; day 6 and day 8 were lost to a bot fault (below), so the run was stopped on day 8.

| Day | Events | Day scrap | Min O2 | Night damage taken | Night min HP | Medkits | Deaths | Ship % at dusk |
|---|---|---|---|---|---|---|---|---|
| 1 | ? | 0 (late) | 100 | 81 | 31 | 1 | 0 | 0 |
| 2 | ? | 116 | 42 | 45 | 51 | 0 | 0 | 9 |
| 3 | ? | 106 | 49 | 165 | 27 | 1 | 0 | 18 |
| 4 | eggs | 50 | 23 | 192 | 35 | 2 | 0 | 26 |
| 5 | meteors | 104 | 24 | 156 (boss) | 9 | 2 | 1 | 35 |
| 6 | leak + ? | 0 (bot fault) | - | - | - | 2 | 0 | 35 |
| 7 | survivor, supply | about 140 | - | - | - | - | 0 | 55 |

- **About 9% ship a day at 12 scrap per 1%.** 55% at dusk on day 7: the ship would not have been
  ready by day 10. This is the main balance fault of build 34.
- **Night 1 nearly killed a full-health player** who stood and fought: 81 damage of 100, a medkit
  was needed (3 aliens per wave).
- **Boss night 5: knocked out 3 s into the night** with 8 aliens alive. The bot started the night
  at 50 health after the meteor shower and was at the ship, not at the trader.
- Oxygen at 1.3/s: 42-49 left after a quick 40 s trip, 23 after 69 s outside.
- Hunger: about 1.5 food per day-night cycle; the stock stayed at 1-2 without buying.
- Idle time: 19-26 s of each 75 s day (bot speed; a phone player is slower).
- **Bot fault, not a game fault:** the oxygen-leak vent could not be pressed. A prompt that is not
  on screen cannot be triggered, and the bot's camera sat inside the south wall. With the camera
  looking at the vent the prompt shows and the leak seals (seen). The owner's phone play already
  showed the same thing works by touch. The bot now uses a top-down camera.

### Changes made after run 1
`Config.luau`: `DAY_LENGTH` 75 -> 90, `OXYGEN_DRAIN` 1.3 -> 1.0, `REPAIR_COST` 12 -> 10,
`WAVE_SIZE` 2 -> 1.5 (2 aliens a wave on night 1, 5 on night 5, 8 on night 10: late nights
unchanged), `EVENT_DOUBLE_FROM` 6 -> 4 (two events a day from day 4).
`Main.server.luau`: the phase flips to "Day" together with the day number (the HUD showed
"Day 2, Night" for 2.5 s each morning).

### Run 2 — tuned numbers, full run. **Seen: WIN on day 9, 0 deaths, no errors or warnings.**

| Day | Events | Day scrap | Min O2 | Idle s (of 90) | Night damage | Night min HP | Medkits | Ship % at dusk |
|---|---|---|---|---|---|---|---|---|
| 1 | meteors | 52 (joined 37 s late) | 52 | 0 | 55 | 44 | 0 | 0 |
| 2 | survivor | 97 | 51 | 34 | 30 | 88 | 0 | 18 |
| 3 | supply | 98 | 59 | 40 | 82 | 43 | 1 | 29 |
| 4 | leak, eggs | 76 | 60 | 23 | 198 | 37 | 1 | 36 |
| 5 | robot, meteors | 146 | 48 | 31 | 260 (boss) | 27 | 3 (+1 by day) | 50 |
| 6 | leak, survivor | 112 | 67 | 28 | 177 | 49 | 1 | 65 |
| 7 | eggs, robot | 136 | 47 | 30 | 306 | 27 | 2 | 78 |
| 8 | supply, meteors | 192 | 36 | 19 | 297 | 39 | 3 | 100 |
| 9 | eggs, robot | 226 | 55 | - | launch: 362 damage, min HP 23, 2 medkits | | | WIN |

- Ship 100% at dusk on day 8, LAUNCH pressed on day 9 with 41 s of day left, 13-14 aliens alive at
  the peak of the 40 s countdown, lift-off. Night scrap (kills) was 24-108 a night.
- Totals: 14 medkits (168 scrap), 7 upgrades (240 scrap), 13 food eaten, 320 scrap unspent at the
  end. Every event type was played: the survivor walked through both doors into the base twice,
  the leak was sealed twice, three robots were destroyed in the Cargo Bay.
- **Oxygen was no longer a concern** (never under 36) and **19 canisters were left unused.**
- **Eggs could not be taken when the incubator's 3 slots were full** (several times from day 3):
  the prompt stays and answers "The incubator is full".
- Some prompts needed two or three presses when two prompts stood close together (Roblox shows
  only the nearest one). Not changed.

### Changes made after run 2
- `OXYGEN_DRAIN` 1.0 -> 1.1, `CRATE_O2_CHANCE` 0.1 -> 0.05.
- An egg taken while the incubator is full is broken down for 8 scrap (`EGG_SALVAGE_SCRAP`)
  instead of staying untakeable.
- `maxAlive` (cap of aliens alive) now grows with extra players like the wave size does; before,
  only the wave size grew, so the cap cancelled it. **Guess: not run with 2+ players.**
- HUD: the toast has a dark backing, wraps to two lines, and it, the objective line and the event
  banner are now `screen width - 430 px` wide, so they end 215 px from each side: clear of the left
  panel and of the O2 / EAT / HIT buttons (which take 184 px on the right). **Seen** in a Studio
  screenshot at 1226 x 764; on a phone screen it is worked out from the numbers, not seen.
- HUD: toasts are translated to Thai on the client when the language is Thai (28 pattern rules;
  "EVENT: ..." toasts are dropped in Thai because the banner already says it). **Seen:** all 30
  real toast texts run through the rules in Studio and come out right. Not seen on a Thai phone.

### Run 4 — end-game check (Studio-only patch: start at day 9, 30 s days; removed afterwards). **Seen.**
- **Launch abort works:** LAUNCH pressed, the idle player was knocked out, the countdown went back
  to 0, the aliens were cleared (it was day), the ship prompt came back.
- **Standing still is fatal:** the day-9 launch wave (7 aliens) took 160 health in about 3 s from a
  player who did not press HIT. The fight depends on constant HIT presses (each hit stuns and
  pushes back every alien in reach).
- **Boss night 10 is beatable solo** with blade level 4, 160 health and medkits: the 1200-health
  boss fell in about 14 s, lowest health 10, no knock-out, the night was survived.
- **LOSE works:** the night-10 timer ran out at 90% ship, "LOSE" was set, and 15 s later a new run
  started with scrap, ship, food and upgrades reset.
- The rogue robot never left the Cargo Bay while the player stood in the base (its X stayed 160).

### Run 3 — numbers after run 2, full run. **Seen: WIN on day 8, 0 deaths, no errors or warnings.**

| Day | Events | Day scrap | Min O2 | Idle s (of 90) | Night damage | Night min HP | Ship % at dusk |
|---|---|---|---|---|---|---|---|
| 1 | eggs | 67 (joined 36 s late) | 52 | 4 | 37 | 62 | 6 |
| 2 | leak | 79 | 50 | 22 | 48 | 71 | 15 |
| 3 | supply | 109 | 45 | 32 | 178 | 21 | 27 |
| 4 | robot, meteors | 205 | 25 | 9 | 129 | 42 | 47 |
| 5 | survivor, meteors | 222 | 26 | 17 | 249 (boss) | 31 | 67 |
| 6 | eggs, leak | 113 | 54 | 23 | 177 | 57 | 81 |
| 7 | supply, survivor | 171 | 40 | - | 257 | 66 | 97 |
| 8 | robot, leak | 174 | 57 | - | launch at dusk, lift-off 22 s into the night | | WIN |

- **Night 1 is safe now:** 37 damage, lowest health 62, no medkit (2 aliens a wave).
- **Egg salvage seen three times:** "The incubator is full: egg salvaged for +8 Scrap".
- The launch countdown ran across nightfall and still ended in WIN.
- **A meteor day paid about twice any other day** (205 and 222 scrap): 14 chunks x 6 = 84 scrap.
  Changed after the run: `METEOR_CHUNK_SCRAP` 6 -> 5.
- 17 canisters were still unused at the end even at a 5% crate chance (one free canister a day
  on the pedestal, one per survivor). Left alone: the owner found oxygen too harsh on a phone.
- **Prompts standing close together:** in runs 2 and 3 the bot pressed the pedestal canister, an
  egg or a crate three times with no effect on most days. Roblox shows only the nearest prompt
  per button, and a hidden prompt cannot be pressed. With every prompt set to "always show" on
  the client (days 5-8 of run 3) it did not happen again. Changed after the run: crates, eggs,
  the pedestal, the trader and all event prompts use `Exclusivity = AlwaysShow`; the ship keeps
  the default. **Seen** only as: the game starts without errors and 18 prompts carry the setting.
  **Guess:** that this was the cause (4 clean days are not proof).

**How fast is "day 8-10"?** The bot won on day 9 (run 2) and day 8 (run 3). It loots faster than a
phone player but also stands still in meteor showers and buys 14 medkits. If the owner cannot
reach 100% by day 10 on a phone, lower `REPAIR_COST` (10) to 8 or 9.

### Not fixed / not tested
- Two or more players: nothing was run (one Studio client). The `maxAlive` change is unseen.
- The toast layout and Thai toasts on a real phone.
- `Config.BUILD` is still 34: the cloud session sets it when it uploads.
- Meteors also aim at a player standing in the base (30 damage each); the bot lost 60-116 health
  on meteor days because it does not dodge. Left as designed.
- Nights from day 4 cost 1-3 medkits each for a player who stands and fights. Left: it is the
  main scrap sink besides the ship, and no night killed the bot after the tuning.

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
