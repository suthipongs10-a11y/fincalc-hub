import { dayKey, weekKey } from '@kit/core/time';
import { Rng } from '@kit/core/rng';
import type { KitSave } from '@kit/core/save';

/**
 * Daily and weekly missions.
 *
 * The point of a mission is to give a reason to play that is not "beat your
 * high score", because a player who has plateaued has nothing else pulling them
 * back. Everything here is a pure function of (save, dayKey), so a whole week of
 * calendar behaviour is testable without waiting a week.
 *
 * The day's three missions are picked with an RNG seeded by the date, so every
 * player gets the same set — that makes them shareable and comparable, and it
 * means no server is needed to keep players in sync.
 */

/**
 * What a mission counts.
 *
 * A free-form string, not a union: the metrics are the game's — metres and
 * stomps here, laps and drifts in the next game — and a union would put every
 * future game's vocabulary inside the kit. The game reports a run as a bag of
 * named numbers and a mission names one of them.
 */
export type MissionMetric = string;

export interface MissionDef {
  id: string;
  /** Key into `RunContribution`. */
  metric: MissionMetric;
  /** Target value; `single` metrics compare a run's peak, others accumulate. */
  target: number;
  /** Coins paid when the mission completes. */
  reward: number;
  /** Metrics measured within one run rather than summed across the day. */
  single?: boolean;
}

export interface MissionState {
  id: string;
  progress: number;
  claimed: boolean;
}

export interface MissionsBlock {
  /** Day key the daily set belongs to. */
  day: string;
  daily: MissionState[];
  /** Week key the weekly mission belongs to. */
  week: string;
  weekly: MissionState | null;
}

interface MissionsSetup {
  /** Pool the daily set is drawn from. Needs at least `dailyCount` entries. */
  daily: MissionDef[];
  /** Pool the weekly mission is drawn from. Same shape, bigger targets. */
  weekly: MissionDef[];
  dailyCount: number;
}

/**
 * Placeholder pool so a game that has not registered its own still boots with
 * a working missions screen rather than an empty one. Real games replace it.
 */
let setup: MissionsSetup = {
  daily: [{ id: 'play1', metric: 'runs', target: 1, reward: 20 }],
  weekly: [{ id: 'w_play10', metric: 'runs', target: 10, reward: 200 }],
  dailyCount: 1,
};

/** Register this game's mission pools at boot. */
export function configureMissions(opts: Partial<MissionsSetup> & Pick<MissionsSetup, 'daily' | 'weekly'>): void {
  setup = { dailyCount: opts.dailyCount ?? 3, ...opts };
}

export function dailyPool(): MissionDef[] {
  return setup.daily;
}

export function weeklyPool(): MissionDef[] {
  return setup.weekly;
}

export function defById(id: string): MissionDef | undefined {
  return setup.daily.find((m) => m.id === id) ?? setup.weekly.find((m) => m.id === id);
}

/** Deterministic pick of `count` distinct missions for a given key. */
function pick(pool: MissionDef[], key: string, count: number): MissionDef[] {
  const rng = new Rng(Number(key) || 1);
  const bag = [...pool];
  const out: MissionDef[] = [];
  for (let i = 0; i < count && bag.length; i++) {
    out.push(bag.splice(rng.int(0, bag.length - 1), 1)[0]);
  }
  return out;
}

export function dailySet(day = dayKey()): MissionDef[] {
  return pick(setup.daily, day, setup.dailyCount);
}

export function weeklyMission(day = dayKey()): MissionDef {
  return pick(setup.weekly, weekKey(day), 1)[0];
}

/**
 * Roll the block over to today's set if the date moved on. Unclaimed rewards
 * from a past day are dropped: the whole point of a daily is that it expires.
 */
export function ensureCurrent(save: KitSave, day = dayKey()): MissionsBlock {
  const block = save.missions;
  if (block.day !== day) {
    block.day = day;
    block.daily = dailySet(day).map((m) => ({ id: m.id, progress: 0, claimed: false }));
  }
  const wk = weekKey(day);
  if (block.week !== wk || !block.weekly) {
    block.week = wk;
    block.weekly = { id: weeklyMission(day).id, progress: 0, claimed: false };
  }
  return block;
}

/**
 * What one finished run contributed, keyed by metric name.
 *
 * The game decides the vocabulary. A metric a run does not report counts as
 * zero, so adding a mission type is a table change and adding a metric is a
 * one-line change where the run is summarised — neither touches the kit.
 */
export type RunContribution = Record<string, number>;

/**
 * Fold a finished run into mission progress. `single` metrics keep the best
 * value seen rather than a sum, so "reach 300 m" cannot be cleared by three
 * 100 m runs.
 */
export function recordRun(
  save: KitSave,
  run: RunContribution,
  day = dayKey()
): string[] {
  const block = ensureCurrent(save, day);
  const completed: string[] = [];

  const apply = (state: MissionState) => {
    const def = defById(state.id);
    if (!def || state.claimed) return;
    const before = state.progress >= def.target;
    const value = run[def.metric] ?? 0;
    state.progress = def.single
      ? Math.max(state.progress, value)
      : state.progress + value;
    if (!before && state.progress >= def.target) completed.push(state.id);
  };

  for (const m of block.daily) apply(m);
  if (block.weekly) apply(block.weekly);
  return completed;
}

export function isComplete(state: MissionState): boolean {
  const def = defById(state.id);
  return !!def && state.progress >= def.target;
}

/** Claim one finished mission. Returns the coins paid, or 0 if not claimable. */
export function claimMission(save: KitSave, id: string, day = dayKey()): number {
  const block = ensureCurrent(save, day);
  const state = block.daily.find((m) => m.id === id) ?? (block.weekly?.id === id ? block.weekly : null);
  if (!state || state.claimed || !isComplete(state)) return 0;
  const def = defById(id);
  if (!def) return 0;
  state.claimed = true;
  save.coins += def.reward;
  return def.reward;
}

/** How many rewards are sitting unclaimed — drives the menu badge. */
export function claimableCount(save: KitSave, day = dayKey()): number {
  const block = ensureCurrent(save, day);
  const all = [...block.daily, ...(block.weekly ? [block.weekly] : [])];
  return all.filter((m) => !m.claimed && isComplete(m)).length;
}
