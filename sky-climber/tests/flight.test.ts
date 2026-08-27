import { describe, expect, it } from 'vitest';
import { FLIGHT, T } from '@/config/tuning';
import { FIXED_DT, World } from '@/sim/world';
import { ASH_LEDGE_ID } from '@/sim/levelgen';
import { windAt } from '@/sim/wind';
import { maxOffsetFor, minReachDX, minReachWorstCase, windDriftFor } from '@/sim/physics';
import { createTrace, traceJump } from '@/sim/aim';
import type { Input } from '@/sim/types';

/** The sim keeps `hurt` private; a unit test is the one place that reaches in. */
function hurt(w: World): void {
  (w as unknown as { hurt(): void }).hurt();
}

function makeWorld(seed = 1) {
  return new World({ mode: 'infinity', seed, hearts: 5, diffOffsetM: 0, lavaMult: 1 });
}

/** Run the world for `seconds`, feeding the same input every tick. */
function run(w: World, seconds: number, input: Input = { dir: 0, held: false }): void {
  for (let t = 0; t < seconds; t += FIXED_DT) {
    w.step(FIXED_DT, input);
    w.drainEvents();
  }
}

describe('wind', () => {
  it('is calm below the opening height, so learning the jump is never fought', () => {
    const w = windAt(FLIGHT.windFromM * T.PX_PER_M - 1, 42);
    expect(w.ax).toBe(0);
    expect(w.ay).toBe(0);
  });

  it('is deterministic for a given height and seed', () => {
    const a = windAt(5000, 7);
    const b = windAt(5000, 7);
    expect(a).toEqual(b);
  });

  it('differs between seeds, so two runs are not the same sky', () => {
    const samples = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      let acc = '';
      for (let y = 1000; y < 6000; y += 460) {
        const s = windAt(y, seed);
        acc += `${s.ax.toFixed(0)},${s.ay.toFixed(0)};`;
      }
      samples.add(acc);
    }
    expect(samples.size).toBeGreaterThan(6);
  });

  it('crossfades between bands instead of switching on one pixel', () => {
    // The blend spans a WHOLE band, not its edge: at the start of band N the
    // sample is pure N, at its end pure N+1. So the two ends are the pure
    // values and the midpoint must sit between them. A hard switch would make
    // the guide jump as the player drifts across the seam.
    for (let seed = 1; seed < 60; seed++) {
      for (let band = 3; band < 14; band++) {
        const a = windAt(band * FLIGHT.windBand, seed);
        const b = windAt((band + 1) * FLIGHT.windBand, seed);
        if (Math.abs(a.ax - b.ax) < 60) continue;
        const mid = windAt((band + 0.5) * FLIGHT.windBand, seed);
        expect(mid.ax).toBeGreaterThan(Math.min(a.ax, b.ax) - 1);
        expect(mid.ax).toBeLessThan(Math.max(a.ax, b.ax) + 1);
        // And genuinely intermediate, not pinned to either end.
        expect(Math.abs(mid.ax - a.ax)).toBeGreaterThan(1);
        expect(Math.abs(mid.ax - b.ax)).toBeGreaterThan(1);
        return;
      }
    }
    throw new Error('no differing band pair found to test');
  });
});

describe('the trajectory guide agrees with the simulation', () => {
  it('traces the same wind the sim applies', () => {
    // The guide is the game's signature (CLAUDE.md §1). A guide that ignores a
    // force acting on the jump points at a landing the player will miss, which
    // is worse than showing nothing — so this is the contract that matters.
    const seed = 5;
    const still = traceJump(180, 4000, 200, 700, 7, 7, [], 200, FIXED_DT, createTrace());
    const windy = traceJump(180, 4000, 200, 700, 7, 7, [], 200, FIXED_DT, createTrace(), 0, seed);

    let sampled = false;
    for (let y = 4000; y < 4600; y += 60) {
      const s = windAt(y, seed);
      if (s.ax !== 0 || s.ay !== 0) sampled = true;
    }
    if (!sampled) return; // calm stretch for this seed; nothing to compare

    const a = still.points[still.count - 1];
    const b = windy.points[windy.count - 1];
    expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBeGreaterThan(1);
  });
});

