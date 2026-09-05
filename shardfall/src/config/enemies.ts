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
 * memorable — so a slag bounder and a flying snakehead share their code and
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
  { key: 'worm', name: 'enemy.worm', role: 'stomp', hp: 1, speed: 0.8, w: 22, h: 16, colour: 0xf7b8cc },
  { key: 'porcupine', name: 'enemy.porcupine', role: 'spike', hp: 2, speed: 0.9, w: 22, h: 20, colour: 0xe3cf9a },
  // Role 3 is "pressure from above" and GDD gives the farmland a grasshopper
  // for it. It does the job by jumping rather than flying, which is what the
  // `hops` flag means for this role — see `updateEnemy`.
  { key: 'grasshopper', name: 'enemy.grasshopper', role: 'flier', hp: 1, speed: 0.8, w: 18, h: 18, colour: 0x9ccc65, hops: true },
  { key: 'centipede', name: 'enemy.centipede', role: 'wall', hp: 1, speed: 0.9, w: 14, h: 24, colour: 0xf5b45c },
  { key: 'fieldcrab', name: 'enemy.fieldcrab', role: 'tank', hp: 3, speed: 0.6, w: 28, h: 22, colour: 0xffb08c },

  // --- 2. limestone ---
  { key: 'cavemoth', name: 'enemy.cavemoth', role: 'stomp', hp: 1, speed: 0.9, w: 20, h: 18, colour: 0xf0e2c0 },
  { key: 'spinebat', name: 'enemy.spinebat', role: 'spike', hp: 2, speed: 1.1, w: 20, h: 16, colour: 0xd4b8ff },
  { key: 'batswarm', name: 'enemy.batswarm', role: 'flier', hp: 1, speed: 1.2, w: 20, h: 14, colour: 0xbccdf5 },
  { key: 'gecko', name: 'enemy.gecko', role: 'wall', hp: 2, speed: 1.1, w: 16, h: 26, colour: 0x7ee08a },
  { key: 'dripsnail', name: 'enemy.dripsnail', role: 'tank', hp: 3, speed: 0.5, w: 26, h: 24, colour: 0xf0c894, ambush: true },

  // --- 3. abandoned mine ---
  { key: 'minerat', name: 'enemy.minerat', role: 'stomp', hp: 1, speed: 1.2, w: 20, h: 16, colour: 0xc9c9c9 },
  { key: 'spiketrap', name: 'enemy.spiketrap', role: 'spike', hp: 99, speed: 0, w: 24, h: 14, colour: 0xffae7a, stationary: true },
  { key: 'lanternghost', name: 'enemy.lanternghost', role: 'flier', hp: 1, speed: 0.9, w: 20, h: 20, colour: 0xffe082, ghost: true },
  { key: 'ghostminer', name: 'enemy.ghostminer', role: 'wall', hp: 2, speed: 1, w: 18, h: 26, colour: 0xb8cbd6, ghost: true },
  { key: 'ghostcart', name: 'enemy.ghostcart', role: 'tank', hp: 3, speed: 2.2, w: 30, h: 20, colour: 0xe0ac7a },

  // --- 4. ice ---
  { key: 'penguin', name: 'enemy.penguin', role: 'stomp', hp: 1, speed: 1.3, w: 20, h: 22, colour: 0xeceff1 },
  { key: 'icescorpion', name: 'enemy.icescorpion', role: 'spike', hp: 2, speed: 1.1, w: 24, h: 16, colour: 0x9fe8c8 },
  { key: 'snowowl', name: 'enemy.snowowl', role: 'flier', hp: 2, speed: 1, w: 22, h: 20, colour: 0xf5f5f5, enrage: true },
  { key: 'polarbear', name: 'enemy.polarbear', role: 'wall', hp: 3, speed: 0.8, w: 20, h: 28, colour: 0xffffff },
  { key: 'icegiant', name: 'enemy.icegiant', role: 'tank', hp: 4, speed: 0.6, w: 32, h: 30, colour: 0xbfe9ff, splits: 2 },

  // --- 5. underwater ---
  { key: 'flyingfish', name: 'enemy.flyingfish', role: 'stomp', hp: 1, speed: 1.1, w: 22, h: 16, colour: 0x6fe3f0, hops: true },
  { key: 'seaurchin', name: 'enemy.seaurchin', role: 'spike', hp: 99, speed: 0, w: 22, h: 22, colour: 0xc7a6ff, stationary: true },
  { key: 'piranha', name: 'enemy.piranha', role: 'flier', hp: 1, speed: 1.5, w: 20, h: 14, colour: 0xffa06b, chases: true },
  { key: 'wallsquid', name: 'enemy.wallsquid', role: 'wall', hp: 2, speed: 1.2, w: 18, h: 24, colour: 0xefb0f5 },
  { key: 'giantturtle', name: 'enemy.giantturtle', role: 'tank', hp: 99, speed: 0.5, w: 32, h: 24, colour: 0x7fd07f, armored: true },

  // --- 6. lava ---
  { key: 'slagbound', name: 'enemy.slagbound', role: 'stomp', hp: 1, speed: 1.1, w: 22, h: 20, colour: 0xff8a65, hops: true },
  { key: 'hotrock', name: 'enemy.hotrock', role: 'spike', hp: 3, speed: 0.8, w: 24, h: 22, colour: 0xffa76e },
  { key: 'firespirit', name: 'enemy.firespirit', role: 'flier', hp: 1, speed: 1.3, w: 20, h: 22, colour: 0xffca28, ghost: true, chases: true },
  { key: 'firesnake', name: 'enemy.firesnake', role: 'wall', hp: 2, speed: 1.4, w: 14, h: 30, colour: 0xffe2c0 },
  { key: 'stonegolem', name: 'enemy.stonegolem', role: 'tank', hp: 5, speed: 0.5, w: 34, h: 32, colour: 0xd8b48c, crumbles: true, bounty: 4 },

  /*
   * --- the crystal depths, biomes 7 to 12 ---
   *
   * Six more worlds, asked for by colour: "ทำด่านเพิ่ม เป็นพวกคริสตัลสีเขียว
   * ชมพู ม่วง ส้ม ทอง ฟ้า ให้ยาวมากขึ้น". Same five roles as every biome above,
   * because the roles are the game's vocabulary and a seventh would be a new
   * thing to learn 700 m down rather than a new place; what changes is who
   * fills them, what the floor is made of, and the one rule of the depth.
   *
   * They are tougher than the first six across the board, which is the point of
   * being below them — but tougher by hit points and speed, never by a new
   * trick the player has no answer to.
   */

  // --- 7. sporebloom: green crystal, and the soil closes behind you ---
  { key: 'sporehop', name: 'enemy.sporehop', role: 'stomp', hp: 2, speed: 1.1, w: 20, h: 18, colour: 0x8ce68c, hops: true },
  { key: 'thornpod', name: 'enemy.thornpod', role: 'spike', hp: 3, speed: 1.0, w: 22, h: 20, colour: 0x6fd47a },
  { key: 'sporemoth', name: 'enemy.sporemoth', role: 'flier', hp: 2, speed: 1.3, w: 20, h: 16, colour: 0xb9f5a8 },
  { key: 'vinecrawler', name: 'enemy.vinecrawler', role: 'wall', hp: 3, speed: 1.2, w: 16, h: 26, colour: 0x7fe0a0 },
  { key: 'mossgolem', name: 'enemy.mossgolem', role: 'tank', hp: 5, speed: 0.6, w: 28, h: 24, colour: 0x9ad8a0, crumbles: true },

  // --- 8. rose crystal: shots ring off the walls here ---
  { key: 'rosebeetle', name: 'enemy.rosebeetle', role: 'stomp', hp: 2, speed: 1.2, w: 22, h: 18, colour: 0xffa8c8 },
  { key: 'shardquill', name: 'enemy.shardquill', role: 'spike', hp: 3, speed: 1.1, w: 22, h: 20, colour: 0xff8fb8 },
  { key: 'prismbat', name: 'enemy.prismbat', role: 'flier', hp: 2, speed: 1.5, w: 20, h: 14, colour: 0xffc4dc },
  { key: 'rosecrawler', name: 'enemy.rosecrawler', role: 'wall', hp: 3, speed: 1.3, w: 16, h: 26, colour: 0xff9fd0 },
  { key: 'geodeshell', name: 'enemy.geodeshell', role: 'tank', hp: 6, speed: 0.5, w: 28, h: 24, colour: 0xffb0c0, armored: true },

  // --- 9. amethyst void: almost no gravity ---
  { key: 'driftjelly', name: 'enemy.driftjelly', role: 'stomp', hp: 2, speed: 0.9, w: 20, h: 20, colour: 0xc9a8ff },
  { key: 'voidurchin', name: 'enemy.voidurchin', role: 'spike', hp: 3, speed: 1.0, w: 22, h: 22, colour: 0xb48cff },
  { key: 'nullmoth', name: 'enemy.nullmoth', role: 'flier', hp: 2, speed: 1.4, w: 20, h: 16, colour: 0xdcc4ff },
  { key: 'gravcrawler', name: 'enemy.gravcrawler', role: 'wall', hp: 3, speed: 1.2, w: 16, h: 26, colour: 0xc4aeff },
  { key: 'amethystbrute', name: 'enemy.amethystbrute', role: 'tank', hp: 6, speed: 0.6, w: 28, h: 26, colour: 0xbfa0ff, enrage: true },

  // --- 10. amber vents: the whole shaft breathes upward ---
  { key: 'emberhop', name: 'enemy.emberhop', role: 'stomp', hp: 2, speed: 1.2, w: 20, h: 18, colour: 0xffb347, hops: true },
  { key: 'cinderquill', name: 'enemy.cinderquill', role: 'spike', hp: 3, speed: 1.1, w: 22, h: 20, colour: 0xffb060 },
  { key: 'ashkite', name: 'enemy.ashkite', role: 'flier', hp: 2, speed: 1.6, w: 22, h: 14, colour: 0xffd9a0 },
  { key: 'ventcrawler', name: 'enemy.ventcrawler', role: 'wall', hp: 3, speed: 1.3, w: 16, h: 26, colour: 0xffb877 },
  { key: 'amberhusk', name: 'enemy.amberhusk', role: 'tank', hp: 6, speed: 0.5, w: 28, h: 24, colour: 0xffc880, splits: 2 },

  // --- 11. gold seam: every block pays, and every block is harder ---
  { key: 'gildedmite', name: 'enemy.gildedmite', role: 'stomp', hp: 3, speed: 1.2, w: 20, h: 18, colour: 0xffd76a, bounty: 3 },
  { key: 'goldspine', name: 'enemy.goldspine', role: 'spike', hp: 4, speed: 1.1, w: 22, h: 20, colour: 0xffc94a, bounty: 3 },
  { key: 'coinmoth', name: 'enemy.coinmoth', role: 'flier', hp: 2, speed: 1.5, w: 20, h: 16, colour: 0xffe9a0, bounty: 3 },
  { key: 'bullioncrawler', name: 'enemy.bullioncrawler', role: 'wall', hp: 4, speed: 1.2, w: 16, h: 26, colour: 0xffd98c },
  { key: 'goldenidol', name: 'enemy.goldenidol', role: 'tank', hp: 7, speed: 0.4, w: 28, h: 26, colour: 0xffdf94, bounty: 8 },

  // --- 12. clear crystal: some of the floor is not there until you touch it ---
  { key: 'glasshop', name: 'enemy.glasshop', role: 'stomp', hp: 3, speed: 1.3, w: 20, h: 18, colour: 0xa8e8ff, hops: true },
  { key: 'prismquill', name: 'enemy.prismquill', role: 'spike', hp: 4, speed: 1.2, w: 22, h: 20, colour: 0x8cd8ff },
  { key: 'glasswing', name: 'enemy.glasswing', role: 'flier', hp: 2, speed: 1.7, w: 22, h: 14, colour: 0xc8f0ff },
  { key: 'clearcrawler', name: 'enemy.clearcrawler', role: 'wall', hp: 4, speed: 1.4, w: 16, h: 26, colour: 0x9ce0ff, ghost: true },
  { key: 'crystalward', name: 'enemy.crystalward', role: 'tank', hp: 7, speed: 0.5, w: 28, h: 26, colour: 0xb0ecff, armored: true },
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
/**
 * The one word in front of a deep creature's name.
 *
 * Each affix reuses a rule the game already has rather than adding one:
 * `plated` is the armour mount's bounce-without-a-kill applied to the first
 * hit of any kind; `ember` is the lava chimney's hot floor left under the
 * corpse; `swarm` is the ice giant's split-on-death given to something that
 * did not have it. Which roles can carry which is decided here so a spiked
 * back is never "plated" (it cannot be stomped anyway) and a clinger never
 * splits into two things stuck to a wall.
 */
export type Affix = 'plated' | 'ember' | 'swarm';

export interface AffixDef {
  id: Affix;
  /** i18n key. */
  name: string;
  /** Can this creature carry it? */
  fits: (def: EnemyDef) => boolean;
}

export const AFFIXES: AffixDef[] = [
  { id: 'plated', name: 'affix.plated', fits: (d) => d.role !== 'spike' && !d.stationary },
  { id: 'ember', name: 'affix.ember', fits: (d) => GROUND_ROLES.includes(d.role) },
  { id: 'swarm', name: 'affix.swarm', fits: (d) => d.splits === undefined && !d.stationary && d.role !== 'wall' },
];

export const ROLE_SPEED: Record<Role, number> = {
  stomp: 70,
  spike: 60,
  flier: 110,
  wall: 55,
  tank: 45,
};

/** Which roles stand on the ground, which fly, which hold a wall. */
export const GROUND_ROLES: Role[] = ['stomp', 'spike', 'tank'];
