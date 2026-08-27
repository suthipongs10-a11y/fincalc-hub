/**
 * Simulation types. This module — and everything else in `src/sim` — must stay
 * free of Phaser, DOM and browser globals so that:
 *   - vitest can run the real game logic headlessly,
 *   - scripts/bot-play.ts can simulate thousands of runs,
 *   - the renderer is swappable (2D -> 2.5D -> 3D) without touching gameplay.
 */

export type EnemyKind = 'walker' | 'hopper' | 'flyer' | 'bomb';
export type ItemKind =
  | 'mushroom'
  | 'chili'
  | 'feather'
  | 'orb'
  | 'heart'
  | 'fruit'
  | 'magnet'
  | 'aura'
  | 'scope'
  | 'slow'
  | 'rocket'
  | 'wings'
  | 'balloon';
export type PlayerPower = 'none' | 'chili' | 'feather';
export type GameMode = 'infinity' | 'stage' | 'daily';

/** Everything the renderer needs to draw one frame. Read-only from outside. */
export interface Platform {
  id: number;
  x: number;
  /** Position at the previous simulation tick, for render interpolation. */
  px: number;
  y: number;
  w: number;
  /** Horizontal speed in px/s; 0 for a static platform. */
  vx: number;
  /** Spawn centre. A mover oscillates around this point, never past `range`. */
  homeX: number;
  /** Half-width of the patrol range in px; 0 for a static platform. */
  range: number;
  hasSpring: boolean;
  /**
   * Seconds this platform survives once stood on, or -1 for a solid one.
   * Counts down only while the player is on it, then the platform is removed.
   */
  crumble: number;
  /** True once the countdown has started, so the renderer can shake it. */
  crumbling: boolean;
  /** True while the platform has fallen away and cannot be landed on. */
  gone: boolean;
  /** Seconds until a fallen platform reforms. */
  respawn: number;
  /** Index into the biome table, so the renderer can colour it correctly. */
  biome: number;
}

export interface Enemy {
  id: number;
  defId: string;
  kind: EnemyKind;
  x: number;
  y: number;
  /** Position at the previous simulation tick, for render interpolation. */
  px: number;
  py: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  alive: boolean;
  unstompable: boolean;
  /** Platform the enemy patrols; -1 for flyers. */
  platformId: number;
  /** Spawn anchor, used by flyers and hoppers to oscillate around a point. */
  homeX: number;
  homeY: number;
  /** Seconds until the next hop, or phase accumulator for flyers. */
  timer: number;
  /** Seconds of telegraph left before an unstompable enemy strikes. */
  telegraph: number;
  /** Seconds left on a lit bomb fuse, or -1 when unlit. */
  fuse: number;
}

export interface Pickup {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  taken: boolean;
  /** Bob animation phase; renderer-only, but kept deterministic in the sim. */
  phase: number;
}

export interface QBox {
  id: number;
  x: number;
  y: number;
  used: boolean;
}

export interface Fireball {
  id: number;
  x: number;
  y: number;
  /** Position at the previous simulation tick, for render interpolation. */
  px: number;
  py: number;
  vx: number;
  vy: number;
  bounces: number;
  alive: boolean;
}

export interface Player {
  x: number;
  y: number;
  /** Position at the previous simulation tick, for render interpolation. */
  px: number;
  py: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  onGround: boolean;
  /** Platform currently stood on, or -1. */
  standingOn: number;
  facing: 1 | -1;
  /** 0..1 charge level; -1 when not charging. */
  charge: number;
  /** +1 while the meter is filling, -1 while it is running back down. */
  chargeDir: 1 | -1;
  charging: boolean;
  /**
   * Growth level, 1..GROWTH.levels. A hit costs one level; only a hit taken at
   * level 1 costs a heart.
   */
  level: number;
  power: PlayerPower;
  hearts: number;
  /** Seconds of post-hit invincibility left. */
  invuln: number;
  /** Seconds of orb (star) invincibility left. */
  orb: number;
  /** Seconds until the next automatic fireball. */
  fireCooldown: number;
  /** True while the player holds the screen mid-air with the feather. */
  gliding: boolean;
  /** Seconds of coin-magnet left. */
  magnet: number;
  /** Aura charges. Each one absorbs a hit that would otherwise cost a level. */
  aura: number;
  /** Seconds of aim assist left. */
  scope: number;
  /** Seconds of time-slow left. */
  slow: number;
  /** Seconds of wings left. Flap to climb; falls are capped while equipped. */
  wings: number;
  /** Seconds of cooldown before the next flap is allowed. */
  flapCooldown: number;
  /** Seconds of balloon left. Rises on its own; pops on the first hit. */
  balloon: number;
}

export interface RunStats {
  metres: number;
  bestMetres: number;
  coins: number;
  stomps: number;
  maxCombo: number;
  seconds: number;
}

export type DeathCause = 'lava' | 'enemy' | null;

export interface Input {
  /** -1 left, 1 right, 0 untouched. */
  dir: -1 | 0 | 1;
  /** True while the finger (or Space) is held down. */
  held: boolean;
}

export interface RunConfig {
  mode: GameMode;
  seed: number;
  /** Stage goal in metres; Infinity mode leaves this undefined. */
  goalM?: number;
  hearts: number;
  diffOffsetM: number;
  lavaMult: number;
}

/** Discrete events the sim emits each step for audio/VFX/UI to react to. */
export type SimEvent =
  | { t: 'jump'; power: number }
  | { t: 'land'; impact: number }
  | { t: 'flap' }
  | { t: 'balloonPop' }
  | { t: 'explode'; x: number; y: number }
  | { t: 'wall' }
  | { t: 'stomp'; combo: number }
  | { t: 'perfect'; streak: number }
  | { t: 'crumble' }
  | { t: 'spring' }
  | { t: 'hurt' }
  | { t: 'heartLost' }
  | { t: 'coin'; amount: number }
  | { t: 'item'; kind: ItemKind }
  | { t: 'box' }
  | { t: 'powerUp' }
  | { t: 'grow'; level: number }
  | { t: 'shrink'; level: number }
  | { t: 'auraBreak' }
  | { t: 'rocket' }
  | { t: 'newBest' }
  | { t: 'biome'; index: number }
  | { t: 'goal' }
  | { t: 'gameover'; cause: DeathCause };