describe('wings', () => {
  it('cap the fall speed, so a missed jump stops being fatal', () => {
    const w = makeWorld();
    w.player.wings = FLIGHT.wingTime;
    w.player.onGround = false;
    w.player.standingOn = -1;
    w.player.vy = -50;
    // Somewhere with nothing to land on, so the fall is not interrupted.
    w.player.y = 100000;
    run(w, 1.5);
    expect(w.player.vy).toBeGreaterThanOrEqual(-FLIGHT.wingFallCap - 1);
  });

  it('flap on a press, never on a hold', () => {
    const w = makeWorld();
    w.player.wings = FLIGHT.wingTime;
    w.player.onGround = false;
    w.player.standingOn = -1;
    w.player.y = 100000;
    w.player.vy = 0;

    // Holding must not fly: the hold is already the glide, and hold-to-fly
    // would let a player pin the screen and never come down.
    run(w, 1.2, { dir: 0, held: true });
    expect(w.player.vy).toBeLessThan(0);

    // A fresh press does.
    w.step(FIXED_DT, { dir: 0, held: false });
    w.drainEvents();
    w.step(FIXED_DT, { dir: 0, held: true });
    const events = w.drainEvents();
    expect(events.some((e) => e.t === 'flap')).toBe(true);
    // One tick of gravity has already been applied by the time this is read.
    expect(w.player.vy).toBeGreaterThan(FLIGHT.wingFlapVy - T.G * FIXED_DT - 1);
    expect(w.player.vy).toBeLessThanOrEqual(FLIGHT.wingFlapVy);
  });

  it('steer toward the side being touched', () => {
    const w = makeWorld();
    w.player.wings = FLIGHT.wingTime;
    w.player.onGround = false;
    w.player.standingOn = -1;
    w.player.y = 100000;
    w.player.x = T.W / 2;
    w.player.vx = 0;
    w.player.vy = 0;
    w.step(FIXED_DT, { dir: 1, held: true });
    w.drainEvents();
    expect(w.player.vx).toBeGreaterThan(0);
    expect(Math.abs(w.player.vx)).toBeLessThanOrEqual(T.VX_MAX);
  });

  it('tear off instead of costing a level', () => {
    const w = makeWorld();
    w.player.wings = FLIGHT.wingTime;
    w.player.level = 4;
    hurt(w);
    expect(w.player.wings).toBe(0);
    expect(w.player.level).toBe(4);
    expect(w.player.invuln).toBeGreaterThan(0);
  });
});

describe('balloon', () => {
  it('carries the player upward with no input at all', () => {
    const w = makeWorld();
    const y0 = w.player.y;
    w.player.balloon = FLIGHT.balloonTime;
    w.player.onGround = false;
    w.player.standingOn = -1;
    run(w, 1.5);
    expect(w.player.y).toBeGreaterThan(y0);
    expect(w.player.vy).toBeCloseTo(FLIGHT.balloonRise, -1);
  });

  it('pops instead of costing a level', () => {
    const w = makeWorld();
    w.player.balloon = FLIGHT.balloonTime;
    w.player.level = 3;
    hurt(w);
    expect(w.player.balloon).toBe(0);
    expect(w.player.level).toBe(3);
  });
});

