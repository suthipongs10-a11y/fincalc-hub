import { describe, expect, it } from 'vitest';
import { BOSSES, bossOfStage } from '@/config/bosses';
import { SCENES, TOTAL_STAGES, isBossStage } from '@/config/stages';
import { T } from '@/config/tuning';
import { Arena } from '@/core/Arena';
import { BossFight } from '@/core/Boss';
import type { Side } from '@/core/types';

/**
 * Bosses, and the promise that makes them fair.
 *
 * CLAUDE.md §7 requires a test proving every boss move honours T.BOSS. That is
 * not box-ticking: a tell shorter than the floor is indistinguishable, from the
 * player's chair, from the game cheating — and it is the single easiest number
 * to shave while tuning a fight that feels too easy.
 */

function arena(): Arena {
  return new Arena({ seed: 9, characterKey: 'boxer', mountKey: 'buffalo', scene: SCENES[0], difficulty: 0.4 });
}

/**
 * Advance the way `Run.step` does — boss AND arena.
 *
 * Stepping only the boss looks like it should work and does not: the arena owns
 * the invulnerability timer, so a test that skips it has a player who is
 * permanently invulnerable after the first hit, and every "this should cost a
 * heart" assertion quietly passes for the wrong reason.
 */
const step = (b: BossFight, a: Arena, s: number) => {
  for (let i = 0; i < Math.round(s * 120); i++) {
    b.update(1 / 120, a);
    a.update(1 / 120);
  }
};

/** Advance until the boss opens its answer window, then report the state. */
function toWindow(b: BossFight, a: Arena): { side: Side; answer: string } {
  for (let i = 0; i < 120 * 12; i++) {
    b.update(1 / 120, a);
    a.update(1 / 120);
    if (b.state === 'window') return { side: b.tellSide, answer: b.move!.answer };
  }
  throw new Error('the boss never opened a window');
}

/** Answer whatever is in the window correctly, whether that is a tap or nothing. */
function answer(b: BossFight, a: Arena): void {
  const want = rightSide(b);
  if (want === null) {
    // A 'wait' move is answered by letting the window close.
    while (b.state === 'window') {
      b.update(1 / 120, a);
      a.update(1 / 120);
    }
    return;
  }
  b.strike(want, a);
}

/** The correct side for the move currently in its window. */
function rightSide(b: BossFight): Side | null {
  const m = b.move!;
  if (m.answer === 'wait') return null;
  return (m.answer === 'same' ? b.tellSide : -b.tellSide) as Side;
}

describe('the roster obeys the fairness floors', () => {
  it('never telegraphs for less than T.BOSS.tellMin', () => {
    for (const boss of BOSSES) {
      boss.phases.forEach((phase, i) => {
        for (const m of phase) {
          expect(m.tell, `${boss.key} phase ${i + 1} move ${m.key}`).toBeGreaterThanOrEqual(T.BOSS.tellMin);
        }
      });
    }
  });

  it('never gives less than T.BOSS.answerWindow to answer', () => {
    for (const boss of BOSSES) {
      boss.phases.forEach((phase, i) => {
        for (const m of phase) {
          expect(m.window, `${boss.key} phase ${i + 1} move ${m.key}`).toBeGreaterThanOrEqual(
            T.BOSS.answerWindow
          );
        }
      });
    }
  });

  it('holds those floors even in the sped-up rematch', () => {
    // Stage 30 re-uses the last boss with everything tightened; the floors are
    // floors, so the tightening has to clamp rather than scale through them.
    const a = arena();
    const b = new BossFight(30, 1);
    for (let round = 0; round < 24; round++) {
      const before = b.state;
      b.update(1 / 120, a);
      if (before === 'idle' && b.state === 'tell') {
        expect(b.timer).toBeGreaterThanOrEqual(T.BOSS.tellMin - 1e-9);
      }
      if (before === 'tell' && b.state === 'window') {
        expect(b.timer).toBeGreaterThanOrEqual(T.BOSS.answerWindow - 1e-9);
      }
      step(b, a, 0.02);
    }
  });

  it('gives every boss three phases and every phase a move', () => {
    for (const boss of BOSSES) {
      expect(boss.phases.length, boss.key).toBe(3);
      for (const phase of boss.phases) expect(phase.length).toBeGreaterThan(0);
    }
  });

  it('puts a boss on every fifth stage and nowhere else', () => {
    for (let s = 1; s <= TOTAL_STAGES; s++) {
      expect(!!bossOfStage(s), `stage ${s}`).toBe(isBossStage(s));
    }
  });
});

