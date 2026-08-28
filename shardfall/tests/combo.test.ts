import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { rewardAt } from '@/core/Combo';

describe('Combo rewards', () => {
  it('pays each tier exactly once, at the count itself', () => {
    expect(rewardAt(T.COMBO.gems)).toBe('gems');
    expect(rewardAt(T.COMBO.ammo)).toBe('ammo');
    expect(rewardAt(T.COMBO.heart)).toBe('heart');
    expect(rewardAt(T.COMBO.gems + 1)).toBeNull();
    expect(rewardAt(T.COMBO.heart + 1)).toBeNull();
  });

  it('pays nothing below the first tier', () => {
    for (let i = 0; i < T.COMBO.gems; i++) expect(rewardAt(i)).toBeNull();
  });

  it('escalates: money, then firepower, then survival', () => {
    expect(T.COMBO.gems).toBeLessThan(T.COMBO.ammo);
    expect(T.COMBO.ammo).toBeLessThan(T.COMBO.heart);
  });
});
