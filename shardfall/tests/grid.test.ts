import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { DIRT, EMPTY, Grid, BEDROCK } from '@/core/Grid';

const rowOf = (fill: number): Uint8Array => new Uint8Array(T.COLS).fill(fill);

describe('Grid', () => {
  it('treats both edge columns as solid without storing them', () => {
    const g = new Grid();
    g.put(0, rowOf(EMPTY));
    expect(g.tile(0, 0)).toBe(BEDROCK);
    expect(g.tile(T.COLS - 1, 0)).toBe(BEDROCK);
    expect(g.tile(-5, 0)).toBe(BEDROCK);
    expect(g.tile(T.COLS + 5, 0)).toBe(BEDROCK);
  });

  it('reads an ungenerated row as empty, not as a collision', () => {
    const g = new Grid();
    expect(g.tile(3, 999)).toBe(EMPTY);
    expect(g.solid(3, 999)).toBe(false);
  });

  it('tracks the deepest row generated', () => {
    const g = new Grid();
    g.put(0, rowOf(EMPTY));
    g.put(7, rowOf(EMPTY));
    expect(g.maxRow).toBe(7);
  });

  it('writes only into rows that exist', () => {
    const g = new Grid();
    g.put(1, rowOf(EMPTY));
    g.set(3, 1, DIRT);
    g.set(3, 2, DIRT); // no such row — must not throw or resurrect it
    expect(g.tile(3, 1)).toBe(DIRT);
    expect(g.has(2)).toBe(false);
  });

  it('drops rows above the prune line', () => {
    const g = new Grid();
    for (let r = 0; r < 10; r++) g.put(r, rowOf(DIRT));
    g.prune(6);
    expect(g.size).toBe(4);
    expect(g.has(5)).toBe(false);
    expect(g.has(6)).toBe(true);
  });
});
