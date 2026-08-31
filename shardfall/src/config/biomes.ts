import { T } from '@/config/tuning';
import {
  BEDROCK, GRAVEL, HARD, DIRT, PACKED,
  EMBER, ICESPIKE, JET, MIRAGE, MUD, STEAM, THORN, WEB,
} from './materials';

/**
 * The six worlds of v1.0.
 *
 * GDD section 2 sets the bar and it is worth repeating here, because it is the
 * difference between a game with six biomes and a game with six colour
 * schemes: each one must differ in THREE ways at once — its blocks, its
 * enemies, and one rule that changes how the player moves or thinks. A palette
 * swap is not a biome.
 *
 * One biome is one zone, 120 m deep, which is `T.ZONE_M`. That is not a
 * coincidence to be maintained by hand: the rest room between zones is the
 * seam between biomes, so the two have to be the same number, and a test says
 * so.
 */

/** The one rule that makes a biome its own place. */
export type SpecialRule =
  /** Biome 1 teaches the game and adds nothing. */
  | 'none'
  /** Stalactites: shoot one and it falls as a spear through whatever is below. */
  | 'stalactite'
  /** Barrels of dynamite, which clear a room and can take you with them. */
  | 'blasting'
  /** Ice: the floor does not grip, so a change of direction costs distance. */
  | 'slippery'
  /** Underwater: an air meter, refilled by bubbles. */
  | 'drowning'
  /** Lava: some blocks are hot and standing on one burns. */
  | 'scorching'
  /*
   * --- the crystal depths ---
   *
   * Six rules for six new worlds, and every one of them deliberately reuses
   * machinery the game already has and has already tested: a gravity scale, a
   * constant lift like the bubble columns', a bounce like the bouncer's, a
   * block that hides like the hidden ones, a payout roll like the crystal
   * veins', and a timer that puts a tile back. Inventing six new systems 700 m
   * down is how a game gets six new kinds of bug instead of six new places.
   */
  /** Green: broken soil grows back, so a shaft you dug does not stay dug. */
  | 'regrowing'
  /** Rose: shots ring off the crystal instead of stopping in it. */
  | 'ringing'
  /** Amethyst: barely any gravity — you float rather than fall. */
  | 'weightless'
  /** Amber: the vents blow across the shaft, so lining up with a gap is work. */
  | 'gusty'
  /** Gold: every block pays, and every block is a grade harder. */
  | 'rich'
  /** Clear crystal: some of the floor is invisible until something touches it. */
  | 'glassy';

export interface BiomePalette {
  sky: number;
  deep: number;
  dirt: number;
  dirtDark: number;
  stone: number;
  enemy: number;
}

export interface Biome {
  /** i18n key for the HUD. */
  key: string;
  /** Zone index, 0-based. Depth from `index * T.ZONE_M`. */
  index: number;
  palette: BiomePalette;
  /** Weights for the three rock grades: gravel, hard, bedrock. */
  rock: [number, number, number];
  /** Chance a soil cell is packed rather than loose. */
  packed: number;
  /** How much of the floor is rock rather than soil. */
  rockiness: number;
  special: SpecialRule;
  /**
   * Beats per minute with no combo and no depth pressure — this biome's
   * resting pulse, and the owner's request that the music alternate slow and
   * fast rather than only climb.
   *
   * The shaft only goes one way, so a score that accelerates the whole way
   * down has nothing left to accelerate with by the lava. Reading the column
   * top to bottom it zig-zags on purpose: the limestone cave is the quietest
   * place in the game precisely because the mine below it is the busiest, and
   * the underwater stretch drops to a crawl so that hitting the lava at 138
   * lands like a door opening.
   */
  bpm: number;
  /**
   * The two obstacles this depth grows, as material ids.
   *
   * Two rather than one so a biome is not a single trick repeated, and never
   * two from the same family — a zone that only ever hurts you, or only ever
   * slows you, has one idea in it however many tiles carry it.
   */
  hazards: [number, number];
  /** The five enemies, one per role. Keys into `config/enemies.ts`. */
  enemies: [string, string, string, string, string];
  /** i18n keys of the crystals that belong to this depth. For the codex, M4. */
  crystals: string[];
}

