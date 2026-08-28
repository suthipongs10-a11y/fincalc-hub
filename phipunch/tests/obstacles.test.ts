import { describe, expect, it } from 'vitest';
import { OBSTACLES } from '@/config/obstacles';
import { SCENES } from '@/config/stages';
import { OBSTACLE, T } from '@/config/tuning';
import { Arena } from '@/core/Arena';

/**
 * Lane obstacles.
 *
 * The owner asked for many, and varied. "Varied" is the part worth testing:
 * twelve obstacles that all block the lane would pass a count and fail the
 * request, so each family is checked for the specific thing it does to the
 * lane, and the roster is checked for actually covering all four families.
 */

function arena(scene = 0): Arena {
  return new Arena({ seed: 5, characterKey: 'boxer', mountKey: 'buffalo', scene: SCENES[scene], difficulty: 0 });
}

const step = (a: Arena, s: number) => {
  for (let i = 0; i < s * 120; i++) a.update(1 / 120);
};

describe('the roster', () => {
  it('covers all four families', () => {
    const families = new Set(OBSTACLES.map((o) => o.family));
    expect(families).toEqual(new Set(['block', 'hazard', 'falling', 'veil']));
  });

  it('gives every obstacle its own rule', () => {
    const rules = OBSTACLES.map((o) => o.rule);
    expect(new Set(rules).size, 'two obstacles sharing a rule is one obstacle').toBe(rules.length);
  });

  it('starts the player with the legible ones and holds the rest back', () => {
    const first = OBSTACLES.filter((o) => o.scene === 1);
    expect(first.length).toBeGreaterThan(0);
    expect(first.length, 'scene 1 should not teach everything at once').toBeLessThan(5);
  });
});

describe('block: the lane backs up behind it', () => {
  it('holds a ghost, then lets it climb over', () => {
    const a = arena();
    a.spawnObstacle('jarwall', 1, 60);
    const e = a.spawnEnemy('sheet', 1, 120);
    step(a, 1.0);
    expect(e.x, 'it should be waiting behind the wall').toBeGreaterThan(60);
    expect(e.climb).toBeGreaterThan(0);
    step(a, OBSTACLE.climbTime + 0.5);
    expect(e.x, 'and then get over it').toBeLessThan(60);
  });

  it('breaking it opens the lane again', () => {
    const a = arena();
    const o = a.spawnObstacle('jarwall', 1, 60);
    a.spawnEnemy('sheet', 1, 120);
    a.strike(1);
    a.strike(1);
    expect(o.dead).toBe(true);
    const e = a.enemies[0];
    step(a, 0.6);
    expect(e.climb).toBe(0);
  });

  it('a cart runs you down if you leave it', () => {
    const a = arena(2);
    a.spawnObstacle('cart', 1, 120);
    step(a, 6);
    expect(a.hearts).toBeLessThan(T.HEARTS);
  });
});

describe('hazard: the lane works on worse terms', () => {
  it('fire pulls the strike edge in', () => {
    const a = arena(5);
    const clean = a.rangeOn(1);
    const o = a.spawnObstacle('hellfire', 1);
    o.on = true;
    expect(a.rangeOn(1)).toBe(clean - OBSTACLE.fireRangeLoss);
    // And only on its own side.
    expect(a.rangeOn(-1)).toBe(clean);
  });

  it('fire pulses rather than staying lit', () => {
    const a = arena(5);
    const o = a.spawnObstacle('hellfire', 1);
    const seen = new Set<boolean>();
    for (let i = 0; i < 120 * (OBSTACLE.hazardOn + OBSTACLE.hazardOff + 1); i++) {
      a.update(1 / 120);
      seen.add(o.on);
    }
    expect(seen, 'a hazard that is always on is a wall').toEqual(new Set([true, false]));
  });

  it('mud lengthens the whiff', () => {
    const clean = arena(1);
    clean.strike(1);
    const a = arena(1);
    const o = a.spawnObstacle('mud', 1);
    o.on = true;
    a.strike(1);
    expect(a.stun).toBeCloseTo(clean.stun + OBSTACLE.mudStunAdd, 5);
  });

  it('the gong is a free combo step, so a lane with one is never a whiff', () => {
    const a = arena();
    a.spawnObstacle('gong', 1, 40);
    a.strike(1);
    expect(a.combo).toBe(1);
    expect(a.stun).toBeLessThanOrEqual(0);
  });

  it('caltrops punish the ultimate you were saving', () => {
    const a = arena(5);
    const o = a.spawnObstacle('caltrop', 1);
    o.on = true;
    a.ult = 1;
    a.fireUlt(1);
    expect(a.hearts).toBeLessThan(T.HEARTS);
  });
});

