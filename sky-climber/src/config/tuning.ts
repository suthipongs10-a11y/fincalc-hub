/**
 * Single source of truth for physics + balance.
 *
 * RULE (CLAUDE.md §4 + §7): every value in `T` comes straight from CLAUDE.md §4.
 * Do NOT change a value in `T` without writing the reason in STATUS.md.
 * New values that CLAUDE.md §4 does not define live in the clearly-separated
 * blocks below (`T25D`, `META`) so the locked set stays auditable.
 */

export const T = {
  W: 360,
  H: 640,
  PX_PER_M: 10,
  G: 1800,
  VY_MIN: 480,
  VY_MAX: 920,
  VX_MIN: 140,
  VX_MAX: 340,
  CHARGE_TIME: 0.75,
  STOMP_BOUNCE: 640,
  SPRING_MULT: 1.3,
  WALL_BOUNCE: 0.7,
  GLIDE_MAX_VY: 110,
  STAR_TIME: 8,
  INV_TIME: 1.6,
  LAVA_BASE: 22,
  // Was 0.35, which put the lava at its 92 px/s terminal speed by 200 m. A
  // PERFECT player climbs at ~89.6 px/s (measured over 1000 bot runs), so past
  // 200 m the lava outran everybody and every run ended in the same place —
  // the bot's median was 203 m. Spread over ~900 m instead: the terminal speed
  // is unchanged, so the wall still exists, it just arrives at a score worth
  // reaching. Recorded in STATUS.md per CLAUDE.md §7.
  LAVA_PER_M: 0.078,
  LAVA_MAX_BONUS: 70,
  LAVA_RUBBERBAND_GAP: 0.9, // x H
  GEN: {
    dyMin: 60,
    dyMax: 130,
    dyDiffAdd: [60, 85],
    wMin: [120, 65],
    wMax: [170, 110],
    reachFactor: 0.8,
    reachPad: 20,
    // Was 220 — gaps, widths and the lava all peaked together, so the whole
    // curve was spent before the second biome. Geometry now ramps over 500 m
    // and the lava over 900 m, which layers the two challenges instead of
    // stacking them.
    diffMeters: 500,
  },
  SPAWN: {
    enemyBase: 0.12,
    // Was 1/250 with a 0.62 ceiling, so enemy density maxed out at 125 m —
    // before the player had learned to read a single enemy pattern.
    enemyPerM: 1 / 700,
    enemyMax: 0.5,
    item: 0.13,
    fruit: 0.28,
    spring: 0.08,
    moving: 0.35,
  },
} as const;

/** Highest a full-charge jump can rise. Nothing may generate a gap above this. */
export const DY_LIMIT = (T.VY_MAX * T.VY_MAX) / (2 * T.G); // 235.1 px

/**
 * 2.5D presentation constants. These affect LOOK ONLY — the simulation never
 * reads them, so tweaking them can never change the jump feel (CLAUDE.md §7).
 */
export const T25D = {
  /** Vertical squash applied to the "depth" axis when projecting to screen. */
  depthTilt: 0.42,
  /** Apparent thickness of a platform slab, in px. */
  platformDepth: 34,
  /** How far the play plane sits from the camera, in arbitrary depth units. */
  planeZ: 1,
  /** Parallax factor per background layer, far -> near. */
  parallax: [0.08, 0.16, 0.3, 0.55],
  /** Drop-shadow offset for entities standing on a platform. */
  shadowLift: 5,
  /** Scale bump applied to entities as they approach the camera plane. */
  nearScale: 1.06,
} as const;

/**
 * Charge meter behaviour. `CHARGE_TIME` itself is locked in `T`; this only
 * describes what happens once the meter is full.
 */
export const CHARGE = {
  /**
   * When true the meter runs back down instead of pinning at full, so holding
   * a moment too long can be walked back rather than committing to a maximum
   * jump. Requested after playtesting - overshooting the power was the most
   * common way to miss a platform.
   */
  bounce: true,
  /** Lowest level the meter falls back to before filling again. */
  floor: 0,
  /** Rate of the downward sweep relative to the upward one. */
  downRate: 1,
} as const;

/**
 * Growth ladder.
 *
 * CLAUDE.md §1 originally locked a two-step SMB1 chain where any hit dropped
 * the player straight back to small. The owner replaced it after playtesting:
 * the game is hard enough on the jump alone, so a hit now costs one level out
 * of five rather than everything. Recorded in STATUS.md per §7.
 */
export const GROWTH = {
  levels: 5,
  /** Hitbox height in px at each level. Width stays constant on purpose: the
   *  horizontal aim should never get harder as a reward for playing well. */
  heights: [14, 17, 20, 23, 26],
  /** Fire and glide need a body big enough to carry them. */
  powerMinLevel: 2,
  /** Coins paid when a mushroom is collected at maximum size. */
  surplusCoins: 12,
} as const;

/**
 * Mechanics added after the original spec. Kept out of `T` so the locked
 * physics set stays auditable; each is recorded in STATUS.md.
 */
export const EXTRA = {
  /** Landing within this many px of a platform's centre counts as perfect. */
  perfectWindow: 11,
  /** Coins paid for a perfect landing, before the streak bonus. */
  perfectCoins: 1,
  /** Cap on the streak bonus, so a long clean run cannot mint currency. */
  perfectStreakCap: 4,
  /** Seconds a crumbling platform survives once stood on. */
  crumbleTime: 0.9,
  /** Share of platforms that crumble, at full difficulty. */
  crumbleChance: 0.16,
  /**
   * Seconds before a fallen platform reforms.
   *
   * It has to reform: a platform that vanished for good would leave a
   * permanent wall for any player who fell back below it, and the level
   * generator's reachability guarantee is built on the chain staying intact.
   */
  crumbleRespawn: 2.6,
  /** Seconds the coin magnet lasts. */
  magnetTime: 9,
  /** Radius the magnet pulls pickups from, in px. */
  magnetRadius: 120,
  /** Pull speed at the edge of the radius, in px/s. */
  magnetPull: 420,
  /** Seconds the aim assist lasts. */
  scopeTime: 10,
  /** Seconds of time-slow. */
  slowTime: 7,
  /** How much the world slows: lava and enemies only, never the player. */
  slowFactor: 0.45,
  /** Upward speed a rocket adds, in px/s. */
  rocketBoost: 1150,
} as const;

/**
 * Meta / live-ops constants (login rewards, ranking, social).
 * Not part of CLAUDE.md §4 — safe to tune without a STATUS.md note.
 */
export const META = {
  /** Coins needed to buy one extra heart before a run. */
  coinsPerHeart: 100,
  /** Daily login cycle length before the reward table repeats. */
  dailyCycleDays: 7,
  /** Consecutive days needed for the weekly chest. */
  weeklyDays: 7,
  /** Distinct days in a month needed for the monthly chest. */
  monthlyDays: 20,
  /** A missed day resets the streak, but only after this many hours of grace. */
  streakGraceHours: 6,
  /** Leaderboard page size. */
  rankPageSize: 100,
} as const;

export type Tuning = typeof T;
