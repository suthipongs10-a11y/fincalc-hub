import { describe, expect, it } from 'vitest';
import { T, PLACEMENT } from '@/config/tuning';
import { ENEMY_KEYS } from '@/config/enemies';
import { BEDROCK, BIGROCK, BOX, EMPTY, GEM, HIDDEN, REST, TNT } from '@/config/materials';
import { Grid } from '@/core/Grid';
import { difficultyAt, hasFreeGap, isPassable, LevelGen } from '@/core/LevelGen';
import { isBossLayer, isRestLayer } from '@/core/Zone';
import { Rng } from '@/core/Rng';
import type { Enemy } from '@/core/Enemy';

const PER = T.GEN.rowsPerLayer;
const FLOOR = PER - 1;

/** Generate `n` layers and hand back every row, plus what spawned. */
function layers(seed: number, n: number): { rows: Uint8Array[][]; spawns: Enemy[] } {
  const gen = new LevelGen(new Rng(seed));
  const rows: Uint8Array[][] = [];
  const spawns: Enemy[] = [];
  for (let L = 0; L < n; L++) {
    const out = gen.layer(L);
    rows.push(out.rows);
    spawns.push(...out.spawns);
  }
  return { rows, spawns };
}

const count = (rows: Uint8Array[][], tile: number): number =>
  rows.flat().reduce((n, row) => n + row.reduce((m, t) => m + (t === tile ? 1 : 0), 0), 0);

/** A layer filled wall to wall on every row is a dirt cluster. */
function isCluster(layer: Uint8Array[]): boolean {
  const solidPerRow = layer.map((r) => r.slice(1, T.COLS - 1).filter((t) => t !== EMPTY).length);
  return solidPerRow.slice(0, FLOOR).every((n) => n >= PLACEMENT.cluster.width);
}