export const BIOMES: Biome[] = [
  {
    key: 'biome.farm',
    index: 0,
    palette: {
      sky: 0x2f2743, deep: 0x1a1529,
      dirt: 0xad7038, dirtDark: 0x71491f, stone: 0xa89e92, enemy: 0x6bbf4a,
    },
    rock: [0.8, 0.2, 0], // no bedrock at all: nothing here can stop a beginner
    packed: 0.1,
    rockiness: 0.1,
    special: 'none',
    // A walking pace. It teaches the game, so it must not rush anyone.
    bpm: 96,
    hazards: [THORN, MUD],
    enemies: ['worm', 'porcupine', 'grasshopper', 'centipede', 'fieldcrab'],
    crystals: ['crystal.quartz', 'crystal.salt'],
  },
  {
    key: 'biome.limestone',
    index: 1,
    palette: {
      sky: 0x2b2650, deep: 0x181433,
      dirt: 0x8b7fa0, dirtDark: 0x5a5070, stone: 0xb6afc9, enemy: 0xb08cff,
    },
    rock: [0.55, 0.4, 0.05],
    packed: 0.2,
    rockiness: 0.2,
    special: 'stalactite',
    // Caves are big and empty. The slowest music in the game.
    bpm: 72,
    hazards: [WEB, MIRAGE],
    enemies: ['cavemoth', 'spinebat', 'batswarm', 'gecko', 'dripsnail'],
    crystals: ['crystal.amethyst', 'crystal.calcite'],
  },
  {
    key: 'biome.mine',
    index: 2,
    palette: {
      sky: 0x2d2740, deep: 0x191527,
      dirt: 0x9e754b, dirtDark: 0x64462b, stone: 0xa89e92, enemy: 0xe08a3c,
    },
    rock: [0.45, 0.45, 0.1],
    packed: 0.3,
    rockiness: 0.28,
    special: 'blasting',
    // Machinery, ore carts, things already in motion.
    bpm: 118,
    hazards: [STEAM, WEB],
    enemies: ['minerat', 'spiketrap', 'lanternghost', 'ghostminer', 'ghostcart'],
    crystals: ['crystal.copper', 'crystal.goldleaf', 'crystal.pyrite'],
  },
  {
    key: 'biome.ice',
    index: 3,
    palette: {
      sky: 0x1d3350, deep: 0x0f1e33,
      dirt: 0x4a8fb8, dirtDark: 0x316083, stone: 0x8db1ca, enemy: 0xff8a65,
    },
    rock: [0.4, 0.45, 0.15],
    packed: 0.35,
    rockiness: 0.3,
    special: 'slippery',
    // Slippery: a change of direction costs you, so the music gives you room to think.
    bpm: 84,
    hazards: [ICESPIKE, MIRAGE],
    enemies: ['penguin', 'icescorpion', 'snowowl', 'polarbear', 'icegiant'],
    crystals: ['crystal.sapphire', 'crystal.aquamarine', 'crystal.snowflake'],
  },
  {
    key: 'biome.underwater',
    index: 4,
    palette: {
      sky: 0x163a4a, deep: 0x0b2231,
      dirt: 0x368e88, dirtDark: 0x205c58, stone: 0x92b6b9, enemy: 0xffd166,
    },
    rock: [0.35, 0.45, 0.2],
    packed: 0.35,
    rockiness: 0.32,
    special: 'drowning',
    // Everything down here is heavy and slow, the music included.
    bpm: 66,
    hazards: [JET, WEB],
    enemies: ['flyingfish', 'seaurchin', 'piranha', 'wallsquid', 'giantturtle'],
    crystals: ['crystal.emerald', 'crystal.pearl', 'crystal.redcoral'],
  },
  {
    key: 'biome.lava',
    index: 5,
    palette: {
      sky: 0x35182a, deep: 0x1e0d1a,
      dirt: 0xc0574a, dirtDark: 0x742c2c, stone: 0x9a8c86, enemy: 0xff7043,
    },
    rock: [0.3, 0.45, 0.25],
    packed: 0.3,
    rockiness: 0.35,
    special: 'scorching',
    // The fastest, and the last. It only reads as fast because the water above it was not.
    bpm: 138,
    hazards: [EMBER, STEAM],
    enemies: ['slagbound', 'hotrock', 'firespirit', 'firesnake', 'stonegolem'],
    crystals: ['crystal.ruby', 'crystal.garnet', 'crystal.obsidian'],
  },

  /*
   * The crystal depths, 720 m and below.
   *
   * The owner named them by colour — "คริสตัลสีเขียว ชมพู ม่วง ส้ม ทอง ฟ้า" —
   * and asked for them because runs did not go far enough. They double the
   * first pass from 720 m to 1,440 m, which only matters because the same
   * session raised the heart ceiling: the bot's mean run was 840 m, so before
   * that change most players would never have seen any of this.
   *
   * The tempo keeps zig-zagging rather than climbing, for the reason written at
   * the top of this file: a score that only accelerates has nothing left by
   * the bottom.
   */
  {
    key: 'biome.sporebloom',
    index: 6,
    palette: {
      sky: 0x0f2418, deep: 0x081409,
      dirt: 0x4e7a3c, dirtDark: 0x2c4a22, stone: 0x86a884, enemy: 0x8ce68c,
    },
    rock: [0.35, 0.4, 0.25],
    packed: 0.4,
    rockiness: 0.36,
    special: 'regrowing',
    // Quick and nervous, because standing still is what this depth punishes.
    bpm: 126,
    hazards: [THORN, WEB],
    enemies: ['sporehop', 'thornpod', 'sporemoth', 'vinecrawler', 'mossgolem'],
    crystals: ['crystal.jade', 'crystal.peridot', 'crystal.malachite'],
  },
  {
    key: 'biome.rose',
    index: 7,
    palette: {
      sky: 0x2a1220, deep: 0x180a13,
      dirt: 0xa8546e, dirtDark: 0x662f43, stone: 0xd8a8bc, enemy: 0xffa8c8,
    },
    rock: [0.3, 0.43, 0.27],
    packed: 0.35,
    rockiness: 0.38,
    special: 'ringing',
    bpm: 102,
    hazards: [ICESPIKE, MIRAGE],
    enemies: ['rosebeetle', 'shardquill', 'prismbat', 'rosecrawler', 'geodeshell'],
    crystals: ['crystal.rose', 'crystal.rhodonite', 'crystal.spinel'],
  },
  {
    key: 'biome.amethyst',
    index: 8,
    palette: {
      sky: 0x1d1030, deep: 0x100820,
      dirt: 0x7654ad, dirtDark: 0x3d2860, stone: 0xa892cc, enemy: 0xc9a8ff,
    },
    rock: [0.3, 0.41, 0.29],
    packed: 0.35,
    rockiness: 0.4,
    special: 'weightless',
    // The slowest thing in the game. Everything here already hangs in the air.
    bpm: 60,
    hazards: [JET, STEAM],
    enemies: ['driftjelly', 'voidurchin', 'nullmoth', 'gravcrawler', 'amethystbrute'],
    crystals: ['crystal.sugilite', 'crystal.charoite', 'crystal.fluorite'],
  },
  {
    key: 'biome.amber',
    index: 9,
    palette: {
      sky: 0x2e1c0c, deep: 0x1a1006,
      dirt: 0xb87a2e, dirtDark: 0x6e451a, stone: 0xd8b078, enemy: 0xffb347,
    },
    rock: [0.3, 0.39, 0.31],
    packed: 0.35,
    rockiness: 0.42,
    special: 'gusty',
    bpm: 144,
    hazards: [EMBER, MUD],
    enemies: ['emberhop', 'cinderquill', 'ashkite', 'ventcrawler', 'amberhusk'],
    crystals: ['crystal.amber', 'crystal.citrine', 'crystal.sunstone'],
  },
  {
    key: 'biome.gold',
    index: 10,
    palette: {
      sky: 0x2c2408, deep: 0x181305,
      // Darker than gold wants to be, and measured rather than chosen: at
      // #b89530 this was the lightest soil in the game, and the contrast test
      // caught a LAVA creature disappearing on it (1.04 against a bar of 1.3)
      // — anything can be thrown into any biome, so the palette is held to
      // every creature, not only its own five.
      dirt: 0x9c7d1c, dirtDark: 0x5e4a10, stone: 0xe0c878, enemy: 0xffd76a,
    },
    // The hardest floor in the game, which is the price of the payout.
    rock: [0.22, 0.45, 0.33],
    packed: 0.5,
    rockiness: 0.44,
    special: 'rich',
    bpm: 90,
    hazards: [THORN, ICESPIKE],
    enemies: ['gildedmite', 'goldspine', 'coinmoth', 'bullioncrawler', 'goldenidol'],
    crystals: ['crystal.gold', 'crystal.electrum', 'crystal.topaz'],
  },
  {
    key: 'biome.clear',
    index: 11,
    palette: {
      sky: 0x0c2430, deep: 0x06141c,
      dirt: 0x3f7f9e, dirtDark: 0x224a5e, stone: 0xa8d8ec, enemy: 0xa8e8ff,
    },
    rock: [0.25, 0.4, 0.35],
    packed: 0.4,
    rockiness: 0.46,
    special: 'glassy',
    // The deepest, and the fastest. It is the last thing the first pass says.
    bpm: 156,
    hazards: [MIRAGE, JET],
    enemies: ['glasshop', 'prismquill', 'glasswing', 'clearcrawler', 'crystalward'],
    crystals: ['crystal.clear', 'crystal.moonstone', 'crystal.selenite'],
  },
];