describe('the ash ledge', () => {
  it('exists, spans the full width, and rides above the lava', () => {
    const w = makeWorld();
    run(w, 2);
    const ledge = w.platforms.find((p) => p.id === ASH_LEDGE_ID);
    expect(ledge).toBeDefined();
    expect(ledge!.x).toBe(0);
    expect(ledge!.w).toBe(T.W);
    expect(ledge!.y).toBeGreaterThan(w.lavaY);
    expect(ledge!.y - w.lavaY).toBeLessThan(200);
  });

  it('survives pruning, which a plain height sweep would delete', () => {
    const w = makeWorld();
    // Climb far enough that the prune sweep has run many times.
    w.player.y = 40000;
    run(w, 4);
    expect(w.platforms.some((p) => p.id === ASH_LEDGE_ID)).toBe(true);
  });

  it('catches a fall down the screen edge', () => {
    // The bug it exists for: the generator only builds upward and never
    // guarantees full-width coverage, so a fall down the far edge passed
    // everything and ended the run at full hearts.
    const w = makeWorld();
    w.player.x = 4;
    w.player.y = 3000;
    w.player.onGround = false;
    w.player.standingOn = -1;
    w.player.vx = 0;
    w.player.vy = -400;
    run(w, 12);
    expect(w.state).toBe('playing');
  });
});


describe('wind and the reachability contract', () => {
  // Wind acts on every jump, so the generator has to budget it the same way
  // the trajectory guide has to draw it. Both of these went in after the bot
  // gate found platforms it could not reach while every still-air unit test
  // still passed — the geometry was fine, the air was not.

  it('budgets crosswind drift by FLIGHT TIME, which is longest for a low gap', () => {
    // Counterintuitive and worth stating: the budget is largest for the
    // SHALLOWEST gap, not the tallest. `windDriftFor` is the worst case for the
    // maximum offset, which comes from a full-charge jump — and a full-charge
    // jump aimed at a platform only 60 px up sails far above it and spends the
    // longest in the air coming back down. Drift is ½at², so that jump drifts
    // most. Budgeting by height instead of time would under-protect exactly
    // the gaps that need it.
    const lowGap = windDriftFor(60);
    const highGap = windDriftFor(200);
    expect(lowGap).toBeGreaterThan(0);
    expect(lowGap).toBeGreaterThan(highGap);
  });

  it('treats an updraft as WIDENING the overhead dead zone, not shrinking it', () => {
    // The trap: an updraft feels like help, and it does add height — but it
    // also cancels part of gravity, so the flight lasts longer and VX_MIN
    // carries the player further sideways before they land. A platform placed
    // just overhead becomes unreachable, not easier.
    // Never narrower than still air, at any gap height...
    for (const dy of [60, 90, 130, 180]) {
      expect(minReachWorstCase(dy)).toBeGreaterThanOrEqual(minReachDX(dy));
    }
    // ...and meaningfully wider somewhere, or the budget is doing nothing. The
    // effect is strongest at shallow gaps, where the launch speed is already at
    // its floor and the updraft only buys flight time.
    const widened = [60, 70, 80, 100, 120].some(
      (dy) => minReachWorstCase(dy) > minReachDX(dy) * 1.15
    );
    expect(widened).toBe(true);
  });

  it('always has a width that opens a legal placement band', () => {
    // What the generator actually guarantees. It has two escapes when a band
    // comes out empty — lower the gap, and widen the platform — and widening is
    // the one that works once an updraft is involved, because an updraft puts a
    // floor under horizontal distance that lowering the gap cannot shift.
    //
    // So the contract is not "the first width tried leaves room", it is "some
    // width up to the maximum does". Asserting the former is what let five
    // unreachable placements past: the generator was adapting and the test was
    // checking the un-adapted case.
    for (let dy = T.GEN.dyMin; dy <= 180; dy += 5) {
      const drift = windDriftFor(dy);
      const far = maxOffsetFor(dy) - drift;
      let best = -Infinity;
      for (let w = T.GEN.wMin[1]; w <= T.GEN.wMax[0]; w += 5) {
        const near = minReachWorstCase(dy) - w / 2 + T.GEN.reachPad + drift;
        best = Math.max(best, far - Math.max(0, near));
      }
      // Real headroom: the generator still has to fit the previous platform's
      // half-width and patrol range inside whatever this leaves.
      expect(best).toBeGreaterThan(60);
    }
  });
});
