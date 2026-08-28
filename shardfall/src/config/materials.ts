/**
 * Every kind of block, and what happens when you break it.
 *
 * GDD section 3 calls destruction "the heart of the game", and this table is
 * where that promise is either kept or quietly broken: hp decides how long a
 * block resists, the debris count and size decide how satisfying it looks
 * coming apart, and the shake and hit-stop levels decide whether the player
 * feels it in their hands. Every field is here rather than scattered through
 * the renderer so a material can be judged as a whole.
 *
 * Ids are stored in the grid's Uint8Array, so they are small integers and the
 * order must not be reshuffled casually.
 */

export const EMPTY = 0;
/** Loose soil. The default thing you dig through. */
export const DIRT = 1;
/** Unbreakable. The two wall columns, and the floor of the world. */
export const BEDROCK = 2;
/** Crystal-bearing rock. Placed in veins, never alone. */
export const GEM = 3;
/** The ? block: pops its contents and turns inert. */
export const BOX = 4;
/** Packed dirt — cracks first, breaks second. */
export const PACKED = 5;
/** Gravel — comes apart in bouncing chunks. */
export const GRAVEL = 6;
/** Hard stone — sparks, takes three. */
export const HARD = 7;
/** Big rock. Breaking one drops a chunk that falls and crushes. */
export const BIGROCK = 8;
/** Explodes 3x3 after a fuse, and sets off its neighbours. */
export const TNT = 9;
/** Looks like stone, breaks the moment you stand on it. */
export const CRACKED = 10;
/** Invisible until something hits it. Hides the better prizes. */
export const HIDDEN = 11;
/** A ? block that has been used. Still a floor, no longer a prize. */
export const BOX_USED = 12;

export type ShakeLevel = 0 | 1 | 2;
export type HitStop = 'soft' | 'hard' | 'crystal' | 'boss';
export type SoundKind = 'dirt' | 'stone' | 'gravel' | 'crystal' | 'wood' | 'tnt' | 'dud';
/** Which palette entry a block takes its colour from, or a fixed colour. */
export type Paint = 'dirt' | 'dirtDark' | 'stone' | number;

export interface Material {
  id: number;
  /** Short name, for debug output and tests. Not shown to players. */
  name: string;
  /** Shots to destroy. Infinity means nothing in the game can. */
  hp: number;
  paint: Paint;
  /** Pieces thrown when it breaks. GDD section 3.2: never fewer than six. */
  debris: number;
  /** Piece radius range in logical px — big and small mixed, per GDD. */
  debrisSize: [number, number];
  shake: ShakeLevel;
  hitStop: HitStop;
  sound: SoundKind;
  /** Crystal blocks flash their own colour and push out a ring. */
  flash?: number;
  /** Drawn at all? A hidden block is not, until it is hit. */
  visible: boolean;
  /** Breaks under the player's feet with no shot fired. */
  stepBreak?: boolean;
  /** Leaves this behind instead of a hole. */
  becomes?: number;
  /** Fuse in seconds before it takes its neighbourhood with it. */
  fuse?: number;
  /** Drops a falling chunk that can crush what is under it. */
  dropsChunk?: boolean;
}

const M: Record<number, Material> = {};
const add = (m: Material): Material => (M[m.id] = m);

add({
  id: DIRT, name: 'dirt', hp: 1, paint: 'dirt',
  debris: 6, debrisSize: [1.6, 3.2], shake: 0, hitStop: 'soft', sound: 'dirt', visible: true,
});
add({
  id: PACKED, name: 'packed', hp: 2, paint: 'dirtDark',
  debris: 8, debrisSize: [1.8, 3.6], shake: 0, hitStop: 'soft', sound: 'dirt', visible: true,
});
add({
  id: GRAVEL, name: 'gravel', hp: 2, paint: 'stone',
  debris: 8, debrisSize: [2.2, 4.2], shake: 1, hitStop: 'hard', sound: 'gravel', visible: true,
});
add({
  id: HARD, name: 'hard', hp: 3, paint: 'stone',
  debris: 9, debrisSize: [2, 4], shake: 1, hitStop: 'hard', sound: 'stone', visible: true,
});
add({
  id: BIGROCK, name: 'bigrock', hp: 4, paint: 'stone',
  debris: 12, debrisSize: [2.6, 5], shake: 2, hitStop: 'hard', sound: 'stone',
  visible: true, dropsChunk: true,
});
add({
  id: BEDROCK, name: 'bedrock', hp: Infinity, paint: 'stone',
  debris: 3, debrisSize: [1.4, 2.4], shake: 0, hitStop: 'soft', sound: 'dud', visible: true,
});
add({
  id: GEM, name: 'gem', hp: 1, paint: 'dirtDark',
  debris: 10, debrisSize: [1.6, 3.4], shake: 2, hitStop: 'crystal', sound: 'crystal',
  flash: 0x7ff6ff, visible: true,
});
add({
  id: BOX, name: 'box', hp: 1, paint: 0xffb300,
  debris: 7, debrisSize: [1.8, 3.2], shake: 1, hitStop: 'hard', sound: 'wood',
  visible: true, becomes: BOX_USED,
});
add({
  id: BOX_USED, name: 'boxUsed', hp: 2, paint: 0x6d5a35,
  debris: 6, debrisSize: [1.6, 3], shake: 0, hitStop: 'soft', sound: 'wood', visible: true,
});
add({
  id: HIDDEN, name: 'hidden', hp: 1, paint: 0xffd23f,
  debris: 8, debrisSize: [1.8, 3.4], shake: 1, hitStop: 'hard', sound: 'wood',
  visible: false, becomes: BOX_USED,
});
add({
  id: CRACKED, name: 'cracked', hp: 1, paint: 'dirtDark',
  debris: 7, debrisSize: [1.6, 3], shake: 1, hitStop: 'soft', sound: 'gravel',
  visible: true, stepBreak: true,
});
add({
  id: TNT, name: 'tnt', hp: 1, paint: 0xd94141,
  debris: 12, debrisSize: [2, 4.5], shake: 2, hitStop: 'crystal', sound: 'tnt',
  flash: 0xffb038, visible: true, fuse: 0.4,
});

export const MATERIALS = M;

/** The material for a tile id. EMPTY has none. */
export function materialOf(tile: number): Material | undefined {
  return M[tile];
}

/** Shots it takes. Zero for empty, Infinity for bedrock. */
export function hpOf(tile: number): number {
  return tile === EMPTY ? 0 : (M[tile]?.hp ?? 1);
}

/** Can anything in the game get through this? */
export function breakable(tile: number): boolean {
  return tile !== EMPTY && Number.isFinite(hpOf(tile));
}

/** Blocks that stop a bullet without breaking — the shot ends there. */
export function stopsShot(tile: number): boolean {
  return tile !== EMPTY && !breakable(tile);
}

/** Every id that can appear in a level, for tests that must cover them all. */
export const ALL_TILES = Object.keys(M).map(Number);
