import { isBossStage, quotaOfStage, sceneOfStage, TOTAL_STAGES, type Scene } from '@/config/stages';
import { STEP } from '@/config/tuning';
import { Arena } from './Arena';
import { BossFight } from './Boss';
import { Spawner } from './Spawner';
import type { GameEvent, Side } from './types';

/**
 * One playthrough: the stage you are on, the fight in it, and the clock.
 *
 * The clock is fixed-step. Frames on a phone are not evenly spaced and a
 * variable step would make the same seed produce different waves on different
 * hardware — which would break the daily duel and every bot number in STATUS.md
 * at once. So the renderer's frame time is banked here and spent in whole
 * 1/120 steps; anything left over is handed to the renderer to interpolate.
 */

export type Mode = 'story' | 'survival' | 'daily';

export interface RunOptions {
  seed: number;
  characterKey: string;
  mode: Mode;
  /** Story mode starts here. Survival ignores it. */
  stage?: number;
}

export type Phase = 'fighting' | 'cleared' | 'over';

export class Run {
  static readonly DT = STEP;

  readonly mode: Mode;
  readonly seed: number;
  readonly characterKey: string;

  stage: number;
  scene: Scene;
  arena: Arena;
  spawner: Spawner;
  /** Set on every fifth stage. While it is here, the spawner stands down. */
  boss: BossFight | null = null;
  phase: Phase = 'fighting';

  /** Carried across stages in story mode. */
  totalScore = 0;
  totalKills = 0;
  bestCombo = 0;
  /** Hearts lost this stage, for the three-star rating in GDD §6.4. */
  heartsLost = 0;
  missesThisStage = 0;

  private acc = 0;
  /** Real seconds elapsed, for the renderer and the music. */
  time = 0;
  /** 0..1 through the current fixed step, for camera interpolation. */
  alpha = 0;

  private pending: GameEvent[] = [];

  constructor(opts: RunOptions) {
    this.mode = opts.mode;
    this.seed = opts.seed;
    this.characterKey = opts.characterKey;
    this.stage = opts.stage ?? 1;
    this.scene = sceneOfStage(this.stage);
    this.arena = this.makeArena();
    this.spawner = this.makeSpawner();
    this.boss = this.makeBoss();
  }

  private difficultyOfStage(): number {
    if (this.mode === 'survival') return Math.min(1, this.arena ? this.arena.kills / 220 : 0);
    /*
     * Across 30 stages difficulty runs 0.1 → 0.85, and the governor moves
     * around that line rather than replacing it.
     *
     * The ceiling was 1.0, which puts enemies at 155px/s crossing a 190px lane
     * — a hair over a second of warning, every ghost, forever. Measured, that
     * was a wall rather than a climb: the bot lost four runs in five on the
     * first stage past the halfway mark. The curve is also eased rather than
     * linear, so the back half is where it gets hard instead of the middle.
     */
    const t = (this.stage - 1) / (TOTAL_STAGES - 1);
    /*
     * Measured, not guessed, three times over. A 1.25 exponent left stages 6 to
     * 15 at a flat 100% clear with nearly full hearts — ten stages in a row
     * with nothing to do — so the exponent went below 1 to front-load the
     * climb.
     *
     * The ceiling then came down from 0.85 to 0.68 when the mounts were
     * removed. That system had been quietly paying for the back half of the
     * campaign: a plate that soaks a hit, refilling roughly four times a stage,
     * is more than an extra life per stage, and taking it away turned stages
     * 22, 23 and 28 into walls overnight. The curve now stands on its own.
     */
    return Math.min(1, 0.1 + Math.pow(t, 0.85) * 0.58);
  }

  private makeArena(): Arena {
    return new Arena({
      seed: this.seed + this.stage * 7919,
      characterKey: this.characterKey,
      scene: this.scene,
      difficulty: this.difficultyOfStage(),
    });
  }

  private makeSpawner(): Spawner {
    const quota = this.mode === 'survival' ? Number.MAX_SAFE_INTEGER : quotaOfStage(this.stage);
    const within = (this.stage - 1) % 5;
    return new Spawner(this.seed + this.stage * 104729, this.scene, quota, this.difficultyOfStage(), within);
  }

