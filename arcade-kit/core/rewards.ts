import { KIT } from '@kit/core/config';
import { dayDiff, dayKey } from '@kit/core/time';
import type { KitSave } from '@kit/core/save';

/**
 * Daily / weekly / monthly login rewards.
 *
 * Written as pure functions over save data plus an explicit `today` key, so the
 * whole calendar behaviour is unit-testable without waiting a week. The rules
 * follow what retention-driven mobile games converged on: an escalating daily
 * curve (missing a day should feel costly), a weekly chest for an unbroken
 * streak, and a monthly chest for showing up on enough distinct days.
 */

/**
 * What a reward pays out.
 *
 * `coins` and `gems` are the two the kit knows how to grant, because they are
 * the two every game of this shape has. Anything else — a heart, a revive, a
 * character token — is a string the kit passes straight to the game's
 * `applyExtra`. That is why `kind` is not a union: a closed one here would mean
 * the kit had to be edited to ship a game that pays out something new.
 */
export interface Reward {
  kind: string;
  amount: number;
}

/** Fallback table, used until a game calls `configureRewards`. */
const DEFAULT_TABLE: Reward[] = [
  { kind: 'coins', amount: 25 },
  { kind: 'coins', amount: 40 },
  { kind: 'coins', amount: 60 },
  { kind: 'coins', amount: 75 },
  { kind: 'gems', amount: 5 },
  { kind: 'coins', amount: 120 },
  { kind: 'gems', amount: 15 },
];

interface RewardsSetup {
  /** One entry per day of the login cycle. Length sets `KIT.dailyCycleDays`. */
  daily: Reward[];
  weekly: Reward;
  monthly: Reward;
  /** Grant a `kind` the kit does not know, e.g. a heart or a character token. */
  applyExtra?: (save: KitSave, reward: Reward) => void;
}

let setup: RewardsSetup = {
  daily: DEFAULT_TABLE,
  weekly: { kind: 'coins', amount: 300 },
  monthly: { kind: 'gems', amount: 60 },
};

/** Register this game's login-reward tables at boot. */
export function configureRewards(opts: RewardsSetup): void {
  setup = opts;
  KIT.dailyCycleDays = opts.daily.length;
}

export function dailyTable(): Reward[] {
  return setup.daily;
}

export function weeklyChest(): Reward {
  return setup.weekly;
}

export function monthlyChest(): Reward {
  return setup.monthly;
}

export interface RewardStatus {
  canClaimDaily: boolean;
  /** 1-based position in the daily table that claiming now would grant. */
  nextCycleDay: number;
  streak: number;
  weeklyReady: boolean;
  monthlyReady: boolean;
  monthDays: number;
  monthNeeded: number;
}

export { dayDiff };

export function getStatus(save: KitSave, today = dayKey()): RewardStatus {
  const r = save.rewards;
  const gap = dayDiff(r.lastClaim, today);
  const canClaimDaily = gap >= 1 || !r.lastClaim;
  // A gap of exactly one day continues the streak; anything longer restarts it.
  const continues = gap === 1;
  const streak = canClaimDaily ? (continues ? r.streak + 1 : 1) : r.streak;
  const nextCycleDay = canClaimDaily
    ? (continues ? r.cycleDay % KIT.dailyCycleDays : 0) + 1
    : r.cycleDay || 1;

  const monthKey = today.slice(0, 6);
  const monthDays = r.monthKey === monthKey ? r.monthDays.length : 0;

  return {
    canClaimDaily,
    nextCycleDay,
    streak,
    // The weekly chest unlocks once per completed 7-day run of the streak.
    weeklyReady: r.streak >= KIT.weeklyDays && r.weeklyClaimedAt < r.streak - (r.streak % KIT.weeklyDays),
    monthlyReady: r.monthKey === monthKey && monthDays >= KIT.monthlyDays && !r.monthlyClaimed,
    monthDays,
    monthNeeded: KIT.monthlyDays,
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
export function claimDaily(save: KitSave, today = dayKey()): ClaimResult | null {
  const status = getStatus(save, today);
  if (!status.canClaimDaily) return null;

  const r = save.rewards;
  const claimed: Reward[] = [dailyTable()[status.nextCycleDay - 1]];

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
  if (r.streak > 0 && r.streak % KIT.weeklyDays === 0 && r.weeklyClaimedAt !== r.streak) {
    claimed.push(weeklyChest());
    r.weeklyClaimedAt = r.streak;
  }
  if (r.monthDays.length >= KIT.monthlyDays && !r.monthlyClaimed) {
    claimed.push(monthlyChest());
    r.monthlyClaimed = true;
  }

  applyRewards(save, claimed);
  return { claimed, streak: r.streak, cycleDay: r.cycleDay };
}

/** Turn reward entries into save-data changes. */
export function applyRewards(save: KitSave, rewards: Reward[]): void {
  for (const r of rewards) {
    if (r.kind === 'coins') save.coins += r.amount;
    else if (r.kind === 'gems') save.gems += r.amount;
    else if (setup.applyExtra) setup.applyExtra(save, r);
    // A kind with no handler converts to coins rather than vanishing: a
    // player who claimed a day-7 chest must never be paid nothing because the
    // game forgot to register a grant for it.
    else save.coins += r.amount * KIT.coinsPerRevive;
  }
}
