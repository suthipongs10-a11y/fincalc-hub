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

/**
 * Numbers the prototype defines that CLAUDE.md section 5 does not list.
 *
 * They live outside `T` on purpose: section 5 is reproduced in `T` exactly, and
 * a test compares the two, so growing `T` would mean editing the owner's spec.
 * These are just as binding — section 7 forbids hardcoding a tuning value
 * anywhere else — they simply have a different source, which is the prototype
 * rather than the spec. Every value below was read out of
 * `docs/prototype/dig-down-v3.html`, not invented.
 */
export const PROTO = {
  /** Difficulty ramps from 0 to 1 over this many metres. */
  DIFF_OVER_M: 200,

  /** Floor rows: chance a cell is unbreakable stone, at difficulty 0 and 1. */
  stoneChance: [0.1, 0.28],
  /** Chance a non-stone floor cell holds a crystal. */
  gemChance: 0.1,
  /** Chance a floor row gets one gap rather than two. */
  oneGapChance: 0.5,
  /** Gap width is 2 with this chance (else 3), rising with difficulty. */
  narrowGapChance: [0.5, 0.8],
  /** Chance a floor row turns one dirt cell into a ? box. */
  boxChance: 0.12,

  /** Chance a floor row spawns an enemy, at difficulty 0 and 1, capped. */
  enemyChance: [0.25, 0.75],
  enemyChanceMax: 0.8,
  /** Of those, the chance it is the spiked kind you must shoot. */
  spikyChance: [0.2, 0.5],
  /** Open rows at phase 1: chance of a bat. */
  batChance: [0.15, 0.5],
  /** Open rows: chance of a shelf clinging to one wall. */
  shelfChance: 0.25,
  /** Cells of a shelf that come out as stone rather than dirt. */
  shelfStoneChance: 0.15,

  /** Walker and bat speeds, at difficulty 0 and 1. */
  walkerSpeed: [50, 110],
  batSpeed: [90, 160],
  /** Bat hover: amplitude in px and radians per second. */
  batBob: { amp: 14, rate: 3 },

  /** Player box. */
  player: { w: 20, h: 24 },
  /** Ground enemies are square; bats are flatter. */
  enemySize: { w: 20, h: 20 },
  batSize: { w: 20, h: 14 },

  /** How far below the player's feet a stomp still counts. */
  stompReach: 14,
  /** Sideways knock when hurt, and the smaller one from a spiked top hit. */
  hurtKnock: 220,
  spikeKnock: 200,
  /** Upward kick when hurt. */
  hurtLift: -300,

  /** Gravity on loose items, and the pickup radius. */
  itemG: 900,
  pickupRadius: 22,
  /** Upward pop when an item leaves the block it was in. */
  gemPop: -120,
  boxPop: -200,
  /** ? box contents: heart, then gun, else ammo. */
  boxHeartChance: 0.45,
  boxGunChance: 0.5,

  /** Camera sits the player this far down the screen, easing at this rate. */
  camAnchor: 0.42,
  camEase: 7,

  /** Crystals paid for a kill and for a stomp. */
  killGems: 2,
  stompGems: 2,
  /** Crystals per combo step, paid when the combo lands. */
  comboGems: 5,
  /**
   * The bonus for reaching combo 8. GDD section 1 says "bonus crystal" without
   * saying how many; two combo steps' worth is the smallest choice that still
   * reads as a reward. Recorded as a question in STATUS.md.
   */
  comboBonusGems: 10,

  /** Depth is measured from the third row down, where the player starts. */
  depthOriginRows: 3,
  /** Rows are generated this far past the bottom of the view. */
  genAhead: 6,
  /** Rows this far above the water are dropped from the grid. */
  pruneAbove: 300,
  /** A bullet is gone this far below the camera. */
  bulletCull: 60,
  /** Bullet sub-stepping: no step may cover more than this many px. */
  bulletStepPx: 12,
} as const;
