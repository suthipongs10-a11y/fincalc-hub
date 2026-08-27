import { bangkokDayKey } from '@/sim/rng';

/**
 * Timed events — RESEARCH.md §1 ("live events").
 *
 * Each event is a modifier on a schedule everyone can compute locally, so a
 * weekend bonus needs no server and no push. Modifiers only ever make a run
 * more generous or more chaotic; none of them change the reachability contract,
 * so a run under an event is still a run.
 */

export interface GameEvent {
  id: string;
  nameKey: string;
  /** Multiplier on coins collected. */
  coinMult: number;
  /** Multiplier on lava speed. */
  lavaMult: number;
  /** Multiplier on season-pass XP. */
  xpMult: number;
}

const NONE: GameEvent = { id: 'none', nameKey: '', coinMult: 1, lavaMult: 1, xpMult: 1 };

export const EVENTS: GameEvent[] = [
  { id: 'doubleCoins', nameKey: 'event.doubleCoins', coinMult: 2, lavaMult: 1, xpMult: 1 },
  { id: 'lowGravity', nameKey: 'event.lowGravity', coinMult: 1, lavaMult: 0.75, xpMult: 1.5 },
  { id: 'rush', nameKey: 'event.rush', coinMult: 1.5, lavaMult: 1.35, xpMult: 2 },
];

/**
 * Which event is live. Weekends run the coin event; the others rotate weekly so
 * a returning player always finds something different.
 */
export function activeEvent(day = bangkokDayKey()): GameEvent {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(4, 6));
  const d = Number(day.slice(6, 8));
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = date.getUTCDay(); // 0 = Sunday
  if (dow === 0 || dow === 6) return EVENTS[0];

  // Week index since the epoch, so the rotation is stable across devices.
  const week = Math.floor(Date.UTC(y, m - 1, d) / (7 * 86400000));
  return week % 3 === 1 ? EVENTS[1] : week % 3 === 2 ? EVENTS[2] : NONE;
}

export function hasEvent(day = bangkokDayKey()): boolean {
  return activeEvent(day).id !== 'none';
}
