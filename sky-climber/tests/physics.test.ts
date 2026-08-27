import { describe, expect, it } from 'vitest';
import { T, DY_LIMIT } from '@/config/tuning';
import {
  isReachable,
  launch,
  lavaSpeed,
  maxOffsetFor,
  minOffsetFor,
  minReachDX,
  reachDX,
  sampleTrajectory,
  timeToHeight,
} from '@/sim/physics';

describe('launch', () => {
  it('maps charge 0 and 1 to the tuned endpoints', () => {
    expect(launch(0)).toEqual({ vx: T.VX_MIN, vy: T.VY_MIN });
    expect(launch(1)).toEqual({ vx: T.VX_MAX, vy: T.VY_MAX });
  });

  it('clamps out-of-range charge instead of extrapolating', () => {
    expect(launch(-5)).toEqual(launch(0));
    expect(launch(9)).toEqual(launch(1));
  });

  it('is monotonic in charge', () => {
    let prev = launch(0);
    for (let p = 0.05; p <= 1; p += 0.05) {
      const cur = launch(p);
      expect(cur.vy).toBeGreaterThan(prev.vy);
      expect(cur.vx).toBeGreaterThan(prev.vx);
      prev = cur;
    }
  });
});

describe('reachability maths', () => {
  it('caps rise at VY_MAX^2 / 2G', () => {
    expect(DY_LIMIT).toBeCloseTo(235.11, 1);
    expect(timeToHeight(DY_LIMIT + 1)).toBe(0);
  });

  it('uses the descending root, giving a usable horizontal reach', () => {
    // The ascending root would give ~58px here; the descending one ~290px.
    expect(reachDX(130)).toBeGreaterThan(250);
    expect(maxOffsetFor(130)).toBeGreaterThan(200);
  });

  it('shrinks the allowed offset as the gap grows', () => {
    expect(maxOffsetFor(60)).toBeGreaterThan(maxOffsetFor(130));
    expect(maxOffsetFor(130)).toBeGreaterThan(maxOffsetFor(215));
  });

  it('rejects gaps at or above the physical ceiling', () => {
    expect(isReachable(0, DY_LIMIT)).toBe(false);
    expect(isReachable(100, DY_LIMIT)).toBe(false);
  });

  it('has a lower usable ceiling than the physical one', () => {
    // Physics says a full charge rises 235px. But clearing 235px needs a nearly
    // full charge, which also flings you ~173px sideways, while the safe
    // horizontal budget at that height is only ~128px. So the tallest gap that
    // still has ANY legal landing band is well below the raw ceiling.
    const usable = (dy: number) => minOffsetFor(dy, 0) <= maxOffsetFor(dy);
    expect(usable(200)).toBe(true);
    expect(usable(210)).toBe(false);
    expect(DY_LIMIT).toBeGreaterThan(230);
  });

  it('rejects a platform stacked straight overhead', () => {
    // VX_MIN is 140 px/s, so no jump is ever vertical: there is always a dead
    // zone directly above the player. A generator that ignores this produces
    // platforms that look fine on paper and cannot be reached in the game.
    expect(minReachDX(0)).toBeGreaterThan(40);
    expect(minReachDX(130)).toBeGreaterThan(80);
    expect(isReachable(0, 130, 100)).toBe(false);
    expect(isReachable(minOffsetFor(130, 100) + 1, 130, 100)).toBe(true);
  });

  it('leaves a usable band between the minimum and maximum offset', () => {
    for (const dy of [60, 90, 120, 150]) {
      expect(minOffsetFor(dy, 100)).toBeLessThan(maxOffsetFor(dy));
    }
  });

  it('agrees with a simulated full-charge jump', () => {
    // A full-charge jump must actually reach the offset the generator allows.
    for (const dy of [60, 100, 130, 180, 215]) {
      const allowed = maxOffsetFor(dy);
      const { vx, vy } = launch(1);
      const path = sampleTrajectory(0, 0, vx, vy, 400, 1 / 240);
      let landedX = -1;
      for (let i = 1; i < path.length; i++) {
        if (path[i - 1].y >= dy && path[i].y < dy) {
          landedX = path[i].x;
          break;
        }
      }
      expect(landedX).toBeGreaterThan(allowed);
    }
  });
});

describe('lava', () => {
  it('starts at LAVA_BASE and caps at base + max bonus', () => {
    expect(lavaSpeed(0)).toBe(T.LAVA_BASE);
    expect(lavaSpeed(100000)).toBe(T.LAVA_BASE + T.LAVA_MAX_BONUS);
  });

  it('reaches the cap exactly where the ramp runs out', () => {
    const capM = T.LAVA_MAX_BONUS / T.LAVA_PER_M;
    expect(lavaSpeed(capM)).toBeCloseTo(T.LAVA_BASE + T.LAVA_MAX_BONUS, 6);
    expect(lavaSpeed(capM - 1)).toBeLessThan(T.LAVA_BASE + T.LAVA_MAX_BONUS);
  });

  it('stays below a perfect climb rate for the whole first 500 m', () => {
    // The balance invariant behind the ramp. Measured over 1000 bot runs, an
    // optimally-played climb averages ~90 px/s; while the lava is faster than
    // that, no amount of skill can gain ground and every run ends at the same
    // height. It is allowed to win eventually — that is the endgame — but not
    // before the player has seen most of the game.
    for (let m = 0; m <= 500; m += 25) expect(lavaSpeed(m)).toBeLessThan(90);
  });

  it('scales with the stage multiplier', () => {
    expect(lavaSpeed(0, 0.5)).toBeCloseTo(T.LAVA_BASE * 0.5, 6);
  });
});
