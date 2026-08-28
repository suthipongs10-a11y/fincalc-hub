import { dayKey } from '@kit/core/time';
import type { KitSave } from '@kit/core/save';

/**
 * Season pass.
 *
 * A season is a fixed 8-week window derived from the calendar, so no server is
 * needed to agree on which one is running. Progress is XP earned by playing;
 * the free track always pays, and the premium track is unlocked once per season
 * by a purchase. Nothing on either track affects gameplay balance — it is
 * cosmetics and soft currency, which keeps the leaderboard comparable.
 *
 * A pass is only worth running once there is a player base. This is the
 * machinery; switching it on is a business decision, per game.
 */

export interface PassReward {
  /** `coins` and `gems` are granted by the kit; anything else by the game. */
  kind: string;
  amount: number;
  /** Item id when the kind names a thing rather than a currency, e.g. a skin. */
  id?: string;
}

export interface PassTier {
  tier: number;
  free: PassReward | null;
  premium: PassReward | null;
}

export const SEASON_LENGTH_DAYS = 56;

interface PassSetup {
  /** One entry per tier, ascending. Length is the season's tier count. */
  table: PassTier[];
  /** XP needed for tier 1. */
  xpBase: number;
  /** Extra XP each tier costs over the last. */
  xpStep: number;
  /** Grant a reward kind the kit does not know. */
  applyExtra?: (save: KitSave, reward: PassReward) => void;
}

/** A flat placeholder season, so the pass screen works before a game sets one. */
function placeholderTable(): PassTier[] {
  return Array.from({ length: 30 }, (_, i) => ({
    tier: i + 1,
    free: { kind: 'coins', amount: 60 + (i + 1) * 8 },
    premium: { kind: 'coins', amount: 140 + (i + 1) * 14 },
  }));
}

let setup: PassSetup = { table: placeholderTable(), xpBase: 400, xpStep: 60 };

/** Register this game's season table at boot. */
export function configurePass(opts: Partial<PassSetup> & Pick<PassSetup, 'table'>): void {
  setup = { xpBase: 400, xpStep: 60, ...opts };
}

/** Tiers in the running season. */
export function tierCount(): number {
  return setup.table.length;
}

/** Total XP required to have reached `tier`. */
export function xpForTier(tier: number): number {
  let total = 0;
  for (let i = 1; i <= tier; i++) total += setup.xpBase + (i - 1) * setup.xpStep;
  return total;
}

/** Season key: the calendar day the current 8-week window began. */
export function seasonKey(day = dayKey()): string {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(4, 6));
  const d = Number(day.slice(6, 8));
  const now = Date.UTC(y, m - 1, d);
  // Anchored to a fixed epoch so every device computes the same window.
  const epoch = Date.UTC(2026, 0, 5); // a Monday
  const elapsed = Math.floor((now - epoch) / 86400000);
  const index = Math.floor(elapsed / SEASON_LENGTH_DAYS);
  const start = new Date(epoch + index * SEASON_LENGTH_DAYS * 86400000);
  return `${start.getUTCFullYear()}${String(start.getUTCMonth() + 1).padStart(2, '0')}${String(
    start.getUTCDate()
  ).padStart(2, '0')}`;
}

/** Days left in the running season, for the countdown on the pass screen. */
export function daysLeft(day = dayKey()): number {
  const key = seasonKey(day);
  const ky = Number(key.slice(0, 4));
  const km = Number(key.slice(4, 6));
  const kd = Number(key.slice(6, 8));
  const start = Date.UTC(ky, km - 1, kd);
  const now = Date.UTC(Number(day.slice(0, 4)), Number(day.slice(4, 6)) - 1, Number(day.slice(6, 8)));
  return SEASON_LENGTH_DAYS - Math.floor((now - start) / 86400000);
}

export function tierTable(): PassTier[] {
  return setup.table;
}

export function tierFromXp(xp: number): number {
  let tier = 0;
  while (tier < tierCount() && xp >= xpForTier(tier + 1)) tier++;
  return tier;
}

/** Roll the block over when a new season starts. Mutates `save`. */
export function ensureSeason(save: KitSave, day = dayKey()): void {
  const key = seasonKey(day);
  if (save.pass.season !== key) {
    save.pass.season = key;
    save.pass.xp = 0;
    save.pass.claimedFree = [];
    save.pass.claimedPremium = [];
  }
}

export function hasPremium(save: KitSave, day = dayKey()): boolean {
  return save.entitlements.seasonPremium === seasonKey(day);
}

export function addXp(save: KitSave, amount: number, day = dayKey()): number {
  ensureSeason(save, day);
  const before = tierFromXp(save.pass.xp);
  save.pass.xp += amount;
  return tierFromXp(save.pass.xp) - before;
}

export interface ClaimOutcome {
  ok: boolean;
  reward?: PassReward;
}

/** Claim one tier on one track. Requires the tier to be reached and unclaimed. */
export function claimTier(
  save: KitSave,
  tier: number,
  track: 'free' | 'premium',
  day = dayKey()
): ClaimOutcome {
  ensureSeason(save, day);
  if (tier < 1 || tier > tierCount()) return { ok: false };
  if (tierFromXp(save.pass.xp) < tier) return { ok: false };
  if (track === 'premium' && !hasPremium(save, day)) return { ok: false };

  const list = track === 'free' ? save.pass.claimedFree : save.pass.claimedPremium;
  if (list.includes(tier)) return { ok: false };
  const reward = tierTable()[tier - 1][track];
  if (!reward) return { ok: false };

  list.push(tier);
  applyReward(save, reward);
  return { ok: true, reward };
}

export function applyReward(save: KitSave, r: PassReward): void {
  if (r.kind === 'coins') save.coins += r.amount;
  else if (r.kind === 'gems') save.gems += r.amount;
  else setup.applyExtra?.(save, r);
}

/** Unclaimed tiers the player has already earned — drives the menu badge. */
export function claimablePass(save: KitSave, day = dayKey()): number {
  ensureSeason(save, day);
  const reached = tierFromXp(save.pass.xp);
  const premium = hasPremium(save, day);
  let n = 0;
  for (let tier = 1; tier <= reached; tier++) {
    if (!save.pass.claimedFree.includes(tier)) n++;
    if (premium && !save.pass.claimedPremium.includes(tier)) n++;
  }
  return n;
}