describe('LevelGen', () => {
  it('generates the same cave from the same seed', () => {
    const a = layers(2024, 120).rows.flat().map((r) => Array.from(r));
    const b = layers(2024, 120).rows.flat().map((r) => Array.from(r));
    expect(a).toEqual(b);
  });

  it('opens the run with a shaft and one solid floor', () => {
    const [first] = layers(5, 1).rows;
    for (let i = 0; i < FLOOR; i++) {
      for (let c = 1; c < T.COLS - 1; c++) expect(first[i][c]).toBe(EMPTY);
    }
    for (let c = 1; c < T.COLS - 1; c++) expect(first[FLOOR][c]).not.toBe(EMPTY);
  });

  it('always leaves a way down that costs no ammunition', () => {
    // The one invariant the whole generator exists to protect. Dirt clusters
    // are the deliberate exception, and GDD section 3.3 names them as such.
    const { rows } = layers(1234, 3000);
    let checked = 0;
    let clusters = 0;
    let rests = 0;
    rows.forEach((layer, L) => {
      if (L === 0) return;
      // A rest room is sealed on purpose: the player stops there, and the way
      // on opens when they choose it.
      if (isRestLayer(L)) {
        rests++;
        expect(layer[FLOOR].every((t, c) => c === 0 || c === T.COLS - 1 || t === REST)).toBe(true);
        return;
      }
      if (isCluster(layer)) {
        clusters++;
        expect(isPassable(layer[FLOOR]), `cluster ${L} cannot be dug through`).toBe(true);
        return;
      }
      checked++;
      expect(hasFreeGap(layer[FLOOR]), `layer ${L} has no free way down`).toBe(true);
    });
    expect(rests).toBeGreaterThan(200);
    expect(checked).toBeGreaterThan(2000);
    expect(clusters).toBeGreaterThan(200);
  });

  it('never opens a hole in either wall', () => {
    for (const row of layers(77, 500).rows.flat()) {
      expect(row[0]).toBe(BEDROCK);
      expect(row[T.COLS - 1]).toBe(BEDROCK);
    }
  });

  it('ramps difficulty from the surface to 200 m and then holds', () => {
    expect(difficultyAt(0)).toBe(0);
    expect(difficultyAt(Math.round((200 * T.PX_PER_M) / T.TILE))).toBeCloseTo(1, 2);
    expect(difficultyAt(100000)).toBe(1);
  });

  it('only ever spawns enemies that exist in the roster', () => {
    const keys = new Set(layers(31, 800).spawns.map((e) => e.key));
    expect(keys.size).toBeGreaterThan(6);
    for (const k of keys) expect(ENEMY_KEYS, k).toContain(k);
  });

  it('lays crystals in seams, not as scattered singles', () => {
    // A lone crystal is a pixel; a seam is something you decide to go after.
    const { rows } = layers(9, 600);
    let seams = 0;
    let singles = 0;
    for (const row of rows.flat()) {
      let run = 0;
      for (let c = 1; c < T.COLS; c++) {
        if (row[c] === GEM) run++;
        else {
          if (run === 1) singles++;
          if (run >= 2) seams++;
          run = 0;
        }
      }
    }
    expect(seams).toBeGreaterThan(0);
    expect(seams).toBeGreaterThan(singles);
  });

  it('puts a ? block on roughly every other layer', () => {
    /*
     * Averaged over ten seeds, and that is the fix rather than a detail.
     *
     * One seed against a 0.6 threshold was a coin flip: measured across ten,
     * the rate is 60.1% and the spread is 112 to 125 of 200 attempts — seed 11
     * happens to be the worst of them. Every unrelated change that shifted the
     * seeded stream flipped this test, twice in one session, and each time it
     * looked like a regression in whatever had just changed.
     *
     * The claim is about `qEvery`, not about seed 11. It cannot reach 200
     * because boss layers, rest layers and cluster layers return before the
     * floor is decorated at all.
     */
    const n = 400;
    const seeds = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
    const rate =
      seeds.reduce((sum, seed) => sum + count(layers(seed, n).rows, BOX), 0) /
      seeds.length /
      (n / T.GEN.qEvery);
    expect(rate, `? blocks on ${(rate * 100).toFixed(1)}% of attempts`).toBeGreaterThan(0.55);
    expect(rate).toBeLessThanOrEqual(1);
  });

  it('hides blocks in open air, never in the floor', () => {
    const { rows } = layers(13, 600);
    let found = 0;
    rows.forEach((layer) => {
      layer.forEach((row, i) => {
        for (const t of row) {
          if (t !== HIDDEN) continue;
          found++;
          // In the floor it would just be a block; the point is that it hangs
          // in space the player believes is empty.
          expect(i).toBeLessThan(FLOOR);
        }
      });
    });
    expect(found).toBeGreaterThan(50);
  });

  it('puts more dynamite in the shaft the deeper it goes', () => {
    /*
     * This used to assert the opposite — that dynamite exists ONLY in the mine,
     * the biome whose special rule it is. That was true and it was the problem:
     * measured, the shaft held 0.00 TNT a layer from 400 m down, so when the
     * owner asked for more bombs in the deep game there were none to have more
     * of. `PROTO.deepTnt` now places it at every depth, and the mine keeps its
     * own denser roll on top.
     *
     * Compared shallow against deep rather than counted, because the count is a
     * number to re-tune and the RULE is that it climbs.
     */
    const { rows: shallow } = layers(17, 60);
    const { rows: deep } = layers(17, 900);
    const perLayer = (r: Uint8Array[][]) => count(r, TNT) / r.length;
    const near = perLayer(shallow.slice(20));
    const far = perLayer(deep.slice(600));
    expect(far, `shallow ${near.toFixed(3)} vs deep ${far.toFixed(3)}`).toBeGreaterThan(near * 1.5);
    expect(far, 'no dynamite deep at all').toBeGreaterThan(0.05);
  });

  it('builds big rocks two wide and two tall', () => {
    const { rows } = layers(23, 800);
    let boulders = 0;
    for (const layer of rows) {
      for (let c = 1; c < T.COLS - 2; c++) {
        if (layer[FLOOR][c] === BIGROCK && layer[FLOOR][c + 1] === BIGROCK) {
          // The rock sits ON the floor, so the row above carries it too —
          // unless a gap swallowed part of it, which is allowed.
          boulders++;
        }
      }
    }
    expect(boulders).toBeGreaterThan(20);
  });

  it('digs a wall of soil across every layer occasionally', () => {
    const { rows } = layers(41, 400);
    const at: number[] = [];
    rows.forEach((layer, L) => {
      if (L > 0 && isCluster(layer)) at.push(L);
    });
    expect(at.length).toBeGreaterThan(20);
    for (let i = 1; i < at.length; i++) {
      const gap = at[i] - at[i - 1];
      // The schedule counts layers, so the gap is never shorter than it.
      expect(gap, `gap after layer ${at[i - 1]}`).toBeGreaterThanOrEqual(T.GEN.bigClusterEvery[0]);
      // It can be longer, though, and that is not the schedule slipping: a
      // rest room or a boss arena takes its layer for itself, so a cluster
      // that came due inside one waits for the next layer that can hold it.
      // A boss band is seven layers deep, which is longer than the schedule
      // itself — subtract what could not have held a cluster and what is left
      // is the interval being tested.
      let skipped = 0;
      for (let L = at[i - 1] + 1; L < at[i]; L++) {
        if (isRestLayer(L) || isBossLayer(L)) skipped++;
      }
      expect(gap - skipped, `gap after layer ${at[i - 1]}`).toBeLessThanOrEqual(
        T.GEN.bigClusterEvery[1]
      );
    }
  });

  it('fills a grid on demand without skipping rows', () => {
    const grid = new Grid();
    new LevelGen(new Rng(3)).to(grid, 200, []);
    expect(grid.maxRow).toBeGreaterThanOrEqual(200);
    for (let r = 0; r <= 200; r++) expect(grid.has(r), `row ${r}`).toBe(true);
  });
});
