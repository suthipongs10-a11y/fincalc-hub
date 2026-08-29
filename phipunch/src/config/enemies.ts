/**
 * The 24 ghosts.
 *
 * GDD §4 sets the rule they all have to obey: a ghost must announce how to deal
 * with it — by shape, by colour, by its entry sound — inside half a second of
 * appearing. So `role` is the contract (what the player must DO), and the
 * silhouette fields exist to make two ghosts of the same role still look like
 * different creatures.
 *
 * Nothing here imports anything. `src/core/` is allowed to read it, and so is
 * the renderer; that shared table is what keeps a ghost's shape and its colour
 * from drifting apart.
 */

/** What the player has to do about it. The whole roster reduces to these. */
export type Role =
  | 'normal' // walk in, one hit
  | 'tough' // several hits, recoils between them
  | 'fast' // same as normal, much quicker
  | 'jumper' // hit it once and it leaps to the other lane
  | 'feint' // enters one lane, switches before it is in range
  | 'thrower' // throws something you must strike back
  | 'shield' // cannot be hit from the front
  | 'armed' // drops a weapon when it falls
  | 'healer' // hitting it gives a heart back
  | 'friendly' // must NOT be hit
  | 'duel'; // stops in front of you and demands a sequence

/** The silhouette families, so same-role ghosts still read apart at a glance. */
export type Shape =
  | 'sheet' // classic draped ghost
  | 'tall' // stretched, thin — reads as "several hits"
  | 'skull' // floating head
  | 'bones' // skeletal
  | 'round' // squat and wide
  | 'child' // small
  | 'beast' // four-legged
  | 'armour' // bulky, plated
  | 'person'; // an ordinary human silhouette

export interface EnemyKind {
  key: string;
  role: Role;
  shape: Shape;
  /** Hits to take it down. */
  hp: number;
  /** Speed as a multiple of the wave's base speed. */
  spd: number;
  /** Logical size, used for both collision feel and how big it is drawn. */
  w: number;
  h: number;
  /** Body colour. Chosen against the stage backgrounds, not in isolation. */
  col: number;
  /** A second colour for the detail that carries the role (sash, plate, glow). */
  accent: number;
  score: number;
  /** Floats instead of walking. */
  fly?: boolean;
  /** Which scene this ghost heads up. Ghosts also leak into later scenes. */
  scene: number;
}

/**
 * Read this as six groups of four: each scene introduces two new ghosts and
 * re-uses two, which is how a 30-stage campaign stays legible instead of
 * turning into a wall of 24 strangers.
 */
