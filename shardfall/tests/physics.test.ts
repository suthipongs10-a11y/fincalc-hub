import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { DIRT, EMPTY, Grid } from '@/core/Grid';
import { moveX, moveY, overlaps, type Body } from '@/core/Physics';

/** A grid with the given rows filled solid, everything else open. */
function gridWith(solidRows: number[], rows = 12): Grid {
  const g = new Grid();
  for (let r = 0; r < rows; r++) {
    const row = new Uint8Array(T.COLS).fill(solidRows.includes(r) ? DIRT : EMPTY);
    row[0] = DIRT;
    row[T.COLS - 1] = DIRT;
    g.put(r, row);
  }
  return g;
}

const body = (x: number, y: number, vx = 0, vy = 0): Body => ({ x, y, w: 20, h: 24, vx, vy });

describe('Physics', () => {
  it('lands a falling body exactly on top of the tile', () => {
    const g = gridWith([5]);
    const b = body(100, 5 * T.TILE - 40, 0, 600);
    let grounded = false;
    for (let i = 0; i < 30 && !grounded; i++) grounded = moveY(b, g, 1 / 120);
    expect(grounded).toBe(true);
    expect(b.y + b.h).toBe(5 * T.TILE);
    expect(b.vy).toBe(0);
  });

  it('stops a rising body under a ceiling without grounding it', () => {
    const g = gridWith([2]);
    const b = body(100, 3 * T.TILE + 4, 0, -600);
    const grounded = moveY(b, g, 1 / 60);
    expect(grounded).toBe(false);
    expect(b.y).toBe(3 * T.TILE);
    expect(b.vy).toBe(0);
  });

  it('pushes a body out of the wall it walked into', () => {
    const g = gridWith([]);
    const b = body(T.TILE + 2, 100, -400);
    expect(moveX(b, g, 1 / 60)).toBe(true);
    expect(b.x).toBe(T.TILE);
    expect(b.vx).toBe(0);
  });

  it('lets a body slide down a wall instead of catching on it', () => {
    // X first, then Y: the body is pressed into the left wall and still falls.
    const g = gridWith([]);
    const b = body(T.TILE + 1, 100, -400, 300);
    moveX(b, g, 1 / 60);
    const before = b.y;
    moveY(b, g, 1 / 60);
    expect(b.y).toBeGreaterThan(before);
  });

  it('overlaps only when the boxes really intersect', () => {
    const a = body(0, 0);
    expect(overlaps(a, body(19, 0))).toBe(true);
    expect(overlaps(a, body(20, 0))).toBe(false);
    expect(overlaps(a, body(0, 24))).toBe(false);
    expect(overlaps(a, body(0, 23))).toBe(true);
  });
});
