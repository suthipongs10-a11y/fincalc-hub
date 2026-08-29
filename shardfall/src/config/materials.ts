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
/** Limestone: hangs from a ceiling, and falls as a spear when shot. */
export const STALACTITE = 13;
/** Underwater: stand on it for air and a full magazine. Shooting it wastes it. */
export const BUBBLE = 14;
/** Lava: a floor that burns the longer you stand on it. */
export const HOT = 15;
/** The floor of a rest room. Nothing gets through it — that is the point. */
export const REST = 16;

/*
 * Obstacles: eight things in the shaft that are neither wall nor creature.
 *
 * The owner asked for many varied obstacles ("สิ่งกีดขวางให้มีเยอะๆ ...
 * หลากหลาย"). They are tiles rather than a new kind of entity, and that is the
 * whole reason this is a small change: the generator already places tiles, the
 * grid already streams them, the renderer already draws them, and the bot
 * already audits every floor row for a way down. A parallel list of moving
 * obstacle objects would have needed all four of those built again.
 *
 * Four families, so that "varied" means varied in what it does to you rather
 * than in what it looks like:
 *
 *   harm   costs you a heart, or the creature you are riding — some of them
 *          on a cycle, so the obstacle is a timing problem and not a wall
 *   drag   you pass through it and it holds you, which is only frightening
 *          because the water is behind you
 *   lift   it blows you upward: it costs you depth instead of health, and it
 *          is the one obstacle you can be glad to fall into
 *   fake   it looks like a floor and is not
 */

/** Farmland: a thorn thicket. Always out. The one that teaches the family. */
export const THORN = 17;
/** Farmland: a mud pot. You fall in and wallow. */
export const MUD = 18;
/** Limestone: a curtain of web across the shaft. */
export const WEB = 19;
/** Limestone: stone that is not there. */
export const MIRAGE = 20;
/** Mine: a steam vent, out and in on a cycle. */
export const STEAM = 21;
/** Ice: spikes that grow out of a ledge and pull back in. */
export const ICESPIKE = 22;
/** Underwater: a rising column of bubbles that carries you back up. */
export const JET = 23;
/** Lava: a vent of embers, faster than the steam. */
export const EMBER = 24;

export type ShakeLevel = 0 | 1 | 2;
export type HitStop = 'soft' | 'hard' | 'crystal' | 'boss';
export type SoundKind = 'dirt' | 'stone' | 'gravel' | 'crystal' | 'wood' | 'tnt' | 'dud';
/** Which palette entry a block takes its colour from, or a fixed colour. */
export type Paint = 'dirt' | 'dirtDark' | 'stone' | number;

/**
 * What an obstacle tile does to a body inside it.
 *
 * One effect each, like the creatures you ride: an obstacle you can name in
 * four words is one the player can learn at the speed they are falling.
 */
export interface Hazard {
  /** Touching it hurts. With `period`, only while it is out. */
  harm?: boolean;
  /**
   * The fastest you may move inside it, in px/s — a web, a mud pot.
   *
   * A cap rather than a multiplier, and that is not a detail. A per-step
   * multiplier is meaningless without knowing the step: 0.38 a step at 120 Hz
   * stops a body dead, and 0.38 a second barely slows one, so the same number
   * in the table means two different obstacles. A speed says exactly what the
   * player will feel — "a fall through this one runs at 110 instead of 760" —
   * and it says the same thing at any refresh rate.
   */
  hold?: number;
  /** It blows upward: a fall inside it is capped to this rise, in px/s. */
  lift?: number;
  /**
   * Seconds of one full cycle. Out for the first half of it, in for the rest.
   *
   * Absent means always out. The phase is derived from the cell and the clock
   * rather than stored, so two vents on the same screen are never in step and
   * nothing has to be remembered between frames — which is also what keeps one
   * seed the same descent on every device.
   */
  period?: number;
  /** It is drawn like the wall and is not solid. The one liar in the set. */
  fake?: boolean;
  /**
   * How the renderer shapes the block for it.
   *
   * Presentation, and it lives here for the same reason `paint`, `debris` and
   * `debrisSize` do: a material has to be judgeable as a whole, and an
   * obstacle whose behaviour and whose silhouette were decided in two
   * different files would drift apart on the first change to either. It is a
   * name rather than three numbers so that "a mud pot lies in the floor"
   * survives someone retuning what "lies in the floor" means.
   */
  shape?: 'thicket' | 'pool' | 'curtain' | 'column' | 'spikes' | 'block';
}

