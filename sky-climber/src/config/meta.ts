import { configureAds } from '@kit/core/ads';
import { configureKit } from '@kit/core/config';
import { configureIap } from '@kit/core/iap';
import { configureMissions, type MissionDef } from '@kit/core/missions';
import { configurePass, type PassReward, type PassTier } from '@kit/core/pass';
import { configureRewards, type Reward } from '@kit/core/rewards';
import { configureSocial } from '@kit/core/social';
import type { KitSave } from '@kit/core/save';
import { META } from '@/config/tuning';
import { PRODUCTS, type Product } from '@/config/products';
import { updateSave, type SkyClimberSave } from '@/systems/save';

/**
 * Everything Sky Climber tells the arcade kit about itself.
 *
 * The kit owns the machinery — streaks, rollovers, XP curves, purchase
 * reconciliation — and knows nothing about metres, squirrel skins or hearts.
 * This file is the whole of what makes those shared systems *this* game, and
 * it is the file the next game rewrites. Nothing else in `src/` configures the
 * kit, so "what would a second game have to supply?" has exactly one answer.
 */

type Save = KitSave & SkyClimberSave;

/** 7-day login cycle. Escalating, with the biggest payout on day 7. */
export const DAILY_TABLE: Reward[] = [
  { kind: 'coins', amount: 25 },
  { kind: 'coins', amount: 40 },
  { kind: 'heart', amount: 1 },
  { kind: 'coins', amount: 75 },
  { kind: 'revive', amount: 1 },
  { kind: 'coins', amount: 120 },
  { kind: 'skinToken', amount: 1 },
];

export const WEEKLY_CHEST: Reward = { kind: 'coins', amount: 300 };
export const MONTHLY_CHEST: Reward = { kind: 'skinToken', amount: 3 };

/**
 * Metrics a Sky Climber run reports. Missions name one of these.
 *
 * `metres` is both a single-run metric (best height) and an accumulating one
 * (metres climbed today) — which of the two a mission means is `single`, not a
 * separate metric name.
 */
export const DAILY_POOL: MissionDef[] = [
  { id: 'reach120', metric: 'metres', target: 120, reward: 40, single: true },
  { id: 'reach200', metric: 'metres', target: 200, reward: 70, single: true },
  { id: 'reach300', metric: 'metres', target: 300, reward: 110, single: true },
  { id: 'climb500', metric: 'metres', target: 500, reward: 50 },
  { id: 'climb1000', metric: 'metres', target: 1000, reward: 90 },
  { id: 'stomp15', metric: 'stomps', target: 15, reward: 45 },
  { id: 'stomp30', metric: 'stomps', target: 30, reward: 80 },
  { id: 'coins60', metric: 'coins', target: 60, reward: 40 },
  { id: 'coins150', metric: 'coins', target: 150, reward: 85 },
  { id: 'combo4', metric: 'combo', target: 4, reward: 60, single: true },
  { id: 'combo6', metric: 'combo', target: 6, reward: 100, single: true },
  { id: 'runs5', metric: 'runs', target: 5, reward: 35 },
  { id: 'items8', metric: 'items', target: 8, reward: 50 },
  { id: 'stars3', metric: 'stageStars', target: 3, reward: 70 },
];

/** Weekly missions are the same shape, just bigger and worth more. */
export const WEEKLY_POOL: MissionDef[] = [
  { id: 'w_climb6000', metric: 'metres', target: 6000, reward: 350 },
  { id: 'w_stomp150', metric: 'stomps', target: 150, reward: 350 },
  { id: 'w_coins800', metric: 'coins', target: 800, reward: 350 },
  { id: 'w_runs30', metric: 'runs', target: 30, reward: 300 },
  { id: 'w_reach400', metric: 'metres', target: 400, reward: 400, single: true },
  { id: 'w_stars12', metric: 'stageStars', target: 12, reward: 400 },
];

export const DAILY_COUNT = 3;

