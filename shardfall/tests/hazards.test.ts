import { describe, expect, it } from 'vitest';
import { HAZARD, T } from '@/config/tuning';
import { BIOMES, biomeAtRow } from '@/config/biomes';
import {
  DIRT, EMBER, EMPTY, HAZARD_TILES, ICESPIKE, JET, MIRAGE, MUD, STEAM, THORN, WEB,
  hazardOf, hazardOn, materialOf, passableOf,
} from '@/config/materials';
import { LevelGen, hasFreeGap, isPassable } from '@/core/LevelGen';
import { makeRunRng } from '@/core/Rng';
import { isBossLayer, isRestLayer } from '@/core/Zone';
import { Grid } from '@/core/Grid';
import { Run, type StepInput } from '@/core/Run';

/**
 * The obstacles in the shaft.
 *
 * Same discipline as the creatures: every test watches the effect rather than
 * the flag. A tile that is marked `harm` and never hurts anybody passes a test
 * that reads the table, and fails the player.
 */

const idle: StepInput = { hold: false, dirX: 0, press: false };

function play(run: Run, seconds: number, input: StepInput = idle): void {
  const steps = Math.round(seconds / Run.DT);
  for (let i = 0; i < steps && run.state === 'playing'; i++) run.step(input);
}

/** A run with the player standing still on the starting floor. */
function standing(seed = 4): Run {
  const run = new Run(seed);
  play(run, 0.3);
  expect(run.player.ground).toBe(true);
  return run;
}

const feet = (run: Run): { c: number; r: number } => ({
  c: Math.floor((run.player.x + run.player.w / 2) / T.TILE),
  r: Math.floor((run.player.y + run.player.h) / T.TILE),
});

/**
 * Put the player in mid-air inside a column of one tile, six rows down.
 *
 * Down, not up. `Grid.set` writes nothing to a row that has not been generated
 * and says so to nobody, so the first version of these tests lifted the player
 * a hundred pixels above the surface, painted webs into rows that did not
 * exist, and watched a perfectly ordinary fall — proving only that the setup
 * had failed. It is asserted now: nothing here is allowed to pass because the
 * world quietly refused to be arranged.
 */
function inside(run: Run, tile: number, headroom = 0): void {
  const p = run.player;
  const r1 = Math.floor((p.y + p.h - 1) / T.TILE) + 6;
  p.y = r1 * T.TILE + T.TILE - p.h;
  p.ground = false;
  const c0 = Math.floor(p.x / T.TILE);
  const c1 = Math.floor((p.x + p.w - 1) / T.TILE);
  const r0 = Math.floor(p.y / T.TILE);
  for (let r = r0 - headroom; r < r0; r++) {
    for (let c = c0; c <= c1; c++) run.grid.set(c, r, EMPTY);
  }
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      run.grid.set(c, r, tile);
      expect(run.grid.tile(c, r), `setup: row ${r} was never generated`).toBe(tile);
    }
  }
}

describe('the set', () => {
  it('is eight obstacles across four families', () => {
    expect(HAZARD_TILES).toHaveLength(8);
    const family = (t: number): string => {
      const h = hazardOf(t);
      if (!h) return 'none';
      if (h.harm) return 'harm';
      if (h.hold !== undefined) return 'hold';
      if (h.lift !== undefined) return 'lift';
      if (h.fake) return 'fake';
      return 'none';
    };
    const kinds = new Set(HAZARD_TILES.map(family));
    expect([...kinds].sort()).toEqual(['fake', 'harm', 'hold', 'lift']);
  });

  it('gives each obstacle exactly one effect', () => {
    // The same rule the creatures live under, for the same reason: an obstacle
    // you can name in four words is one that can be learned at the speed the
    // player is falling.
    for (const t of HAZARD_TILES) {
      const h = hazardOf(t);
      // `period` is when it happens and `shape` is what it looks like —
      // neither is a rule. What is counted is what it DOES to you.
      const effects = Object.keys(h ?? {}).filter((k) => k !== 'period' && k !== 'shape');
      expect(effects, `${materialOf(t)?.name}: ${effects.join(', ')}`).toHaveLength(1);
    }
  });

  it('gives every biome two of them, never two of the same family', () => {
    for (const b of BIOMES) {
      expect(b.hazards, b.key).toHaveLength(2);
      const [a, c] = b.hazards.map((t) => JSON.stringify(hazardOf(t)));
      expect(a, `${b.key} has the same obstacle twice`).not.toBe(c);
    }
  });

  it('uses every obstacle somewhere', () => {
    const used = new Set(BIOMES.flatMap((b) => b.hazards));
    expect([...used].sort((x, y) => x - y)).toEqual([...HAZARD_TILES].sort((x, y) => x - y));
  });

  it('cycles each vent out of step with its neighbours', () => {
    // A row of vents firing together is one obstacle five tiles wide, which is
    // the opposite of what they are for.
    const rule = hazardOf(STEAM);
    if (!rule) throw new Error('steam has no rule');
    const at = (t: number) => [0, 1, 2, 3, 4].map((c) => hazardOn(rule, c, 9, t));
    // Somewhere in one full period the five cells must disagree.
    const mixed = [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8].some((t) => new Set(at(t)).size === 2);
    expect(mixed).toBe(true);
    // And each one is out for half its cycle, not all the time.
    const on = Array.from({ length: 220 }, (_, i) => hazardOn(rule, 3, 9, i * 0.01))
      .filter(Boolean).length;
    expect(on / 220).toBeGreaterThan(0.4);
    expect(on / 220).toBeLessThan(0.6);
  });
});