  private makeBoss(): BossFight | null {
    if (this.mode !== 'story' || !isBossStage(this.stage)) return null;
    return new BossFight(this.stage, this.seed + this.stage * 31337);
  }

  /** Tap. Passed straight through so the strike lands on the calling frame. */
  strike(side: Side): void {
    if (this.phase !== 'fighting') return;
    // The boss gets first refusal: during a fight its grammar replaces the
    // ordinary one, and a tap it consumes must not also swing at a ghost.
    if (this.boss && !this.boss.dead && this.boss.strike(side, this.arena)) return;
    this.arena.strike(side);
  }

  /** Hold released past the threshold with a full gauge. */
  fireUlt(side: Side): void {
    if (this.phase !== 'fighting') return;
    this.arena.fireUlt(side);
  }

  /**
   * Advance by a real frame's worth of time.
   *
   * The cap matters: a backgrounded tab hands back a multi-second delta, and
   * without it the loop would try to catch up with hundreds of steps at once
   * and hang. Dropping that time is the right call — the player was not
   * looking.
   */
  advance(dtReal: number): void {
    const dt = Math.min(0.25, dtReal);
    this.time += dt;
    if (this.phase !== 'fighting') return;

    this.acc += dt;
    let steps = 0;
    while (this.acc >= Run.DT && steps < 40) {
      this.step();
      this.acc -= Run.DT;
      steps++;
    }
    this.alpha = this.acc / Run.DT;
  }

  private step(): void {
    // A boss stage is the boss. Letting the spawner keep feeding ghosts in
    // would bury the telegraph the whole fight is built around.
    if (this.boss && !this.boss.dead) this.boss.update(Run.DT, this.arena);
    else this.spawner.update(Run.DT, this.arena);
    this.arena.update(Run.DT);

    for (const e of this.arena.drainEvents()) {
      this.pending.push(e);
      if (e.kind === 'hurt' && (e.n ?? 0) >= 0) this.heartsLost++;
      if (e.kind === 'whiff') this.missesThisStage++;
    }

    this.bestCombo = Math.max(this.bestCombo, this.arena.maxCombo);

    if (this.arena.over) {
      this.phase = 'over';
      return;
    }
    // A stage is done when its quota has been released AND the field is clear
    // of everything that could still hurt you. Ending the moment the last ghost
    // spawns would snatch the last kill away.
    if (this.boss) {
      if (this.boss.dead && this.fieldClear()) {
        this.totalScore += this.arena.score;
        this.totalKills += this.arena.kills;
        this.phase = 'cleared';
        this.pending.push({ kind: 'stageClear', n: this.stage });
      }
      return;
    }
    if (this.spawner.done() && this.fieldClear()) {
      this.totalScore += this.arena.score;
      this.totalKills += this.arena.kills;
      this.phase = 'cleared';
      this.pending.push({ kind: 'stageClear', n: this.stage });
    }
  }

  private fieldClear(): boolean {
    const live = this.arena.enemies.some((e) => !e.dead && e.kind.role !== 'friendly');
    const shots = this.arena.projectiles.some((p) => !p.dead && !p.returned);
    return !live && !shots && !this.arena.duel;
  }

  /** Move to the next stage, keeping the totals. Returns false if that was 30. */
  nextStage(): boolean {
    if (this.stage >= TOTAL_STAGES && this.mode === 'story') return false;
    this.stage++;
    this.scene = sceneOfStage(this.stage);
    this.arena = this.makeArena();
    this.spawner = this.makeSpawner();
    this.boss = this.makeBoss();
    this.heartsLost = 0;
    this.missesThisStage = 0;
    this.phase = 'fighting';
    this.acc = 0;
    return true;
  }

  /** Stars for the stage just cleared, per GDD §6.4. */
  stars(): number {
    if (this.phase !== 'cleared') return 0;
    let s = 1;
    if (this.missesThisStage <= 3) s++;
    if (this.heartsLost === 0) s++;
    return s;
  }

  drainEvents(): GameEvent[] {
    const e = this.pending;
    this.pending = [];
    return e;
  }
}
