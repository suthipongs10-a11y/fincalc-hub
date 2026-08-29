import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '@/config/characters';
import { BOONS, BOON_EVERY, PUNCHES, punchesFor } from '@/config/skills';
import { SCENES } from '@/config/stages';
import { T } from '@/config/tuning';
import { Arena } from '@/core/Arena';
import type { Side } from '@/core/types';

/**
 * ท่าต่อย and ท่าพิเศษ — the move list and the boons.
 *
 * The move list has one property that matters and is easy to lose: a move must
 * not quietly rewrite the strike box. The box is the contract with the player,
 * and a move that reached 40% further would be a move that lands hits the
 * player did not think were available. So the spread is pinned here.
 */

function arena(characterKey = 'boxer'): Arena {
  return new Arena({ seed: 7, characterKey, mountKey: 'buffalo', scene: SCENES[0], difficulty: 0 });
}

describe('the move lists', () => {
  it('gives every character one', () => {
    for (const c of CHARACTERS) {
      expect(punchesFor(c.key).length, c.key).toBeGreaterThanOrEqual(3);
    }
  });

  it('never lets a move move the strike box at all', () => {
    /*
     * The box is the contract, and CLAUDE.md §1 locks it at 72px. An earlier
     * version let each move shift it by up to 12% — a knee being shorter than
     * a kick — and the bot immediately lost two thirds of its average combo and
     * eight stages of the campaign, because a box that changes size between
     * strikes cannot be learned. Moves differ in timing and limb; never reach.
     */
    const a = arena();
    const box = a.rangeOn(1);
    for (const m of PUNCHES.boxer) {
      a.move = m;
      expect(a.rangeOn(1), `${m.key} redrew the strike box`).toBe(box);
    }
  });

  it('gives each character more than one limb to work with', () => {
    // The vendor and the kid both started out throwing every strike with the
    // same object, which is a move list on paper and one animation on screen.
    for (const [key, moves] of Object.entries(PUNCHES)) {
      const limbs = new Set(moves.map((m) => m.limb));
      expect(limbs.size, `${key} throws everything with the same limb`).toBeGreaterThan(1);
    }
  });

  it('makes every move distinguishable from its neighbours', () => {
    // Two moves that share a limb must at least differ in timing or in how far
    // the body commits, or the player is watching the same strike twice under
    // two names.
    for (const [key, moves] of Object.entries(PUNCHES)) {
      const signatures = moves.map((m) => `${m.limb}:${m.time}:${m.commit}`);
      expect(new Set(signatures).size, `${key} has two identical moves`).toBe(moves.length);
    }
  });

  it('does not throw the same move twice running', () => {
    const a = arena();
    const seen: string[] = [];
    for (let i = 0; i < 60; i++) {
      a.stun = 0;
      a.strike(1);
      seen.push(a.thrown.key);
    }
    for (let i = 1; i < seen.length; i++) {
      expect(seen[i], `repeated ${seen[i]} at ${i}`).not.toBe(seen[i - 1]);
    }
  });

  it('works through the whole list rather than favouring one', () => {
    const a = arena();
    const counts = new Map<string, number>();
    for (let i = 0; i < 400; i++) {
      a.stun = 0;
      a.strike(1);
      counts.set(a.thrown.key, (counts.get(a.thrown.key) ?? 0) + 1);
    }
    expect(counts.size, 'some moves never came out').toBe(PUNCHES.boxer.length);
    // No move should be more than twice as common as the rarest.
    const n = [...counts.values()];
    expect(Math.max(...n) / Math.min(...n)).toBeLessThan(2);
  });

  it('shows the next move\'s reach before it is thrown, not after', () => {
    /*
     * The guide on the floor is drawn from `rangeOn`, and `rangeOn` reads the
     * move. If the move were picked at the moment of the strike, the box the
     * player aimed with would be the previous move's and the box the strike
     * used would be the new one's — the exact shape of an "off hitbox".
     */
    const a = arena();
    const promised = a.rangeOn(1);
    const e = a.spawnEnemy('sheet', 1, promised - 0.5);
    a.strike(1);
    expect(e.dead, 'anything inside the drawn box has to be reachable').toBe(true);
  });

});

