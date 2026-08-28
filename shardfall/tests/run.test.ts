import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { Run, type StepInput } from '@/core/Run';
import { genTo } from '@/core/LevelGen';
import { EMPTY } from '@/core/Grid';

const idle: StepInput = { hold: false, dirX: 0, press: false };
const dig: StepInput = { hold: true, dirX: 0, press: false };

function play(run: Run, seconds: number, input: StepInput | ((i: number) => StepInput)): void {
  const steps = Math.round(seconds / Run.DT);
  for (let i = 0; i < steps && run.state === 'playing'; i++) {
    run.step(typeof input === 'function' ? input(i) : input);
  }
}

describe('Run', () => {
  it('starts the player standing on the first floor', () => {
    const run = new Run(1);
    play(run, 0.2, idle);
    expect(run.player.ground).toBe(true);
    expect(run.player.y + run.player.h).toBe(T.TILE * 3);
  });

  it('drowns a player who does nothing', () => {
    const run = new Run(1);
    play(run, 40, idle);
    expect(run.state).toBe('over');
    expect(run.drain().some((e) => e.t === 'gameover' && e.reason === 'water')).toBe(true);
  });

  it('digs downward while the boots are held', () => {
    const run = new Run(3);
    // Jump first: the boots only fire in the air.
    play(run, 0.2, idle);
    run.step({ hold: true, dirX: 0, press: true });
    play(run, 6, dig);
    expect(run.dug).toBeGreaterThan(0);
    expect(run.depth).toBeGreaterThan(0);
  });

  it('replays identically from the same seed and the same inputs', () => {
    const script = (i: number): StepInput => ({
      hold: i % 200 < 120,
      dirX: i % 400 < 150 ? 1 : i % 400 < 300 ? -1 : 0,
      press: i % 200 === 0,
    });
    const a = new Run(20260828);
    const b = new Run(20260828);
    play(a, 25, script);
    play(b, 25, script);
    expect({ depth: a.depth, gems: a.gems, dug: a.dug, x: a.player.x, y: a.player.y }).toEqual({
      depth: b.depth,
      gems: b.gems,
      dug: b.dug,
      x: b.player.x,
      y: b.player.y,
    });
  });

  it('generates the same cave no matter how the player plays it', () => {
    // The daily seed depends on this: level generation draws from its own
    // stream, so firing an extra magazine cannot reshape the ground below.
    const busy = new Run(99);
    const still = new Run(99);
    play(busy, 12, (i) => ({ hold: true, dirX: i % 100 < 50 ? 1 : -1, press: i % 60 === 0 }));
    play(still, 12, idle);
    genTo(busy.grid, 400, busy.rng.gen, []);
    genTo(still.grid, 400, still.rng.gen, []);
    for (const r of [350, 375, 400]) {
      expect(Array.from(busy.grid.row(r) ?? []), `row ${r}`).toEqual(
        Array.from(still.grid.row(r) ?? [])
      );
    }
  });

  it('reports a jump when the press lands on the ground', () => {
    const run = new Run(5);
    play(run, 0.2, idle);
    run.drain();
    run.step({ hold: true, dirX: 0, press: true });
    expect(run.drain().some((e) => e.t === 'jump')).toBe(true);
    expect(run.player.vy).toBeLessThan(0);
  });

  it('hands the magazine back on landing', () => {
    const run = new Run(11);
    play(run, 0.2, idle);
    run.step({ hold: true, dirX: 0, press: true });
    play(run, 0.6, dig);
    expect(run.player.ammo).toBeLessThan(run.player.ammoMax);
    play(run, 4, idle);
    if (run.player.ground) expect(run.player.ammo).toBe(run.player.ammoMax);
  });

  it('keeps the grid from growing without bound', () => {
    const run = new Run(13);
    play(run, 60, (i) => ({ hold: true, dirX: 0, press: i % 240 === 0 }));
    // Rows above the water are dropped; the live window is a screen or two.
    expect(run.grid.size).toBeLessThan(200);
  });

  it('empties the event list when drained', () => {
    const run = new Run(2);
    play(run, 1, idle);
    expect(run.drain().length).toBeGreaterThan(0);
    expect(run.drain()).toEqual([]);
  });

  it('leaves a hole where a block was broken', () => {
    const run = new Run(17);
    play(run, 0.2, idle);
    run.step({ hold: true, dirX: 0, press: true });
    play(run, 3, dig);
    const broken = run
      .drain()
      .filter((e) => e.t === 'break')
      .map((e) => (e.t === 'break' ? [e.c, e.r] : [0, 0]));
    expect(broken.length).toBeGreaterThan(0);
    for (const [c, r] of broken) expect(run.grid.tile(c, r)).toBe(EMPTY);
  });
});
