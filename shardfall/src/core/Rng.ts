/**
 * Seeded random. Pure TypeScript — this file is the reason the rest can be.
 *
 * The prototype calls `Math.random()` everywhere, which is fine for a
 * prototype and fatal here: `npm run bot` has to replay runs, and the Daily
 * Dive promises that one seed is the same descent on every device.
 *
 * A run keeps TWO independent streams, and the split matters more than the
 * algorithm. If level generation and gameplay shared a stream, firing an extra
 * shotgun burst would shift the sequence and change the cave below you — two
 * players on today's seed would descend different levels, which is exactly what
 * a daily challenge cannot allow. So `gen` is advanced only by LevelGen and
 * `play` only by gameplay, and the level is a function of the seed alone.
 *
 * LevelGen keeps a third, derived from the same seed, for the elite affix roll
 * — see the note on `eliteRng` there. The same principle one step further:
 * adding the roll to `gen` moved every spawn after it, measurably.
 */

/** mulberry32 — small, fast, and good enough for a game's level generation. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  private next: () => number;

  constructor(readonly seed: number) {
    this.next = mulberry32(seed);
  }

  /** [0, 1) */
  float(): number {
    return this.next();
  }

  /** [lo, hi) */
  range(lo: number, hi: number): number {
    return lo + this.next() * (hi - lo);
  }

  /** Integer in [lo, hi) */
  int(lo: number, hi: number): number {
    return Math.floor(this.range(lo, hi));
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  /** −1 or 1, for "which way is it facing". */
  sign(): number {
    return this.next() < 0.5 ? -1 : 1;
  }

  pick<T>(items: readonly T[]): T {
    return items[this.int(0, items.length)];
  }
}

/** The two streams a run owns. See the note at the top of this file. */
export interface RunRng {
  gen: Rng;
  play: Rng;
}

export function makeRunRng(seed: number): RunRng {
  // Offset the play stream so the two are not the same sequence read twice.
  return { gen: new Rng(seed), play: new Rng((seed ^ 0x9e3779b9) >>> 0) };
}

/**
 * The Daily Dive's seed: one shaft for everyone, decided by the date.
 *
 * A string hash rather than the day number itself, so consecutive days are
 * not consecutive seeds — mulberry32 of `20260901` and `20260902` would share
 * a great deal. FNV-1a over the key is small, portable, and the same on every
 * device, which is the whole promise (GDD section 8.4).
 */
export function daySeed(dayKey: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < dayKey.length; i++) {
    h ^= dayKey.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A seed from the clock, for an ordinary run. */
export function randomSeed(): number {
  return (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
}
