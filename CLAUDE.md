# CLAUDE.md — Monorepo Root

> This repository is a **monorepo that hosts multiple independent websites**.
> Each site lives in its own folder under `sites/` and is fully self-contained
> (its own Astro project, `package.json`, `CLAUDE.md`, and `STATUS.md`).

## How to work in this repo (READ FIRST)

1. **Identify which site the request is about**, then work ONLY inside that
   site's folder (`sites/<name>/`). Do not mix files, data, or context between
   sites.
2. **Read that site's own `sites/<name>/CLAUDE.md` + `STATUS.md`** at the start
   of every session. Those files are the single source of truth for that site.
   This root file only routes you to the right place.
3. Run build/test/npm commands **from inside the site folder**, not from the
   repo root. Each site has its own `node_modules` and scripts.
4. Never assume rules from one site apply to another. Stacks, domains, and
   content strategies can differ per site.

## Sites in this repo

| Folder | Site | Domain | Status |
|--------|------|--------|--------|
| `sites/payofflogic/` | Payoff Logic — US financial calculators | payofflogic.com | Active (see its STATUS.md) |
| `sites/yumngen/` | ยืมเงิน.com — Thai loan info + calculators | ยืมเงิน.com (`xn--72c0bwad6gpa8d.com`) | Active — M0-M4 done (58 pages), M5 AdSense awaiting owner |

<!-- Add a row here when a new site is created. Keep this table current. -->

## Adding a new site

1. `mkdir -p sites/<name>` and scaffold its own project inside.
2. Give it its own `CLAUDE.md` (goals, stack, rules) and `STATUS.md`.
3. Add a row to the table above.
4. Deploy as a **separate Cloudflare Pages project** whose *root directory* is
   set to `sites/<name>/` (one repo → many Pages projects → many domains).

## Repo-wide conventions

- Commit messages are prefixed with the site folder so history stays legible,
  e.g. `payofflogic: M2 refinance calculator` or `<newsite>: initial scaffold`.
  (Payoff Logic's older `M{n}: ...` milestone convention still applies within
  its own `sites/payofflogic/CLAUDE.md`.)
- `.gitignore` at the root covers `dist/`, `.astro/`, `node_modules/` for every
  site.