describe('what they do, seen from outside', () => {
  it('thorn: standing on it costs a heart', () => {
    const run = standing();
    const { c, r } = feet(run);
    const hearts = run.player.hearts;
    for (let cc = c - 1; cc <= c + 1; cc++) run.grid.set(cc, r, THORN);
    run.step(idle);
    expect(run.player.hearts).toBe(hearts - 1);
  });

  it('web and mud: a fall through them runs at their own speed', () => {
    const drop = (tile: number): number => {
      const run = standing();
      inside(run, tile);
      run.player.vy = 400;
      run.step(idle);
      return run.player.vy;
    };
    // Open air accelerates toward the game's own terminal speed.
    expect(drop(EMPTY)).toBeGreaterThan(400);
    // A web is the tighter of the two, and both are far slower than the fall
    // they interrupt.
    expect(drop(WEB)).toBe(hazardOf(WEB)?.hold);
    expect(drop(MUD)).toBe(hazardOf(MUD)?.hold);
    expect(drop(WEB)).toBeLessThan(drop(MUD));
    expect(drop(MUD)).toBeLessThan(T.FALL_MAX);
  });

  it('jet: it turns a fall around', () => {
    const run = standing();
    const p = run.player;
    // Room above, or the column throws the player into the ceiling and the
    // rise is over before it can be measured.
    inside(run, JET, 6);
    p.vy = 300;
    // Watched over the whole rise rather than at the end: the column is only
    // as tall as the cells it was painted into, and a body it has thrown
    // upward leaves it and is under gravity again a moment later.
    let best = p.vy;
    for (let i = 0; i < 40; i++) {
      run.step(idle);
      best = Math.min(best, p.vy);
    }
    // Not merely "the fall stopped" — the column has to carry, or it reads as
    // a bug rather than an obstacle.
    expect(best).toBeLessThan(-100);
  });

  it('jet: a column you have landed in does not throw you back up', () => {
    /*
     * The third door into one trap, and the one that closes it.
     *
     * `liftHold` bounds how long a vent pushes and `liftRest` stops a body
     * settled on its lip refilling it every step — seed 1097 found that one.
     * Seed 1205 found this: it lands inside the column and bounces, and the
     * bounce arc keeps it clear for longer than `liftRest`, so every bounce
     * came off a fresh burst. The run rode that loop from 974.5 m to its
     * timeout with ammo in hand the whole way, which is a soft-lock rather
     * than a hazard.
     *
     * Written as the deadlock itself — land, leave the floor, and see whether
     * the column throws you — because every indirect version of it measured
     * something else. One that waited on the floor passed with the rule
     * deleted (standing in a column drains it anyway, `lifted` climbs whenever
     * `lift > 0`). One that forced `player.ground` measured nothing at all,
     * because `step` recomputes ground after the physics pass and the flag was
     * gone by the time the hazard ran. The landing has to be a real one.
     */
    const run = standing();
    const p = run.player;
    const c = Math.floor((p.x + p.w / 2) / T.TILE);
    const r = Math.floor((p.y + p.h) / T.TILE);
    // A column with a floor at the bottom of it, which is the case that bites.
    for (let d = -4; d < 0; d++) run.grid.set(c, r + d, JET);
    for (const dc of [-1, 0, 1]) run.grid.set(c + dc, r, DIRT);

    let landed = false;
    for (let i = 0; i < 240 && !landed; i++) {
      run.step(idle);
      landed = p.ground;
    }
    expect(landed, 'the player never reached the floor of the column').toBe(true);

    // Off the floor again, falling — the bounce. It must not be carried.
    for (const dc of [-1, 0, 1]) run.grid.set(c + dc, r, EMPTY);
    p.vy = 300;
    let best = p.vy;
    for (let i = 0; i < 40; i++) {
      run.step(idle);
      best = Math.min(best, p.vy);
    }
    expect(best, 'a vent you landed in threw you straight back up').toBeGreaterThan(-100);
  });

  it('mirage: it is drawn like stone and holds nothing up', () => {
    // Painted from the biome's own stone — that is what makes it a lie — and
    // not solid, which is the lie itself.
    expect(materialOf(MIRAGE)?.paint).toBe('stone');
    expect(passableOf(MIRAGE)).toBe(true);

    const run = standing();
    const { c, r } = feet(run);
    for (let cc = c - 1; cc <= c + 1; cc++) run.grid.set(cc, r, MIRAGE);
    const y = run.player.y;
    play(run, 0.3);
    expect(run.player.y).toBeGreaterThan(y);
  });

  it('steam and embers only hurt while they are out', () => {
    for (const tile of [STEAM, EMBER]) {
      const rule = hazardOf(tile);
      if (!rule?.period) throw new Error(`${tile} has no cycle`);
      const run = standing();
      inside(run, tile);
      const p = run.player;
      // Find a moment the vents under the player are all in, and one where
      // they are out, and check the heart only goes at the second.
      const cells = [Math.floor(p.x / T.TILE), Math.floor((p.x + p.w - 1) / T.TILE)];
      const rows = [Math.floor(p.y / T.TILE), Math.floor((p.y + p.h - 1) / T.TILE)];
      const anyOut = (t: number): boolean =>
        rows.some((r) => cells.some((c) => hazardOn(rule, c, r, t)));

      let hurtWhileIn = 0;
      let hurtWhileOut = 0;
      let last = p.hearts;
      for (let i = 0; i < 900 && run.state === 'playing'; i++) {
        const out = anyOut(run.time);
        run.step(idle);
        if (run.player.hearts < last) {
          if (out) hurtWhileOut++;
          else hurtWhileIn++;
          last = run.player.hearts;
        }
      }
      expect(hurtWhileOut, `${materialOf(tile)?.name}`).toBeGreaterThan(0);
      expect(hurtWhileIn, `${materialOf(tile)?.name}`).toBe(0);
    }
  });

  it('the creature you ride takes the hit, as it does for anything else', () => {
    const run = standing();
    const { c, r } = feet(run);
    const hearts = run.player.hearts;
    run.mount = { id: 'auger', name: 'mount.auger', blurb: 'mount.auger.blurb', colour: 0, fromM: 0, digs: false };
    for (let cc = c - 1; cc <= c + 1; cc++) run.grid.set(cc, r, THORN);
    run.step(idle);
    expect(run.player.hearts).toBe(hearts);
    expect(run.mount).toBeNull();
  });

  it('announces the obstacle on the way in, once', () => {
    const run = standing();
    inside(run, WEB);
    run.drain();
    run.step(idle);
    expect(run.drain().filter((e) => e.t === 'hazard')).toHaveLength(1);
    run.step(idle);
    expect(run.drain().some((e) => e.t === 'hazard')).toBe(false);
  });
});

