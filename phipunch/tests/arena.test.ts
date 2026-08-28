import { beforeEach, describe, expect, it } from 'vitest';
import { SCENES } from '@/config/stages';
import { T } from '@/config/tuning';
import { Arena } from '@/core/Arena';
import type { Side } from '@/core/types';

/**
 * The fight rules, checked against the prototype's behaviour rather than
 * against themselves. Every number quoted here comes from CLAUDE.md §5.
 */

function arena(over: Partial<{ characterKey: string; mountKey: string; difficulty: number }> = {}): Arena {
  return new Arena({
    seed: 1,
    characterKey: over.characterKey ?? 'boxer',
    mountKey: over.mountKey ?? 'buffalo',
    scene: SCENES[0],
    difficulty: over.difficulty ?? 0,
  });
}

/** Run the sim for a while at the real step. */
function run(a: Arena, seconds: number): void {
  const dt = 1 / 120;
  for (let t = 0; t < seconds; t += dt) a.update(dt);
}

describe('striking', () => {
  let a: Arena;
  beforeEach(() => {
    a = arena();
  });

  it('kills a one-hit ghost inside the box', () => {
    a.spawnEnemy('sheet', 1, T.RANGE - 10);
    a.strike(1);
    expect(a.enemies[0].dead).toBe(true);
    expect(a.kills).toBe(1);
    expect(a.combo).toBe(1);
  });

  it('does not reach a ghost outside the box', () => {
    a.spawnEnemy('sheet', 1, T.RANGE + 20);
    a.strike(1);
    expect(a.enemies[0].dead).toBe(false);
  });

  it('does not reach across to the other lane', () => {
    a.spawnEnemy('sheet', -1, 20);
    a.strike(1);
    expect(a.enemies[0].dead).toBe(false);
    expect(a.stun).toBeCloseTo(T.MISS_STUN, 5);
  });

  it('a whiff stuns for exactly MISS_STUN and breaks the combo', () => {
    a.spawnEnemy('sheet', 1, T.RANGE - 10);
    a.strike(1);
    expect(a.combo).toBe(1);
    a.strike(1); // nothing left on that side
    expect(a.combo).toBe(0);
    expect(a.stun).toBeCloseTo(T.MISS_STUN, 5);
  });

  it('a strike during the stun does nothing at all', () => {
    a.strike(1); // whiff, now stunned
    a.spawnEnemy('sheet', 1, 20);
    a.strike(1);
    expect(a.enemies[0].dead, 'the stun has to actually cost you').toBe(false);
  });

  it('knocks a tough ghost back instead of killing it', () => {
    const e = a.spawnEnemy('preta', 1, 30);
    a.strike(1);
    expect(e.dead).toBe(false);
    expect(e.hp).toBe(2);
    expect(e.x).toBeCloseTo(30 + T.KNOCK, 5);
  });

  it('hitting a villager costs a heart', () => {
    a.spawnEnemy('villager', 1, 20);
    a.strike(1);
    expect(a.hearts).toBe(T.HEARTS - 1);
    expect(a.combo).toBe(0);
  });

  it('hitting a healer gives one back', () => {
    a.hearts = 1;
    a.spawnEnemy('nurse', 1, 20);
    a.strike(1);
    expect(a.hearts).toBe(2);
  });

  it('a healer cannot push you over the maximum', () => {
    a.spawnEnemy('nurse', 1, 20);
    a.strike(1);
    expect(a.hearts).toBe(T.HEARTS);
  });
});

describe('ghosts arriving', () => {
  it('costs a heart when one reaches you', () => {
    const a = arena();
    a.spawnEnemy('sheet', 1, 40);
    run(a, 3);
    expect(a.hearts).toBe(T.HEARTS - 1);
  });

  it('a villager walks past without hurting you', () => {
    const a = arena();
    a.spawnEnemy('villager', 1, 40);
    run(a, 4);
    expect(a.hearts).toBe(T.HEARTS);
  });

  it('three arrivals end the run', () => {
    const a = arena();
    // Staggered well past INV_TIME. Three ghosts arriving together is one
    // heart, not three, and that is deliberate — see the i-frame test below.
    a.spawnEnemy('sheet', 1, 40);
    run(a, 2.5);
    a.spawnEnemy('sheet', 1, 40);
    run(a, 2.5);
    expect(a.over).toBe(false);
    a.spawnEnemy('sheet', 1, 40);
    run(a, 2.5);
    expect(a.over).toBe(true);
  });

  it('invulnerability stops one ghost taking two hearts', () => {
    const a = arena();
    a.spawnEnemy('sheet', 1, 30);
    a.spawnEnemy('sheet', -1, 30);
    run(a, 1.2);
    expect(a.hearts, 'INV_TIME has to cover a simultaneous pair').toBe(T.HEARTS - 1);
  });
});

