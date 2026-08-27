import { T, T25D } from '@/config/tuning';

/**
 * Pseudo-3D projection.
 *
 * Gameplay lives on a single flat plane, so instead of a real 3D pipeline we
 * extrude that plane toward the viewer around a vanishing point at the screen
 * centre. Everything above the eye line shows its underside, everything below
 * shows its top, and anything off-centre shows the side face facing the middle.
 * That single rule is what sells the depth, and it costs one multiply per point.
 */

export interface P2 {
  x: number;
  y: number;
}

/** Focal length in the same units as `T25D.platformDepth`. Larger = flatter. */
export const FOCAL = 380;

/** World (Y-up) to screen (Y-down) for the play plane. */
export function toScreen(worldX: number, worldY: number, camY: number): P2 {
  return { x: worldX, y: T.H - (worldY - camY) };
}

/**
 * Push a screen point toward the viewer by `depth`, away from the vanishing
 * point. The result is where that point sits on the near face of a slab.
 */
export function extrude(p: P2, depth: number, vpX = T.W / 2, vpY = T.H / 2): P2 {
  const k = depth / FOCAL;
  return {
    x: vpX + (p.x - vpX) * (1 + k),
    y: vpY + (p.y - vpY) * (1 + k),
  };
}

/** Scale factor for a billboard sprite at a given depth. */
export function depthScale(depth: number): number {
  return 1 + (depth / FOCAL) * (T25D.nearScale - 1) * 10;
}

/** Shade a colour by a factor: <1 darkens, >1 lightens. Clamped per channel. */
export function shade(color: number, factor: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return (r << 16) | (g << 8) | b;
}

/** Blend two colours, `t` in [0,1]. Used for biome cross-fades. */
export function mix(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  return (
    ((ar + (br - ar) * t) << 16) |
    ((ag + (bg - ag) * t) << 8) |
    (ab + (bb - ab) * t)
  );
}
