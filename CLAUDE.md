# CLAUDE.md — FinCalc Hub (working name)

> Single source of truth. Read this file + STATUS.md at the start of EVERY session.
> Follow milestone gates in BUILD_PLAN.md. Never skip ahead without owner approval.

## 1. What we are building

A **free financial calculator tool site** targeting the **US market (English)**,
monetized with display ads (AdSense first, premium networks later) + affiliate.

Strategy = Tool Site × High-CPC Niche:
- Tools survive AI Overviews (users must click to *use* a calculator).
- Finance/loan/mortgage context attracts the highest-paying ad categories
  (insurance, loans, mortgage advertisers).
- Long-tail + programmatic state pages avoid competing with big brands head-on.

**Success metric (12 mo):** 50k+ organic visits/mo from Tier-1 countries, AdSense approved,
RPM-positive, zero manual content maintenance.

## 2. Tech stack (do not change without owner approval)

- **Astro.js (latest, static output)** + Tailwind CSS
- Calculators = vanilla TS island components (`client:visible`), no React needed
- Hosting: **Cloudflare Pages** (free tier), repo on GitHub
- No database. All programmatic data lives in `/src/data/*.json`
- Charts: lightweight (Chart.js via CDN or pure SVG) — keep JS bundle minimal
- Analytics: Cloudflare Web Analytics (no cookie banner needed initially)

## 3. Site architecture

```
/                          → homepage (tool directory, categories)
/mortgage-calculator/      → flagship tool (rich: PITI, taxes, PMI, amortization)
/loan-payoff-calculator/
/debt-snowball-calculator/
/refinance-calculator/
/auto-loan-calculator/
/[state]/mortgage-calculator/   → 50 programmatic state pages (Milestone 3)
/guides/[slug]/            → supporting E-E-A-T articles (Milestone 4)
/about/ /privacy/ /terms/ /contact/  → required for AdSense approval
```

## 4. Non-negotiable quality rules

1. **Every calculator must be genuinely better-or-equal to top-3 SERP results.**
   Check competitors before building. Include amortization tables, shareable
   result URLs (query params), and printable results.
2. **Programmatic state pages must contain REAL differentiating data:**
   state property-tax rate, average home price, homestead notes — sourced into
   `/src/data/states.json` with a `sources` field. No pure find-and-replace pages.
3. **YMYL compliance:** every page gets a visible disclaimer
   ("educational purposes, not financial advice"), an About page with a named
   author entity, and cited data sources. AdSense is strict on finance niches.
4. **Performance:** Lighthouse ≥ 95 on mobile for every template. Ads come later;
   don't pre-optimize ad slots, but leave `<!-- AD_SLOT -->` comment markers.
5. **SEO per page:** unique title/meta, FAQPage + SoftwareApplication schema
   (JSON-LD), breadcrumbs, internal links between related tools.
6. All UI copy in **US English**. Currency USD. Date format MM/DD/YYYY.

## 5. Workflow rules (owner's standard pattern)

- Milestone-gated. At the end of each milestone: run build, self-audit vs the
  gate checklist in BUILD_PLAN.md, update STATUS.md, then **git commit + stop**
  and wait for owner review.
- Update STATUS.md before ending ANY session (even mid-milestone).
- Commit messages: `M{n}: short description` e.g. `M1: mortgage calculator core`.
- If a decision isn't covered here → write the question in STATUS.md
  under "Pending decisions" and choose the most conservative option.

## 6. Monetization roadmap (context only — no ad code until owner says)

1. Build 5 tools + 10 guides + required pages → apply AdSense
2. AdSense approved → add slots (below fold near results, in-content on guides)
3. 10k sessions/mo → evaluate Ezoic/Monumetric; 50k → Mediavine-class
4. Affiliate layer: relevant finance offers on results pages (owner selects programs)

## 7. Out of scope (do NOT build)

- User accounts, saved data, backend/API of any kind
- Live mortgage-rate feeds (requires paid API — Phase 2 discussion)
- Non-US localization

## 8. Unrelated project parked in this repo: `/sky-climber/`

The `sky-climber/` folder is a **completely separate project** (a Thai-language
mobile game, Phaser 4 + Capacitor). It is parked here only because the owner
could not create a second repo yet.

- It has **nothing to do with FinCalc Hub** — different stack, different market,
  different language, different milestones.
- When working on the game, read `sky-climber/CLAUDE.md` + `sky-climber/STATUS.md`
  and ignore this file entirely. When working on FinCalc Hub, ignore `sky-climber/`.
- Never mix the two: no shared deps, no shared config, no cross-imports.
  The game must stay independent of FinCalc Hub so it can be moved out as-is.

**Also parked here: `/shardfall/`** — a second Thai-language mobile game
(three.js, a vertical digging/falling game). Same rule as `sky-climber/`: nothing
to do with FinCalc Hub, and it reads `shardfall/CLAUDE.md` + `shardfall/STATUS.md`
only. It is a separate npm project with its own `package.json`.

**Also parked here: `/phipunch/`** — a third Thai-language mobile game
("ผีพันช์ / Phi Punch", a two-button Muay Thai brawler in three.js). Same rule as the
others: it reads `phipunch/CLAUDE.md` + `phipunch/STATUS.md` only, and it is a
separate npm project with its own `package.json`.

**Also parked here: `/arcade-kit/`** — shared meta-systems (save, login rewards,
missions, season pass, leaderboard, ads, IAP, menu widgets) used by `sky-climber/`
and available to `shardfall/`, `phipunch/` and any future game in this repo. Same rule: nothing to do with FinCalc Hub,
no shared deps or config with it, and it is not part of the calculator site's
build. Moving the game out means moving `arcade-kit/` with it.

**Also parked here: `/salvage-zero/`** — a Roblox co-op survival game (Luau + Rojo,
published through Roblox Open Cloud). Same rule as the others: it reads
`salvage-zero/CLAUDE.md` + `salvage-zero/STATUS.md` only, shares nothing with
FinCalc Hub or the other games, and is not part of the calculator site's build.
