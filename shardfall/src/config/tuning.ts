/**
 * Every physics and balance number in the game, in one place.
 *
 * CLAUDE.md section 7: nothing here may be hardcoded anywhere else, and any
 * change needs a reason written into STATUS.md. The feel is the product.
 *
 * The values come from `docs/prototype/dig-down-v3.html`, which CLAUDE.md
 * names as the standard for how the game must feel. They were checked against
 * that file rather than copied on trust: all twelve constants the prototype
 * defines — gravity, fall cap, hover speed, shoot kick, move speed, jump,
 * stomp bounce, water base/curve/rubber-band, pixels per metre, invulnerability
 * — match this table exactly.
 */
export const T = {
  // --- screen and grid ---
  /** Logical width. All layout is authored against this, never device pixels. */
  W: 360,
  H: 640,
  /** Tile size in logical px. The grid is the game; 3D is only how it is drawn. */
  TILE: 24,
  /** Columns including the two solid wall columns at each edge. */
  COLS: 15,
  /** Logical px per in-game metre, for the depth readout. */
  PX_PER_M: 10,

  // --- movement ---
  G: 1700,
  /** Terminal velocity falling. Reached only with the gun off. */
  FALL_MAX: 760,
  /** Descent speed while the gunboots fire. This is what "hover" means here. */
  HOVER_VY: 70,
  /**
   * Upward nudge when firing starts. Once per airtime — reset on landing or on
   * a stomp — so holding and tapping cannot be turned into free flight.
   */
  SHOOT_KICK: -170,
  JUMP_VY: -430,
  MOVE_SPD: 190,
  /** Screen fractions between which a touch means "hold still". */
  MOVE_DEAD_ZONE: [0.36, 0.64],

  // --- combat ---
  STOMP_BOUNCE: 420,
  /** Seconds of invulnerability after a hit. */
  INV_TIME: 1.5,

  // --- hearts ---
  HEARTS_START: 3,
  HEARTS_MAX: 6,
  /** Hearts collected past the cap that convert into one extra max heart. */
  BONUS_HEART_STACK: 4,

  /** Combo counts that pay out, in order: crystals, +1 max ammo, +1 heart. */
  COMBO: { gems: 8, ammo: 15, heart: 25 },

  /**
   * The water chasing from above — the reason to keep moving.
   *
   * Speed is `base + min(maxBonus, depth * perM)`, and once the player is more
   * than `rubberGap` screens ahead it closes the gap at `rubberK` of the
   * surplus, so running away is possible but never permanent.
   */
  WATER: { base: 28, perM: 0.4, maxBonus: 80, rubberGap: 0.85, rubberK: 0.4 },

  /** Metres per zone, between rest rooms. */
  ZONE_M: 120,

  GEN: {
    /** One floor row then three open rows, repeating. */
    rowsPerLayer: 4,
    bigClusterEvery: [6, 10],
    veinLen: [2, 5],
    qEvery: 2,
    hiddenEvery: 6,
    tntEvery: 3,
  },

  JUICE: {
    hitStopMs: { soft: 0, hard: 40, crystal: 60, boss: 120 },
    shake: [0, 0.15, 0.35],
    slowMoS: 0.25,
    debrisMin: 6,
    debrisLife: 0.6,
  },

  /** Section 3's budget, as numbers the debug overlay can check itself against. */
  BUDGET: { drawCalls: 60, tris: 50000, debris: 500, particles: 800 },
} as const;

export type Tuning = typeof T;
