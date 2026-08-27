import { beforeEach, describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { FIXED_DT, World } from '@/sim/world';
import type { Input, RunConfig } from '@/sim/types';
import { MemoryStorage, setStorage } from '@/systems/storage';
import { clearSaveCache } from '@/systems/save';

const HOLD: Input = { dir: 1, held: true };
const IDLE: Input = { dir: 0, held: false };

const cfg = (over: Partial<RunConfig> = {}): RunConfig => ({
  mode: 'infinity',
  seed: 42,
  hearts: 3,
  diffOffsetM: 0,
  lavaMult: 1,
  ...over,
});

/** Run the sim for `seconds`, feeding the same input every tick. */
function run(w: World, seconds: number, input: Input = IDLE): void {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps && w.state === 'playing'; i++) w.step(FIXED_DT, input);
}

beforeEach(() => {
  setStorage(new MemoryStorage());
  clearSaveCache();
});

describe('startup', () => {
  it('starts the player standing on the ground platform', () => {
    const w = new World(cfg());
    expect(w.player.onGround).toBe(true);
    expect(w.player.hearts).toBe(3);
    expect(w.maxMetres).toBe(0);
  });

  it('starts the lava a full rubber-band gap below, not on top of the player', () => {
    const w = new World(cfg());
    expect(w.player.y - w.lavaY).toBeCloseTo(T.H * T.LAVA_RUBBERBAND_GAP, 0);
  });
});

describe('charging and jumping', () => {
  it('charges while held and launches on release', () => {
    const w = new World(cfg());
    run(w, 0.4, HOLD);
    expect(w.player.charging).toBe(true);
    expect(w.player.charge).toBeGreaterThan(0.4);
    w.drainEvents();
    w.step(FIXED_DT, IDLE);
    const jumped = w.drainEvents().find((e) => e.t === 'jump');
    expect(jumped).toBeTruthy();
    expect(w.player.onGround).toBe(false);
    expect(w.player.vy).toBeGreaterThan(T.VY_MIN);
  });

  it('caps the charge at CHARGE_TIME', () => {
    const w = new World(cfg());
    run(w, 3, HOLD);
    expect(w.player.charge).toBe(1);
  });

  it('cannot charge in mid-air', () => {
    const w = new World(cfg());
    run(w, 0.8, HOLD);
    w.step(FIXED_DT, IDLE);
    run(w, 0.2, HOLD);
    expect(w.player.charging).toBe(false);
  });

  it('bounces off the screen edges', () => {
    const w = new World(cfg());
    run(w, 0.8, { dir: 1, held: true });
    w.step(FIXED_DT, IDLE);
    let bounced = false;
    for (let i = 0; i < 400 && w.state === 'playing'; i++) {
      w.step(FIXED_DT, IDLE);
      if (w.drainEvents().some((e) => e.t === 'wall')) bounced = true;
    }
    expect(bounced).toBe(true);
    expect(w.player.x).toBeGreaterThanOrEqual(0);
    expect(w.player.x).toBeLessThanOrEqual(T.W);
  });
});

describe('lava', () => {
  it('rises and eventually ends the run', () => {
    const w = new World(cfg());
    const start = w.lavaY;
    run(w, 2);
    expect(w.lavaY).toBeGreaterThan(start);
    run(w, 120);
    expect(w.state).toBe('dead');
    expect(w.cause).toBe('lava');
  });

  it('rubber-bands so a fast climber cannot leave it behind', () => {
    const w = new World(cfg());
    w.player.y = 5000;
    run(w, 0.2);
    expect(w.player.y - w.lavaY).toBeLessThanOrEqual(T.H * T.LAVA_RUBBERBAND_GAP + 1);
  });
});

describe('revive', () => {
  it('is available once, restores a heart and pushes the lava back', () => {
    const w = new World(cfg());
    run(w, 200);
    expect(w.state).toBe('dead');
    expect(w.canRevive).toBe(true);
    expect(w.revive()).toBe(true);
    expect(w.state).toBe('playing');
    expect(w.player.hearts).toBe(1);
    expect(w.player.y - w.lavaY).toBeCloseTo(T.H * T.LAVA_RUBBERBAND_GAP, 0);
    expect(w.canRevive).toBe(false);
    run(w, 200);
    expect(w.revive()).toBe(false);
  });
});

describe('stage mode', () => {
  it('clears when the goal height is reached', () => {
    const w = new World(cfg({ mode: 'stage', goalM: 5, lavaMult: 0.2 }));
    w.player.y = 60; // 6 m
    run(w, FIXED_DT * 2);
    expect(w.state).toBe('cleared');
  });

  it('applies the stage lava multiplier', () => {
    const slow = new World(cfg({ lavaMult: 0.5 }));
    const fast = new World(cfg({ lavaMult: 2 }));
    const s0 = slow.lavaY;
    const f0 = fast.lavaY;
    run(slow, 1);
    run(fast, 1);
    expect(fast.lavaY - f0).toBeCloseTo((slow.lavaY - s0) * 4, 0);
  });
});

describe('determinism', () => {
  it('produces an identical run for the same seed and inputs', () => {
    const a = new World(cfg({ seed: 777 }));
    const b = new World(cfg({ seed: 777 }));
    for (let i = 0; i < 2000; i++) {
      const input: Input = { dir: i % 200 < 100 ? 1 : -1, held: i % 90 < 60 };
      a.step(FIXED_DT, input);
      b.step(FIXED_DT, input);
      a.drainEvents();
      b.drainEvents();
    }
    expect([a.player.x, a.player.y, a.coins, a.maxMetres]).toEqual([
      b.player.x, b.player.y, b.coins, b.maxMetres,
    ]);
  });
});

describe('timestep', () => {
  it('ignores a huge delta so a backgrounded tab cannot fast-forward the lava', () => {
    const w = new World(cfg());
    const before = w.lavaY;
    w.step(30, IDLE); // 30 seconds in one frame
    // The accumulator caps at 0.25s, so at most a quarter second of lava rise.
    expect(w.lavaY - before).toBeLessThan(T.LAVA_BASE * 0.3);
  });
});
