import { FLIGHT, T } from '@/config/tuning';

/**
 * The wind field.
 *
 * A pure function of height and the run's seed rather than a list of objects in
 * the world, for one reason: the trajectory guide has to agree with it exactly.
 * The guide is the game's signature (CLAUDE.md §1) and a guide that ignores a
 * force acting on the jump is worse than no guide at all. Anything the sim can
 * compute from `(y, seed)` alone, `traceJump` can compute too, with no plumbing
 * and no risk of the two drifting apart.
 *
 * Two components, both toys rather than pure hazards:
 *   - a sideways push, which turns a jump into a longer or shorter one and
 *     makes the direction choice matter,
 *   - an updraft, which is free height for anyone who notices it.
 */

export interface WindSample {
  /** Horizontal acceleration in px/s^2. Positive is rightward. */
  ax: number;
  /** Vertical acceleration in px/s^2. Positive is upward. */
  ay: number;
}

/** Hash a band index and a seed into a stable 0..1. */
function hash(band: number, seed: number, salt: number): number {
  let h = (band * 374761393 + seed * 668265263 + salt * 2246822519) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Wind at a given world height.
 *
 * Bands blend into each other with a smoothstep across the boundary — a wind
 * that switches direction on one pixel reads as a bug, and makes the guide jump
 * as the player drifts across the seam.
 */
export function windAt(y: number, seed: number, out: WindSample = { ax: 0, ay: 0 }): WindSample {
  out.ax = 0;
  out.ay = 0;
  // The opening climb is calm on purpose: the first thing a player learns is
  // the jump, and a crosswind while learning it reads as broken controls.
  if (y < FLIGHT.windFromM * T.PX_PER_M) return out;

  const band = Math.floor(y / FLIGHT.windBand);
  const f = y / FLIGHT.windBand - band;
  // Smoothstep, so the crossfade has no corner at either end of the band.
  const t = f * f * (3 - 2 * f);

  for (const [b, w] of [
    [band, 1 - t],
    [band + 1, t],
  ] as const) {
    const kind = hash(b, seed, 1);
    const strength = 0.45 + hash(b, seed, 2) * 0.55;
    if (kind < 0.34) {
      // Crosswind. Sign from its own hash so direction is not tied to strength.
      const dir = hash(b, seed, 3) < 0.5 ? -1 : 1;
      out.ax += dir * FLIGHT.windSide * strength * w;
    } else if (kind < 0.66) {
      // Updraft: a column of free height, and the reason to look up.
      out.ay += FLIGHT.windUp * strength * w;
    }
    // The rest of the range is still air, which is what makes the rest read.
  }
  return out;
}

/**
 * Is this band worth drawing? The renderer asks per band, not per pixel.
 * Returns the dominant component so the streaks can be drawn the right way.
 */
export function windBandKind(band: number, seed: number): 'calm' | 'side' | 'up' {
  const kind = hash(band, seed, 1);
  if (kind < 0.34) return 'side';
  if (kind < 0.66) return 'up';
  return 'calm';
}

/** Signed strength of a band, for the renderer. Positive is right / upward. */
export function windBandStrength(band: number, seed: number): number {
  const strength = 0.45 + hash(band, seed, 2) * 0.55;
  const kind = windBandKind(band, seed);
  if (kind === 'side') return (hash(band, seed, 3) < 0.5 ? -1 : 1) * strength;
  if (kind === 'up') return strength;
  return 0;
}