describe('boons', () => {
  it('has the eight GDD 6.2 asks for, each with its own effect', () => {
    expect(BOONS.length).toBe(8);
    expect(new Set(BOONS.map((b) => b.effect)).size).toBe(8);
  });

  it('fires within the strike window it promises', () => {
    const a = arena();
    let fired = 0;
    for (let i = 0; i < BOON_EVERY.max; i++) {
      a.stun = 0;
      a.strike(1);
      for (const e of a.drainEvents()) if (e.kind === 'boon') fired++;
    }
    expect(fired, 'no boon inside the maximum interval').toBeGreaterThan(0);
  });

  it('lightning empties a lane', () => {
    const a = arena();
    for (let i = 0; i < 5; i++) a.spawnEnemy('sheet', 1, 100 + i * 20);
    a.fireBoon(BOONS.find((b) => b.effect === 'lightning')!);
    expect(a.enemies.every((e) => e.dead)).toBe(true);
  });

  it('holy water takes the ordinary ones and leaves the fight', () => {
    const a = arena();
    const plain = a.spawnEnemy('sheet', 1, 100);
    const tough = a.spawnEnemy('preta', 1, 130);
    const duel = a.spawnEnemy('boxer', -1, 130);
    a.fireBoon(BOONS.find((b) => b.effect === 'holyWater')!);
    expect(plain.dead, 'the ordinary one falls').toBe(true);
    expect(tough.dead, 'the tough one is the stage').toBe(false);
    expect(duel.dead, 'and so is the duellist').toBe(false);
  });

  it('never takes a bystander with it', () => {
    const a = arena();
    const person = a.spawnEnemy('villager', 1, 100);
    for (const b of BOONS) {
      a.fireBoon(b);
      expect(person.dead, `${b.key} killed a bystander`).toBe(false);
    }
    expect(a.hearts).toBe(T.HEARTS);
  });

  it('mud slows the field without stopping it, and wears off', () => {
    const a = arena();
    const e = a.spawnEnemy('sheet', 1, 200);
    a.fireBoon(BOONS.find((b) => b.effect === 'mud')!);
    a.update(1 / 120);
    const slowed = e.x;
    for (let i = 0; i < 60; i++) a.update(1 / 120);
    const moved = slowed - e.x;
    expect(moved, 'it should still be creeping').toBeGreaterThan(0);

    // And once it lapses, the field runs at full speed again.
    for (let i = 0; i < 120 * 6; i++) a.update(1 / 120);
    expect(a.boonSlow).toBe(1);
  });

  it('the dance stops the field dead while it runs', () => {
    const a = arena();
    const e = a.spawnEnemy('sheet', 1, 200);
    a.fireBoon(BOONS.find((b) => b.effect === 'dance')!);
    a.update(1 / 120);
    const at = e.x;
    for (let i = 0; i < 120; i++) a.update(1 / 120);
    expect(e.x).toBe(at);
  });

  it('a blessing gives a heart back, and cannot overfill', () => {
    const a = arena();
    a.hearts = 1;
    const blessing = BOONS.find((b) => b.effect === 'blessing')!;
    a.fireBoon(blessing);
    expect(a.hearts).toBe(2);
    a.fireBoon(blessing);
    a.fireBoon(blessing);
    expect(a.hearts).toBe(T.HEARTS);
  });

  it('spirit fills the special outright', () => {
    const a = arena();
    a.ult = 0;
    a.fireBoon(BOONS.find((b) => b.effect === 'spirit')!);
    expect(a.ult).toBe(1);
  });

  it('announces itself, so the player knows why the screen cleared', () => {
    const a = arena();
    a.drainEvents();
    a.fireBoon(BOONS[0]);
    const events = a.drainEvents();
    expect(events.some((e) => e.kind === 'boon' && e.key === BOONS[0].key)).toBe(true);
  });
});

describe('the fight still holds together with moves in it', () => {
  it('a strike still lands inside the box for every character', () => {
    for (const c of CHARACTERS) {
      const a = arena(c.key);
      // Half the base box, which every move's reach multiplier comfortably clears.
      const e = a.spawnEnemy('sheet', 1, T.RANGE * 0.5);
      a.strike(1 as Side);
      expect(e.dead, `${c.key} could not reach something at half the box`).toBe(true);
    }
  });
});
