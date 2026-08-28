/**
 * Colour maths.
 *
 * Every game in the kit paints buttons, panels and sprites out of a small
 * palette and needs the same two operations: make this darker or lighter, and
 * blend these two. Small enough to be tempting to re-write per game, which is
 * exactly why it belongs here — three copies drift and then a shared widget
 * shades differently to the screen around it.
 */

/** Scale a colour by a factor: <1 darkens, >1 lightens. Clamped per channel. */
export function shade(color: number, factor: number): number {
  const r = Math.max(0, Math.min(255, Math.round(((color >> 16) & 0xff) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((color >> 8) & 0xff) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((color & 0xff) * factor)));
  return (r << 16) | (g << 8) | b;
}

/** Blend two colours, `t` in [0,1]. */
export function mix(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  return (
    ((ar + (br - ar) * t) << 16) | ((ag + (bg - ag) * t) << 8) | (ab + (bb - ab) * t)
  );
}