export const ENEMIES: readonly EnemyKind[] = [
  // --- scene 1: the temple fair. The alphabet: hit, don't hit, hit twice, hurry.
  { key: 'sheet', role: 'normal', shape: 'sheet', hp: 1, spd: 1, w: 26, h: 40, col: 0xf2f0ea, accent: 0x8e8ba8, score: 10, scene: 1 },
  { key: 'villager', role: 'friendly', shape: 'person', hp: 1, spd: 1.1, w: 24, h: 40, col: 0x7cc45a, accent: 0xffd9a8, score: 0, scene: 1 },
  { key: 'preta', role: 'tough', shape: 'tall', hp: 3, spd: 0.75, w: 22, h: 66, col: 0xb9c6cf, accent: 0xffd23f, score: 30, scene: 1 },
  { key: 'krasue', role: 'fast', shape: 'skull', hp: 1, spd: 1.9, w: 24, h: 24, col: 0xff8a80, accent: 0xff3d3d, score: 25, fly: true, scene: 1 },

  // --- scene 2: the graveyard. Things that do not stay where you hit them.
  { key: 'bones', role: 'tough', shape: 'bones', hp: 2, spd: 0.9, w: 24, h: 46, col: 0xe8e4d8, accent: 0x6b6455, score: 25, scene: 2 },
  { key: 'hopper', role: 'jumper', shape: 'round', hp: 2, spd: 1.0, w: 28, h: 34, col: 0xa78bfa, accent: 0xfef08a, score: 35, scene: 2 },
  { key: 'jarghost', role: 'armed', shape: 'round', hp: 2, spd: 0.9, w: 30, h: 44, col: 0xffb066, accent: 0x8d5524, score: 30, scene: 2 },
  { key: 'nurse', role: 'healer', shape: 'person', hp: 1, spd: 0.7, w: 24, h: 42, col: 0xfdfdfd, accent: 0xff4d6d, score: 15, scene: 2 },

  // --- scene 3: the night market. Crowds, thrown food, and people in the way.
  { key: 'skewer', role: 'armed', shape: 'person', hp: 2, spd: 1.0, w: 26, h: 44, col: 0xd9a441, accent: 0x7a3b12, score: 30, scene: 3 },
  { key: 'potthrower', role: 'thrower', shape: 'round', hp: 2, spd: 0.62, w: 30, h: 42, col: 0xf0a868, accent: 0x5d3a1a, score: 40, scene: 3 },
  { key: 'child', role: 'friendly', shape: 'child', hp: 1, spd: 1.3, w: 18, h: 28, col: 0x9be15d, accent: 0xffd9a8, score: 0, scene: 3 },
  { key: 'stray', role: 'friendly', shape: 'beast', hp: 1, spd: 1.5, w: 30, h: 22, col: 0xc9a227, accent: 0x6b4d10, score: 0, scene: 3 },

  // --- scene 4: the haunted house. It starts lying to you.
  { key: 'trickster', role: 'feint', shape: 'sheet', hp: 1, spd: 1.15, w: 26, h: 40, col: 0x7dd3fc, accent: 0x0369a1, score: 40, scene: 4 },
  { key: 'shieldghost', role: 'shield', shape: 'armour', hp: 1, spd: 0.72, w: 34, h: 46, col: 0x94a3b8, accent: 0xfbbf24, score: 45, scene: 4 },
  { key: 'boxer', role: 'duel', shape: 'person', hp: 5, spd: 1.05, w: 28, h: 48, col: 0xef4444, accent: 0xfde68a, score: 80, scene: 4 },
  { key: 'lady', role: 'fast', shape: 'tall', hp: 1, spd: 1.75, w: 22, h: 52, col: 0xe9d5ff, accent: 0x7c3aed, score: 30, scene: 4 },

  /*
   * Scene 5: the riverbank. Things arrive on the water, and from the air.
   *
   * It kept measuring as the hardest scene in the game — harder than hell,
   * which comes after it — because of what is in it rather than how fast it
   * runs: two fliers, a thrower and a bystander all at once. The fastest ghost
   * in the game also lived here and also flew. Both of those are pulled back so
   * the scene is demanding rather than the campaign's ceiling.
   */
  { key: 'naga', role: 'tough', shape: 'beast', hp: 2, spd: 0.95, w: 44, h: 34, col: 0x34d399, accent: 0xfbbf24, score: 50, scene: 5 },
  { key: 'floater', role: 'thrower', shape: 'round', hp: 1, spd: 0.55, w: 26, h: 26, col: 0x67e8f9, accent: 0x0e7490, score: 45, fly: true, scene: 5 },
  { key: 'monk', role: 'friendly', shape: 'person', hp: 1, spd: 0.85, w: 24, h: 44, col: 0xfb923c, accent: 0xfef3c7, score: 0, scene: 5 },
  { key: 'lantern', role: 'fast', shape: 'skull', hp: 1, spd: 1.65, w: 22, h: 22, col: 0xfde047, accent: 0xf59e0b, score: 35, fly: true, scene: 5 },

  /*
   * Scene 6: hell. Everything at once, plus the two that punish greed.
   *
   * Its ghosts are individually the slowest in the game, which sounds right for
   * heavy infernal things and measured wrong: it cancelled the stage ramp so
   * completely that hell cleared at 100% while the river before it sat at 58.
   * The last scene cannot be the easy one. Speeds nudged up so the ramp shows.
   */
  { key: 'ogre', role: 'tough', shape: 'armour', hp: 4, spd: 0.72, w: 40, h: 62, col: 0x8b5cf6, accent: 0xfbbf24, score: 70, scene: 6 },
  { key: 'gunner', role: 'armed', shape: 'person', hp: 2, spd: 0.98, w: 26, h: 46, col: 0x64748b, accent: 0xf87171, score: 45, scene: 6 },
  { key: 'twinface', role: 'jumper', shape: 'sheet', hp: 3, spd: 1.35, w: 28, h: 44, col: 0xf472b6, accent: 0x1e1b4b, score: 55, scene: 6 },
  { key: 'nemesis', role: 'duel', shape: 'armour', hp: 8, spd: 1.15, w: 32, h: 54, col: 0x111827, accent: 0xef4444, score: 150, scene: 6 },
];

const BY_KEY = new Map(ENEMIES.map((e) => [e.key, e]));

export function enemyKind(key: string): EnemyKind {
  const k = BY_KEY.get(key);
  if (!k) throw new Error(`no enemy kind: ${key}`);
  return k;
}

/** Every ghost introduced up to and including this scene — the spawn pool. */
export function poolForScene(scene: number): readonly EnemyKind[] {
  return ENEMIES.filter((e) => e.scene <= scene);
}
