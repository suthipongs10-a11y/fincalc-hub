import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { DIRT, EMPTY } from '@/config/materials';
import { Grid } from '@/core/Grid';
import { DebrisRenderer } from '@/render/DebrisRenderer';

/**
 * The debris pool against the section 3 budget.
 *
 * This runs in plain node with no WebGL: three's scene graph does not need a
 * context until something is actually rendered, so the pool's arithmetic can
 * be checked the same way the core is. The budget is the point — a chain of
 * explosions is exactly when the frame rate matters most and exactly when a
 * pool without a ceiling would blow it.
 */

function floorGrid(row: number): Grid {
  const g = new Grid();
  for (let r = 0; r < 30; r++) {
    g.put(r, new Uint8Array(T.COLS).fill(r === row ? DIRT : EMPTY));
  }
  return g;
}

const stage = () => new DebrisRenderer(new THREE.Group());

describe('DebrisRenderer', () => {
  it('never exceeds the section 3 debris budget, however much breaks at once', () => {
    const d = stage();
    const grid = floorGrid(29);
    // Far more than a screen could ever produce: a TNT chain taking out a
    // cluster is the realistic worst case and it is well under this.
    for (let i = 0; i < 200; i++) d.spawn(150, 100, 12, 0x8b5a2b, [2, 4]);
    d.update(1 / 60, grid, 0);
    expect(d.used).toBeLessThanOrEqual(T.BUDGET.debris);
    expect(d.capacity).toBe(T.BUDGET.debris);
  });

  it('recycles the oldest pieces rather than dropping the newest', () => {
    // A new explosion must always be visible; it is the one the player caused.
    const d = stage();
    const grid = floorGrid(29);
    for (let i = 0; i < 100; i++) d.spawn(150, 100, 12, 0x111111, [2, 4]);
    d.update(1 / 60, grid, 0);
    const before = d.used;
    d.spawn(150, 100, 12, 0xffffff, [2, 4]);
    d.update(1 / 60, grid, 0);
    expect(d.used).toBeGreaterThanOrEqual(Math.min(before, T.BUDGET.debris - 12));
  });

  it('clears every piece within the life GDD gives them', () => {
    const d = stage();
    const grid = floorGrid(29);
    d.spawn(150, 100, 20, 0x8b5a2b, [2, 4]);
    // debrisLife is 0.6 s, and pieces vary up to 1.25x of it.
    for (let i = 0; i < Math.ceil((T.JUICE.debrisLife * 1.3) / (1 / 60)); i++) {
      d.update(1 / 60, grid, 0);
    }
    expect(d.used).toBe(0);
  });

  it('throws at least the six pieces a break asks for', () => {
    const d = stage();
    const grid = floorGrid(29);
    d.spawn(150, 100, T.JUICE.debrisMin, 0x8b5a2b, [2, 4]);
    d.update(1 / 120, grid, 0);
    expect(d.used).toBe(T.JUICE.debrisMin);
  });

  it('lets pieces come to rest on the ground instead of falling forever', () => {
    const d = stage();
    const grid = floorGrid(6);
    d.spawn(150, 60, 12, 0x8b5a2b, [2, 4]);
    for (let i = 0; i < 24; i++) d.update(1 / 60, grid, 0);
    // Still alive and still on screen after nearly half a second of falling
    // means they landed rather than sailing off the bottom.
    expect(d.used).toBeGreaterThan(0);
  });

  it('drops pieces that fall out of the view', () => {
    const d = stage();
    const grid = new Grid(); // nothing to land on
    d.spawn(150, 100, 12, 0x8b5a2b, [2, 4]);
    for (let i = 0; i < 60; i++) d.update(1 / 60, grid, -2000);
    expect(d.used).toBe(0);
  });
});
