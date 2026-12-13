# NEXT — work order for the next session (SALVAGE ZERO)

Read `CLAUDE.md`, `STATUS.md` and the top entries of `REPORT.md` first. Branch
`claude/ecstatic-ritchie-f5v224`; `git pull` before starting, commit (`SZ: ...`) and push when
done. Reply to the owner in Thai. Direction: things to do over prettier objects; no new 3D models.

## State (2026-12-13 night)
Build 34 is live. `src/` is newer and **not uploaded yet**: tuned numbers and fixes from three full
bot runs in Studio, plus two new events (trader ship, secret room) that were function-tested in
Studio but have not been through a full 10-day run (top two entries of `REPORT.md`). Runs 2 and 3
(before the new events) were won on day 9 and day 8 with no knock-outs and no script errors.

## Tasks, in order
0. **Cloud session: upload `src/`** (set `Config.BUILD`), then ask the owner to play one run on
   the phone and report: the day the ship reached 100%, knock-outs, whether oxygen felt fair,
   whether the toast covers anything, whether toasts are Thai, whether the PETS panel shows
   levels and keeps them after rejoining, whether the trader ship and the
   hidden door (purple seam, south wall of the Cargo Bay) were found. If the owner cannot reach
   100% by day 10, lower `REPAIR_COST` (10) to 8 or 9; if the win comes before day 7, lower
   `SECRET_SCRAP` (40) or raise the trader prices.
1. Done: full 10-day test. 2. Done: tuning (first pass). 3. Done, except what only a phone or a
   second player can show.
4. Done: trader ship and secret room events; a full 10-day bot run with all 8 events was won on
   day 9 (run 5 in `REPORT.md`).
5. Done: pet levels from duplicate hatches and two collection goals. After the upload, check on
   the live game that a pet's level is still there after leaving and rejoining (the save format
   gained a `copies` field; Studio cannot run DataStores).
6. Done: crew rank (`Progress.luau`): XP every run, +4 starting scrap per rank above 1. After the
   upload, check on the live game that the rank is still there after leaving and rejoining.
7. **Multiplayer (still open):** test with 2-4 players, cap the server at 4. The Studio MCP can
   only start a one-player test, so the owner has to start it by hand (Studio: Test tab, Clients
   and Servers, 2 players) or play with a friend on the live game; the cap is the place's server
   size on the Roblox site (or Open Cloud from the cloud session). Never run with 2+ players:
   the alien cap that grows with the player count, a hatch shared by players with different
   copy counts, crew-rank bonuses adding up.

## Testing with the bot (PC session)
The bot and the server logger are in `tools/bot/` (not built into the game): start a play test,
then paste `server_logger.luau` (Server) and `client_bot.luau` (Client) into the Studio MCP's
execute_luau. Read `ServerStorage.BotStats` and the player's `BotLog` / `ToastLog`. Two things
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
