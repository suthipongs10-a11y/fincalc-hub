/**
 * Contrast, measured rather than eyeballed.
 *
 * The first pass at the palettes was picked by eye and the owner's first
 * screenshot said what that is worth: a brown porcupine, on brown dirt, in
 * front of a brown background. Nothing was wrong with any one colour — they
 * were wrong next to each other, which is not something a list of hex values
 * shows you.
 *
 * So the rule is a number now. These are the standard sRGB relative-luminance
 * and contrast-ratio formulas (WCAG 2.1), which are about text on a page but
 * measure exactly what matters here: whether two things are far enough apart
 * in lightness that the eye separates them instantly. `tests/contrast.test.ts`
 * holds every biome palette and every enemy to the thresholds below, so a new
 * creature cannot be dropped into a biome it disappears in.
 */

/** Minimum ratios. Below these, the two things read as one thing. */
export const CONTRAST = {
  /** A creature against the block it is standing on. */
  enemyOnDirt: 1.9,
  /** A creature against the empty background it is falling through. */
  enemyOnSky: 2.2,
  /**
   * The blocks against that background: the whole shape of the level.
   *
   * This one has moved twice, and both moves came from the owner looking at a
   * screenshot. First up from 2.6, because every background was a darker copy
   * of its own dirt and the screen was one colour at two brightnesses. Then
   * down from 3.5, because near-black backgrounds bought that ratio by making
   * the game look like brown bars floating in a void — "สีพื้นหลังให้อ่อนกว่านี้".
   * Backgrounds are mid-dark now and the terrain came up with them, so the
   * separation is carried by hue and by the lit top face of every block as
   * much as by this number.
   */
  dirtOnSky: 2.8,
  /** Rock against soil. Both are terrain, so this one is deliberately mild. */
  stoneOnDirt: 1.15,
} as const;

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: number): number {
  const r = channel((hex >> 16) & 255);
  const g = channel((hex >> 8) & 255);
  const b = channel(hex & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** How far apart two colours read, 1 (identical) to 21 (black on white). */
export function contrast(a: number, b: number): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Move a colour toward white (positive) or black (negative). */
export function shade(hex: number, amount: number): number {
  const f = (c: number): number =>
    amount >= 0 ? Math.round(c + (255 - c) * amount) : Math.round(c * (1 + amount));
  return (f((hex >> 16) & 255) << 16) | (f((hex >> 8) & 255) << 8) | f(hex & 255);
}
