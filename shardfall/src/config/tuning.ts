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

/**
 * Where the M2 block types go, and how often.
 *
 * These numbers are NEW — they are not in CLAUDE.md section 5 and not in the
 * prototype, because the prototype has none of these blocks. GDD section 3.3
 * fixes the cadences (a ? every 2 layers, a hidden block every 6, TNT every 3
 * from the third biome, veins of 2-5, a big cluster every 6-10 layers); the
 * rest are chosen here, and every choice is written up in STATUS.md as section
 * 7 requires.
 */
export const PLACEMENT = {
  /**
   * Chance a floor cell is rock rather than soil, at difficulty 0 and 1. This
   * is the prototype's old "stone" roll — but stone used to mean unbreakable,
   * and now it splits into three grades below, so the same roll produces a
   * floor that gets harder rather than one that gets impassable.
   */
  rockChance: [0.1, 0.28],
  /** Of those rocks: gravel / hard / bedrock, at difficulty 0 and at 1. */
  rockGrades: {
    shallow: [0.75, 0.25, 0],
    deep: [0.25, 0.5, 0.25],
  },
  /** Chance a soil cell is packed rather than loose, at difficulty 0 and 1. */
  packedChance: [0.12, 0.4],

  /** Crystals come in seams, never scattered. Chance a floor row carries one. */
  veinChance: 0.34,
  /** A big rock sits on the floor and blocks the way for four shots. */
  bigRockChance: [0.06, 0.22],
  /** A floor cell that looks solid and gives way underfoot. */
  crackedChance: [0.1, 0.2],
  /** TNT only appears once the ground is rock — the third biome and below. */
  tntFromDiff: 0.35,

  /** Big dirt cluster: 5 wide, the full height of a layer. */
  cluster: { width: 5 },
  /** Chance a cluster cell is packed rather than loose — it should cost time. */
  clusterPacked: 0.35,

  /** A ? block's contents, dropped when it pops. GDD section 4.4, trimmed to
   *  what exists at M2: coins, ammo, hearts, and a different gun. */
  boxDrops: { gem: 0.45, ammo: 0.2, heart: 0.15, gun: 0.2 },
  /** A hidden block pays better than a ? — that is the reason to look for it. */
  hiddenDrops: { gem: 0.15, ammo: 0.15, heart: 0.3, gun: 0.4 },

  /** TNT clears this radius in cells (1 = the 3x3 GDD asks for). */
  blastRadius: 1,
  /** A blast sets off TNT it touches after this much of a fuse. */
  chainFuse: 0.12,

  /** A chunk falling from a big rock. Speed cap and the damage it does. */
  chunkFallMax: 620,
  chunkDamage: 3,

  /** Drops leave a broken block sideways as well as up. */
  dropKickX: 90,
} as const;

/**
 * The special rule each biome runs on.
 *
 * GDD section 2 says a biome must differ in three ways at once, and the third
 * — one rule that changes how the player moves or thinks — is the one that
 * needs numbers. They are here rather than in `biomes.ts` because section 5
 * says every value that decides how the game feels lives in one file.
 */
export const RULES = {
  /**
   * Ice. The ground grip drops from the usual 18 to this, so a change of
   * direction costs distance instead of happening instantly — which turns
   * lining up with a gap into a decision made early.
   */
  slipperyGrip: 3.5,

  /** Underwater. Seconds of air, and what running out costs. */
  air: { max: 20, damageEvery: 2.2, warnAt: 6 },

  /** Lava. Seconds of standing on hot rock before it costs a heart. */
  burnGrace: 0.6,

  /** How often each biome's own block appears in a layer. */
  stalactiteChance: 0.55,
  bubbleChance: 0.6,
  hotChance: 0.35,
  /** Dynamite is the mine's rule, so it is common there and absent elsewhere. */
  blastingTntChance: 0.8,

  /** A stalactite spear falls faster than a rock chunk and runs enemies through. */
  spearFallMax: 900,
  spearDamage: 4,
} as const;

/**
 * How the five enemy roles move.
 *
 * The numbers are here rather than in `enemies.ts` because section 5 says
 * every value that decides how the game feels lives in one file — `enemies.ts`
 * says what each of the thirty IS, this says how its role behaves.
 */
export const ENEMY = {
  /** A hopper's jump, and how often it takes one. */
  hopVy: -330,
  hopEvery: [0.7, 1.5],
  /** Fliers drift up and down as they patrol. */
  flierBob: { amp: 14, rate: 3 },
  /** A chaser accelerates toward the player rather than snapping to them, so
   *  it can be outmanoeuvred instead of only outrun. */
  chaseAccel: 300,
  chaseMax: 1.6,
  /** How far up and down a wall-clinger patrols. */
  wallSpan: 90,
  /** An ambusher drops when the player is within this many px horizontally. */
  ambushRange: 46,
  /** A split-on-death enemy's children, as a fraction of the parent. */
  splitScale: 0.62,
  splitKick: 120,
} as const;

/**
 * Rest rooms, the shop, and what the sixteen upgrades actually do.
 *
 * Section 5 keeps every number that decides how the game feels in one file;
 * `items.ts` says what an upgrade IS and this says how strong it is.
 */
export const ZONE = {
  /** A shop discount, and one zone sooner, for the frequent-rest upgrade. */
  restDiscount: 0.1,

  /** Exploding dirt clears this radius in cells. */
  blastDirtRadius: 1,
  /** A stomp that explodes reaches this far, in px. */
  stompBlast: 46,
  /** A jump that blasts the floor: extra lift, and the reach of the blast. */
  jumpBlastLift: -140,
  jumpBlastRadius: 1,
  /** An ejected casing: how far sideways it goes and what it does. */
  casingSpeed: 260,
  casingDamage: 1,
  /** The drone fires sideways this often, at this speed. */
  droneRate: 1.6,
  droneSpeed: 520,
  /** Crystals returned per pickup with crystal-ammo, and the crystal-shot cap. */
  crystalAmmoRounds: 1,
  crystalShotPer: 25,
  crystalShotMax: 3,
  /** Enemies per free heart, with blood-money. */
  bloodEvery: 10,
  /** Spiked armour: side contact kills, then rests this long. */
  spikeArmorCooldown: 5,
  /** Slow water takes this much off the rise rate. */
  slowWater: 0.15,
  /** A collector doubles crystals and costs a heart of headroom. */
  collectorMult: 2,
} as const;