export interface Material {
  id: number;
  /** Short name, for debug output and tests. Not shown to players. */
  name: string;
  /** Shots to destroy. Infinity means nothing in the game can. */
  hp: number;
  paint: Paint;
  /** Pieces thrown when it breaks. GDD section 3.2: never fewer than six. */
  /**
   * Pieces thrown. GDD section 3.2 sets the floor at six; these run half again
   * above where they started, because M2 shipped the minimum and the owner
   * asked for more out of a break. The dust that goes with them is spawned
   * from this same number, so raising it here thickens both.
   */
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
  /** The chunk it drops is a spear: it runs through enemies instead of stopping. */
  chunkPierces?: boolean;
  /** Standing on it gives this back. Stomping is the only way to get it. */
  grants?: 'air';
  /** Standing on it costs a heart after this many seconds. */
  burnsAfter?: number;
  /**
   * A body moves straight through it.
   *
   * Bullets do too, which is deliberate: something you can shoot away is a
   * block, and these are not blocks. A web you could clear with one round
   * would stop being a decision about where to fall.
   */
  passable?: boolean;
  /** What it does to whoever is inside it. */
  hazard?: Hazard;
}

const M: Record<number, Material> = {};
const add = (m: Material): Material => (M[m.id] = m);

add({
  id: DIRT, name: 'dirt', hp: 1, paint: 'dirt',
  debris: 9, debrisSize: [1.6, 3.2], shake: 0, hitStop: 'soft', sound: 'dirt', visible: true,
});
add({
  id: PACKED, name: 'packed', hp: 2, paint: 'dirtDark',
  debris: 12, debrisSize: [1.8, 3.6], shake: 0, hitStop: 'soft', sound: 'dirt', visible: true,
});
add({
  id: GRAVEL, name: 'gravel', hp: 2, paint: 'stone',
  debris: 12, debrisSize: [2.2, 4.2], shake: 1, hitStop: 'hard', sound: 'gravel', visible: true,
});
add({
  id: HARD, name: 'hard', hp: 3, paint: 'stone',
  debris: 14, debrisSize: [2, 4], shake: 1, hitStop: 'hard', sound: 'stone', visible: true,
});
add({
  id: BIGROCK, name: 'bigrock', hp: 4, paint: 'stone',
  debris: 18, debrisSize: [2.6, 5], shake: 2, hitStop: 'hard', sound: 'stone',
  visible: true, dropsChunk: true,
});
add({
  id: BEDROCK, name: 'bedrock', hp: Infinity, paint: 'stone',
  debris: 3, debrisSize: [1.4, 2.4], shake: 0, hitStop: 'soft', sound: 'dud', visible: true,
});
add({
  id: GEM, name: 'gem', hp: 1, paint: 'dirtDark',
  debris: 15, debrisSize: [1.6, 3.4], shake: 2, hitStop: 'crystal', sound: 'crystal',
  flash: 0x7ff6ff, visible: true,
});
add({
  id: BOX, name: 'box', hp: 1, paint: 0xffb300,
  debris: 10, debrisSize: [1.8, 3.2], shake: 1, hitStop: 'hard', sound: 'wood',
  visible: true, becomes: BOX_USED,
});
add({
  id: BOX_USED, name: 'boxUsed', hp: 2, paint: 0x6d5a35,
  debris: 9, debrisSize: [1.6, 3], shake: 0, hitStop: 'soft', sound: 'wood', visible: true,
});
add({
  id: HIDDEN, name: 'hidden', hp: 1, paint: 0xffd23f,
  debris: 12, debrisSize: [1.8, 3.4], shake: 1, hitStop: 'hard', sound: 'wood',
  visible: false, becomes: BOX_USED,
});
add({
  id: CRACKED, name: 'cracked', hp: 1, paint: 'dirtDark',
  debris: 10, debrisSize: [1.6, 3], shake: 1, hitStop: 'soft', sound: 'gravel',
  visible: true, stepBreak: true,
});
add({
  // GDD section 2: shoot one and it drops as a spear onto whatever is below,
  // which is what makes the limestone caves worth aiming in rather than just
  // digging through.
  id: STALACTITE, name: 'stalactite', hp: 1, paint: 'stone',
  debris: 12, debrisSize: [1.8, 4], shake: 1, hitStop: 'hard', sound: 'stone',
  visible: true, dropsChunk: true, chunkPierces: true,
});
add({
  // The one block in the game you must NOT shoot: stomping it is the only way
  // to get what it holds. GDD section 3.1 calls this the "shoot or stomp"
  // decision, and it is the whole reason the underwater biome is tense.
  id: BUBBLE, name: 'bubble', hp: 1, paint: 0x9fe8ff,
  debris: 12, debrisSize: [1.2, 2.4], shake: 0, hitStop: 'soft', sound: 'crystal',
  visible: true, stepBreak: true, grants: 'air',
});
add({
  id: HOT, name: 'hot', hp: 2, paint: 0xd4441f,
  debris: 14, debrisSize: [2, 4], shake: 1, hitStop: 'hard', sound: 'stone',
  visible: true, flash: 0xff7a2f, burnsAfter: 0.6,
});
add({
  // Unbreakable on purpose. A rest room is the one place in the game the
  // player cannot fall out of by accident, and the way on opens when they
  // decide it does.
  id: REST, name: 'rest', hp: Infinity, paint: 0x4a3f6b,
  debris: 3, debrisSize: [1.4, 2.4], shake: 0, hitStop: 'soft', sound: 'dud', visible: true,
});
add({
  id: TNT, name: 'tnt', hp: 1, paint: 0xd94141,
  debris: 18, debrisSize: [2, 4.5], shake: 2, hitStop: 'crystal', sound: 'tnt',
  flash: 0xffb038, visible: true, fuse: 0.4,
});

