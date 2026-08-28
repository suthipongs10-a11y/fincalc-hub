/**
 * Lane obstacles — the owner asked for a lot of them, and for them to be varied
 * ("สิ่งกีดขวางให้มีเยอะๆ ... ที่หลากหลาย").
 *
 * The design rule that keeps that from becoming twelve kinds of wall: an
 * obstacle must change what a LANE MEANS, not just sit in it. A thing you walk
 * up to and break is scenery with hit points. A thing that shortens your reach,
 * or hides what is behind it, or punishes the ultimate you were about to use,
 * changes the decision you make about that side of the screen for as long as it
 * is there — which is the whole point of a two-button game.
 *
 * They come in four families, and each family is a different KIND of pressure:
 *   block    — the lane backs up behind it, then releases all at once
 *   hazard   — the lane still works, but on worse terms while it is lit
 *   falling  — a timer you must answer or lose a heart
 *   veil     — the lane lies to you
 */

export type ObstacleFamily = 'block' | 'hazard' | 'falling' | 'veil';

/** The specific rule. Arena switches on this; nothing else does. */
export type ObstacleRule =
  | 'wall' // ghosts stop and climb over it; break it to open the lane
  | 'rubble' // blocks like a wall, and breaking it leaves the ground bad
  | 'cart' // rolls at you, and hits like a ghost if it arrives
  | 'fire' // pulls your strike edge in on that side while lit
  | 'mud' // lengthens the whiff stun on that side
  | 'caltrop' // an ultimate fired through it hurts you
  | 'lantern' // falls; break it before it lands or lose a heart
  | 'smoke' // hides the ghosts behind it
  | 'cloth' // one ghost is invisible until it steps out
  | 'mirror' // shows a ghost that is not there
  | 'firecracker' // breaks into a chain that clears the lane and stuns you
  | 'gong' // strike it on the beat for a free combo step
  | 'stall'; // market stall: a wall that drops a weapon when broken

export interface ObstacleKind {
  key: string;
  family: ObstacleFamily;
  rule: ObstacleRule;
  /** Hits to clear it. 0 means it cannot be broken and must be waited out. */
  hp: number;
  w: number;
  h: number;
  col: number;
  accent: number;
  score: number;
  /** Which scene starts using it. */
  scene: number;
}

export const OBSTACLES: readonly ObstacleKind[] = [
  // scene 1 — teach the idea with the two most legible ones
  { key: 'jarwall', family: 'block', rule: 'wall', hp: 2, w: 30, h: 38, col: 0xb45309, accent: 0x78350f, score: 15, scene: 1 },
  { key: 'gong', family: 'hazard', rule: 'gong', hp: 0, w: 34, h: 34, col: 0xfbbf24, accent: 0x92400e, score: 20, scene: 1 },

  // scene 2 — the graveyard takes the ground away from you
  { key: 'mud', family: 'hazard', rule: 'mud', hp: 0, w: 54, h: 10, col: 0x44403c, accent: 0x1c1917, score: 0, scene: 2 },
  { key: 'bonepile', family: 'block', rule: 'rubble', hp: 3, w: 34, h: 30, col: 0xe7e5e4, accent: 0x78716c, score: 20, scene: 2 },

  // scene 3 — the market is crowded and it throws things at you
  { key: 'stall', family: 'block', rule: 'stall', hp: 3, w: 40, h: 46, col: 0xdc2626, accent: 0xfde68a, score: 30, scene: 3 },
  { key: 'lantern', family: 'falling', rule: 'lantern', hp: 1, w: 22, h: 28, col: 0xf87171, accent: 0xfef3c7, score: 25, scene: 3 },
  { key: 'cart', family: 'block', rule: 'cart', hp: 3, w: 46, h: 34, col: 0x78350f, accent: 0xd6d3d1, score: 35, scene: 3 },

  // scene 4 — the haunted house is where the lane starts lying
  { key: 'cloth', family: 'veil', rule: 'cloth', hp: 1, w: 36, h: 50, col: 0xe2e8f0, accent: 0x64748b, score: 20, scene: 4 },
  { key: 'incense', family: 'veil', rule: 'smoke', hp: 0, w: 40, h: 44, col: 0xcbd5e1, accent: 0x94a3b8, score: 0, scene: 4 },
  { key: 'mirror', family: 'veil', rule: 'mirror', hp: 1, w: 28, h: 44, col: 0xa5f3fc, accent: 0x0e7490, score: 30, scene: 4 },

  // scene 5 — the river, and the festival that goes with it
  { key: 'firecracker', family: 'falling', rule: 'firecracker', hp: 1, w: 20, h: 30, col: 0xef4444, accent: 0xfacc15, score: 30, scene: 5 },

  // scene 6 — hell keeps the floor lit
  { key: 'hellfire', family: 'hazard', rule: 'fire', hp: 0, w: 44, h: 40, col: 0xf97316, accent: 0xfde047, score: 0, scene: 6 },
  { key: 'caltrop', family: 'hazard', rule: 'caltrop', hp: 0, w: 40, h: 12, col: 0x71717a, accent: 0xe4e4e7, score: 0, scene: 6 },
];

const BY_KEY = new Map(OBSTACLES.map((o) => [o.key, o]));

export function obstacleKind(key: string): ObstacleKind {
  const o = BY_KEY.get(key);
  if (!o) throw new Error(`no obstacle kind: ${key}`);
  return o;
}

export function obstaclesForScene(scene: number): readonly ObstacleKind[] {
  return OBSTACLES.filter((o) => o.scene <= scene);
}
