/**
 * Day keys for anything that resets on a calendar boundary.
 *
 * Every game in the kit needs "which day is it" for daily rewards, daily
 * missions and a daily challenge seed — and all three have to agree, or a
 * player's streak resets at a different moment than their missions do.
 *
 * The zone is configurable because it is a product decision, not a technical
 * one: a game aimed at one market should roll over at that market's midnight,
 * not the player's device midnight (which a traveller or a clock change would
 * shift underneath them).
 */

/** Hours ahead of UTC that the day boundary sits at. Asia/Bangkok by default. */
let zoneOffsetHours = 7;

/** Set the rollover zone once at boot. */
export function setDayZone(offsetHours: number): void {
  zoneOffsetHours = offsetHours;
}

/** `YYYYMMDD` as a number, in the configured zone. */
export function dayNumber(date: Date = new Date()): number {
  const shifted = new Date(date.getTime() + zoneOffsetHours * 3600 * 1000);
  return (
    shifted.getUTCFullYear() * 10000 +
    (shifted.getUTCMonth() + 1) * 100 +
    shifted.getUTCDate()
  );
}

/** `YYYYMMDD` as a string — the key daily rewards and missions are stored under. */
export function dayKey(date: Date = new Date()): string {
  return String(dayNumber(date));
}

/** `YYYYMM` — the key monthly progress is stored under. */
export function monthKey(date: Date = new Date()): string {
  return dayKey(date).slice(0, 6);
}

/**
 * Week key: the day key of the Monday that starts `day`'s week.
 *
 * Expressed as a day key rather than an ISO `YYYYWnn` so that week boundaries
 * are computed in the same calendar as every other boundary, and so a stored
 * key can be compared, sorted and diffed with the same helpers as a day key.
 */
export function weekKey(day: string = dayKey()): string {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(4, 6));
  const d = Number(day.slice(6, 8));
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = (date.getUTCDay() + 6) % 7; // Monday = 0
  date.setUTCDate(date.getUTCDate() - dow);
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(
    date.getUTCDate()
  ).padStart(2, '0')}`;
}

/** Whole days from day key `a` to day key `b`. `Infinity` if either is empty. */
export function dayDiff(a: string, b: string): number {
  if (!a || !b) return Infinity;
  const at = Date.UTC(Number(a.slice(0, 4)), Number(a.slice(4, 6)) - 1, Number(a.slice(6, 8)));
  const bt = Date.UTC(Number(b.slice(0, 4)), Number(b.slice(4, 6)) - 1, Number(b.slice(6, 8)));
  return Math.round((bt - at) / 86400000);
}