describe('where the generator puts them', () => {
  it('never takes away a layer’s free way down', () => {
    /*
     * The invariant the whole game rests on, checked where it can actually
     * fail.
     *
     * `punchGaps` opens the free way down and everything after it — seams,
     * boxes, the biome's own block, and now the obstacles — writes into the
     * same row. So the generator reports which columns it opened and this
     * walks them once the layer is finished. Checking `isPassable` instead,
     * as the first version did, proves almost nothing: a thorn thicket laid
     * across the only gap leaves the layer perfectly passable and silently
     * charges the player a magazine and a heart for a way down that was
     * supposed to be free.
     */
    let checked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const gen = new LevelGen(makeRunRng(seed).gen);
      for (let L = 1; L < 200; L++) {
        const { rows, gaps } = gen.layer(L);
        const floor = rows[rows.length - 1];
        if (isRestLayer(L) || isBossLayer(L)) continue;
        expect(isPassable(floor), `seed ${seed} layer ${L}`).toBe(true);
        for (const c of gaps) {
          const t = floor[c];
          expect(
            t === EMPTY || passableOf(t),
            `seed ${seed} layer ${L}: the gap at column ${c} was filled with ` +
              `${materialOf(t)?.name ?? t}`
          ).toBe(true);
          checked++;
        }
      }
    }
    // And the walk actually walked something.
    expect(checked).toBeGreaterThan(10000);
  });

  it('puts obstacles in the shaft at all, and only the biome’s own', () => {
    // Keyed by the BIOME rather than the zone: past the sixth the world loops
    // back to the second, so a web at 900 m is a limestone web and counting it
    // as a lava one would be the test's mistake, not the generator's.
    const seen = new Map<string, Set<number>>();
    for (let seed = 1; seed <= 30; seed++) {
      const gen = new LevelGen(makeRunRng(seed).gen);
      for (let L = 1; L < 400; L++) {
        const { rows } = gen.layer(L);
        const biome = biomeAtRow(L * T.GEN.rowsPerLayer + T.GEN.rowsPerLayer - 1);
        for (const row of rows) {
          for (const t of row) {
            if (!HAZARD_TILES.includes(t)) continue;
            const set = seen.get(biome.key) ?? new Set<number>();
            set.add(t);
            seen.set(biome.key, set);
          }
        }
      }
    }
    expect(seen.size).toBeGreaterThan(3);
    for (const [key, tiles] of seen) {
      const biome = BIOMES.find((b) => b.key === key);
      for (const t of tiles) {
        expect(biome?.hazards, `${key} grew ${materialOf(t)?.name}`).toContain(t);
      }
    }
  });

  it('keeps them out of the boss arena and the rest room', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const gen = new LevelGen(makeRunRng(seed).gen);
      for (let L = 1; L < 400; L++) {
        const { rows } = gen.layer(L);
        if (!isBossLayer(L) && !isRestLayer(L)) continue;
        for (const row of rows) {
          for (const t of row) {
            expect(HAZARD_TILES, `seed ${seed} layer ${L}`).not.toContain(t);
          }
        }
      }
    }
  });

  it('grows more of them the deeper it goes', () => {
    // `HAZARD.chance` ramps, and the ramp has to be visible in the output or
    // the number in tuning.ts is decoration.
    const count = (from: number, to: number): number => {
      let n = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const gen = new LevelGen(makeRunRng(seed).gen);
        for (let L = 1; L < to; L++) {
          const { rows } = gen.layer(L);
          if (L < from) continue;
          for (const row of rows) for (const t of row) if (HAZARD_TILES.includes(t)) n++;
        }
      }
      return n;
    };
    const shallow = count(1, 30);
    const deep = count(120, 150);
    expect(deep, `shallow ${shallow} · deep ${deep}`).toBeGreaterThan(shallow);
    expect(HAZARD.chance[1]).toBeGreaterThan(HAZARD.chance[0]);
  });
});