/**
 * The biome at a depth.
 *
 * Past the last one the world loops back to biome 2 rather than ending, which
 * is what makes "endless" true — GDD section 2 asks for the repeat to be
 * darker and 20% faster, and `loopOf` reports how many times round the player
 * is so the rest of the game can apply that.
 */
export function biomeAtM(metres: number): Biome {
  const zone = Math.max(0, Math.floor(metres / T.ZONE_M));
  if (zone < BIOMES.length) return BIOMES[zone];
  // Loop biomes 2..6 (index 1..5), never back to the tutorial.
  const span = BIOMES.length - 1;
  return BIOMES[1 + ((zone - 1) % span)];
}

/** How many full passes through the world the player has made. 0 on the first. */
export function loopAtM(metres: number): number {
  const zone = Math.max(0, Math.floor(metres / T.ZONE_M));
  return zone < BIOMES.length ? 0 : Math.floor((zone - 1) / (BIOMES.length - 1));
}

/** Enemies move 20% faster each time round, per GDD section 2. */
export function loopSpeed(loop: number): number {
  return 1 + loop * 0.2;
}

/**
 * One condition laid over the WHOLE shaft, changing every lap of the world.
 *
 * Twenty per cent more enemy speed was the entire difference between lap one
 * and lap four, which is what the owner was describing: "ลึกๆลงไปมันค่อนข้าง
 * จะเหมือนเดิม ไม่มีอะไรแปลกใหม่ เราต้องเพิ่มให้มันแตกต่าง ตามโซนด้วย". Faster
 * is not different. A rule that applies everywhere is.
 *
 * Every one of these is already in the game and already tested — they are the
 * deep biomes' own rules, borrowed and applied to all twelve. Lap two makes
 * every block pay and every block harder; lap three takes most of the gravity
 * away; lap four gives every gun a ricochet; lap five makes the floor brittle.
 * So the amber vents on lap three are not the amber vents on lap one, and
 * nothing new had to be invented to make that true.
 *
 * Two are deliberately NOT here. `regrowing` everywhere would put soil back
 * into the free way down that every layer is required to have, and `gusty`
 * everywhere is the rule that already walled the game once at 1,081 m. A
 * condition that can close the shaft is not a condition, it is a bug with a
 * name.
 */
const LAP_RULES: SpecialRule[] = ['rich', 'weightless', 'ringing', 'glassy'];

/** The rule laid over the whole shaft this lap, if any. Lap 0 is the plain world. */
export function lapRule(loop: number): SpecialRule | null {
  if (loop <= 0) return null;
  return LAP_RULES[(loop - 1) % LAP_RULES.length];
}

/** The biome for a grid row, which is what the generator and renderer want. */
export function biomeAtRow(row: number): Biome {
  return biomeAtM(Math.max(0, (row * T.TILE) / T.PX_PER_M));
}

/** The rock grade weights, as the generator wants them: id and weight. */
export function rockTable(b: Biome): Array<[number, number]> {
  return [
    [GRAVEL, b.rock[0]],
    [HARD, b.rock[1]],
    [BEDROCK, b.rock[2]],
  ];
}

export const SOIL = [DIRT, PACKED] as const;
