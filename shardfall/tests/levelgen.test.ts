import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { EMPTY, Grid, STONE } from '@/core/Grid';
import { difficultyAt, genRow, genTo } from '@/core/LevelGen';
import { Rng } from '@/core/Rng';

const FLOOR_PHASE = T.GEN.rowsPerLayer - 1;

describe('LevelGen', () => {
  it('generates the same cave from the same seed', () => {
    const a = new Grid();
    const b = new Grid();
    genTo(a, 400, new Rng(2024), []);
    genTo(b, 400, new Rng(2024), []);
    for (let r = 0; r <= 400; r++) {
      expect(Array.from(a.row(r) ?? []), `row ${r}`).toEqual(Array.from(b.row(r) ?? []));
    }
  });

  it('opens the run with a shaft and one solid floor', () => {
    const rng = new Rng(5);
    for (let r = 0; r < 3; r++) {
      const { row } = genRow(r, rng);
      for (let c = 1; c < T.COLS - 1; c++) expect(row[c]).toBe(EMPTY);
    }
    const { row } = genRow(3, rng);
    for (let c = 1; c < T.COLS - 1; c++) expect(row[c]).not.toBe(EMPTY);
  });

  it('always leaves a way down through every floor row', () => {
    // This is the property `npm run bot` exists to defend: gaps are punched
    // after the fill, so no floor can seal the shaft.
    const rng = new Rng(1234);
    let floors = 0;
    for (let r = 4; r < 4000; r++) {
      const { row } = genRow(r, rng);
      if (r % T.GEN.rowsPerLayer !== FLOOR_PHASE) continue;
      floors++;
      const gap = Array.from(row.slice(1, T.COLS - 1)).some((t) => t === EMPTY);
      expect(gap, `floor row ${r} has no gap`).toBe(true);
    }
    expect(floors).toBeGreaterThan(900);
  });

  it('never opens a hole in either wall', () => {
    const rng = new Rng(77);
    for (let r = 0; r < 2000; r++) {
      const { row } = genRow(r, rng);
      expect(row[0]).toBe(STONE);
      expect(row[T.COLS - 1]).toBe(STONE);
    }
  });

  it('ramps difficulty from the surface to 200 m and then holds', () => {
    expect(difficultyAt(0)).toBe(0);
    expect(difficultyAt(Math.round((200 * T.PX_PER_M) / T.TILE))).toBeCloseTo(1, 2);
    expect(difficultyAt(100000)).toBe(1);
  });

  it('spawns more enemies deeper down', () => {
    // Sample ONE row many times rather than a band of rows. Difficulty is
    // already pinned at 1 by row 84 (200 m), so any window wider than that is
    // almost entirely at full difficulty and the two ends look identical —
    // which is exactly the false negative this test first produced.
    const rate = (row: number): number => {
      const rng = new Rng(9);
      let n = 0;
      for (let i = 0; i < 4000; i++) n += genRow(row, rng).spawns.length;
      return n / 4000;
    };
    const shallow = rate(7); // ~17 m, difficulty 0.08
    const deep = rate(4003); // difficulty 1
    expect(deep).toBeGreaterThan(shallow * 2);
  });

  it('only ever spawns the three kinds the prototype has', () => {
    const rng = new Rng(31);
    const kinds = new Set<string>();
    for (let r = 0; r < 3000; r++) for (const e of genRow(r, rng).spawns) kinds.add(e.kind);
    expect([...kinds].sort()).toEqual(['bat', 'spiky', 'walker']);
  });
});
