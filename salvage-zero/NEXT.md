# NEXT — work order for the next session (SALVAGE ZERO)

Read `CLAUDE.md`, `STATUS.md` and the top entries of `REPORT.md` first. Branch
`claude/ecstatic-ritchie-f5v224`; `git pull` before starting, commit (`SZ: ...`) and push when
done. Reply to the owner in Thai. Direction: things to do over prettier objects; no new 3D models.

## State (2026-12-13 evening)
Build 34 is live. `src/` is newer and **not uploaded yet**: tuned numbers and fixes from three full
bot runs in Studio (top entry of `REPORT.md`). Runs 2 and 3 were won on day 9 and day 8 with no
knock-outs and no script errors.

## Tasks, in order
0. **Cloud session: upload `src/`** (set `Config.BUILD`), then ask the owner to play one run on
   the phone and report: the day the ship reached 100%, knock-outs, whether oxygen felt fair,
   whether the toast covers anything, whether toasts are Thai. If the owner cannot reach 100% by
   day 10, lower `REPAIR_COST` (10) to 8 or 9.
1. Done: full 10-day test. 2. Done: tuning (first pass). 3. Done, except what only a phone or a
   second player can show.
4. **Two events from the brief not built yet:** trader ship (a rare visitor with special
   offers) and secret room (a hidden door with a reward). Build from parts, moving things
   as separate models.
5. **Deeper eggs/pets:** pet levels or merging duplicates, a reason to collect all six.
6. **Permanent progress across runs:** something kept after a win or loss (DataStore; skip
   in Studio as `Eggs.luau` does).
7. **Multiplayer:** test with 2-4 players (Studio: Test tab, Clients and Servers), cap the server
   at 4. The alien cap now grows with the player count; it has never run with 2+ players.

## Testing with the bot (PC session)
The bot and the server logger are not in the repo; `REPORT.md` describes what they do. Two things
to know: a ProximityPrompt can only be pressed by code (`InputHoldBegin`) while it is on screen, so
the bot needs a camera that sees it (top-down works); and `require` from the MCP gives a fresh
copy of a module, so game state must be read and changed through `GameState` attributes.

## Rules that are easy to break
- Cloud session publishes with `./scripts/publish.sh`; set `Config.BUILD` to the version the
  upload will get (if the returned number differs, set BUILD to that number + 1 and upload
  again). Studio must be closed during an upload. Never publish from Studio.
- PC session does not upload: it tests, fixes, writes `REPORT.md`, pushes.
- The Roblox API key lives only on the cloud environment `fincalc-hub-roblox`; never write
  it in the repo or in chat.
- Before every push: `stylua --check src` (cloud: also `selene` shows 0 parse errors).
- Every action must work with touch. Update `STATUS.md` and `REPORT.md` before ending.
