import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import {
  ALL_TILES, BEDROCK, BIGROCK, BOX, CRACKED, DIRT, EMPTY, GEM, GRAVEL, HARD, HIDDEN,
  PACKED, TNT, breakable, hpOf, materialOf, stopsShot, MATERIALS,
} from '@/config/materials';

describe('materials', () => {
  it('gives every tile id in the level exactly one material', () => {
    for (const id of ALL_TILES) {
      const m = materialOf(id);
      expect(m, `tile ${id}`).toBeDefined();
      expect(m?.id).toBe(id);
    }
    const ids = Object.values(MATERIALS).map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('matches the hp column of GDD section 3.1', () => {
    expect(hpOf(DIRT)).toBe(1);
    expect(hpOf(PACKED)).toBe(2);
    expect(hpOf(GRAVEL)).toBe(2);
    expect(hpOf(HARD)).toBe(3);
    expect(hpOf(BIGROCK)).toBe(4);
    expect(hpOf(BEDROCK)).toBe(Infinity);
    expect(hpOf(GEM)).toBe(1);
    expect(hpOf(BOX)).toBe(1);
    expect(hpOf(TNT)).toBe(1);
    expect(hpOf(CRACKED)).toBe(1);
    expect(hpOf(HIDDEN)).toBe(1);
    expect(hpOf(EMPTY)).toBe(0);
  });

  it('throws at least six pieces from everything that breaks', () => {
    // GDD section 3.2 makes this a hard floor, not a target: fewer than six
    // pieces reads as a block vanishing rather than coming apart.
    for (const m of Object.values(MATERIALS)) {
      if (!Number.isFinite(m.hp)) continue;
      expect(m.debris, m.name).toBeGreaterThanOrEqual(T.JUICE.debrisMin);
    }
  });

  it('mixes piece sizes rather than throwing identical crumbs', () => {
    for (const m of Object.values(MATERIALS)) {
      const [lo, hi] = m.debrisSize;
      expect(hi, m.name).toBeGreaterThan(lo);
      expect(lo).toBeGreaterThan(0);
    }
  });

  it('shakes harder for harder things, and not at all for soil', () => {
    expect(materialOf(DIRT)?.shake).toBe(0);
    expect(materialOf(GRAVEL)?.shake).toBe(1);
    expect(materialOf(HARD)?.shake).toBe(1);
    // GDD section 3.2: crystal, TNT and boss are the top level.
    expect(materialOf(GEM)?.shake).toBe(2);
    expect(materialOf(TNT)?.shake).toBe(2);
    expect(T.JUICE.shake.length).toBe(3);
  });

  it('gives crystals and dynamite a flash colour and soil none', () => {
    expect(materialOf(GEM)?.flash).toBeTypeOf('number');
    expect(materialOf(TNT)?.flash).toBeTypeOf('number');
    expect(materialOf(DIRT)?.flash).toBeUndefined();
  });

  it('agrees with itself about what a bullet can get through', () => {
    for (const id of ALL_TILES) {
      expect(breakable(id)).toBe(!stopsShot(id));
    }
    expect(breakable(EMPTY)).toBe(false);
    expect(stopsShot(EMPTY)).toBe(false);
    expect(stopsShot(BEDROCK)).toBe(true);
  });

  it('leaves a used box behind rather than a hole', () => {
    // A ? block is still a floor after it is spent, which is what makes
    // choosing to shoot it a real decision.
    expect(materialOf(BOX)?.becomes).toBeDefined();
    expect(materialOf(HIDDEN)?.becomes).toBeDefined();
    expect(materialOf(DIRT)?.becomes).toBeUndefined();
  });

  it('breaks underfoot only where that is the point', () => {
    // Two, for opposite reasons: cracked ground is a trap you fall through,
    // and a bubble is a prize you can only get by landing on it. Anything else
    // gaining this would make floors untrustworthy.
    const stepBreakers = Object.values(MATERIALS).filter((m) => m.stepBreak);
    expect(stepBreakers.map((m) => m.name).sort()).toEqual(['bubble', 'cracked']);
  });

  it('hides only the hidden block', () => {
    const unseen = Object.values(MATERIALS).filter((m) => !m.visible);
    expect(unseen.map((m) => m.name)).toEqual(['hidden']);
  });

  it('gives dynamite the fuse GDD asks for', () => {
    expect(materialOf(TNT)?.fuse).toBe(0.4);
  });
});
