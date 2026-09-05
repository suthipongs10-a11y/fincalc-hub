import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { daySeed } from '@/core/Rng';
import { Run } from '@/core/Run';

/**
 * The Daily Dive, GDD section 8.4: one shaft for everyone today.
 *
 * The whole promise is that the date alone decides the level, so these hold
 * the two halves of it — the date maps to one seed everywhere, and one seed
 * builds one world — and the one thing the flag itself changes, which is that
 * a daily run knows it is one.
 */

describe('the day decides the seed', () => {
  it('is the same seed for the same day, on any device', () => {
    expect(daySeed('20260901')).toBe(daySeed('20260901'));
    expect(daySeed('20260901')).toBe(daySeed(String(20260901)));
  });

  it('is a different shaft on a different day, even the next one', () => {
    const a = daySeed('20260901');
    const b = daySeed('20260902');
    expect(a).not.toBe(b);
    // Not merely different: far apart, so two seeds one day apart do not
    // share the opening of their streams.
    expect(Math.abs(a - b)).toBeGreaterThan(1000);
    const seeds = new Set(['20260101', '20260102', '20260201', '20261231', '20270101'].map(daySeed));
    expect(seeds.size).toBe(5);
  });

  it('is an unsigned 32-bit seed, which is what the rng takes', () => {
    for (const key of ['20260901', '19991231', '20991231']) {
      const s = daySeed(key);
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(0xffffffff);
    }
  });
});

describe('one seed, one world', () => {
  it('builds the same shaft twice from the same day', () => {
    const rows = (seed: number): string => {
      const run = new Run(seed, 'pistol', 'classic', 'standard', true);
      run.gen.to(run.grid, 200, run.enemies);
      const out: number[] = [];
      for (let r = 0; r <= 200; r++) for (let c = 0; c < T.COLS; c++) out.push(run.grid.tile(c, r));
      return out.join(',') + '|' + run.enemies.map((e) => `${e.key}@${e.x},${e.y}${e.affix ?? ''}`).join(';');
    };
    const seed = daySeed('20260901');
    expect(rows(seed)).toBe(rows(seed));
    expect(rows(seed)).not.toBe(rows(daySeed('20260902')));
  });

  it('knows it is the daily, and an ordinary run knows it is not', () => {
    expect(new Run(1).daily).toBe(false);
    expect(new Run(1, 'pistol', 'classic', 'standard', true).daily).toBe(true);
    // The flag changes nothing inside the run itself: same seed, same world.
    const plain = new Run(77);
    const daily = new Run(77, 'pistol', 'classic', 'standard', true);
    for (let i = 0; i < 300; i++) {
      plain.step({ hold: false, dirX: 0, press: false });
      daily.step({ hold: false, dirX: 0, press: false });
    }
    expect(daily.player.y).toBe(plain.player.y);
    expect(daily.gems).toBe(plain.gems);
  });
});
