import { bossOfStage, type Boss as BossCfg, type BossMove } from '@/config/bosses';
import { T } from '@/config/tuning';
import type { Arena } from './Arena';
import { Rng } from './Rng';
import type { Side } from './types';

/**
 * A boss fight, as a state machine with one job: never hit the player with
 * something they were not shown first.
 *
 * The cycle is always the same four states, and the important one is `window`.
 * Outside it, nothing the player presses can hurt the boss and nothing the boss
 * does can hurt the player; inside it, exactly one input is right. That makes
 * the fight a conversation with a fixed grammar, which is what lets five
 * bosses feel different without any of them feeling arbitrary.
 *
 *   idle   → waiting between moves
 *   tell   → the telegraph is up. At least T.BOSS.tellMin, always.
 *   window → the answer is accepted. At least T.BOSS.answerWindow, always.
 *   recover→ the outcome is playing out; inputs are ignored
 *
 * Answering early is not free: a strike during `tell` counts as the wrong
 * answer, because a game that lets you mash through the telegraph has thrown
 * away the only thing it was asking you to do.
 */

export type BossState = 'idle' | 'tell' | 'window' | 'recover';

export class BossFight {
  readonly cfg: BossCfg;
  private rng: Rng;

  hp: number;
  phase = 1;
  state: BossState = 'idle';
  /** Seconds left in the current state. */
  timer = 1.2;
  /** The move being telegraphed, if any. */
  move: BossMove | null = null;
  /** Which side the tell points at. */
  tellSide: Side = 1;
  /** How long the current tell or window was set to run — the renderer
   *  animates the telegraph across it, so it has to be readable from outside. */
  tellLen = 1;
  /** Counts down after the boss is struck, for the flash. */
  flash = 0;
  /** Set for one frame when the last exchange was won or lost. */
  lastOutcome: 'hit' | 'miss' | null = null;
  dead = false;

  /** The shuffled order of this phase's moves, so it cannot be memorised flat. */
  private order: BossMove[] = [];
  private at = 0;

  constructor(stage: number, seed: number) {
    const cfg = bossOfStage(stage);
    if (!cfg) throw new Error(`stage ${stage} has no boss`);
    this.cfg = cfg;
    this.rng = new Rng(seed ^ 0x1f83d9ab);
    this.hp = cfg.hp;
    // Stage 30 is the rematch, and it is the same boss with less time to think.
    this.rematch = stage > cfg.stage;
    this.reshuffle();
  }

  private rematch: boolean;

  /** Where the boss is on its health bar, 0..1, for the HUD. */
  get health(): number {
    return Math.max(0, this.hp / this.cfg.hp);
  }

  private moves(): readonly BossMove[] {
    return this.cfg.phases[Math.min(this.phase, this.cfg.phases.length) - 1];
  }

  /**
   * Shuffle this phase's moves and play them in that order before shuffling
   * again. A pure random pick can repeat the same move five times, which reads
   * as the boss being broken; a fixed loop is memorised in two cycles. A
   * shuffled bag is neither.
   */
  private reshuffle(): void {
    const list = [...this.moves()];
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.rng.int(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    this.order = list;
    this.at = 0;
  }

  /** Windows and tells, after the rematch tightening. */
  private timings(m: BossMove): { tell: number; window: number } {
    const k = this.rematch ? 0.82 : 1;
    return {
      // The floors from CLAUDE.md §5 are floors, not suggestions: even the
      // rematch cannot ask for a read shorter than the game promises.
      tell: Math.max(T.BOSS.tellMin, m.tell * k),
      window: Math.max(T.BOSS.answerWindow, m.window * k),
    };
  }

  update(dt: number, arena: Arena): void {
    if (this.dead) return;
    if (this.flash > 0) this.flash -= dt;
    this.lastOutcome = null;
    this.timer -= dt;
    if (this.timer > 0) return;

    switch (this.state) {
      case 'idle': {
        if (this.at >= this.order.length) this.reshuffle();
        this.move = this.order[this.at++];
        this.tellSide = this.rng.chance(0.5) ? -1 : 1;
        this.state = 'tell';
        this.timer = this.timings(this.move).tell;
        this.tellLen = this.timer;
        arena.events.push({
          kind: 'duelStart',
          side: this.tellSide,
          key: this.move.key,
          n: this.phase,
        });
        break;
      }
      case 'tell': {
        this.state = 'window';
        this.timer = this.timings(this.move!).window;
        break;
      }
      case 'window': {
        // The window closed unanswered. A move that wanted to be ignored has
        // just been ignored correctly; anything else lands.
        if (this.move?.answer === 'wait') this.reward(arena);
        else this.punish(arena);
        break;
      }
      case 'recover': {
        this.state = 'idle';
        this.timer = this.rematch ? 0.45 : 0.62;
        this.move = null;
        break;
      }
    }
  }

  /**
   * A tap during the fight. Returns true if the boss consumed it, so the arena
   * knows not to also resolve it as an ordinary strike.
   */
  strike(side: Side, arena: Arena): boolean {
    if (this.dead || !this.move) return false;

    if (this.state === 'tell') {
      // Swinging at the telegraph. This is the mistake the whole design is
      // built to punish, so it is punished.
      this.punish(arena);
      return true;
    }
    if (this.state !== 'window') return false;

    const want =
      this.move.answer === 'same' ? this.tellSide : this.move.answer === 'opposite' ? -this.tellSide : null;
    if (want === null) {
      // The move wanted stillness and got a swing.
      this.punish(arena);
      return true;
    }
    if (side === want) this.reward(arena);
    else this.punish(arena);
    return true;
  }

  private reward(arena: Arena): void {
    const dmg = this.move?.damage ?? 1;
    this.hp -= dmg;
    this.flash = 0.22;
    this.state = 'recover';
    this.timer = 0.42;
    this.lastOutcome = 'hit';
    arena.combo += 1;
    arena.maxCombo = Math.max(arena.maxCombo, arena.combo);
    arena.events.push({ kind: 'hit', side: this.tellSide, x: 60, col: this.cfg.accent, n: this.hp });

    if (this.hp <= 0) {
      this.dead = true;
      arena.score += this.cfg.score * arena.multiplier();
      arena.kills++;
      arena.events.push({ kind: 'duelWin', side: this.tellSide, n: this.cfg.score, key: this.cfg.key });
      return;
    }
    // Phases turn on health, so a boss visibly changes gear as it loses.
    const want = this.hp <= this.cfg.hp / 3 ? 3 : this.hp <= (this.cfg.hp * 2) / 3 ? 2 : 1;
    if (want !== this.phase) {
      this.phase = want;
      this.reshuffle();
      arena.events.push({ kind: 'ult', n: this.phase, key: this.cfg.key });
    }
  }

  private punish(arena: Arena): void {
    this.state = 'recover';
    this.timer = 0.5;
    this.lastOutcome = 'miss';
    arena.combo = 0;
    arena.events.push({ kind: 'duelFail', side: this.tellSide });
    arena.hurt();
  }
}
