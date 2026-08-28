/**
 * Thirty enemies, built from five jobs.
 *
 * GDD section 5 sets the structure and it is the useful part: every biome
 * carries the same five roles, because each role teaches the player something
 * different and a biome missing one has a hole in it.
 *
 *   stomp  — slow and stompable. The only way to practise a combo.
 *   spike  — looks stompable and is not. The reason the gun exists.
 *   flier  — occupies the air you fall through. Falling is not free.
 *   wall   — clings to the sides. Punishes hugging an edge to skip the middle.
 *   tank   — soaks bullets. Makes a magazine a resource worth spending well.
 *
 * Thirty bespoke update functions would be thirty places for a bug. Instead
 * the role decides how a thing moves and the flags below decide what makes it
 * memorable — so a lava frog and a flying snakehead share their code and
 * nothing else.
 */

export type Role = 'stomp' | 'spike' | 'flier' | 'wall' | 'tank';

export interface EnemyDef {
  key: string;
  /** i18n key for the codex. */
  name: string;
  role: Role;
  hp: number;
  /** Multiplier on the role's base speed. */
  speed: number;
  w: number;
  h: number;
  colour: number;

  // --- the flags GDD section 5 asks for by name ---
  /** Jumps as it walks. */
  hops?: boolean;
  /** Homes on the player instead of patrolling. */
  chases?: boolean;
  /** Does not move at all. A hazard, not a creature. */
  stationary?: boolean;
  /** Passes through blocks: "dirt is not always a wall". */
  ghost?: boolean;
  /** Bullets do nothing. It has to be stomped. */
  armored?: boolean;
  /** Dies into this many smaller copies of itself. */
  splits?: number;
  /** Survives a shot angry: becomes unstompable and comes after you. */
  enrage?: boolean;
  /** Hangs from the ceiling and drops once the player is beneath it. */
  ambush?: boolean;
  /** Breaks into falling rock when killed. */
  crumbles?: boolean;
  /** Extra crystals on death, beyond the usual. */
  bounty?: number;
}

