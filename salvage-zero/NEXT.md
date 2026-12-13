# NEXT — work order for the next session (SALVAGE ZERO)

Read `CLAUDE.md`, `STATUS.md` and the top entries of `REPORT.md` first. Branch
`claude/ecstatic-ritchie-f5v224`; `git pull` before starting, commit (`SZ: ...`) and push when
done. Reply to the owner in Thai. Direction: things to do over prettier objects; no new 3D models.

## State (2026-12-13)
Build 34 is live: 10-day run, daily events, night waves, pets that fight, launch countdown.
The owner played build 33 on a phone: it loads, the event objective and the survivor escort
work, no red error text seen. Problems seen in that play:
- Night 1: a full-health player in the Cargo Bay was knocked out 8 s into the night.
  Build 34 lowered `CREATURE_DAMAGE` 7 -> 4 (untested).
- Oxygen was 19 at nightfall after one Cargo Bay trip (drain 1.3/s): probably too harsh.
- The day (75 s) ended before the survivor was brought home.
- The toast text overlaps the O2 button; toasts are English while the objective is Thai.

## Tasks, in order
1. **Test a full 10-day run** (PC session: Studio bot test; cloud session: cannot run the game,
   ask the owner for screenshots). Record script errors, deaths per night, scrap per day,
   ship % per day, lowest oxygen and food. Write the numbers in `REPORT.md`.
2. **Tune `src/shared/Config.luau`** so that one player: survives nights 1-2 with care,
   finishes a Cargo Bay trip with oxygen to spare, can finish the day's event in time, and
   reaches 100% ship around day 8-10. Check 2-4 players do not make it trivial.
3. **Fix what the test finds**, plus: toast position (must not cover the buttons), Thai text
   for toasts when the locale is Thai, check the survivor passes the doors, the robot stays
   in the Cargo Bay, launch countdown and abort work, boss nights 5 and 10 are beatable.
4. **Two events from the brief not built yet:** trader ship (a rare visitor with special
   offers) and secret room (a hidden door with a reward). Build from parts, moving things
   as separate models.
5. **Deeper eggs/pets:** pet levels or merging duplicates, a reason to collect all six.
6. **Permanent progress across runs:** something kept after a win or loss (DataStore; skip
   in Studio as `Eggs.luau` does).
7. **Multiplayer:** test with 2-4 players, cap the server at 4.

## Rules that are easy to break
- Cloud session publishes with `./scripts/publish.sh`; set `Config.BUILD` to the version the
  upload will get (if the returned number differs, set BUILD to that number + 1 and upload
  again). Studio must be closed during an upload. Never publish from Studio.
- PC session does not upload: it tests, fixes, writes `REPORT.md`, pushes.
- The Roblox API key lives only on the cloud environment `fincalc-hub-roblox`; never write
  it in the repo or in chat.
- Before every push: `stylua --check src` (cloud: also `selene` shows 0 parse errors).
- Every action must work with touch. Update `STATUS.md` and `REPORT.md` before ending.
