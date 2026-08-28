import { T } from '@/config/tuning';
import { BEDROCK, GRAVEL, HARD, DIRT, PACKED } from './materials';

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
  | 'scorching';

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
      sky: 0x161022, deep: 0x090615,
      dirt: 0x9d6631, dirtDark: 0x66401d, stone: 0x9a9084, enemy: 0x6bbf4a,
    },
    rock: [0.8, 0.2, 0], // no bedrock at all: nothing here can stop a beginner
    packed: 0.1,
    rockiness: 0.1,
    special: 'none',
    enemies: ['worm', 'porcupine', 'grasshopper', 'centipede', 'fieldcrab'],
    crystals: ['crystal.quartz', 'crystal.salt'],
  },
  {
    key: 'biome.limestone',
    index: 1,
    palette: {
      sky: 0x131029, deep: 0x07060f,
      dirt: 0x7d7290, dirtDark: 0x504764, stone: 0xa9a2bc, enemy: 0xb08cff,
    },
    rock: [0.55, 0.4, 0.05],
    packed: 0.2,
    rockiness: 0.2,
    special: 'stalactite',
    enemies: ['cavemoth', 'spinebat', 'batswarm', 'gecko', 'dripsnail'],
    crystals: ['crystal.amethyst', 'crystal.calcite'],
  },
  {
    key: 'biome.mine',
    index: 2,
    palette: {
      sky: 0x14111f, deep: 0x080711,
      dirt: 0x8f6a44, dirtDark: 0x5a3f27, stone: 0x9a9186, enemy: 0xe08a3c,
    },
    rock: [0.45, 0.45, 0.1],
    packed: 0.3,
    rockiness: 0.28,
    special: 'blasting',
    enemies: ['minerat', 'spiketrap', 'lanternghost', 'ghostminer', 'ghostcart'],
    crystals: ['crystal.copper', 'crystal.goldleaf', 'crystal.pyrite'],
  },
  {
    key: 'biome.ice',
    index: 3,
    palette: {
      sky: 0x091426, deep: 0x040914,
      dirt: 0x3f7fa8, dirtDark: 0x2a5678, stone: 0x7fa3bd, enemy: 0xff8a65,
    },
    rock: [0.4, 0.45, 0.15],
    packed: 0.35,
    rockiness: 0.3,
    special: 'slippery',
    enemies: ['penguin', 'icescorpion', 'snowowl', 'polarbear', 'icegiant'],
    crystals: ['crystal.sapphire', 'crystal.aquamarine', 'crystal.snowflake'],
  },
  {
    key: 'biome.underwater',
    index: 4,
    palette: {
      sky: 0x04141f, deep: 0x020a12,
      dirt: 0x2f7f7a, dirtDark: 0x1c534f, stone: 0x84a8ab, enemy: 0xffd166,
    },
    rock: [0.35, 0.45, 0.2],
    packed: 0.35,
    rockiness: 0.32,
    special: 'drowning',
    enemies: ['flyingfish', 'seaurchin', 'piranha', 'wallsquid', 'giantturtle'],
    crystals: ['crystal.emerald', 'crystal.pearl', 'crystal.redcoral'],
  },
  {
    key: 'biome.lava',
    index: 5,
    palette: {
      sky: 0x160812, deep: 0x0a0409,
      dirt: 0xb04d42, dirtDark: 0x682626, stone: 0x857874, enemy: 0xff7043,
    },
    rock: [0.3, 0.45, 0.25],
    packed: 0.3,
    rockiness: 0.35,
    special: 'scorching',
    enemies: ['lavafrog', 'hotrock', 'firespirit', 'firesnake', 'stonegolem'],
    crystals: ['crystal.ruby', 'crystal.garnet', 'crystal.obsidian'],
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
