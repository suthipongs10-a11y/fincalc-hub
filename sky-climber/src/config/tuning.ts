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
  INV_TIME: 2.2,
  LAVA_BASE: 15,
  // Was 0.078, which put the lava at terminal speed by 900 m — right where a
  // strong run was starting to get somewhere. The owner's target is that
  // 2000 m should not be hard, so the ramp is stretched to reach terminal at
  // ~2300 m. Below that the lava is a pace-setter; past it, it is the ending.
  // Was 0.35 before that, which put the lava at 92 px/s by 200 m. A
  // PERFECT player climbs at ~89.6 px/s (measured over 1000 bot runs), so past
  // 200 m the lava outran everybody and every run ended in the same place —
  // the bot's median was 203 m. Spread over ~900 m instead: the terminal speed
  // is unchanged, so the wall still exists, it just arrives at a score worth
  // reaching. Recorded in STATUS.md per CLAUDE.md §7.
  LAVA_PER_M: 0.012,
  LAVA_MAX_BONUS: 70,
  /**
   * Cap on how far the lava may fall behind, in screen heights.
   *
   * Was 0.9 (576 px). That is less than a single flight arc, so once the sky
   * became the main way to travel ANY missed landing was instant death — the
   * lava was the top cause of death at 800 m while running at only 32 px/s.
   * Not a speed problem: a leash problem. 1.35 (864 px) was still shorter than
   * a fall from a flight arc, and 11% of runs still ended under 200 m — every
   * one of them at full hearts, having climbed, fallen ~840 px, and landed on
   * lava the leash had dragged up behind them. At 2.4 the pressure comes from
   * the lava's own speed, which reaches 85 px/s and catches anyone who stalls,
   * rather than from a tether that turns every long fall into an execution.
   */
  LAVA_RUBBERBAND_GAP: 2.4, // x H
  GEN: {
    dyMin: 60,
    dyMax: 130,
    dyDiffAdd: [60, 85],
    wMin: [120, 65],
    wMax: [170, 110],
    reachFactor: 0.8,
    reachPad: 20,
    // Was 220, then 500. Gaps and widths now ramp over 900 m and the lava over
    // ~2300 m, so the two challenges layer instead of stacking and there is
    // still curve left at the 2000 m the owner wants to be reachable.
    diffMeters: 900,
  },
  SPAWN: {
    enemyBase: 0.10,
    // Was 1/250 with a 0.62 ceiling, so enemy density maxed out at 125 m —
    // before the player had learned to read a single enemy pattern.
    enemyPerM: 1 / 700,
    enemyMax: 0.28,
    // More toys, and more often. The whole point of the flight kit is that it
    // has to be in your hands often enough to plan around, not a rare treat.
    item: 0.22,
    /** Chance a platform carries wings or a balloon. Its own roll — see levelgen. */
    flight: 0.24,
    fruit: 0.28,
    spring: 0.12,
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
 * Flight, wind and explosives.
 *
 * The game shipped as pure charge-jumping, and that has a ceiling: even the
 * expert bot topped out around 1000 m because a jump is at most 235 px and the
 * lava never stops. Reaching 2000 m comfortably needs a second verb. These are
 * it — and every one of them is a toy first and a stat second.
 */
export const FLIGHT = {
  /** Seconds of wings. */
  wingTime: 24,
  /** Upward speed a flap sets, in px/s. */
  wingFlapVy: 600,
  /** Seconds between flaps, so wings are rhythm rather than a hold. */
  wingFlapCooldown: 0.32,
  /** Terminal fall speed while wings are equipped: they slow every descent. */
  wingFallCap: 260,
  /**
   * Sideways nudge a flap adds toward the facing direction, in px/s.
   *
   * Without this the player is a cannonball with a boost button: they can go
   * up but cannot avoid the thing they are about to fly into. Steering is what
   * separates flying from being launched, and it is what made airborne enemies
   * fair once flight became the main way to travel.
   */
  wingFlapVx: 135,

  /** Seconds of balloon. */
  balloonTime: 18,
  /** Upward speed the balloon settles at, in px/s. Hands-free climbing. */
  balloonRise: 205,
  /**
   * How fast the balloon pulls you to that speed, in px/s^2.
   *
   * Must exceed G (1800) to lift at all: the pull is applied after gravity in
   * the same tick, so anything below it only slows the fall. It was 900, which
   * meant the balloon quietly did nothing but soften a descent — caught by the
   * test that asserted the player ends up HIGHER than they started.
   */
  balloonPull: 2600,
  /** The balloon pops on contact and costs no level — a free mistake. */
  balloonPops: true,

  /**
   * Peak sideways wind, in px/s^2.
   *
   * Bounded by the reachability contract, not by taste. Every jump has to stay
   * landable, and the generator budgets the worst-case drift (½at²) at BOTH
   * ends of the placement band — on top of the previous platform's half-width
   * and patrol range, which is the term that actually runs the band out. At
   * 105 the band went empty often enough to leave 5 platforms in 400 runs with
   * no legal landing at all.
   */
  windSide: 70,
  /**
   * Peak updraft, in px/s^2, applied only while airborne.
   *
   * Also bounded by the contract, and for a counterintuitive reason: an updraft
   * WIDENS the overhead dead zone. It cancels part of gravity, the flight lasts
   * far longer, and VX_MIN carries the player much further sideways before they
   * come down — so a platform placed just overhead becomes unreachable, not
   * easier. 500 is 28% of gravity, which still reads clearly as a lift.
   */
  windUp: 500,
  /** Height of one wind band in px. */
  windBand: 460,
  /** Metres before wind starts appearing at all. */
  windFromM: 60,

  /** Seconds a bomb's fuse burns once lit by a stomp. */
  bombFuse: 0.55,
  /** Blast radius in px. */
  bombRadius: 78,
  /** Upward speed the blast gives the player, in px/s. */
  bombKick: 1020,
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
