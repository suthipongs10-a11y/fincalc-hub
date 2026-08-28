import { describe, expect, it } from 'vitest';
import { MOUNTS, mount, unlockedMounts } from '@/config/mounts';
import { SCENES } from '@/config/stages';
import { MOUNT, T } from '@/config/tuning';
import { Arena } from '@/core/Arena';

/**
 * Mounts, and the promise the design makes about them.
 *
 * The owner asked to be able to ride animals; the reason it is worth building
 * rather than skinning is that each animal changes a RULE. So these tests are
 * mostly about proving the rules are real and observable from outside — if a
 * mount's effect cannot be measured here, the player cannot feel it either.
 */

function arena(mountKey: string): Arena {
  return new Arena({ seed: 3, characterKey: 'boxer', mountKey, scene: SCENES[0], difficulty: 0 });
}

/** Put the player on the animal without waiting for the kills to charge it. */
function ride(a: Arena): void {
  a.mountCharge = 1;
  a.update(1 / 120);
  expect(a.mounted, 'a full gauge should mount you').toBe(true);
}

describe('the roster', () => {
  it('gives every mount a distinct rule', () => {
    const rules = MOUNTS.map((m) => m.rule);
    expect(new Set(rules).size, 'two mounts sharing a rule is one mount').toBe(rules.length);
  });

  it('starts the player with something to ride', () => {
    const free = unlockedMounts({ kills: 0, bestCombo: 0 });
    expect(free.length).toBeGreaterThanOrEqual(2);
  });

  it('opens the rest up as the player puts hours in', () => {
    const all = unlockedMounts({ kills: 99999, bestCombo: 9999 });
    expect(all.length).toBe(MOUNTS.length);
  });
});

describe('mounting is automatic', () => {
  it('happens on its own when the gauge fills — there is no third button', () => {
    const a = arena('buffalo');
    expect(a.mounted).toBe(false);
    ride(a);
  });

  it('drains and drops you back off', () => {
    const a = arena('buffalo');
    ride(a);
    for (let i = 0; i < 120 * 60 && a.mounted; i++) a.update(1 / 120);
    expect(a.mounted, 'a mount is a window, not a state').toBe(false);
    expect(a.mountCharge).toBe(0);
  });

  it('covers the mounting animation with i-frames', () => {
    const a = arena('buffalo');
    ride(a);
    expect(a.inv).toBeGreaterThanOrEqual(MOUNT.mountIframes - 1 / 60);
  });
});

describe('each rule does what it says', () => {
  it('buffalo: soaks a hit, then grows the plate back', () => {
    const a = arena('buffalo');
    ride(a);
    a.inv = 0;
    expect(a.armour).toBe(1);
    a.hurt();
    expect(a.hearts, 'the plate should have taken that').toBe(T.HEARTS);
    expect(a.armour).toBe(0);
    // And it comes back while you keep riding.
    for (let i = 0; i < 120 * 2; i++) a.update(1 / 120);
    expect(a.armour).toBe(1);
  });

  it('elephant: reaches half again as far', () => {
    const a = arena('elephant');
    const bare = a.rangeOn(1);
    ride(a);
    expect(a.rangeOn(1)).toBeCloseTo(bare * mount('elephant').reach, 5);
    // And that reach is real: a ghost out of the bare box dies anyway.
    a.spawnEnemy('sheet', 1, bare + 12);
    a.strike(1);
    expect(a.enemies[0].dead).toBe(true);
  });

  it('horse: a whiff barely costs anything', () => {
    const bare = arena('horse');
    bare.strike(1);
    const bareStun = bare.stun;
    const a = arena('horse');
    ride(a);
    a.strike(1);
    expect(a.stun).toBeLessThan(bareStun);
  });

  it('tiger: every third strike lands twice', () => {
    const a = arena('tiger');
    ride(a);
    // A four-hit ghost falls in three strikes if the third one counts twice.
    // Each strike knocks it back out of the box, which is the real behaviour
    // and not what is being measured here, so it is walked back in between.
    const e = a.spawnEnemy('ogre', 1, 30);
    expect(e.hp).toBe(4);
    a.strike(1);
    e.x = 30;
    a.strike(1);
    e.x = 30;
    expect(e.hp).toBe(2);
    a.strike(1); // third strike: doubled, so 2 damage
    expect(e.dead, 'the third strike should have counted twice').toBe(true);
  });

  it('rooster: the combo climbs at double rate', () => {
    const a = arena('rooster');
    ride(a);
    a.spawnEnemy('sheet', 1, 20);
    a.strike(1);
    expect(a.combo).toBe(2);
  });

  it('naga: the parry window is twice as wide', () => {
    const plain = arena('buffalo');
    const naga = arena('nagamount');
    ride(naga);
    // Measured through behaviour: a projectile that is too far out to parry
    // bare-handed is parryable from the naga.
    const far = T.PROJECTILE.parryWindow * 1.6;
    for (const [a, expected] of [
      [plain, false],
      [naga, true],
    ] as const) {
      a.projectiles.push({ side: 1, x: far * 150, spd: 150, returned: false, dead: false, col: 0 });
      a.strike(1);
      expect(a.projectiles[0].returned).toBe(expected);
    }
  });

  it('boar: clears the lead ghost without being asked', () => {
    const a = arena('boar');
    ride(a);
    a.spawnEnemy('sheet', 1, 150);
    for (let i = 0; i < 120 * 3; i++) a.update(1 / 120);
    expect(a.kills, 'the boar should have charged something').toBeGreaterThan(0);
  });

  it('turtle: obstacles stop applying', () => {
    const a = arena('turtle');
    a.spawnObstacle('hellfire', 1);
    a.obstacles[0].on = true;
    const burned = a.rangeOn(1);
    ride(a);
    expect(a.rangeOn(1)).toBeGreaterThan(burned);
  });
});
