import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { drowned, waterSpeed } from '@/core/Water';

/** Player and water close together, so the rubber band stays out of it. */
const tight = (depth: number) => waterSpeed(depth, 0, -100);

describe('Water', () => {
  it('starts at the base speed', () => {
    expect(tight(0)).toBe(T.WATER.base);
  });

  it('speeds up with depth and then stops speeding up', () => {
    expect(tight(100)).toBeCloseTo(T.WATER.base + 100 * T.WATER.perM);
    const capDepth = T.WATER.maxBonus / T.WATER.perM;
    expect(tight(capDepth * 10)).toBe(T.WATER.base + T.WATER.maxBonus);
  });

  it('leaves a player who is barely ahead alone', () => {
    const gap = T.H * T.WATER.rubberGap - 10;
    expect(waterSpeed(0, gap, 0)).toBe(T.WATER.base);
  });

  it('chases a player who has run far ahead', () => {
    // Running away has to be possible but never permanent — that is the whole
    // job of the rubber band.
    const slack = T.H * T.WATER.rubberGap;
    const surplus = 200;
    expect(waterSpeed(0, slack + surplus, 0)).toBeCloseTo(
      T.WATER.base + surplus * T.WATER.rubberK
    );
  });

  it('drowns the player only once it has actually reached them', () => {
    expect(drowned(100, 100)).toBe(false);
    expect(drowned(108, 100)).toBe(false);
    expect(drowned(109, 100)).toBe(true);
  });
});
