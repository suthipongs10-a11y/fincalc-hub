# STATUS.md — Session Log

> Claude Code: update this file before ending every session.

## Current state
- **Milestone:** M0 not started
- **Last commit:** (none — repo just initialized)
- **Build status:** n/a

## Next actions
1. Start M0: scaffold Astro + Tailwind per CLAUDE.md §2–3
2. Owner decision needed: final domain name (see below)

## Pending decisions (owner)
- [ ] Domain name — candidates to check availability:
      calcpiti.com / mortgagemath.io / payoffcalc.com / (owner's ideas)
      Working name "FinCalc Hub" until decided.
- [ ] Author entity name for About page (real name or pen name)

## Session history
- 2026-07-11 — Project docs created (CLAUDE.md, BUILD_PLAN.md, STATUS.md).
  No code yet.

## Known issues / notes
- (empty)

## Unrelated: parked game projects

Four folders in this repo have nothing to do with FinCalc Hub. They are parked
here only because the owner could not create a second repo yet, and none of them
affects any milestone on this page. Each is a separate npm project with its own
CLAUDE.md and STATUS.md; read those, not this file, when working on them.

| Folder | What | Read |
|---|---|---|
| `sky-climber/` | "ปีนฟ้า / Sky Climber" — a Thai-language mobile game (Phaser 4 + three.js + Capacitor) | `sky-climber/README.md` |
| `shardfall/` | "ขุดลง / Shardfall" — a second Thai-language mobile game (three.js + Capacitor) | `shardfall/CLAUDE.md` |
| `phipunch/` | "ผีพันช์ / Phi Punch" — a third Thai-language mobile game (three.js + Capacitor) | `phipunch/CLAUDE.md` |
| `arcade-kit/` | Shared meta-systems (save, login rewards, missions, season pass, leaderboard, ads, IAP) used by the games | `arcade-kit/README.md` |

Moving a game out of this repo means taking `arcade-kit/` and that game's
workflow in `.github/workflows/` with it.

- 2026-08-27 — `sky-climber/` parked here.
- 2026-08-28 — `shardfall/` and `arcade-kit/` parked here; all three merged to
  `main` (PR #1) so that no single branch has to carry every game at once.
- 2026-08-28 — `phipunch/` parked here.
