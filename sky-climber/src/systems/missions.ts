import { bangkokDayKey } from '@/sim/rng';
import { Rng } from '@/sim/rng';
import type { SaveData } from '@/systems/save';
import { weekKey } from '@/systems/leaderboard';

/**
 * Daily and weekly missions — RESEARCH.md §2.5.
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

export type MissionMetric =
  | 'metres'          // best height in a single run
  | 'totalMetres'     // metres accumulated across runs
  | 'stomps'          // enemies stomped
  | 'coins'           // coins collected
  | 'combo'           // best stomp combo in a single run
  | 'runs'            // runs finished
  | 'items'           // power-ups collected
  | 'stageStars';     // stars earned in stage mode

export interface MissionDef {
  id: string;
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
  /** Bangkok day key the daily set belongs to. */
  day: string;
  daily: MissionState[];
  /** ISO week key the weekly mission belongs to. */
  week: string;
  weekly: MissionState | null;
}

/** Pool the daily set is drawn from. Adding one is a data change. */
export const DAILY_POOL: MissionDef[] = [
  { id: 'reach120', metric: 'metres', target: 120, reward: 40, single: true },
  { id: 'reach200', metric: 'metres', target: 200, reward: 70, single: true },
  { id: 'reach300', metric: 'metres', target: 300, reward: 110, single: true },
  { id: 'climb500', metric: 'totalMetres', target: 500, reward: 50 },
  { id: 'climb1000', metric: 'totalMetres', target: 1000, reward: 90 },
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
  { id: 'w_climb6000', metric: 'totalMetres', target: 6000, reward: 350 },
  { id: 'w_stomp150', metric: 'stomps', target: 150, reward: 350 },
  { id: 'w_coins800', metric: 'coins', target: 800, reward: 350 },
  { id: 'w_runs30', metric: 'runs', target: 30, reward: 300 },
  { id: 'w_reach400', metric: 'metres', target: 400, reward: 400, single: true },
  { id: 'w_stars12', metric: 'stageStars', target: 12, reward: 400 },
];

export const DAILY_COUNT = 3;

export function defById(id: string): MissionDef | undefined {
  return DAILY_POOL.find((m) => m.id === id) ?? WEEKLY_POOL.find((m) => m.id === id);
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

export function dailySet(day = bangkokDayKey()): MissionDef[] {
  return pick(DAILY_POOL, day, DAILY_COUNT);
}

export function weeklyMission(day = bangkokDayKey()): MissionDef {
  return pick(WEEKLY_POOL, weekKey(day), 1)[0];
}

/**
 * Roll the block over to today's set if the date moved on. Unclaimed rewards
 * from a past day are dropped: the whole point of a daily is that it expires.
 */
export function ensureCurrent(save: SaveData, day = bangkokDayKey()): MissionsBlock {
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

/** What one finished run contributed, in mission terms. */
export interface RunContribution {
  metres: number;
  stomps: number;
  coins: number;
  combo: number;
  items: number;
  stageStars: number;
}

/**
 * Fold a finished run into mission progress. `single` metrics keep the best
 * value seen rather than a sum, so "reach 300 m" cannot be cleared by three
 * 100 m runs.
 */
export function recordRun(
  save: SaveData,
  run: RunContribution,
  day = bangkokDayKey()
): string[] {
  const block = ensureCurrent(save, day);
  const completed: string[] = [];

  const apply = (state: MissionState) => {
    const def = defById(state.id);
    if (!def || state.claimed) return;
    const before = state.progress >= def.target;
    const value = valueFor(def.metric, run);
    state.progress = def.single
      ? Math.max(state.progress, value)
      : state.progress + value;
    if (!before && state.progress >= def.target) completed.push(state.id);
  };

  for (const m of block.daily) apply(m);
  if (block.weekly) apply(block.weekly);
  return completed;
}

function valueFor(metric: MissionMetric, run: RunContribution): number {
  switch (metric) {
    case 'metres':
    case 'totalMetres':
      return run.metres;
    case 'stomps':
      return run.stomps;
    case 'coins':
      return run.coins;
    case 'combo':
      return run.combo;
    case 'items':
      return run.items;
    case 'stageStars':
      return run.stageStars;
    case 'runs':
      return 1;
  }
}

export function isComplete(state: MissionState): boolean {
  const def = defById(state.id);
  return !!def && state.progress >= def.target;
}

/** Claim one finished mission. Returns the coins paid, or 0 if not claimable. */
export function claimMission(save: SaveData, id: string, day = bangkokDayKey()): number {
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
export function claimableCount(save: SaveData, day = bangkokDayKey()): number {
  const block = ensureCurrent(save, day);
  const all = [...block.daily, ...(block.weekly ? [block.weekly] : [])];
  return all.filter((m) => !m.claimed && isComplete(m)).length;
}