const list: EnemyDef[] = [
  // --- 1. farmland: the tutorial. Nothing here has a trick. ---
  { key: 'worm', name: 'enemy.worm', role: 'stomp', hp: 1, speed: 0.8, w: 22, h: 16, colour: 0xe08fa8 },
  { key: 'porcupine', name: 'enemy.porcupine', role: 'spike', hp: 2, speed: 0.9, w: 22, h: 20, colour: 0x8d6e63 },
  // Role 3 is "pressure from above" and GDD gives the farmland a grasshopper
  // for it. It does the job by jumping rather than flying, which is what the
  // `hops` flag means for this role — see `updateEnemy`.
  { key: 'grasshopper', name: 'enemy.grasshopper', role: 'flier', hp: 1, speed: 0.8, w: 18, h: 18, colour: 0x9ccc65, hops: true },
  { key: 'centipede', name: 'enemy.centipede', role: 'wall', hp: 1, speed: 0.9, w: 14, h: 24, colour: 0xd4913c },
  { key: 'fieldcrab', name: 'enemy.fieldcrab', role: 'tank', hp: 3, speed: 0.6, w: 28, h: 22, colour: 0xef6c4d },

  // --- 2. limestone ---
  { key: 'cavemoth', name: 'enemy.cavemoth', role: 'stomp', hp: 1, speed: 0.9, w: 20, h: 18, colour: 0xc9b6e4 },
  { key: 'spinebat', name: 'enemy.spinebat', role: 'spike', hp: 2, speed: 1.1, w: 20, h: 16, colour: 0x7e57c2 },
  { key: 'batswarm', name: 'enemy.batswarm', role: 'flier', hp: 1, speed: 1.2, w: 20, h: 14, colour: 0x6d4c9c },
  { key: 'gecko', name: 'enemy.gecko', role: 'wall', hp: 2, speed: 1.1, w: 16, h: 26, colour: 0x66bb6a },
  { key: 'dripsnail', name: 'enemy.dripsnail', role: 'tank', hp: 3, speed: 0.5, w: 26, h: 24, colour: 0xa1887f, ambush: true },

  // --- 3. abandoned mine ---
  { key: 'minerat', name: 'enemy.minerat', role: 'stomp', hp: 1, speed: 1.2, w: 20, h: 16, colour: 0x8d8d8d },
  { key: 'spiketrap', name: 'enemy.spiketrap', role: 'spike', hp: 99, speed: 0, w: 24, h: 14, colour: 0xb0402f, stationary: true },
  { key: 'lanternghost', name: 'enemy.lanternghost', role: 'flier', hp: 1, speed: 0.9, w: 20, h: 20, colour: 0xffe082, ghost: true },
  { key: 'ghostminer', name: 'enemy.ghostminer', role: 'wall', hp: 2, speed: 1, w: 18, h: 26, colour: 0x90a4ae, ghost: true },
  { key: 'ghostcart', name: 'enemy.ghostcart', role: 'tank', hp: 3, speed: 2.2, w: 30, h: 20, colour: 0x795548 },

  // --- 4. ice ---
  { key: 'penguin', name: 'enemy.penguin', role: 'stomp', hp: 1, speed: 1.3, w: 20, h: 22, colour: 0xeceff1 },
  { key: 'icescorpion', name: 'enemy.icescorpion', role: 'spike', hp: 2, speed: 1.1, w: 24, h: 16, colour: 0x4fc3f7 },
  { key: 'snowowl', name: 'enemy.snowowl', role: 'flier', hp: 2, speed: 1, w: 22, h: 20, colour: 0xf5f5f5, enrage: true },
  { key: 'polarbear', name: 'enemy.polarbear', role: 'wall', hp: 3, speed: 0.8, w: 20, h: 28, colour: 0xffffff },
  { key: 'icegiant', name: 'enemy.icegiant', role: 'tank', hp: 4, speed: 0.6, w: 32, h: 30, colour: 0x81d4fa, splits: 2 },

  // --- 5. underwater ---
  { key: 'flyingfish', name: 'enemy.flyingfish', role: 'stomp', hp: 1, speed: 1.1, w: 22, h: 16, colour: 0x4dd0e1, hops: true },
  { key: 'seaurchin', name: 'enemy.seaurchin', role: 'spike', hp: 99, speed: 0, w: 22, h: 22, colour: 0x512da8, stationary: true },
  { key: 'piranha', name: 'enemy.piranha', role: 'flier', hp: 1, speed: 1.5, w: 20, h: 14, colour: 0xff7043, chases: true },
  { key: 'wallsquid', name: 'enemy.wallsquid', role: 'wall', hp: 2, speed: 1.2, w: 18, h: 24, colour: 0xba68c8 },
  { key: 'giantturtle', name: 'enemy.giantturtle', role: 'tank', hp: 99, speed: 0.5, w: 32, h: 24, colour: 0x66bb6a, armored: true },

  // --- 6. lava ---
  { key: 'lavafrog', name: 'enemy.lavafrog', role: 'stomp', hp: 1, speed: 1.1, w: 22, h: 20, colour: 0xff8a65, hops: true },
  { key: 'hotrock', name: 'enemy.hotrock', role: 'spike', hp: 3, speed: 0.8, w: 24, h: 22, colour: 0xd84315 },
  { key: 'firespirit', name: 'enemy.firespirit', role: 'flier', hp: 1, speed: 1.3, w: 20, h: 22, colour: 0xffca28, ghost: true, chases: true },
  { key: 'firesnake', name: 'enemy.firesnake', role: 'wall', hp: 2, speed: 1.4, w: 14, h: 30, colour: 0xff5722 },
  { key: 'stonegolem', name: 'enemy.stonegolem', role: 'tank', hp: 5, speed: 0.5, w: 34, h: 32, colour: 0x6d4c41, crumbles: true, bounty: 4 },
];

export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(
  list.map((e) => [e.key, e])
);

export const ENEMY_KEYS = list.map((e) => e.key);

export function enemyDef(key: string): EnemyDef {
  const d = ENEMIES[key];
  if (!d) throw new Error(`unknown enemy: ${key}`);
  return d;
}

/** Base speeds per role, in px/s. A def's `speed` multiplies these. */
export const ROLE_SPEED: Record<Role, number> = {
  stomp: 70,
  spike: 60,
  flier: 110,
  wall: 55,
  tank: 45,
};

/** Which roles stand on the ground, which fly, which hold a wall. */
export const GROUND_ROLES: Role[] = ['stomp', 'spike', 'tank'];
