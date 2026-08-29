import { describe, expect, it } from 'vitest';
import { BIOMES } from '@/config/biomes';

/**
 * The score's tempo, which is a design requirement rather than a detail.
 *
 * The owner asked for the music to go slow and fast by turns as the run
 * descends. A shaft only points one way, so a score that accelerates the whole
 * way down has nothing left to accelerate with by the time it reaches the lava
 * — the contrast is the effect, and a table of numbers that only ever rises
 * would quietly lose it. So the shape is asserted, not left to a reading of
 * `biomes.ts`.
 */
describe('per-biome tempo', () => {
  it('gives every biome a resting pulse', () => {
    for (const b of BIOMES) {
      expect(b.bpm, b.key).toBeGreaterThan(50);
      expect(b.bpm, b.key).toBeLessThan(180);
    }
  });

  it('alternates rather than only climbing', () => {
    let drops = 0;
    for (let i = 1; i < BIOMES.length; i++) {
      if (BIOMES[i].bpm < BIOMES[i - 1].bpm) drops++;
    }
    expect(drops, 'the tempo never comes back down — the contrast is the effect').toBeGreaterThanOrEqual(3);
  });

  it('spreads them far enough apart to hear', () => {
    // Two biomes four BPM apart are two biomes with the same music.
    const sorted = [...BIOMES].map((b) => b.bpm).sort((a, b) => a - b);
    expect(sorted[sorted.length - 1] - sorted[0], 'the whole range is too narrow').toBeGreaterThan(50);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i] - sorted[i - 1], `${sorted[i - 1]} and ${sorted[i]} are indistinguishable`).toBeGreaterThan(5);
    }
  });

  it('ends on the fastest, and it is the deepest', () => {
    const fastest = BIOMES.reduce((a, b) => (b.bpm > a.bpm ? b : a));
    expect(fastest.index).toBe(BIOMES.length - 1);
  });
});
