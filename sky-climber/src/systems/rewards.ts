import { META } from '@/config/tuning';
import { bangkokDayKey } from '@/sim/rng';
import type { SaveData } from '@/systems/save';

/**
 * Daily / weekly / monthly login rewards.
 *
 * Written as pure functions over save data plus an explicit `today` key, so the
 * whole calendar behaviour is unit-testable without waiting a week. The rules
 * follow what retention-driven mobile games converged on: an escalating daily
 * curve (missing a day should feel costly), a weekly chest for an unbroken
 * streak, and a monthly chest for showing up on enough distinct days.
 */

export type RewardKind = 'coins' | 'heart' | 'skinToken' | 'revive';

export interface Reward {
  kind: RewardKind;
  amount: number;
}

/** 7-day daily cycle. Escalating, with the biggest payout on day 7. */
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

export interface RewardStatus {
  canClaimDaily: boolean;
  /** 1-based position in DAILY_TABLE that claiming now would grant. */
  nextCycleDay: number;
  streak: number;
  weeklyReady: boolean;
  monthlyReady: boolean;
  monthDays: number;
  monthNeeded: number;
}

/** Day key arithmetic on the Bangkok calendar (`YYYYMMDD` as a number). */
function toDate(key: string): Date {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(4, 6));
  const d = Number(key.slice(6, 8));
  return new Date(Date.UTC(y, m - 1, d));
}

export function dayDiff(a: string, b: string): number {
  if (!a || !b) return Infinity;
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);
}

export function getStatus(save: SaveData, today = bangkokDayKey()): RewardStatus {
  const r = save.rewards;
  const gap = dayDiff(r.lastClaim, today);
  const canClaimDaily = gap >= 1 || !r.lastClaim;
  // A gap of exactly one day continues the streak; anything longer restarts it.
  const continues = gap === 1;
  const streak = canClaimDaily ? (continues ? r.streak + 1 : 1) : r.streak;
  const nextCycleDay = canClaimDaily
    ? (continues ? r.cycleDay % META.dailyCycleDays : 0) + 1
    : r.cycleDay || 1;

  const monthKey = today.slice(0, 6);
  const monthDays = r.monthKey === monthKey ? r.monthDays.length : 0;

  return {
    canClaimDaily,
    nextCycleDay,
    streak,
    // The weekly chest unlocks once per completed 7-day run of the streak.
    weeklyReady: r.streak >= META.weeklyDays && r.weeklyClaimedAt < r.streak - (r.streak % META.weeklyDays),
    monthlyReady: r.monthKey === monthKey && monthDays >= META.monthlyDays && !r.monthlyClaimed,
    monthDays,
    monthNeeded: META.monthlyDays,
  };
}

export interface ClaimResult {
  claimed: Reward[];
  streak: number;
  cycleDay: number;
}

/**
 * Claim everything available today. Mutates `save`; the caller persists.
 * Calling twice in one day is a no-op, so a double-tap cannot double-pay.
 */
export function claimDaily(save: SaveData, today = bangkokDayKey()): ClaimResult | null {
  const status = getStatus(save, today);
  if (!status.canClaimDaily) return null;

  const r = save.rewards;
  const claimed: Reward[] = [DAILY_TABLE[status.nextCycleDay - 1]];

  r.lastClaim = today;
  r.streak = status.streak;
  r.cycleDay = status.nextCycleDay;

  const monthKey = today.slice(0, 6);
  if (r.monthKey !== monthKey) {
    r.monthKey = monthKey;
    r.monthDays = [];
    r.monthlyClaimed = false;
  }
  if (!r.monthDays.includes(today)) r.monthDays.push(today);

  // Weekly chest rides along with the daily claim that completes the week.
  if (r.streak > 0 && r.streak % META.weeklyDays === 0 && r.weeklyClaimedAt !== r.streak) {
    claimed.push(WEEKLY_CHEST);
    r.weeklyClaimedAt = r.streak;
  }
  if (r.monthDays.length >= META.monthlyDays && !r.monthlyClaimed) {
    claimed.push(MONTHLY_CHEST);
    r.monthlyClaimed = true;
  }

  applyRewards(save, claimed);
  return { claimed, streak: r.streak, cycleDay: r.cycleDay };
}

/** Turn reward entries into save-data changes. */
export function applyRewards(save: SaveData, rewards: Reward[]): void {
  for (const r of rewards) {
    switch (r.kind) {
      case 'coins':
        save.coins += r.amount;
        break;
      case 'heart':
      case 'revive':
        // Hearts and revives are consumables; until an inventory exists they
        // convert to coins at the shop rate so nothing is silently dropped.
        save.coins += r.amount * META.coinsPerHeart;
        break;
      case 'skinToken':
        save.coins += r.amount * 150;
        break;
    }
  }
}
