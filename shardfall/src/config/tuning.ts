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
/**
 * Playtest: everything in every shop costs nothing.
 *
 * The owner asked for it in as many words — "ลองให้ทุกอย่างในร้านฟรีก่อนได้ไหม
 * ผมอยากลองเล่นทุกอย่างดูว่าเป็นยังไง เราค่อยมาแก้ราคาให้ถูกต้องครับ" — and the
 * useful way to do that is a switch rather than a table of zeroes. Zeroing the
 * prices themselves would throw away the numbers we then have to invent again;
 * this leaves every real price where it is and stops charging for it.
 *
 * It is deliberately loud: the shops say so on screen, so nobody can be looking
 * at a free game and think they are looking at the priced one. One line to
 * switch off, and every price is already correct underneath.
 *
 * SET THIS TO FALSE BEFORE ANY BUILD THAT REACHES A STORE.
 *
 * `let`, not `const`, for one reason: `scripts/bot-play.ts` turns it off. The
 * bot is the balance instrument for this whole game — depth curves, stall
 * rates, how far a run gets — and a bot that buys a heart, a battery and a
 * shield free at every rest room is measuring a game nobody will play. The
 * owner gets the free shop; the gate keeps the real economy.
 */
export let FREE_PLAYTEST = true;

export function setFreePlaytest(on: boolean): void {
  FREE_PLAYTEST = on;
}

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
  /**
   * The ceiling on hearts, raised from 6.
   *
   * Not taste — the bot says so. Over a thousand runs, 918 ended on hearts, 82
   * on the clock and none on the water: health is the wall the owner hit when
   * they said "มันไปได้ไม่ไกล". A deeper world does nothing for a run that
   * ends at 840 m for want of a heart, so the ceiling comes up first and the
   * new depths come after.
   *
   * Ten rather than twenty: the HUD draws them in a row across a 360 px screen,
   * and a bar you cannot count at a glance is a bar that stops being read.
   */
  HEARTS_MAX: 10,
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
  WATER: { base: 17, perM: 0.2, maxBonus: 50, rubberGap: 1.4, rubberK: 0.18 },

  /** Metres per zone, between rest rooms. */
  ZONE_M: 120,

  GEN: {
    /** One floor row then three open rows, repeating. */
    rowsPerLayer: 4,
    bigClusterEvery: [6, 10],
    veinLen: [2, 5],
    qEvery: 2,
    hiddenEvery: 6,
    /*
     * Read by nothing, and kept only because CLAUDE.md section 5 reproduces
     * this table verbatim and `tests/tuning.test.ts` compares the two.
     *
     * Dynamite was placed by `RULES.blastingTntChance` in one biome, which is
     * why the deep shaft measured 0.00 TNT a layer — the owner asked for more
     * bombs and there were none to have more of. It is now placed by
     * `PROTO.deepTnt` at every depth. Third dead knob found this week; the
     * other two were deleted, and this one cannot be without editing the
     * owner's own spec.
     */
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
  /**
   * And a second ramp that starts where the first one stops.
   *
   * `difficultyAt` is `clamp(metres / DIFF_OVER_M, 0, 1)`, so every roll in the
   * generator that scales with difficulty has been at maximum since 200 m. The
   * owner's screenshot is 2,428 m of nearly empty shaft, with five hearts, a
   * mount, a bouncer and a stack of buffs: "ยิ่งลึกยิ่งเล่นง่าย … เพราะมีบัฟเยอะขึ้น
   * ครับ มันเลยง่ายเกินไป". Measured, enemies sat at 0.9 a layer from 800 m to
   * 3,600 m and never moved.
   *
   * He is describing a curve problem, not a number problem: the player keeps
   * getting stronger and the world stopped at 200 m. So this one rises over
   * three kilometres instead of two hundred metres, and everything it feeds is
   * an ADDITION to the old ramp rather than a replacement — the first 200 m are
   * exactly as they were, which is the stretch a new player learns in.
   */
  DEEP_OVER_M: 3000,
  /** Extra ground enemies per layer at full depth, on top of the old roll. */
  deepEnemies: 2.2,
  /** Chance a floor row gets dynamite, at depth 0 and at full depth. */
  deepTnt: [0, 0.45],
  /** How much likelier a big rock is at full depth, as a multiplier. */
  deepBigRock: 1.8,
  /**
   * Extra chance of the spiked and armoured kinds at full depth.
   *
   * More enemies alone is a bigger crowd of the same easy thing. The stompable
   * one is what a combo is built from and the deep game already hands the
   * player a stack of buffs to build them with; what gets scarce is the enemy
   * you have to actually deal with. Added to the existing rolls, which are
   * themselves capped by difficulty and so have not moved since 200 m.
   */
  deepSpiky: 0.25,
  deepTank: 0.18,

  /** Floor rows: chance a cell is unbreakable stone, at difficulty 0 and 1. */
  stoneChance: [0.1, 0.28],
  /*
   * `gemChance` used to live here, at 0.1, described as "chance a non-stone
   * floor cell holds a crystal". Nothing read it. Crystals are placed by
   * `PLACEMENT.veinChance` in `LevelGen.decorateFloor` and always have been,
   * so this value had been quietly doing nothing — and it cost a real change
   * to find out: raising it to 0.24 moved the measured crystal count by
   * exactly zero. Deleted rather than fixed, because a tuning knob wired to
   * nothing is worse than no knob: it is a knob the next person will turn.
   */
  /**
   * What one crystal cell pays.
   *
   * One was the original, and one is not a find. A cell you had to spot, dig
   * across to and break should read as treasure next to the 2 a kill pays.
   */
  gemValue: 3,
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

  /**
   * Crystals come in seams, never scattered. Chance a floor row carries one.
   *
   * Was 0.34, which measured out as 5.9 crystal cells in the entire world a
   * beginner's run passes through — against a heart in the shop costing 30.
   * The shop was decoration and the owner felt it as "ช่วงแรกๆคะแนนไม่ขึ้น".
   * A seam also loses whatever part of it falls across a gap the generator has
   * already punched, so the rate on paper was never the rate on the floor.
   */
  veinChance: 0.6,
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
  boxDrops: { gem: 0.45, ammo: 0.2, heart: 0.13, gun: 0.11, power: 0.11 },
  /** A hidden block pays better than a ? — that is the reason to look for it. */
  hiddenDrops: { gun: 0.35, power: 0.3, heart: 0.15, gem: 0.2 },

  /** TNT clears this radius in cells (1 = the 3x3 GDD asks for). */
  blastRadius: 1,
  /**
   * A buff hangs drifting in the open every this many layers.
   *
   * Five, against a hidden block's six and a ? block's two, so the shaft has
   * roughly one of these per 15 m: often enough to be a rhythm you learn to
   * watch for, rare enough that letting one go still costs something. The
   * owner's ask was for buffs you go and get rather than buffs you are handed,
   * and something you meet every few seconds is being handed to you.
   */
  driftEvery: 5,
  /**
   * How fast one slides across the shaft, px/s.
   *
   * Slow enough to intercept while falling — the player descends at 70 px/s
   * hovering and far faster free — and fast enough that it visibly crosses
   * rather than hanging. It bounces off the walls, so this is also how long a
   * lap takes: about three seconds across a 360 px shaft.
   */
  driftSpeed: 110,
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

  // --- the crystal depths ---
  /**
   * Green: seconds before broken soil grows back.
   *
   * Long enough that a shaft you dug is still there when you fall down it, and
   * short enough that a shaft you dug two rooms ago is not. It is the one rule
   * in the game that punishes going back up.
   */
  regrowAfter: 6,
  /** Rose: how many times a shot rings off the crystal before it stops. */
  ringBounces: 2,
  /** Amethyst: gravity, as a fraction of the usual. */
  weightlessG: 0.42,
  /**
   * Amber: how hard the vents blow across the shaft, px/s per second.
   *
   * Sideways, and that is the whole design note. This rule was an UPDRAFT
   * first, and the bot answered in one gate: a thousand runs, not one past
   * 1081 m — which is exactly where this biome starts. Anything that opposes
   * the fall can stop it, and a depth you cannot descend is the bottom of the
   * game rather than a place in it. Making the boots beat it did not help
   * either, because ammunition runs out and then the shaft is shut again.
   *
   * A crosswind cannot do that. It never touches vertical speed, so the fall
   * always works; what it costs is the thing this game is actually about,
   * which is arriving over the gap you meant to.
   */
  gustPush: 520,
  /** Rows per band before the wind swaps sides. */
  gustBand: 6,
  /**
   * Gold: every crystal is worth this many.
   *
   * The payout, not the placement. Scattering extra gem tiles through the gold
   * floor broke the generator's own rule that crystals come in seams — and a
   * depth whose treasure looks like a bug is not a treasure depth.
   */
  richPay: 3,
  /**
   * Clear crystal: how far a break cracks its neighbours.
   *
   * Crystal is brittle, so one hit runs through it. This replaced an invisible
   * floor, which read well on paper and quietly broke the promise the whole
   * game rests on: every layer has a free way down you can SEE. A gap you
   * cannot tell from a hidden block is not a way down, it is a coin toss.
   */
  glassyCrack: 1,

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
/**
 * Elites: the same thirty creatures with one word in front.
 *
 * Past the first lap the roster has nothing new (docs/RESEARCH.md section 6:
 * enemies only get faster), and Risk of Rain 2's answer is an affix — the
 * creature you know, plated, or burning, or coming apart into two. Nothing is
 * drawn; the tell is a tint. Reasons for the values are in STATUS.md.
 */
export const ELITE = {
  /** The first lap of the world on which an affix can roll. 0 is the first descent. */
  fromLoop: 1,
  /** Chance per spawn, per lap past `fromLoop` inclusive. */
  chancePerLoop: 0.18,
  /** And the most it ever gets: half the shaft elite is a different game. */
  chanceMax: 0.5,
  /** Seconds the player cannot be touched after bouncing off a plate. */
  plateGrace: 0.2,
} as const;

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
/**
 * What an evolution's number is, for the three that have one.
 *
 * The other three (the drone firing gun B, a spike kill blasting, a blast-jump
 * re-arming the combo save) have nothing to tune: they are the existing rule
 * fired from a second place. Reasons for these values are in STATUS.md.
 */
export const EVOLVE = {
  /** Cells on each side a crystal-charged dirt blast clears: 2 is five-by-five. */
  crystalBlastRadius: 2,
  /** Crystals a corpse leaves behind under `bounty`. */
  bountyGems: 1,
  /** How far a boss kill pushes the water back, as a fraction of the screen. */
  tideBreak: 0.6,
};

export const ZONE = {
  /**
   * Screens of clear water above the player when a rest room opens.
   *
   * The room is the only pause in the game, so it has to actually pause
   * something. A shade over a screen: enough that the next zone starts as a
   * dive rather than as a sprint already lost, and not so much that outrunning
   * the water stops being worth doing.
   */
  restHeadStart: 1.2,
  /**
   * A continue puts this many hearts back, and this much screen between the
   * player and the water.
   *
   * Two hearts rather than a full three: a continue that hands back more than
   * the run started with turns dying into a way of topping up. The head start
   * is bigger than the rest room's 1.2 because a rest room is entered alive
   * and a continue is not — you come back exactly where the water caught you,
   * and landing back inside it would be a purchase that buys a second and a
   * half.
   */
  reviveHearts: 2,
  reviveHeadStart: 1.8,
  /**
   * The regular-customer discount.
   *
   * The card GDD sketches is "rest rooms more often", and it cannot be built:
   * where the rest rooms are is a pure function of the layer, which is what
   * makes one seed the same cave for everyone. An upgrade that moved them
   * would make the level depend on how the run was played, and the Daily Dive
   * would stop meaning anything. So the card buys what going to the shop more
   * often would have bought — a discount, and a fourth card to choose from.
   */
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
  /**
   * The slowest the water may ever be made, as a fraction of its own speed.
   *
   * `deepdive` can be taken every rest room from zone 17 on, so without a floor
   * a long enough run switches the water off entirely — and the water is the
   * only clock the game has. Forty per cent is still a real reprieve and still
   * arrives.
   */
  deepDiveFloor: 0.4,
  /** A collector doubles crystals and costs a heart of headroom. */
  collectorMult: 2,
} as const;

/**
 * How often the shaft grows an obstacle, and how big one is.
 *
 * What each obstacle DOES is in `config/materials.ts` beside the block it is —
 * an obstacle is a tile, and a tile's behaviour belongs with its hp and its
 * debris. What is here is how much of them the level makes, which is the part
 * that decides how the game feels rather than how one tile behaves.
 */
export const HAZARD = {
  /**
   * Chance a layer grows one, from the surface to 200 m down.
   *
   * It ramps because the farm is where the controls are learned and an
   * obstacle in the first ten metres is a difficulty spike, not a lesson.
   */
  chance: [0.3, 0.85] as [number, number],
  /** A patch in the floor — mud, a mirage, a thicket — this many cells wide. */
  patch: [2, 4] as [number, number],
  /** A vent rises this many cells off the floor. */
  vent: [2, 4] as [number, number],
  /** A web is strung this many cells across. */
  web: [2, 5] as [number, number],
  /**
   * How hard a rising column takes hold, per second.
   *
   * It has to beat gravity, and by how much is arithmetic rather than taste.
   * The column pulls a body toward `-lift` at this rate while `G` pushes the
   * other way, so they settle at `G / liftGrab - lift`: at 7 that is 1700/7 −
   * 280 = a rise of 37 px/s, which is a fall that has merely stopped, and the
   * first version of the bubbles read as a bug. At 24 it settles at a rise of
   * about 210 and takes hold in a twentieth of a second, which is a column of
   * water visibly carrying you back up the shaft.
   */
  liftGrab: 24,
  /**
   * How long a rising column will carry one body, in seconds.
   *
   * A column that never lets go is not an obstacle, it is a trap: a body that
   * settles at a rise of 210 px/s and does nothing bobs at the top of it
   * forever, and the bot found twenty-two runs in six hundred ending exactly
   * that way. Bubbles come in bursts, so this one does too — it carries for a
   * couple of seconds, gives out, and lets you sink through. Leave it and it
   * recharges at twice that rate, so a column is worth re-entering.
   */
  liftHold: 2.2,
  /**
   * How long the body must be properly clear before the column refills.
   *
   * Without it "leave it and it recharges" had a hole in it, and the bot fell
   * in: a column pushes until the push balances gravity, and the balance point
   * sits on a tile seam, so a settled body overlaps the lifting cell for part
   * of a step and clears it for the rest. Refilling on every one of those
   * clear steps meant the burst never ran down — seed 1097 hovered on the lip
   * of a vent in a one-cell pocket for the rest of its run, which is exactly
   * the trap `liftHold` exists to prevent, reached by the other door.
   *
   * Short enough that a column really is worth re-entering — the wait is under
   * a third of the 2.2 s it then carries you — and long enough that a seam,
   * where the gaps last a step or two, never counts as leaving.
   */
  liftRest: 0.7,
} as const;

/**
 * The creatures you can ride, as numbers.
 *
 * `config/mounts.ts` says what each one DOES; this says how often you meet
 * one and how it behaves as an object in the world, which is section 5's rule
 * — every number that decides how the game feels lives here.
 */
export const MOUNT = {
  /**
   * The first creature turns up almost immediately.
   *
   * A mechanic the player might never meet is not a mechanic, and the two farm
   * creatures exist to teach the idea while nothing can kill you.
   */
  firstM: 18,
  /**
   * Metres between one creature and the next.
   *
   * A zone is 120 m, so this is about one and a third a zone.
   *
   * It started at 55 — a shade over two a zone — and the bot said what that
   * was worth: a competent run went from 378 m to 1,112 m and 145 runs in a
   * thousand were still alive when the clock ran out. A creature absorbs a
   * hit as well as changing a rule, so one every 55 m is about twenty free
   * hits over a long descent, and a game about a fall that catches up with
   * you has to actually catch up with you. At 90 the system is still met
   * often — nobody goes a zone without seeing one — and a mistake still
   * costs.
   */
  everyM: 90,
  /** It bursts out of the block like any other drop. */
  pop: -180,
  /** Thrown off: how hard the creature bolts, and how high. */
  boltX: 210,
  boltY: -260,
  /** Half a second before a thrown creature can be caught again. */
  recatch: 0.5,
  /** The armoured one bounces off a spiked back this hard. */
  armourBounce: 0.55,
} as const;

/**
 * Boss fights.
 *
 * They happen while the player is still falling, so every number here is about
 * keeping the boss on screen without taking control of the descent away.
 */
export const BOSS = {
  /**
   * The fight starts this many metres before the zone's rest room.
   *
   * Long, because the whole fight has to fit inside the fall. The first
   * version was 26 m and had the boss guard the rest room so the fight could
   * last — which put the player on an unbreakable floor with a boss sweeping
   * through the only place to stand, and cost 96 runs in 100. Falling is where
   * this game works; the fight belongs there.
   */
  bandM: 70,
  /**
   * Metres of warning before the fight starts.
   *
   * The owner, on a screenshot at 2,428 m: "ไม่เห็นบอสชัดเจนครับ เวลาบอสจะออกมา
   * ให้มีคำเตือน … ดูไม่ชัดว่าออกมาตอนไหน". A boss that simply appears while you
   * are falling at terminal velocity is a boss you meet by being hit by it.
   *
   * Forty metres is about four seconds of fall — long enough to stop digging,
   * put your back to a wall and reload, which is exactly the decision a warning
   * is for. The rest-room countdown already uses the same distance, so the two
   * numbers on that line mean the same thing.
   */
  warnM: 40,

  /**
   * The deep four's numbers, all in one place.
   *
   * Every one of them is a wind-up followed by a committed action, because a
   * boss that acts without warning is a boss that hits an unlucky player rather
   * than a careless one — and this game is played at terminal velocity with one
   * thumb. `windUp` is how long you have to read it.
   */
  /**
   * How many rest rooms a chaser will follow you through before giving up.
   *
   * The owner asked for a boss that keeps coming — "มันจะตามเราลงมาเรื่อยๆ" —
   * and taken literally that removes the only guarantee this game had that a
   * fight ever ends. The bot found it immediately: one seed in two hundred met
   * a qilin it could not close, and because the rest room no longer broke the
   * fight off, that run simply never finished.
   *
   * Three rooms is 360 m of being hunted, which is a long pursuit from the
   * player's seat and still a pursuit that terminates. Giving up costs it the
   * reward, exactly as outrunning one of the early three does.
   */
  chaseZones: 3,
  /**
   * And a wall-clock bound on the chase, because rooms are not guaranteed.
   *
   * `chaseZones` counts rest rooms, which assumes the player reaches one. The
   * bot found the case where they do not: a qilin at the end of zone ten that
   * it could neither kill nor get past, on a run that then never finished —
   * eleven seeds in a thousand, every one at 1,315.2 m.
   *
   * Ninety seconds is far longer than any fight measured by `npm run bosses`
   * (the slowest of the seven resolves inside forty), so this never cuts a real
   * fight short. It exists so that "it follows you down" cannot mean "the run
   * never ends", which is the one thing a chase must not be allowed to mean.
   */
  chaseSeconds: 90,

  /** How long a boss's fireball or bullet lives before it burns out. */
  shotLife: 3.5,

  /*
   * These are attack-RATE numbers, and that is the whole lesson of tuning them.
   *
   * The owner: "บอสมันง่ายไป … ต้องสร้างปัญหาให้เราได้ด้วย". The obvious lever is
   * health, so that was measured first: doubling it moved the kill rate from
   * 98% to 98%. The bot was not dying to these fights at all — not once in
   * forty seeds — so more health bought a longer fight and not a harder one.
   *
   * What makes a boss a problem is how often it makes you move. Every number
   * below went up on that basis, and `windUp` is the important one: it is the
   * gap between attacks, so cutting it is more attacks per fall rather than a
   * bigger number on the same one.
   */
  deep: {
    /**
     * Seconds between one attack finishing and the next being telegraphed.
     *
     * Was 1.6, which at terminal velocity is most of a fall between attacks.
     * One second is still long enough to read the wind-up and be somewhere
     * else, which is the contract these fights are built on.
     */
    windUp: 0.75,
    /**
     * And the floor under it, however deep the run goes.
     *
     * `bossHardAt` divides `windUp` by a factor that grows every full turn of
     * the cycle, and without a floor the twentieth cycle is a boss that attacks
     * faster than anyone can read. Half a second is about the length of the
     * charge itself: below that the telegraph and the attack are the same
     * event, and the deal these fights make with the player — you are shown,
     * then you are hit — stops being kept.
     */
    windUpMin: 0.5,
    /**
     * Seconds a deep boss stays open after its attack finishes.
     *
     * This is the punish window, and it is the whole economy of these fights.
     * The plates shut while it winds up, so the player holds fire — the boots
     * fire the same ammunition they hover on, and a magazine emptied into
     * armour is a fight lost to running dry rather than to the boss. Then it
     * commits, and everything it does costs it this long standing open.
     *
     * Sized against both instruments at once: see STATUS. Too short and the
     * boss simply leaves — at zero the dragon was killed in 0 seeds of 60 with
     * 57 of them ending in it giving up. Too long and it is the old fight, a
     * stationary target under a gun that only fires down.
     */
    recover: 0.8,
    /** Qilin: seconds of the charge itself, and how much faster it moves. */
    chargeSeconds: 0.55,
    chargeSpeed: 5.2,
    /** Golem: seconds of the drop, and how fast it comes down. */
    slamSeconds: 0.4,
    slamSpeed: 4.2,
    /**
     * How far to either side the fist splits the floor, in px.
     *
     * Wider than the golem, which is the entire point: it is 76 px across and
     * carves everything it touches as it moves, so a fissure the width of its
     * own body is a hole it had already made. At 120 each side the fissure is
     * about two thirds of the shaft and the floor the player was going to land
     * on is simply not there any more.
     */
    slamWidth: 120,
    /** Dragon: fireballs per breath, and the spread across the shaft. */
    breathCount: 5,
    /**
     * Wide, because the hole in the middle is only as real as the angle is.
     *
     * At 170 the innermost pair diverged too slowly to matter: the player is
     * falling INTO the breath, so the fireballs meet them after travelling
     * fifty pixels rather than a hundred, and half the gap never opens. Measured
     * at hp 14, widening the fan from 170 to 260 moved the fight from 62% to
     * 77% and moved the damage from mostly fire to an even split between fire
     * and the dragon's own body — which is the fight it is supposed to be.
     */
    breathSpread: 260,
    /**
     * And how wide the hole in the middle of the fan is, as a fraction of it.
     *
     * The one place a player can fight a dragon from is directly above it,
     * because the gun only fires downward — so the breath has to go around
     * that place rather than through it. At 0.45 the innermost pair leaves
     * about sixty pixels of clear air overhead by the time it reaches the
     * player, which is three player widths. At 0 there is no hole and the
     * fight is unwinnable at any health: 37 deaths in 60 seeds, identical at
     * hp 6 and hp 14.
     */
    breathGap: 0.45,
    fireSpeed: 240,
    /** Sentinel: shots per burst, the gap between them, and how fast they fly. */
    burst: 4,
    burstGap: 0.14,
    shotSpeed: 320,
  },
  /** How hard a boss holds its distance from the player, in px/s. */
  follow: 200,
  /**
   * How far above or below the player a boss holds station.
   *
   * Deliberately less than one layer (rowsPerLayer * TILE = 96 px). At 150 the
   * boss sat a whole floor away and every pistol shot died in the ground
   * between them — the fight was unwinnable and nothing about it looked wrong.
   * Inside a layer, the boss shares the open band the player is falling
   * through.
   */
  offsetY: 74,

  /**
   * How far across the shaft the centipede sweeps.
   *
   * Bounded so the body never reaches either wall. The body reaches
   * 2 * segmentGap + half a segment either side of its centre, so the lane
   * left at each wall is W/2 - TILE - (sweepAmp + 71) — at 40 that is 45 px,
   * a bit over two player widths, and it is there at every phase of the
   * sweep.
   *
   * Sweeping the full width left nowhere to stand and every single bot run
   * died at the first boss. Measured across 300 bot runs per value: at 120
   * the bot beat 61 bosses and averaged 299 m, at 40 it beat 85 and averaged
   * 357 m. With lanes at the edges the fight is "dart in, shoot, get out"
   * instead of "be somewhere the body is not, which is nowhere".
   */
  sweepAmp: 40,
  /** Centipede: how far the body undulates, and how fast. */
  waveAmp: 34,
  waveRate: 1.7,
  segmentGap: 30,
  /** How far the soft joints hang below the armoured plates. */
  jointDrop: 16,

  /** Digger: seconds between bombs, and between dives. */
  bombEvery: 2.2,
  /** Sideways throw on a dropped bomb, so it lands clear of the player. */
  bombThrow: 150,
  /** A bomb cannot be set off for this long, so it cannot go off in your face. */
  bombArm: 0.45,
  /**
   * How long a dropped bomb lies there before going off by itself.
   *
   * Longer than the dive cycle on purpose. At 2.4 s every bomb burned out
   * before the digger came down to where it lay, so the one thing that can
   * hurt it and the boss were never in the same place at the same time.
   */
  bombFuse: 7.5,
  diveEvery: 2.8,
  // Long enough to be an opening rather than a glimpse: the digger is only
  // vulnerable while it is down here, and at 1.4 s the window closed before a
  // pistol could empty into it.
  diveSeconds: 2.2,
  /** A blast within this many px of the digger hurts it. */
  blastReach: 70,

  /** Naga: phases at these fractions of its health, and what each one adds. */
  phaseAt: [0.66, 0.33],
  summonEvery: 3.2,
  phaseSpeed: 1.35,

  /** Crystals burst out over this long, so the screen fills rather than pops. */
  rewardSpread: 0.9,
  /** A boss taking a hit stops the world briefly, like a crystal does. */
  hitStop: 'boss',
} as const;
