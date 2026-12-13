# NEXT — work order for the next session (SALVAGE ZERO)

Read `CLAUDE.md`, `STATUS.md` and the top entries of `REPORT.md` first. Branch
`claude/ecstatic-ritchie-f5v224`; `git pull` before starting, commit (`SZ: ...`) and push when
done. Reply to the owner in Thai. Direction: things to do over prettier objects; no new 3D models.

## Roles (owner's decision, 2026-12-13)
- **Cloud session builds** new features and uploads.
- **PC session tests only** (run it on Sonnet: `/model sonnet`): play tests in Studio, numbers
  and bugs into `REPORT.md`, push. Fix only small, certain bugs (a typo, a nil error) and say
  so in the report; leave features and design to the cloud session.

## State (2026-12-13)
Build 53 is live and **untested**: Zone 3, the Medical Bay. Its test order is in the top
entry of `REPORT.md`. Builds 49-52 (revive, team lives) passed the one-player tests; nothing
has ever been run with two players (owner invited a friend as a playtester; the friend found
it hard, the owner said not to tune yet).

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
