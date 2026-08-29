/**
 * A small seeded generator, so a run is reproducible from its seed.
 *
 * The daily duel in GDD §6.4 promises everyone the same waves, and every bot
 * measurement in `scripts/` is worthless if a re-run produces a different
 * fight — both need this to be deterministic and both need it to stay that way
 * across engines, so it is written out longhand rather than left to Math.random.
 *
 * mulberry32: one multiply-xor round, good enough for wave generation and
 * cheap enough to call thousands of times a second.
 */
export class Rng {
  private s: number;

  constructor(seed: number) {
    // A zero seed makes mulberry32 degenerate, so nudge it off zero.
    this.s = (seed >>> 0) || 0x9e3779b9;
  }

  /** [0, 1) */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** [a, b) */
  range(a: number, b: number): number {
    return a + this.next() * (b - a);
  }

  /** Integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  pick<T>(items: readonly T[]): T {
    return items[this.int(items.length)];
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  /**
   * Weighted pick. Weights need not sum to anything in particular; a zero or
   * negative weight means "never".
   */
  weighted<T>(items: readonly T[], weight: (item: T) => number): T {
    let total = 0;
    for (const it of items) total += Math.max(0, weight(it));
    if (total <= 0) return items[0];
    let r = this.next() * total;
    for (const it of items) {
      r -= Math.max(0, weight(it));
      if (r <= 0) return it;
    }
    return items[items.length - 1];
  }
}