// --- the eight obstacles -----------------------------------------------------

add({
  // Solid, and always out: the simplest member of the family, in the biome
  // that teaches. It is a floor you must not land on, which is the first time
  // the game says "a floor is not automatically safe".
  id: THORN, name: 'thorn', hp: 1, paint: 0x6fae3d,
  debris: 10, debrisSize: [1.4, 2.8], shake: 1, hitStop: 'soft', sound: 'dirt',
  visible: true, hazard: { harm: true, shape: 'thicket' },
});
add({
  // You fall in rather than onto. Slow is not dangerous by itself — it is
  // dangerous because the water does not slow down with you.
  id: MUD, name: 'mud', hp: 1, paint: 0x6b4b2a,
  debris: 8, debrisSize: [1.4, 2.6], shake: 0, hitStop: 'soft', sound: 'dirt',
  visible: true, passable: true, hazard: { hold: 210, shape: 'pool' },
});
add({
  // Brighter than any stone in the game, measured: at 0xd8d4ea it read 1.46
  // against the limestone it hangs in and the pale teal of the underwater
  // rock, and a curtain you cannot tell from the wall is not an obstacle, it
  // is a surprise. Nearly white clears every one of the six.
  id: WEB, name: 'web', hp: 1, paint: 0xfaf7ff,
  debris: 8, debrisSize: [1.2, 2.2], shake: 0, hitStop: 'soft', sound: 'dud',
  visible: true, passable: true, hazard: { hold: 105, shape: 'curtain' },
});
add({
  // Painted from the biome's own stone, so it is a real lie rather than a
  // differently-coloured block. The renderer gives it a slow shimmer: a
  // deceiver the player cannot ever learn to read is not a puzzle, it is a
  // coin toss.
  id: MIRAGE, name: 'mirage', hp: 1, paint: 'stone',
  debris: 6, debrisSize: [1.2, 2.2], shake: 0, hitStop: 'soft', sound: 'dud',
  visible: true, passable: true, hazard: { fake: true, shape: 'block' },
});
add({
  id: STEAM, name: 'steam', hp: 1, paint: 0xe8e2d0,
  debris: 6, debrisSize: [1.2, 2.4], shake: 0, hitStop: 'soft', sound: 'dud',
  visible: true, passable: true, hazard: { harm: true, period: 2.2, shape: 'column' },
});
add({
  // Solid whether it is out or not — a ledge that is safe half the time. The
  // solidity does not change with the clock on purpose: a platform that came
  // and went would make the physics depend on the time, and a seed would stop
  // meaning one descent.
  id: ICESPIKE, name: 'icespike', hp: 2, paint: 0xbfe9ff,
  debris: 12, debrisSize: [1.6, 3.2], shake: 1, hitStop: 'hard', sound: 'gravel',
  visible: true, hazard: { harm: true, period: 1.7, shape: 'spikes' },
});
add({
  // The obstacle you are pleased to hit. It costs depth, which is the score,
  // so it is still a cost — just not one paid in health.
  id: JET, name: 'jet', hp: 1, paint: 0x9fe8ff,
  debris: 6, debrisSize: [1.2, 2.2], shake: 0, hitStop: 'soft', sound: 'dud',
  visible: true, passable: true, hazard: { lift: 280, shape: 'column' },
});
add({
  // The fastest cycle in the game, in the biome where everything is fastest.
  id: EMBER, name: 'ember', hp: 1, paint: 0xff8a3d,
  debris: 8, debrisSize: [1.2, 2.6], shake: 1, hitStop: 'soft', sound: 'dud',
  // No `flash`: that is the burst a block gives off when it BREAKS, and
  // nothing can break a vent — it is not solid and shots go through it. Its
  // glow while it is out belongs to the renderer, not to the break table.
  visible: true, passable: true, hazard: { harm: true, period: 1.3, shape: 'column' },
});

