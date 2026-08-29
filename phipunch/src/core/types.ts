import type { EnemyKind } from '@/config/enemies';
import type { ObstacleKind } from '@/config/obstacles';

/** Which half of the screen. -1 is left, +1 is right. Never 0. */
export type Side = -1 | 1;

/**
 * Everything in the world lives on a lane at a distance from the player.
 *
 * `x` is that distance, always positive, always shrinking. The renderer turns
 * (side, x) into a position; the simulation never knows where anything is
 * drawn. That is the whole of the 1D/3D split in CLAUDE.md §1: the game is one
 * dimensional and the picture is not.
 */
export interface Actor {
  side: Side;
  x: number;
}

export interface Enemy extends Actor {
  kind: EnemyKind;
  hp: number;
  /** Speed in logical px per second, already scaled by wave and governor. */
  spd: number;
  dead: boolean;
  /** Seconds since it died, for the ragdoll the renderer draws. */
  deadT: number;
  /** Death velocity, so the renderer does not have to invent one. */
  vx: number;
  vy: number;
  rot: number;
  /** Counts down after a non-fatal hit; drives the white flash. */
  hurt: number;
  /** Bob phase, so a row of identical ghosts is not in lockstep. */
  ph: number;
  /** Blocked by an obstacle: seconds spent climbing it. */
  climb: number;
  /** Hidden behind a veil obstacle — drawn faintly, and not a legal target. */
  hidden: boolean;
  /** Thrower: seconds until it throws again. */
  throwT: number;
  /** Feint: has it switched lanes yet. */
  feinted: boolean;
  /** Marks the ghost as an illusion — striking it is a whiff. */
  illusion: boolean;
  /** Shield plates left. A shielded ghost is only a puzzle while it has one. */
  shield: number;
}

export interface Obstacle extends Actor {
  kind: ObstacleKind;
  hp: number;
  /** Seconds alive. */
  t: number;
  /** Hazards pulse; this is the current state. */
  on: boolean;
  /** Falling obstacles: 0 at the top, 1 when it lands. */
  fall: number;
  /** Seconds until this obstacle will respond to a strike again. */
  cool: number;
  dead: boolean;
  deadT: number;
}

/** Something in the air between a thrower and the player. */
export interface Projectile extends Actor {
  spd: number;
  /** Set when the player has parried it: it now flies outward. */
  returned: boolean;
  dead: boolean;
  /** Colour is carried so the renderer does not need the thrower any more. */
  col: number;
}

/** The weapon picked up from an `armed` ghost. */
export interface Weapon {
  kind: 'blade' | 'gun' | 'skewer';
  uses: number;
}

/** A duel: the ghost stops and demands a sequence of sides. */
export interface Duel {
  enemy: Enemy;
  /** The sequence still to press. */
  seq: Side[];
  /** How far in the player is. */
  at: number;
  /** Seconds left to finish. */
  time: number;
}

/** What just happened, for the renderer and the audio to react to. */
export type EventKind =
  | 'hit'
  | 'kill'
  | 'whiff'
  | 'hurt'
  | 'parry'
  | 'heal'
  | 'friendly'
  | 'break'
  | 'ult'
  | 'mount'
  | 'unmount'
  | 'finisher'
  | 'boon'
  | 'duelStart'
  | 'duelWin'
  | 'duelFail'
  | 'gong'
  | 'stageClear'
  | 'gameOver';

export interface GameEvent {
  kind: EventKind;
  side?: Side;
  x?: number;
  /** Colour of whatever caused it, so effects can match it. */
  col?: number;
  /** Free number: damage, hearts, combo — read per kind. */
  n?: number;
  /** Key of the enemy/obstacle involved, for per-kind dissolves and sounds. */
  key?: string;
}
