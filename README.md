# fincalc-hub — Monorepo

This repository hosts **multiple independent websites**. Each site is fully
self-contained in its own folder under `sites/`.

## Sites

| Folder | Site | Domain |
|--------|------|--------|
| [`sites/payofflogic/`](sites/payofflogic/) | Payoff Logic — free US financial calculators | payofflogic.com |

## Working on a site

Each site is its own Astro project. Commands run from inside the site folder:

```bash
cd sites/payofflogic
npm install      # first time only
npm run dev      # local dev server
npm run build    # static build → dist/
npm test         # unit checks
```

## Deployment

Each site deploys as a **separate Cloudflare Pages project** with its
*root directory* set to that site's folder (e.g. `sites/payofflogic`). One
repo can therefore serve several sites on different domains.

## Adding a new site

See [`CLAUDE.md`](CLAUDE.md) for the full checklist.