describe('roles', () => {
  it('a jumper switches lanes when it survives a hit', () => {
    const a = arena();
    const e = a.spawnEnemy('hopper', 1, 30);
    a.strike(1);
    expect(e.dead).toBe(false);
    expect(e.side).toBe(-1);
    expect(e.x).toBeGreaterThan(a.rangeOn(-1));
  });

  it('a feint switches lanes before it is ever in range', () => {
    const a = arena();
    const e = a.spawnEnemy('trickster', 1, 200);
    run(a, 3);
    expect(e.feinted).toBe(true);
    expect(e.side).toBe(-1);
  });

  it('a bare strike chips a shield instead of hurting what is behind it', () => {
    /*
     * The shield used to be an absolute — no weapon, no kill. Measured, that
     * was not a puzzle: a shield arriving while you happen to hold no weapon
     * is a heart taken with no move available, and it cost 27 of the 27 hearts
     * lost on the stage that introduces them. Chipping keeps the lesson that a
     * shield is expensive and removes the dead end.
     */
    const a = arena();
    const e = a.spawnEnemy('shieldghost', 1, 30);
    const plates = e.shield;
    expect(plates).toBeGreaterThan(0);

    a.strike(1);
    expect(e.shield, 'the plate takes it').toBe(plates - 1);
    expect(e.hp, 'the ghost does not').toBe(e.kind.hp);
    expect(a.stun, 'and it still counts as a landed strike').toBeLessThanOrEqual(0);
    expect(a.combo).toBe(1);

    // Knock the plates off, then it is an ordinary ghost.
    for (let i = 0; i < plates; i++) {
      e.x = 30;
      a.strike(1);
    }
    expect(e.shield).toBe(0);
    expect(e.dead).toBe(true);
  });

  it('a weapon goes straight through a shield', () => {
    const a = arena();
    a.weapon = { kind: 'blade', uses: 3 };
    const e = a.spawnEnemy('shieldghost', 1, 30);
    a.strike(1);
    expect(e.dead, 'the proper answer still bypasses the plate outright').toBe(true);
  });

  it('an armed ghost leaves its weapon behind', () => {
    const a = arena();
    a.spawnEnemy('gunner', 1, 20);
    a.strike(1);
    a.strike(1);
    expect(a.weapon?.kind).toBe('gun');
    expect(a.weapon?.uses).toBe(3);
  });

  it('a duel demands the sequence and rewards finishing it', () => {
    const a = arena();
    a.spawnEnemy('boxer', 1, 20);
    a.strike(1);
    expect(a.duel, 'striking a duellist should open a duel').not.toBeNull();
    const seq = [...a.duel!.seq];
    for (const s of seq) a.strike(s as Side);
    expect(a.duel).toBeNull();
    expect(a.kills).toBe(1);
  });

  it('a duel stops the rest of the lane', () => {
    // A duel spends every input the player has for several seconds. If the
    // lane kept moving those seconds would be unanswerable by construction.
    const a = arena();
    a.spawnEnemy('boxer', 1, 20);
    const bystander = a.spawnEnemy('sheet', -1, 120);
    a.strike(1);
    expect(a.duel).not.toBeNull();
    const before = bystander.x;
    run(a, 1.5);
    expect(bystander.x, 'everyone else waits').toBe(before);
    expect(a.hearts).toBe(T.HEARTS);
  });

  it('a wrong beat in a duel costs a heart', () => {
    const a = arena();
    a.spawnEnemy('boxer', 1, 20);
    a.strike(1);
    const wrong = (a.duel!.seq[0] === 1 ? -1 : 1) as Side;
    a.strike(wrong);
    expect(a.duel).toBeNull();
    expect(a.hearts).toBe(T.HEARTS - 1);
  });
});

describe('projectiles', () => {
  it('a thrown thing hurts you if you let it land', () => {
    const a = arena();
    a.spawnEnemy('potthrower', 1, 200);
    run(a, 4);
    expect(a.hearts).toBeLessThan(T.HEARTS);
  });

  it('parrying sends it back out', () => {
    const a = arena();
    a.spawnEnemy('potthrower', 1, 200);
    // Step until something is in the air, rather than guessing how long the
    // thrower's timer is: a fixed wait raced the projectile's own flight and
    // sometimes arrived after it had already landed.
    const dt = 1 / 120;
    for (let i = 0; i < 600 && a.projectiles.length === 0; i++) a.update(dt);
    const p = a.projectiles[0];
    expect(p, 'the thrower should have thrown by now').toBeDefined();
    // Then walk it in until it is inside the window, and answer it.
    for (let i = 0; i < 600 && p.x > T.PROJECTILE.parryWindow * p.spd; i++) a.update(dt);
    expect(p.dead, 'it should still be in the air to parry').toBe(false);
    a.strike(1);
    expect(p.returned).toBe(true);
  });
});

describe('combo and score', () => {
  it('multiplies at 10, 25 and 50', () => {
    const a = arena();
    expect(a.multiplier()).toBe(1);
    a.combo = 10;
    expect(a.multiplier()).toBe(2);
    a.combo = 25;
    expect(a.multiplier()).toBe(3);
    a.combo = 50;
    expect(a.multiplier()).toBe(4);
  });

  it('taking a hit resets the combo', () => {
    const a = arena();
    a.combo = 12;
    a.hurt();
    expect(a.combo).toBe(0);
  });
});
