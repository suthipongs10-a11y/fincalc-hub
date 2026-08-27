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

/** Biome table — GDD §6. Ordered by `fromM`, ascending. */
export const BIOMES: Biome[] = [
  {
    id: 'forest',
    decor: 'hills',
    nameKey: 'biome.forest',
    fromM: 0,
    sky: [0x1d3b2a, 0x4a7c59],
    fog: 0x8fd694,
    platformTop: 0x6b8f3f,
    platformSide: 0x3d5423,
    accent: 0xffd166,
    enemyBody: 0x2f2440,
    trajectory: 0xfff3b0,
    fruit: 'banana',
    enemies: [
      { id: 'centipede', kind: 'walker', speed: 40, amplitude: 0 },
      { id: 'frog', kind: 'hopper', speed: 1.5, amplitude: 70 },
      { id: 'bee', kind: 'flyer', speed: 70, amplitude: 60 },
    ],
  },
  {
    id: 'clouds',
    decor: 'clouds',
    nameKey: 'biome.clouds',
    fromM: 150,
    sky: [0x6ec6ff, 0xffd6e8],
    fog: 0xffffff,
    platformTop: 0xb9cdea,
    platformSide: 0x6f8fbe,
    accent: 0xff8fab,
    enemyBody: 0x3b3358,
    trajectory: 0x2a3a5a,
    fruit: 'mango',
    enemies: [
      { id: 'snail', kind: 'walker', speed: 25, amplitude: 0 },
      { id: 'cloudlet', kind: 'hopper', speed: 1.2, amplitude: 110 },
      { id: 'kite', kind: 'flyer', speed: 45, amplitude: 0 },
    ],
  },
  {
    id: 'space',
    decor: 'stars',
    nameKey: 'biome.space',
    fromM: 350,
    sky: [0x0b0b2b, 0x2b1a5e],
    fog: 0x6f5bd6,
    platformTop: 0x8f7fd6,
    platformSide: 0x453a7a,
    accent: 0x7df9ff,
    enemyBody: 0x241a4d,
    trajectory: 0x7df9ff,
    fruit: 'rambutan',
    enemies: [
      { id: 'cometant', kind: 'walker', speed: 80, amplitude: 0 },
      { id: 'spacefrog', kind: 'hopper', speed: 2, amplitude: 150 },
      { id: 'ufo', kind: 'flyer', speed: 90, amplitude: 45 },
    ],
  },
  {
    id: 'inferno',
    decor: 'rocks',
    nameKey: 'biome.inferno',
    fromM: 600,
    sky: [0x1a0505, 0x5c1010],
    fog: 0xff6b35,
    platformTop: 0x6e2b1f,
    platformSide: 0x2e0f0b,
    accent: 0xff3b30,
    enemyBody: 0x3d0f14,
    trajectory: 0xffe066,
    fruit: 'firedurian',
    enemies: [
      { id: 'preta', kind: 'walker', speed: 50, amplitude: 0, tall: 2 },
      { id: 'firespirit', kind: 'hopper', speed: 2.2, amplitude: 190, unstompable: true },
      { id: 'krasue', kind: 'flyer', speed: 55, amplitude: 80 },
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
