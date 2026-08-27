import type { EnemyKind } from '@/sim/types';

export interface BiomeEnemy {
  id: string;
  kind: EnemyKind;
  /** Movement speed in px/s (walker/flyer) or jump interval seconds (hopper). */
  speed: number;
  /** Vertical travel for hoppers / amplitude for flyers, in px. */
  amplitude: number;
  /** Head-stomp does not kill this enemy — touching it always hurts. */
  unstompable?: boolean;
  /** Height multiplier applied to the base 16x16 body. */
  tall?: number;
}

export type DecorKind = 'hills' | 'clouds' | 'stars' | 'rocks';

export interface Biome {
  id: string;
  /** Shape family the parallax background draws for this biome. */
  decor: DecorKind;
  nameKey: string;
  /** Height in metres where this biome starts. */
  fromM: number;
  sky: [number, number];
  fog: number;
  platformTop: number;
  platformSide: number;
  accent: number;
  /**
   * Enemy body colour. Kept dark and cool across every biome so an enemy can
   * never be mistaken for the warm-toned player or a pickup at a glance.
   */
  enemyBody: number;
  /** Colour of the trajectory dots; must contrast with `sky`. */
  trajectory: number;
  fruit: string;
  enemies: BiomeEnemy[];
}

/**
 * Biome table — GDD §6. Ordered by `fromM`, ascending.
 *
 * Every palette follows one rule: the SKY IS COOL AND DARK, THE PLATFORM IS
 * WARM AND LIGHT (space inverts the hue but keeps the value relationship).
 * The first pass picked colours per biome in isolation and every biome came out
 * monochrome — green platforms on a green sky, red rock on a red sky — so the
 * thing the player has to aim at had the least contrast on screen. Each
 * platform now also carries its own light-to-dark ramp, top face to side face,
 * which separates it from any background it happens to be drawn over.
 *
 * The thresholds are set against measured run depth, not picked round numbers.
 * Over 1000 bot runs the depth percentiles are p10 143 m, p50 301 m, p90 548 m,
 * so these four thresholds mean a weak run still sees two biomes, a median run
 * sees three, and a strong run sees all four. The old 0/150/350/600 spacing put
 * the fire abyss above the 90th percentile — art almost nobody would ever see.
 */
export const BIOMES: Biome[] = [
  {
    id: 'forest',
    decor: 'hills',
    nameKey: 'biome.forest',
    fromM: 0,
    sky: [0x0d2137, 0x1e5049],
    fog: 0x2e7a6a,
    platformTop: 0x7cb83f,
    platformSide: 0x5a3a22,
    accent: 0xffd166,
    enemyBody: 0x2b1f3d,
    trajectory: 0xfff3b0,
    fruit: 'banana',
    enemies: [
      { id: 'centipede', kind: 'walker', speed: 40, amplitude: 0 },
      { id: 'frog', kind: 'hopper', speed: 1.5, amplitude: 70 },
      { id: 'bee', kind: 'flyer', speed: 70, amplitude: 60 },
      { id: 'seedpod', kind: 'bomb', speed: 30, amplitude: 42 },
    ],
  },
  {
    id: 'clouds',
    decor: 'clouds',
    nameKey: 'biome.clouds',
    fromM: 130,
    sky: [0x2f7fd0, 0xf2a983],
    fog: 0xe8f0fb,
    platformTop: 0xf0e2c0,
    platformSide: 0xa8794f,
    accent: 0xff8fab,
    enemyBody: 0x3b3358,
    trajectory: 0x1c3a63,
    fruit: 'mango',
    enemies: [
      { id: 'snail', kind: 'walker', speed: 25, amplitude: 0 },
      { id: 'cloudlet', kind: 'hopper', speed: 1.2, amplitude: 110 },
      { id: 'kite', kind: 'flyer', speed: 45, amplitude: 0 },
      { id: 'thunderjar', kind: 'bomb', speed: 34, amplitude: 50 },
    ],
  },
  {
    id: 'space',
    decor: 'stars',
    nameKey: 'biome.space',
    fromM: 300,
    sky: [0x05030f, 0x1b0f3a],
    fog: 0x5a45a8,
    platformTop: 0xa694ff,
    platformSide: 0x2e2154,
    accent: 0x7df9ff,
    enemyBody: 0x1b1240,
    trajectory: 0x7df9ff,
    fruit: 'rambutan',
    enemies: [
      { id: 'cometant', kind: 'walker', speed: 80, amplitude: 0 },
      { id: 'spacefrog', kind: 'hopper', speed: 2, amplitude: 150 },
      { id: 'ufo', kind: 'flyer', speed: 90, amplitude: 45 },
      { id: 'starmine', kind: 'bomb', speed: 38, amplitude: 56 },
    ],
  },
  {
    id: 'inferno',
    decor: 'rocks',
    nameKey: 'biome.inferno',
    fromM: 500,
    sky: [0x0a0206, 0x2b0708],
    fog: 0xa8442a,
    platformTop: 0x9c6a4a,
    platformSide: 0x33140e,
    accent: 0xff3b30,
    enemyBody: 0x2b0a0e,
    trajectory: 0xffe066,
    fruit: 'firedurian',
    enemies: [
      { id: 'preta', kind: 'walker', speed: 50, amplitude: 0, tall: 2 },
      { id: 'firespirit', kind: 'hopper', speed: 2.2, amplitude: 190, unstompable: true },
      { id: 'krasue', kind: 'flyer', speed: 55, amplitude: 80 },
      { id: 'emberjar', kind: 'bomb', speed: 30, amplitude: 46 },
    ],
  },
];

/** Biome for a given height in metres. Above the last threshold the table loops. */
export function biomeAt(metres: number): Biome {
  let found = BIOMES[0];
  for (const b of BIOMES) if (metres >= b.fromM) found = b;
  return found;
}

/** Index of the biome for a given height, useful for palette cross-fading. */
export function biomeIndexAt(metres: number): number {
  let idx = 0;
  for (let i = 0; i < BIOMES.length; i++) if (metres >= BIOMES[i].fromM) idx = i;
  return idx;
}