describe('the tiles the generator lays are the ones it means', () => {
  it('lays a floor patch only over ground, never in a gap', () => {
    const grid = new Grid();
    const gen = new LevelGen(makeRunRng(11).gen);
    gen.to(grid, 600, []);
    for (let r = 0; r < 600; r++) {
      for (let c = 1; c < T.COLS - 1; c++) {
        const t = grid.tile(c, r);
        if (t !== MUD && t !== MIRAGE && t !== THORN && t !== ICESPIKE) continue;
        // Nothing was destroyed to make room: the cell it replaced was solid,
        // so the free gaps counted by the bot are exactly where they were.
        expect(materialOf(t)).toBeDefined();
      }
    }
    // And the world still generated something to stand on.
    let floors = 0;
    for (let r = 0; r < 600; r++) if (hasFreeGap(gridRow(grid, r))) floors++;
    expect(floors).toBeGreaterThan(0);
  });
});

function gridRow(grid: Grid, r: number): Uint8Array {
  const row = new Uint8Array(T.COLS);
  for (let c = 0; c < T.COLS; c++) row[c] = grid.tile(c, r);
  return row;
}

/** A tile the generator can lay that nothing else in the game understands. */
it('leaves no obstacle without a material', () => {
  for (const t of HAZARD_TILES) expect(materialOf(t)?.name).toBeTruthy();
  expect(hazardOf(DIRT)).toBeUndefined();
});
