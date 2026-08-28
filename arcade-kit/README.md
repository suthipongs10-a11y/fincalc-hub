# arcade-kit

Shared meta-systems for small mobile games. Everything a game needs **around**
the gameplay — save, login rewards, missions, a season pass, ranking, friends,
sharing, ads, in-app purchases, the SFX synth and the menu widgets — lives here
once, so a new game is gameplay plus a new UI skin.

Consumed **as source**, through a `@kit/*` path alias. There is no build step,
no npm package and no version number: every game in this repo compiles the same
files, so a fix lands everywhere at once.

```
arcade-kit/
├── core/
│   ├── config.ts        KIT + configureKit()  — the kit's own knobs
│   ├── time.ts          dayKey / weekKey / monthKey / dayDiff, one calendar
│   ├── rng.ts           seeded RNG + dailySeed()
│   ├── colour.ts        shade() / mix()
│   ├── storage.ts       Storage interface, localStorage + Capacitor + memory
│   ├── save.ts          createSaveStore() — kit fields + the game's, merged
│   ├── rewards.ts       daily / weekly / monthly login rewards
│   ├── missions.ts      daily + weekly mission engine
│   ├── pass.ts          season pass: seasons, XP, tiers, claims
│   ├── leaderboard.ts   LeaderboardProvider + LocalLeaderboard
│   ├── leaderboardSupabase.ts   the online provider, same interface
│   ├── friends.ts       friend codes, friends-only board filter
│   ├── social.ts        share sheet, invite links, referral capture
│   ├── ads.ts           rewarded/interstitial wrapper + cadence rules
│   ├── iap.ts           PurchaseProvider, grant(), restore
│   └── audio.ts         Web Audio synth (tones + noise)
└── ui/
    ├── theme.ts         UI palette + FONT scale + configureTheme()
    └── widgets.ts       button / panel / row / text / footer / toast
```

## What the kit owns vs what a game supplies

The rule the whole design follows: **the kit owns the machinery, the game owns
the table.** Streak arithmetic, month rollovers, XP curves, purchase
reconciliation and storage failure modes are identical in every game and hard
to get right — so they are here. Which reward day 7 pays, what a mission counts,
what a tier grants and what a product costs are the game — so they are not.

| Kit | Game |
|---|---|
| streaks, rollovers, cycle position | the reward table |
| mission rollover, progress, claiming | the mission pools and metric names |
| seasons, XP curve, tier claiming | the tier table |
| purchase flow, restore, entitlements | the product catalogue |
| board storage, sorting, dedup | what a "score" means |
| the synth | which sound each event makes |
| widgets and layout primitives | the palette, and the screens themselves |

Anything the kit cannot know is reached through a registered callback
(`applyExtra`, `onShared`), never a `switch` on a game's vocabulary.

## Wiring a new game

One file in the game registers everything, and two places call it: the entry
point, and the test setup. Sky Climber's is `src/config/meta.ts`.

```ts
// 1. Aliases — vite.config.ts, vitest.config.ts, tsconfig.json
//    '@kit' -> ../arcade-kit

// 2. The save: declare only this game's fields.
export const saveStore = createSaveStore<MyGameSave>({
  key: 'mygame.save.v1',
  version: 1,
  gameDefaults: () => ({ /* ... */ }),
  repair: (s) => { /* this game's invariants */ },
});
useSaveStore(saveStore);   // kit systems read the save through this

// 3. The tables.
configureKit({ gameId: 'mygame', appName: 'My Game' });
configureRewards({ daily, weekly, monthly, applyExtra });
configureMissions({ daily: DAILY_POOL, weekly: WEEKLY_POOL, dailyCount: 3 });
configurePass({ table: passTable(), applyExtra });
configureIap({ products: PRODUCTS, applyExtra });
configureSocial({ onShared: (kind) => { /* count it in the game's save */ } });
configureTheme({ accent: 0xffb703, panel: 0x201a2e });   // re-skin the widgets
```

`useSaveStore` is not optional: a kit system called before it throws rather
than inventing a fresh profile and wiping the player's progress.

`configureKit` must run before anything reads a day key — it is what sets the
rollover zone, and rewards, missions and the daily seed all have to agree on it.

## Conventions

- `gameId` prefixes every storage key the kit writes, so two games served from
  one origin never share a leaderboard or a retry queue.
- Scores are `score: number`. What it measures is the game's business.
- Mission metrics are plain strings, matched against the bag of numbers a
  finished run reports. A metric a run does not report counts as zero.
- Reward kinds: the kit grants `coins` and `gems`; every other string goes to
  the game's `applyExtra`.
- No Phaser in `core/` — only `ui/` may import it. `core/` is pure TypeScript
  so it can be unit-tested headlessly and, later, reused off Phaser entirely.
