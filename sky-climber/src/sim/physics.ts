import { FLIGHT, T, DY_LIMIT } from '@/config/tuning';

/**
 * Pure jump maths — the contract between the player, the trajectory preview and
 * the level generator. If they ever disagree the game generates platforms the
 * player cannot reach. Unit-tested in tests/physics.test.ts.
 *
 * COORDINATE SYSTEM: the simulation is Y-UP. World y is height in px, starting
 * at 0 and increasing as the player climbs; gravity subtracts from vy. The
 * renderer is the only place that flips to screen coordinates.
 */

/** Launch speeds for a charge level p in [0, 1]. vy is positive (upwards). */
export function launch(p: number): { vx: number; vy: number } {
  const c = clamp01(p);
  return {
    vx: T.VX_MIN + (T.VX_MAX - T.VX_MIN) * c,
    vy: T.VY_MIN + (T.VY_MAX - T.VY_MIN) * c,
  };
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Peak rise of a full-charge jump, in px. Nothing may generate a gap above it. */
export const maxRise = DY_LIMIT;

/**
 * Time for a full-charge jump to come back DOWN to a point `dy` px above the
 * launch height.
 *
 * The descending root is the correct one: platforms are one-way, so the player
 * passes up through them and lands on top on the way down. Using the ascending
 * root would understate horizontal reach roughly 8x and make the generator
 * place absurdly tight platforms. Returns 0 when `dy` is unreachable.
 */
export function timeToHeight(dy: number, vy0: number = T.VY_MAX): number {
  const disc = vy0 * vy0 - 2 * T.G * dy;
  if (disc < 0) return 0;
  return (vy0 + Math.sqrt(disc)) / T.G;
}

/** Horizontal distance a full-charge jump covers before falling back to `dy`. */
export function reachDX(dy: number): number {
  return T.VX_MAX * timeToHeight(dy);
}

/** The generator's hard limit on horizontal offset for a given vertical gap. */
export function maxOffsetFor(dy: number): number {
  return reachDX(dy) * T.GEN.reachFactor - T.GEN.reachPad;
}

/**
 * The SMALLEST horizontal distance a jump to height `dy` can cover.
 *
 * The player cannot jump straight up: VX_MIN is 140 px/s, and clearing a taller
 * gap forces a bigger charge, which raises horizontal speed as well. So every
 * gap has a dead zone directly overhead. A generator that only checks the
 * maximum offset will happily stack a platform right above the player and make
 * it unreachable — this is the other half of the reachability contract.
 */
export function minReachDX(dy: number, gEff: number = T.G): number {
  // Slowest launch that still gets there: apex exactly at dy.
  const vy0 = Math.max(T.VY_MIN, Math.sqrt(2 * gEff * dy));
  if (vy0 > T.VY_MAX) return Infinity;
  const p = clamp01((vy0 - T.VY_MIN) / (T.VY_MAX - T.VY_MIN));
  const vx = T.VX_MIN + (T.VX_MAX - T.VX_MIN) * p;
  const disc = Math.max(0, vy0 * vy0 - 2 * gEff * dy);
  const t = (vy0 + Math.sqrt(disc)) / gEff;
  return vx * t;
}

/**
 * The widest the overhead dead zone can get once an updraft is included.
 *
 * A player cannot jump straight up — VX_MIN is 140 px/s — so there is always a
 * minimum sideways distance a jump covers, and a platform inside it is
 * unreachable. An updraft makes that worse, not better: it cancels part of
 * gravity, the flight lasts far longer, and the same VX_MIN carries the player
 * much further sideways before they come down. At 760 px/s^2 the flight time
 * nearly doubles and so does the dead zone.
 *
 * This cost 207 unreachable platforms across 14 of 400 bot runs, while the
 * still-air unit tests all passed — the geometry was fine, the air was not.
 */
export function minReachWorstCase(dy: number): number {
  const still = minReachDX(dy);
  const lifted = minReachDX(dy, Math.max(200, T.G - FLIGHT.windUp));
  return Math.max(still, lifted);
}

/**
 * Minimum centre-to-centre offset the generator may use, given that landing
 * anywhere on a platform of width `w` counts.
 */
export function minOffsetFor(dy: number, w: number): number {
  return Math.max(0, minReachDX(dy) - w / 2 + T.GEN.reachPad);
}

/** True when a platform of width `w` at (dx, dy) from the last one is reachable. */
export function isReachable(dx: number, dy: number, w = 0): boolean {
  if (dy >= maxRise) return false;
  const a = Math.abs(dx);
  return a <= maxOffsetFor(dy) && a >= minOffsetFor(dy, w);
}

/**
 * Sample a ballistic path for the trajectory preview, in world (Y-up) space.
 * Includes wall bounces, matching what the player integrator will actually do.
 */
export function sampleTrajectory(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  steps: number,
  dt: number,
  halfW = 0
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let i = 0; i < steps; i++) {
    vy -= T.G * dt;
    x += vx * dt;
    y += vy * dt;
    if (x < halfW) {
      x = halfW + (halfW - x);
      vx = -vx * T.WALL_BOUNCE;
    } else if (x > T.W - halfW) {
      x = T.W - halfW - (x - (T.W - halfW));
      vx = -vx * T.WALL_BOUNCE;
    }
    pts.push({ x, y });
  }
  return pts;
}

/**
 * Worst-case sideways drift the wind can add to a jump reaching height `dy`.
 *
 * The reachability contract assumes still air, and wind broke it: 121
 * unreachable platforms in 26 of 500 runs the moment crosswinds went in. A
 * crosswind is a constant acceleration over the whole flight, so the drift is
 * ½at² — at 105 px/s^2 over a one-second jump that is 52 px, well past the 20%
 * margin `reachFactor` leaves. The generator has to budget it, exactly as the
 * trajectory guide has to draw it.
 */
export function windDriftFor(dy: number): number {
  const t = timeToHeight(dy);
  return 0.5 * FLIGHT.windSide * t * t;
}

/** Lava rise speed in px/s at a given height, per CLAUDE.md §4. */
export function lavaSpeed(metres: number, mult = 1): number {
  const bonus = Math.min(metres * T.LAVA_PER_M, T.LAVA_MAX_BONUS);
  return (T.LAVA_BASE + bonus) * mult;
}

/** Difficulty ramp 0..1 used by the generator. */
export function difficulty(metres: number): number {
  return clamp01(metres / T.GEN.diffMeters);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Convert pixels of climb into the metre value shown to the player. */
export function pxToM(px: number): number {
  return px / T.PX_PER_M;
}

/** Axis-aligned overlap test used for every collision in the sim. */
export function overlaps(
  ax: number, ay: number, aw: number, ah: number,
  bx: number, by: number, bw: number, bh: number
): boolean {
  return (
    Math.abs(ax - bx) * 2 < aw + bw &&
    Math.abs(ay - by) * 2 < ah + bh
  );
}
