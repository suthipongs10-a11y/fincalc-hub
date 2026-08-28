import { describe, expect, it } from 'vitest';
import { T, PROTO } from '@/config/tuning';
import { DIRT, EMPTY, Grid } from '@/core/Grid';
import { stompable, updateEnemy, type Enemy, type EnemyKind } from '@/core/Enemy';

function ledgeGrid(fromCol: number, toCol: number, row: number): Grid {
  const g = new Grid();
  for (let r = 0; r < 12; r++) {
    const cells = new Uint8Array(T.COLS).fill(EMPTY);
    if (r === row) for (let c = fromCol; c <= toCol; c++) cells[c] = DIRT;
    g.put(r, cells);
  }
  return g;
}

const make = (kind: EnemyKind, x: number, y: number, vx: number): Enemy => ({
  kind, x, y,
  w: kind === 'bat' ? PROTO.batSize.w : PROTO.enemySize.w,
  h: kind === 'bat' ? PROTO.batSize.h : PROTO.enemySize.h,
  vx, vy: 0, hp: 1, alive: true, ph: 0, by: y,
});

describe('Enemy', () => {
  it('turns a walker around at the edge of its ledge', () => {
    // Without this a walker marches off the platform on its first step and the
    // floor rows the generator works so hard on stay empty.
    const row = 6;
    const g = ledgeGrid(3, 7, row);
    const e = make('walker', 3 * T.TILE, row * T.TILE - PROTO.enemySize.h, 60);
    for (let i = 0; i < 600; i++) updateEnemy(e, g, 1 / 120, i / 120);
    expect(e.x).toBeGreaterThanOrEqual(3 * T.TILE - 1);
    expect(e.x + e.w).toBeLessThanOrEqual(8 * T.TILE + 1);
  });

  it('drops a walker onto the ledge and stops it there', () => {
    const row = 6;
    const g = ledgeGrid(1, T.COLS - 2, row);
    const e = make('walker', 100, row * T.TILE - 200, 0);
    for (let i = 0; i < 400; i++) updateEnemy(e, g, 1 / 120, 0);
    expect(e.y + e.h).toBe(row * T.TILE);
    expect(e.vy).toBe(0);
  });

  it('keeps a bat between the two walls', () => {
    const g = ledgeGrid(1, 1, 11);
    const e = make('bat', T.TILE * 2, 100, 400);
    for (let i = 0; i < 2000; i++) updateEnemy(e, g, 1 / 120, i / 120);
    expect(e.x).toBeGreaterThanOrEqual(T.TILE);
    expect(e.x + e.w).toBeLessThanOrEqual(T.W - T.TILE);
  });

  it('makes a bat hover around its line rather than fall', () => {
    const g = ledgeGrid(1, 1, 11);
    const e = make('bat', 100, 200, 0);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < 500; i++) {
      updateEnemy(e, g, 1 / 120, i / 120);
      lo = Math.min(lo, e.y);
      hi = Math.max(hi, e.y);
    }
    expect(hi - lo).toBeCloseTo(PROTO.batBob.amp * 2, 0);
    expect((lo + hi) / 2).toBeCloseTo(200, 0);
  });

  it('marks the spiked kind as the one you cannot land on', () => {
    expect(stompable(make('walker', 0, 0, 0))).toBe(true);
    expect(stompable(make('bat', 0, 0, 0))).toBe(true);
    expect(stompable(make('spiky', 0, 0, 0))).toBe(false);
  });
});