describe('falling: a timer you answer or lose a heart', () => {
  it('a lantern that lands costs a heart', () => {
    const a = arena(2);
    a.spawnObstacle('lantern', 1);
    step(a, OBSTACLE.fallTime + 0.4);
    expect(a.hearts).toBe(T.HEARTS - 1);
  });

  it('breaking it in the air costs nothing', () => {
    const a = arena(2);
    const o = a.spawnObstacle('lantern', 1, 40);
    a.strike(1);
    expect(o.dead).toBe(true);
    step(a, OBSTACLE.fallTime + 0.4);
    expect(a.hearts).toBe(T.HEARTS);
  });

  it('a firecracker broken in the air clears the lane', () => {
    const a = arena(4);
    const o = a.spawnObstacle('firecracker', 1, 40);
    for (let i = 0; i < 4; i++) a.spawnEnemy('sheet', 1, 60 + i * 12);
    a.strike(1);
    expect(o.dead).toBe(true);
    expect(a.kills, 'the chain should have taken the lane with it').toBeGreaterThan(2);
  });
});

describe('veil: the lane lies to you', () => {
  it('smoke hides the approach but never the arrival', () => {
    /*
     * A hidden ghost is not a legal target, so a veil that reached into the
     * strike box would be asking the player to answer something the game
     * refuses to show them. It hides what is walking in — you cannot count
     * what is coming — and lets go the moment a ghost is close enough to hit.
     */
    const a = arena(3);
    a.spawnObstacle('incense', 1, 120);
    const far = a.spawnEnemy('sheet', 1, 150);
    const near = a.spawnEnemy('sheet', 1, 40);
    a.update(1 / 120);
    expect(far.hidden, 'the approach is hidden').toBe(true);
    expect(near.hidden, 'the arrival is not').toBe(false);
    a.strike(1);
    expect(near.dead, 'and the one in the box can be answered').toBe(true);
  });

  it('a hidden ghost cannot be hit, and swinging at it is a whiff', () => {
    const a = arena(3);
    a.spawnObstacle('incense', 1, 120);
    const e = a.spawnEnemy('sheet', 1, 150);
    a.update(1 / 120);
    expect(e.hidden).toBe(true);
    a.strike(1);
    expect(e.dead).toBe(false);
    expect(a.stun).toBeGreaterThan(0);
  });

  it('a mirror puts a ghost there that is not', () => {
    const a = arena(3);
    a.spawnObstacle('mirror', 1, 60);
    step(a, 6);
    const illusion = a.enemies.find((e) => e.illusion);
    expect(illusion, 'the mirror should have shown something').toBeDefined();
  });

  it('an illusion cannot touch you, however long you ignore it', () => {
    // Unhittable and harmful at the same time is the one combination a lane
    // must never produce: there would be no legal answer to it.
    const a = arena(3);
    const ghost = a.spawnEnemy('sheet', 1, 40);
    ghost.illusion = true;
    step(a, 4);
    expect(a.hearts).toBe(T.HEARTS);
    expect(ghost.dead, 'it should simply dissolve').toBe(true);
  });

  it('striking an illusion is a whiff, and it stops fooling you twice', () => {
    const a = arena(3);
    const ghost = a.spawnEnemy('sheet', 1, 30);
    ghost.illusion = true;
    a.strike(1);
    expect(a.stun).toBeGreaterThan(0);
    expect(a.kills).toBe(0);
    expect(ghost.dead).toBe(true);
  });
});
