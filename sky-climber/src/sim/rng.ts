/**
 * Deterministic RNG. Every run seeds one of these, so a given seed always
 * produces the identical level, enemy placement and item rolls. This is what
 * makes the daily challenge fair, and later makes server-side replay
 * verification possible without changing gameplay code.
 */
export class Rng {
  private s: number;

  constructor(seed: number) {
    // Avoid the zero state, which would make mulberry32 degenerate.
    this.s = (seed >>> 0) || 0x9e3779b9;
  }

  /** Float in [0, 1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Float in [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Integer in [min, max]. */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }

  /** Weighted pick. Returns the entry whose cumulative weight covers the roll. */
  weighted<T>(entries: ReadonlyArray<{ item: T; weight: number }>): T {
    let total = 0;
    for (const e of entries) total += e.weight;
    let roll = this.next() * total;
    for (const e of entries) {
      roll -= e.weight;
      if (roll <= 0) return e.item;
    }
    return entries[entries.length - 1].item;
  }
}

/** Seed for the daily challenge: same map for everyone, changing at Thai midnight. */
export function dailySeed(date: Date = new Date()): number {
  // UTC+7 (Asia/Bangkok). Shift the clock, then read the UTC calendar date.
  const bkk = new Date(date.getTime() + 7 * 3600 * 1000);
  const y = bkk.getUTCFullYear();
  const m = bkk.getUTCMonth() + 1;
  const d = bkk.getUTCDate();
  return y * 10000 + m * 100 + d;
}

/** `YYYYMMDD` in Bangkok time — the key used by daily rewards and daily runs. */
export function bangkokDayKey(date: Date = new Date()): string {
  return String(dailySeed(date));
}