describe('the exchange', () => {
  it('telegraphs before it opens the window', () => {
    const a = arena();
    const b = new BossFight(5, 1);
    const seen: string[] = [];
    for (let i = 0; i < 120 * 6; i++) {
      b.update(1 / 120, a);
      if (seen[seen.length - 1] !== b.state) seen.push(b.state);
      if (seen.length > 4) break;
    }
    expect(seen.slice(0, 3)).toEqual(['idle', 'tell', 'window']);
  });

  it('rewards the right answer with damage', () => {
    const a = arena();
    const b = new BossFight(5, 2);
    for (let i = 0; i < 40 && !b.dead; i++) {
      toWindow(b, a);
      const hp = b.hp;
      answer(b, a);
      expect(b.hp, 'answering correctly should always land').toBeLessThan(hp);
    }
    expect(b.dead, 'a player who answers everything should win').toBe(true);
    expect(a.hearts, 'and take nothing while doing it').toBe(T.HEARTS);
  });

  it('punishes the wrong side', () => {
    const a = arena();
    const b = new BossFight(5, 3);
    toWindow(b, a);
    const want = rightSide(b);
    const wrong = (want === null ? 1 : -want) as Side;
    const hp = b.hp;
    b.strike(wrong, a);
    expect(b.hp, 'the wrong side must not damage it').toBe(hp);
    expect(a.hearts).toBe(T.HEARTS - 1);
  });

  it('punishes swinging at the telegraph', () => {
    const a = arena();
    const b = new BossFight(5, 4);
    // Walk into the tell and swing during it.
    for (let i = 0; i < 120 * 6 && b.state !== 'tell'; i++) b.update(1 / 120, a);
    expect(b.state).toBe('tell');
    b.strike(b.tellSide, a);
    expect(a.hearts, 'mashing through the telegraph has to cost').toBe(T.HEARTS - 1);
    expect(b.hp).toBe(b.cfg.hp);
  });

  it('punishes a swing at a move that wanted stillness', () => {
    const a = arena();
    // The dragon leads on a breath attack, whose only answer is to not swing.
    const b = new BossFight(15, 5);
    for (let round = 0; round < 20; round++) {
      toWindow(b, a);
      if (b.move!.answer === 'wait') {
        // Clear any invulnerability left from an earlier round, so the
        // assertion is about the rule and not about i-frame timing.
        a.inv = 0;
        const hearts = a.hearts;
        b.strike(1, a);
        expect(a.hearts, 'swinging through a wait must cost a heart').toBe(hearts - 1);
        return;
      }
      answer(b, a);
      step(b, a, 0.9);
      a.hearts = T.HEARTS;
    }
    throw new Error('never met a wait move');
  });

  it('changes gear as its health falls', () => {
    const a = arena();
    const b = new BossFight(10, 6);
    const phases = new Set<number>([b.phase]);
    for (let i = 0; i < 200 && !b.dead; i++) {
      toWindow(b, a);
      answer(b, a);
      phases.add(b.phase);
      // Keep the player alive: this test is about the boss, not about survival.
      a.hearts = T.HEARTS;
      step(b, a, 0.8);
    }
    expect(phases, 'a boss should visibly change through all three phases').toEqual(new Set([1, 2, 3]));
  });

  it('does not play its moves in a fixed loop', () => {
    /*
     * The Punch-Out criticism, guarded: once the order is memorised a pattern
     * fight stops being a fight. Two bosses seeded differently must not produce
     * the same sequence of moves.
     */
    const seq = (seed: number): string => {
      const a = arena();
      const b = new BossFight(20, seed);
      const out: string[] = [];
      for (let i = 0; i < 10; i++) {
        toWindow(b, a);
        out.push(`${b.move!.key}${b.tellSide}`);
        step(b, a, 1.4);
        a.hearts = T.HEARTS;
      }
      return out.join(',');
    };
    expect(seq(1)).not.toBe(seq(2));
  });
});
