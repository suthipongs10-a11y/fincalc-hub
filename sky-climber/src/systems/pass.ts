import { bangkokDayKey } from '@/sim/rng';
import type { SaveData } from '@/systems/save';

/**
 * Season pass — RESEARCH.md §2.5.
 *
 * A season is a fixed 8-week window derived from the calendar, so no server is
 * needed to agree on which one is running. Progress is XP earned by playing;
 * the free track always pays, and the premium track is unlocked once per season
 * by a purchase. Nothing on either track affects gameplay balance — it is
 * cosmetics and soft currency, which keeps the leaderboard comparable.
 *
 * RESEARCH.md also notes a pass is only worth running once there is a player
 * base. This is the machinery; switching it on is a business decision.
 */

export interface PassReward {
  kind: 'coins' | 'gems' | 'skin' | 'hearts';
  amount: number;
  /** Skin id when kind is 'skin'. */
  skin?: string;
}

export interface PassTier {
  tier: number;
  free: PassReward | null;
  premium: PassReward | null;
}

export const SEASON_LENGTH_DAYS = 56;
export const TIERS = 30;
/** XP needed for tier 1; each tier costs a little more than the last. */
const XP_BASE = 400;
const XP_STEP = 60;

/** Total XP required to have reached `tier`. */
export function xpForTier(tier: number): number {
  let total = 0;
  for (let i = 1; i <= tier; i++) total += XP_BASE + (i - 1) * XP_STEP;
  return total;
}

/** Season key: the calendar day the current 8-week window began. */
export function seasonKey(day = bangkokDayKey()): string {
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
export function daysLeft(day = bangkokDayKey()): number {
  const key = seasonKey(day);
  const ky = Number(key.slice(0, 4));
  const km = Number(key.slice(4, 6));
  const kd = Number(key.slice(6, 8));
  const start = Date.UTC(ky, km - 1, kd);
  const now = Date.UTC(Number(day.slice(0, 4)), Number(day.slice(4, 6)) - 1, Number(day.slice(6, 8)));
  return SEASON_LENGTH_DAYS - Math.floor((now - start) / 86400000);
}

/** The reward table. Milestone tiers pay a skin; the rest keep the drip going. */
export function tierTable(): PassTier[] {
  const table: PassTier[] = [];
  for (let tier = 1; tier <= TIERS; tier++) {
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
        ? { kind: 'skin', amount: 1, skin: tier === 10 ? 'tiger' : tier === 20 ? 'bat' : 'hornbill' }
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

export function tierFromXp(xp: number): number {
  let tier = 0;
  while (tier < TIERS && xp >= xpForTier(tier + 1)) tier++;
  return tier;
}

/** Roll the block over when a new season starts. Mutates `save`. */
export function ensureSeason(save: SaveData, day = bangkokDayKey()): void {
  const key = seasonKey(day);
  if (save.pass.season !== key) {
    save.pass.season = key;
    save.pass.xp = 0;
    save.pass.claimedFree = [];
    save.pass.claimedPremium = [];
  }
}

export function hasPremium(save: SaveData, day = bangkokDayKey()): boolean {
  return save.entitlements.seasonPremium === seasonKey(day);
}

export function addXp(save: SaveData, amount: number, day = bangkokDayKey()): number {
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
  save: SaveData,
  tier: number,
  track: 'free' | 'premium',
  day = bangkokDayKey()
): ClaimOutcome {
  ensureSeason(save, day);
  if (tier < 1 || tier > TIERS) return { ok: false };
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

export function applyReward(save: SaveData, r: PassReward): void {
  switch (r.kind) {
    case 'coins':
      save.coins += r.amount;
      break;
    case 'gems':
      save.gems += r.amount;
      break;
    case 'hearts':
      save.inventory.hearts += r.amount;
      break;
    case 'skin':
      if (r.skin && !save.skins.owned.includes(r.skin)) save.skins.owned.push(r.skin);
      break;
  }
}

/** Unclaimed tiers the player has already earned — drives the menu badge. */
export function claimablePass(save: SaveData, day = bangkokDayKey()): number {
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
