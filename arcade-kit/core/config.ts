import { setDayZone } from '@kit/core/time';

/**
 * Kit configuration.
 *
 * These are the knobs the shared systems read. They ship with defaults that
 * work, so a new game can call nothing at all and still get login rewards, a
 * ranking board and a season pass; `configureKit` is for the values a game
 * genuinely wants different.
 *
 * Deliberately NOT read from the game's tuning file. The kit reaching into
 * `@/config/tuning` is what stopped it being a kit — it only compiled inside
 * one game.
 */
export interface KitConfig {
  /**
   * Short id for this game, lowercase, no dots. Prefixes every storage key the
   * kit writes, so two games installed from the same origin never collide.
   */
  gameId: string;
  /** Display name used on share sheets and store links. */
  appName: string;
  /** Base URL for invite links. Defaults to wherever the page is served from. */
  shareBaseUrl: string;
  /** Soft currency needed to buy one extra life/heart before a run. */
  coinsPerRevive: number;
  /** Days in the daily login table before it repeats. */
  dailyCycleDays: number;
  /** Consecutive days needed for the weekly chest. */
  weeklyDays: number;
  /** Distinct days in a month needed for the monthly chest. */
  monthlyDays: number;
  /** A missed day resets the streak, but only after this many hours of grace. */
  streakGraceHours: number;
  /** Leaderboard page size. */
  rankPageSize: number;
  /** Hours ahead of UTC that the daily rollover sits at. */
  dayZoneOffsetHours: number;
  /**
   * Does this game's score table carry `race` and `style` columns?
   *
   * Off by default: a game whose table does not have them must not send them
   * (PostgREST rejects unknown columns and the score would queue forever) nor
   * filter by them (the query would fail and every board would read empty).
   * A game turns it on once its table has been migrated — see the Shardfall
   * supabase notes.
   */
  rankRaces: boolean;
}

const defaults: KitConfig = {
  gameId: 'game',
  appName: 'Game',
  shareBaseUrl: '',
  coinsPerRevive: 100,
  dailyCycleDays: 7,
  weeklyDays: 7,
  monthlyDays: 20,
  streakGraceHours: 6,
  rankPageSize: 100,
  dayZoneOffsetHours: 7,
  rankRaces: false,
};

export const KIT: KitConfig = { ...defaults };

/**
 * Override kit defaults once at boot, before any system reads them.
 *
 * Also pushes the day-rollover zone into the time module, because every other
 * kit system asks that module what day it is — setting the zone here and
 * nowhere else is what keeps rewards, missions and the daily seed agreeing.
 */
export function configureKit(overrides: Partial<KitConfig>): void {
  Object.assign(KIT, overrides);
  setDayZone(KIT.dayZoneOffsetHours);
}
