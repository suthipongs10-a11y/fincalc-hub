/**
 * Every number that decides how the game feels, in one file.
 *
 * `T` is reproduced verbatim from CLAUDE.md §5 — the owner's locked baseline,
 * lifted from the prototype. `tests/tuning.test.ts` parses §5 back out of
 * CLAUDE.md and compares it to this object, so the two can never drift: change
 * one without the other and the suite goes red.
 *
 * Everything below `T` is new ground the owner asked for after §5 was written
 * (lane obstacles, per-stage tempo). It lives in its own exports rather than
 * inside `T` precisely so that the §5 check stays exact.
 *
 * Rule from CLAUDE.md §7: changing a value here means writing down why in
 * STATUS.md. Feel is the product.
 */

export const T = {
  RANGE: 72,
  KNOCK: 34,
  MISS_STUN: 0.28,
  HOLD_ULT: 0.3,
  HEARTS: 3,
  INV_TIME: 1.0,
  HIT_FLASH: 0.3,
  SPAWN: { base: 1.15, min: 0.35, diffK: 0.8, jitter: [0.7, 1.3], sameSideGuard: 0.35 },
  ENEMY_SPD: { base: 60, perDiff: 95 },
  GOVERNOR: { window: 20, up: 0.06, down: 0.06, missUp: 1, missDown: 3 },
  COMBO: { mult: { 10: 2, 25: 3, 50: 4 }, finisherEvery: 10 },
  MUSIC: { bpmBase: 90, bpmPerCombo: 1.2, bpmMax: 160, layers: { drum: 5, pi: 15, cymbal: 30 } },
  BOSS: { tellMin: 0.4, answerWindow: 0.25 },
  PROJECTILE: { parryWindow: 0.15 },
  JUICE: {
    hitStopMs: { hit: 40, finisher: 100, boss: 150 },
    punchIn: 0.02,
    shake: [0, 0.15, 0.35],
    slowMoS: 0.3,
    debrisMin: 6,
  },
  BUDGET: { drawCalls: 50, tris: 40000, enemies: 24, debris: 400, particles: 600 },
} as const;

/** The logical play field. The renderer maps this 1:1; nothing else knows pixels. */
export const FIELD = {
  /** Logical width and height. Matches the prototype so ported numbers mean the same thing. */
  W: 360,
  H: 640,
  /** Where the player's feet are. */
  GROUND: 430,
  /** How far out a lane runs before a spawn is off-screen. */
  LANE: 260,
} as const;

/**
 * The simulation runs at a fixed step so a run is reproducible from its seed —
 * the daily duel in the GDD needs that, and so does every bot measurement.
 */
export const STEP = 1 / 120;

/**
 * Lane obstacles — the owner asked for a lot of them, and varied.
 *
 * An obstacle is scenery that takes part in the fight: it occupies a spot in a
 * lane and changes what the lane means until it is gone. Ghosts still come
 * through; the obstacle decides how.
 */
export const OBSTACLE = {
  /** Where in a lane an obstacle can be planted, as a fraction of LANE. */
  spawnAt: [0.45, 0.85],
  /** A blocking obstacle holds a ghost this long before it climbs past. */
  climbTime: 1.1,
  /** Hazard obstacles pulse on and off; seconds for each. */
  hazardOn: 1.6,
  hazardOff: 1.4,
  /** How far a fire hazard pulls the strike edge in, in logical px. */
  fireRangeLoss: 22,
  /** How much longer the whiff stun runs while standing over mud. */
  mudStunAdd: 0.14,
  /** Seconds a smoke cloud hides the ghosts behind it. */
  smokeHide: 1.3,
  /** A falling object reaches the ground in this long — the window to break it. */
  fallTime: 1.5,
} as const;
