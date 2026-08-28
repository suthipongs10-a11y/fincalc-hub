import { describe, expect, it } from 'vitest';
import { makeRunRng, mulberry32, Rng } from '@/core/Rng';

describe('Rng', () => {
  it('is a pure function of its seed', () => {
    const a = new Rng(12345);
    const b = new Rng(12345);
    const seqA = Array.from({ length: 20 }, () => a.float());
    const seqB = Array.from({ length: 20 }, () => b.float());
    expect(seqA).toEqual(seqB);
  });

  it('gives different seeds different sequences', () => {
    const a = new Rng(1).float();
    const b = new Rng(2).float();
    expect(a).not.toBe(b);
  });

  it('stays inside [0, 1)', () => {
    const r = mulberry32(99);
    for (let i = 0; i < 5000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('spreads range() roughly evenly', () => {
    const r = new Rng(7);
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 10000; i++) buckets[Math.floor(r.range(0, 10))]++;
    for (const n of buckets) expect(n).toBeGreaterThan(700);
  });

  it('keeps int() inside the half-open range', () => {
    const r = new Rng(3);
    for (let i = 0; i < 2000; i++) {
      const v = r.int(2, 5);
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThanOrEqual(4);
    }
  });

  it('keeps the two run streams independent', () => {
    // The reason this matters: if firing advanced the level stream, two players
    // on the same daily seed would descend different caves.
    const a = makeRunRng(42);
    const b = makeRunRng(42);
    for (let i = 0; i < 50; i++) b.play.float();
    expect(a.gen.float()).toBe(b.gen.float());
  });
});
