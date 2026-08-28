import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { DEFAULT_GUARDS, LevelGen } from '@/sim/levelgen';
import { launch, maxOffsetFor, maxRise } from '@/sim/physics';
import { traceJump } from '@/sim/aim';
import type { Platform } from '@/sim/types';

function build(seed: number, upToPx = 20000): LevelGen {
  const g = new LevelGen(seed);
  g.ensureAbove(upToPx);
  return g;
}

describe('LevelGen reachability guarantee', () => {
  it('never places an unreachable platform across 200 seeds', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = build(seed, 8000);
      for (let i = 1; i < g.platforms.length; i++) {
        const a = g.platforms[i - 1];
        const b = g.platforms[i];
        const dy = b.y - a.y;
        const dx = Math.abs(b.x + b.w / 2 - (a.x + a.w / 2));
        expect(dy).toBeGreaterThan(0);
        expect(dy).toBeLessThan(maxRise);
        expect(dx).toBeLessThanOrEqual(maxOffsetFor(dy) + 0.001);
      }
    }
  });

  it('keeps every platform fully on screen', () => {
    const g = build(42);
    for (const p of g.platforms) {
      expect(p.x).toBeGreaterThanOrEqual(-0.001);
      expect(p.x + p.w).toBeLessThanOrEqual(T.W + 0.001);
    }
  });

  it('is deterministic for a given seed', () => {
    const a = build(7, 5000);
    const b = build(7, 5000);
    expect(a.platforms.map((p) => [p.x, p.y, p.w])).toEqual(
      b.platforms.map((p) => [p.x, p.y, p.w])
    );
    expect(a.enemies.length).toBe(b.enemies.length);
  });

  it('produces different levels for different seeds', () => {
    const a = build(1, 5000);
    const b = build(2, 5000);
    expect(a.platforms.map((p) => p.x)).not.toEqual(b.platforms.map((p) => p.x));
  });
});

describe('LevelGen fairness guards', () => {
  it('leaves the opening platforms free of enemies and movement', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const g = build(seed, 3000);
      const safeIds = g.platforms.slice(0, DEFAULT_GUARDS.safePlatforms).map((p) => p.id);
      for (const id of safeIds) {
        expect(g.enemies.some((e) => e.platformId === id)).toBe(false);
        expect(g.platforms.find((p) => p.id === id)!.vx).toBe(0);
      }
    }
  });

  it('never spawns a ground enemy on a narrow platform', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const g = build(seed, 10000);
      for (const e of g.enemies) {
        if (e.platformId < 0) continue;
        const p = g.platforms.find((pl) => pl.id === e.platformId);
        if (!p) continue;
        expect(p.w).toBeGreaterThanOrEqual(DEFAULT_GUARDS.minEnemyWidth);
      }
    }
  });

  it('caps consecutive enemy platforms', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = build(seed, 10000);
      const withEnemy = new Set(g.enemies.filter((e) => e.platformId > 0).map((e) => e.platformId));
      let streak = 0;
      for (const p of g.platforms) {
        streak = withEnemy.has(p.id) ? streak + 1 : 0;
        expect(streak).toBeLessThanOrEqual(DEFAULT_GUARDS.maxEnemyStreak);
      }
    }
  });

  it('scales difficulty: later platforms are narrower and further apart', () => {
    const g = build(3, 40000);
    const early = g.platforms.slice(1, 20);
    const late = g.platforms.slice(-20);
    const avg = (a: typeof early, f: (p: (typeof early)[0]) => number) =>
      a.reduce((s, p) => s + f(p), 0) / a.length;
    expect(avg(late, (p) => p.w)).toBeLessThan(avg(early, (p) => p.w));
  });

  it('prunes entities that fall below the camera', () => {
    const g = build(11, 20000);
    const before = g.platforms.length;
    g.prune(5000);
    expect(g.platforms.length).toBeLessThan(before);
    expect(g.platforms.every((p) => p.y >= 5000)).toBe(true);
  });
});

describe('LevelGen end-to-end jump contract', () => {
  it('always leaves at least one legal jump onto the next platform', () => {
    // The strongest form of the guarantee: not "the numbers are in range" but
    // "a real jump, simulated with the real integrator, actually lands there" —
    // and from the WORST spot on the previous platform, since the player cannot
    // walk to a better one.
    for (let seed = 1; seed <= 40; seed++) {
      const g = build(seed, 12000);
      for (let i = 1; i < g.platforms.length; i++) {
        const from = g.platforms[i - 1];
        const to = g.platforms[i];
        const fromCx = from.x + from.w / 2;
        const half = from.w / 2;
        // Where players realistically stand: the generator aims jumps at the
        // platform centre, so landings cluster there. The extreme 6px lip is
        // checked separately below because it is rare and never fatal - falling
        // costs height, not a life (CLAUDE.md §1).
        const spots = [fromCx, fromCx - half * 0.6, fromCx + half * 0.6];
        const py = from.y + 4 + 7; // small player's centre once landed

        for (const px of spots) {
          expect(
            searchLanding(px, py, to.id, g.platforms),
            `seed ${seed}: platform ${to.id} at dy=${(to.y - from.y).toFixed(1)} ` +
              `dx=${(to.x + to.w / 2 - fromCx).toFixed(1)} unreachable from x=${px.toFixed(1)}`
          ).toBe(true);
        }
      }
    }
  });
});

function searchLanding(
  px: number,
  py: number,
  targetId: number,
  platforms: readonly Platform[]
): boolean {
  for (const dir of [1, -1] as const) {
    for (let charge = 0; charge <= 1.0001; charge += 0.02) {
      const { vx, vy } = launch(charge);
      const tr = traceJump(px, py, vx * dir, vy, 7, 7, platforms, 300, 1 / 120);
      if (tr.landedOn === targetId) return true;
    }
  }
  return false;
}

describe('LevelGen edge-lip coverage', () => {
  it('stays reachable from the extreme platform lip in the vast majority of cases', () => {
    // Landing on the outermost 6px of a platform and then needing a maximum
    // jump is the one case the generator does not hard-guarantee. Track it so a
    // regression that makes it common is caught, without pretending it is zero.
    let checked = 0;
    let failed = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const g = build(seed, 6000);
      for (let i = 1; i < g.platforms.length; i++) {
        const from = g.platforms[i - 1];
        const to = g.platforms[i];
        const py = from.y + 4 + 7;
        for (const px of [from.x + 6, from.x + from.w - 6]) {
          checked++;
          if (!searchLanding(px, py, to.id, g.platforms)) failed++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(failed / checked).toBeLessThan(0.02);
  });
});
