import { T } from '@/config/tuning';
import { stageById } from '@/config/stages';
import { dailySeed } from '@kit/core/rng';
import { activeEvent } from '@/config/events';
import type { RunConfig } from '@/sim/types';
import { loadSave, updateSave } from '@/systems/save';

/** Hearts a player can hold at once — locked by CLAUDE.md §1. */
/**
 * Hearts a run starts with.
 *
 * Was 3. The brief is that dying should be hard and 2000 m should be routine,
 * and a run at 3 hearts averaged 34 seconds — nowhere near the ~2 minutes that
 * height needs. Recorded in STATUS.md per CLAUDE.md §7.
 */
export const MAX_HEARTS = 5;

/**
 * Builds the config for a run and spends banked hearts on it.
 *
 * Hearts bought in the shop only help a run that starts below the cap (the
 * later stages start with two), so they are consumed here rather than at
 * purchase time and never silently wasted.
 */
function withBankedHearts(cfg: RunConfig): RunConfig {
  const save = loadSave();
  const room = MAX_HEARTS - cfg.hearts;
  if (room <= 0 || save.inventory.hearts <= 0) return cfg;
  const spend = Math.min(room, save.inventory.hearts);
  updateSave((s) => {
    s.inventory.hearts -= spend;
  });
  return { ...cfg, hearts: cfg.hearts + spend };
}

export function infinityRun(): RunConfig {
  // Events only ever modify Infinity: stage times and the daily seed have to
  // stay comparable between players and across days.
  return withBankedHearts({
    mode: 'infinity',
    seed: (Math.random() * 0x7fffffff) | 0,
    hearts: MAX_HEARTS,
    diffOffsetM: 0,
    lavaMult: activeEvent().lavaMult,
  });
}

export function dailyRun(): RunConfig {
  return withBankedHearts({
    mode: 'daily',
    seed: dailySeed(),
    hearts: MAX_HEARTS,
    diffOffsetM: 0,
    lavaMult: 1,
  });
}

export function stageRun(stageId: number): RunConfig {
  const s = stageById(stageId);
  if (!s) throw new Error(`unknown stage ${stageId}`);
  return withBankedHearts({
    mode: 'stage',
    seed: s.seed,
    goalM: s.goalM,
    hearts: s.hearts,
    diffOffsetM: s.diffOffsetM,
    lavaMult: s.lavaMult,
  });
}

/** Stages unlock in order: clear one to open the next. */
export function isStageUnlocked(id: number): boolean {
  if (id <= 1) return true;
  return (loadSave().stages[String(id - 1)]?.stars ?? 0) > 0;
}

export function totalStars(): number {
  return Object.values(loadSave().stages).reduce((sum, r) => sum + r.stars, 0);
}

export { T };