export const PASS_TIERS = 30;

/** Milestone tiers pay a skin; the rest keep the drip going. */
export function passTable(): PassTier[] {
  const table: PassTier[] = [];
  for (let tier = 1; tier <= PASS_TIERS; tier++) {
    const milestone = tier % 10 === 0;
    const half = tier % 5 === 0;
    table.push({
      tier,
      free: milestone
        ? { kind: 'gems', amount: 40 }
        : half
          ? { kind: 'hearts', amount: 1 }
          : { kind: 'coins', amount: 60 + tier * 8 },
      premium: milestone
        ? { kind: 'skin', amount: 1, id: tier === 10 ? 'tiger' : tier === 20 ? 'bat' : 'hornbill' }
        : half
          ? { kind: 'gems', amount: 30 }
          : { kind: 'coins', amount: 140 + tier * 14 },
    });
  }
  return table;
}

/** XP a finished run is worth. Capped so one huge run cannot skip the season. */
export function runXp(metres: number, stomps: number, coins: number): number {
  return Math.min(600, Math.round(metres * 1.2 + stomps * 8 + coins * 1.5));
}

/** Grant a login reward the kit does not know how to pay. */
function grantReward(save: KitSave, r: Reward): void {
  const s = save as Save;
  switch (r.kind) {
    case 'heart':
    case 'revive':
      // Hearts and revives convert to coins at the shop rate: the run-start
      // heart top-up already spends coins, so paying coins is the same value
      // through one code path instead of two.
      s.coins += r.amount * META.coinsPerHeart;
      break;
    case 'skinToken':
      s.coins += r.amount * 150;
      break;
    default:
      s.coins += r.amount;
      break;
  }
}

/** Grant a season-pass reward the kit does not know how to pay. */
function grantPass(save: KitSave, r: PassReward): void {
  const s = save as Save;
  if (r.kind === 'hearts') s.inventory.hearts += r.amount;
  else if (r.kind === 'skin' && r.id && !s.skins.owned.includes(r.id)) s.skins.owned.push(r.id);
}

/** Grant the parts of a purchase that are not currency or an entitlement. */
function grantProduct(save: KitSave, product: Product): void {
  const s = save as Save;
  for (const skin of product.skins ?? []) {
    if (!s.skins.owned.includes(skin)) s.skins.owned.push(skin);
  }
}

let installed = false;

/**
 * Hand the kit this game's tables. Must run before any kit system is called;
 * `main.ts` and the test setup file are the two places that do it.
 */
export function installKit(): void {
  if (installed) return;
  installed = true;

  configureKit({
    gameId: 'skyclimber',
    appName: 'Sky Climber',
    coinsPerRevive: META.coinsPerHeart,
    dailyCycleDays: META.dailyCycleDays,
    weeklyDays: META.weeklyDays,
    monthlyDays: META.monthlyDays,
    streakGraceHours: META.streakGraceHours,
    rankPageSize: META.rankPageSize,
    dayZoneOffsetHours: 7, // Asia/Bangkok: the game's home market
  });

  configureRewards({
    daily: DAILY_TABLE,
    weekly: WEEKLY_CHEST,
    monthly: MONTHLY_CHEST,
    applyExtra: grantReward,
  });

  configureMissions({ daily: DAILY_POOL, weekly: WEEKLY_POOL, dailyCount: DAILY_COUNT });

  configurePass({ table: passTable(), applyExtra: grantPass });

  configureIap<Product>({
    products: PRODUCTS,
    applyExtra: (save, product) => grantProduct(save, product),
  });

  // Share counters live in this game's save, not the kit's — the kit has no
  // opinion about them and a game that never shows them should not store them.
  configureSocial({
    onShared: (kind) => {
      updateSave((s) => {
        if (kind === 'score') s.stats.sharesSent++;
        else s.stats.invitesSent++;
      });
    },
  });

  configureAds({ interstitialEvery: 3, graceRuns: 2 });
}