export const MATERIALS = M;

const ALL_IDS = Object.keys(M).map(Number);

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

/** Does a body move straight through this one? */
export function passableOf(tile: number): boolean {
  return M[tile]?.passable === true;
}

/** What this tile does to whoever is inside it, if anything. */
export function hazardOf(tile: number): Hazard | undefined {
  return M[tile]?.hazard;
}

/** Every obstacle in the game, for the tests and the generator. */
export const HAZARD_TILES = ALL_IDS.filter((id) => M[id].hazard !== undefined);

/**
 * Is a cycling obstacle out right now?
 *
 * The phase comes from the cell and the clock, so nothing is stored and two
 * vents on one screen are never in step — a row of them firing together would
 * be one obstacle five tiles wide, which is the opposite of variety. Anything
 * without a period is always out.
 */
export function hazardOn(hazard: Hazard, c: number, r: number, time: number): boolean {
  if (hazard.period === undefined) return true;
  // A cheap scramble, so neighbours are spread rather than merely offset.
  const seed = ((c * 73856093) ^ (r * 19349663)) >>> 0;
  const phase = (time / hazard.period + (seed % 1000) / 1000) % 1;
  return phase < 0.5;
}

/** Every id that can appear in a level, for tests that must cover them all. */
export const ALL_TILES = ALL_IDS;
