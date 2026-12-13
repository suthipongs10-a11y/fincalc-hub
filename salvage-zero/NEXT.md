# NEXT — work order for the next session (SALVAGE ZERO)

Read `CLAUDE.md`, `STATUS.md` and the top entries of `REPORT.md` first. Branch
`claude/ecstatic-ritchie-f5v224`; `git pull` before starting, commit (`SZ: ...`) and push when
done. Reply to the owner in Thai. Direction: things to do over prettier objects; no new 3D models.

## Roles (owner's decision, 2026-12-13)
- **Cloud session builds** new features and uploads.
- **PC session tests only** (run it on Sonnet: `/model sonnet`): play tests in Studio, numbers
  and bugs into `REPORT.md`, push. Fix only small, certain bugs (a typo, a nil error) and say
  so in the report; leave features and design to the cloud session.

## State (2026-12-13 late)
Build 49 is live. Builds 48 and 49 were written by reading and have **never been run**:
multiplayer fixes (48) and knocked out / revive / shared team lives (49). See the top two
entries of `REPORT.md`. The owner played build 47 alone on a phone: it works and is more fun.

## Test order for the PC session
1. **Smoke test build 49 first** (`git pull`, sync `src/` into Studio as before, play): does
   the player spawn at all (`CharacterAutoLoads` is false now)? Any script error in the first
   30 s? If nobody spawns, report at once: that is the most important finding.
2. **Knocked out, alone:** kill the player (set health to 0). Expect: toast, objective line
   "YOU ARE DOWN", back at the base after 8 s, `Lives` 3 -> 2, scrap -25%, oxygen and hunger
   100. Repeat until `Lives` is 0, then once more: expect `Outcome = "LOSE"` after 8 s.
3. **Dawn and run end:** a player down with 0 lives while... (alone this is a loss, so only
   check that after the 15 s end screen everyone gets a new character and a new run starts
   with `Lives` 3 and no leftover `DownBeacon` in workspace).
4. **Boss:** killing the boss on night 5 gives `Lives` +1.
5. **Full 10-day bot run** with the bot in `tools/bot/` (adapt it if respawning broke it):
   same table as run 5 (day of 100%, knock-outs, lowest health/oxygen/food, lives used).
6. **Two players, if the owner starts it by hand** (Studio: Test tab, Clients and Servers,
   2 players; the MCP cannot): one dies, a green beam appears, the other taps Revive, the
   first stands up on the spot with half health and no life is used; not revived within 20 s
   costs a life; health of aliens is 25% higher and crates give 50% more than with one player.
7. Things run 5 could not check: pet-collection bonus for 6 kinds, blade upgrade from the
   trader ship, the trader ship leaving at dusk.

## Open work for the cloud session (after the test report)
Tune from the report; XP by days actually present; toast queue; Thai for toasts and
buttons; then new zones (Medical Bay, Research Lab, ...), weapons and gadgets, rank unlocks.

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
