import { T } from '@/config/tuning';

/**
 * Combo = things stomped without touching the ground.
 *
 * The counter itself is the prototype's. The three payouts at 8, 15 and 25 come
 * from CLAUDE.md section 1 and GDD section 1, which lock them as decided; the
 * prototype only ever paid crystals on landing.
 *
 * They escalate on purpose: crystals are money, +1 magazine changes how the
 * rest of the run plays, and +1 heart is survival. So a long combo is not a
 * bigger version of a short one, it is a different reward each time — which is
 * what makes 25 worth reaching for instead of banking at 8.
 */

export type RewardKind = 'gems' | 'ammo' | 'heart';

/**
 * The reward for arriving at exactly this count, or null.
 * Exactly, not "at least": each tier pays once per combo.
 */
export function rewardAt(combo: number): RewardKind | null {
  if (combo === T.COMBO.gems) return 'gems';
  if (combo === T.COMBO.ammo) return 'ammo';
  if (combo === T.COMBO.heart) return 'heart';
  return null;
}
