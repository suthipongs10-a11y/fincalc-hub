import { T } from '@/config/tuning';

/**
 * The water chasing from above — the reason there is no safe place to stand.
 *
 * It has two speeds working together. A floor that grows with depth means the
 * game gets faster the deeper you go without anything else changing. The
 * rubber band on top of that means a player who is far ahead is pursued
 * harder, so a good run stays tense instead of becoming a victory lap, and a
 * player who is barely ahead is not punished twice.
 */

/** Rise rate in px/s, given depth reached and how far the player is ahead. */
export function waterSpeed(depthM: number, playerY: number, waterY: number): number {
  let v = T.WATER.base + Math.min(T.WATER.maxBonus, depthM * T.WATER.perM);
  const gap = playerY - waterY;
  const slack = T.H * T.WATER.rubberGap;
  if (gap > slack) v += (gap - slack) * T.WATER.rubberK;
  return v;
}

/** True once the water has reached the player. */
export function drowned(waterY: number, playerY: number): boolean {
  return waterY > playerY + 8;
}
