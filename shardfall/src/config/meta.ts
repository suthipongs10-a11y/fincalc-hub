import { configureAds } from '@kit/core/ads';
import { configureKit } from '@kit/core/config';
import { configureIap } from '@kit/core/iap';
import { configureMissions, type MissionDef } from '@kit/core/missions';
import { configurePass, type PassReward, type PassTier } from '@kit/core/pass';
import { configureRewards, type Reward } from '@kit/core/rewards';
import { configureSocial } from '@kit/core/social';
import type { KitSave } from '@kit/core/save';
import { PRODUCTS, type Product } from '@/config/products';
import { updateSave, type Save } from '@/systems/save';

/**
 * Everything Shardfall tells the arcade kit about itself.
 *
 * The kit owns the machinery — streaks, rollovers, XP curves, purchase
 * reconciliation — and knows nothing about metres, crystals or bubble columns.
 * This file is the whole of what makes those shared systems *this* game, and
 * it is the only file in `src/` that configures the kit, so "what would a
 * third game have to supply?" has exactly one answer.
 *
 * The kit's `coins` is the crystal dug out of the shaft. `gems` is left
 * untouched — see `systems/save.ts` for why there is only one currency.
 */

/** A skin granted by a reward or a purchase; the kit cannot know about skins. */
function giveSkin(save: KitSave, id: string): void {
  const s = save as Save;
  if (!s.skins.includes(id)) s.skins.push(id);
}

/**
 * The 7-day login cycle, escalating, with the loudest payout on day 7.
 *
 * Day 7 pays a continue rather than crystals on purpose: a currency reward on
 * the last day is the same reward as day 6 with a bigger number on it, and the
 * thing a player actually wants after a week of turning up is one more shot at
 * the run that got away.
 */
export const DAILY_TABLE: Reward[] = [
  { kind: 'coins', amount: 60 },
  { kind: 'coins', amount: 90 },
  { kind: 'coins', amount: 130 },
  { kind: 'coins', amount: 180 },
  { kind: 'coins', amount: 240 },
  { kind: 'coins', amount: 320 },
  { kind: 'continue', amount: 1 },
];

export const WEEKLY_CHEST: Reward = { kind: 'coins', amount: 700 };
export const MONTHLY_CHEST: Reward = { kind: 'skin', amount: 1 };

/**
 * What a Shardfall run reports. A mission names one of these.
 *
 * `depth` is both a single-run metric (how deep you got) and an accumulating
 * one (metres dug today) — which of the two a mission means is `single`, not a
 * second metric name.
 */
export const DAILY_POOL: MissionDef[] = [
  { id: 'reach200', metric: 'depth', target: 200, reward: 60, single: true },
  { id: 'reach400', metric: 'depth', target: 400, reward: 100, single: true },
  { id: 'reach700', metric: 'depth', target: 700, reward: 160, single: true },
  { id: 'dig1500', metric: 'depth', target: 1500, reward: 80 },
  { id: 'dig3000', metric: 'depth', target: 3000, reward: 140 },
  { id: 'blocks300', metric: 'blocks', target: 300, reward: 70 },
  { id: 'blocks600', metric: 'blocks', target: 600, reward: 120 },
  { id: 'crystals200', metric: 'crystals', target: 200, reward: 70 },
  { id: 'crystals500', metric: 'crystals', target: 500, reward: 130 },
  { id: 'combo8', metric: 'combo', target: 8, reward: 90, single: true },
  { id: 'boss1', metric: 'bosses', target: 1, reward: 80 },
  { id: 'boss3', metric: 'bosses', target: 3, reward: 150 },
  { id: 'runs5', metric: 'runs', target: 5, reward: 60 },
  { id: 'ride3', metric: 'mounts', target: 3, reward: 80 },
  { id: 'powers5', metric: 'powers', target: 5, reward: 80 },
];

/** Weekly missions are the same shape, just bigger and worth more. */
export const WEEKLY_POOL: MissionDef[] = [
  { id: 'w_dig20000', metric: 'depth', target: 20000, reward: 600 },
  { id: 'w_reach1200', metric: 'depth', target: 1200, reward: 700, single: true },
  { id: 'w_blocks5000', metric: 'blocks', target: 5000, reward: 600 },
  { id: 'w_crystals4000', metric: 'crystals', target: 4000, reward: 600 },
  { id: 'w_runs30', metric: 'runs', target: 30, reward: 550 },
  { id: 'w_boss20', metric: 'bosses', target: 20, reward: 650 },
];

export const DAILY_COUNT = 3;
export const PASS_TIERS = 30;

/**
 * The season pass table.
 *
 * Free every tier, so a player who never pays still has a reason to look; the
 * premium track pays roughly double and puts the two skins where the season
 * sags — a reward at tier 30 alone is a reward nobody reaches.
 */
export function passTable(): PassTier[] {
  const table: PassTier[] = [];
  for (let tier = 1; tier <= PASS_TIERS; tier++) {
    const free: PassReward = { kind: 'coins', amount: 70 + tier * 10 };
    let premium: PassReward = { kind: 'coins', amount: 150 + tier * 18 };
    if (tier === 12) premium = { kind: 'skin', amount: 1, id: 'frost' };
    if (tier === 24) premium = { kind: 'skin', amount: 1, id: 'coal' };
    if (tier % 6 === 0 && tier !== 12 && tier !== 24) {
      premium = { kind: 'continue', amount: 2 };
    }
    table.push({ tier, free, premium });
  }
  return table;
}

/**
 * Register everything, once, before any screen reads it.
 *
 * Called from `main.ts` at boot. Split into a function rather than run on
 * import so the order is visible and a test can call it deliberately.
 */
export function configureMeta(): void {
  configureKit({
    gameId: 'shardfall',
    appName: 'Shardfall',
    // A continue costs about one good run's crystals. Cheap enough to take,
    // dear enough that taking it twice in a row is a decision.
    coinsPerRevive: 250,
    dayZoneOffsetHours: 7,
    // The scores table carries race and style — supabase/scores.sql.
    rankRaces: true,
  });

  configureRewards({
    daily: DAILY_TABLE,
    weekly: WEEKLY_CHEST,
    monthly: MONTHLY_CHEST,
    applyExtra: (save, reward) => {
      // The kit grants coins and gems; a continue and a skin are ours.
      if (reward.kind === 'continue') (save as Save).freeContinues += reward.amount;
      if (reward.kind === 'skin') giveSkin(save, 'saffron');
    },
  });

  configureMissions({ daily: DAILY_POOL, weekly: WEEKLY_POOL, dailyCount: DAILY_COUNT });

  configurePass({
    table: passTable(),
    xpBase: 500,
    xpStep: 70,
    applyExtra: (save, reward) => {
      if (reward.kind === 'continue') (save as Save).freeContinues += reward.amount;
      if (reward.kind === 'skin' && reward.id) giveSkin(save, reward.id);
    },
  });

  configureIap<Product>({
    products: PRODUCTS,
    applyExtra: (save, product) => {
      for (const id of product.skins ?? []) giveSkin(save, id);
    },
  });

  // One interstitial every third finished run, and none at all for a new
  // player's first two: the first thing a player meets must be the game.
  configureAds({ interstitialEvery: 3, graceRuns: 2 });

  configureSocial({});
}

/** Crystals banked and stats updated when a run ends. */
export function bankRun(depth: number, crystals: number): void {
  updateSave((s) => {
    s.coins += crystals;
    s.runs += 1;
    s.totalDepth += depth;
    s.totalCrystals += crystals;
    if (depth > s.bestDepth) s.bestDepth = depth;
  });
}
