import { poolForScene, type EnemyKind } from '@/config/enemies';
import { obstaclesForScene } from '@/config/obstacles';
import type { Scene } from '@/config/stages';
import { FIELD, T } from '@/config/tuning';
import type { Arena } from './Arena';
import { Rng } from './Rng';
import type { Side } from './types';

/**
 * Who arrives, on which side, and when.
 *
 * Two ideas run this file. The first is from the prototype and is not
 * negotiable: two ghosts must not arrive in range on opposite sides at the same
 * instant, because a two-button game cannot answer both and the player reads it
 * as the game cheating rather than as their mistake (`sameSideGuard`).
 *
 * The second is the pacing the owner asked for and the research backs: an
 * unbroken climb tires people out, and a fast stretch only feels fast next to a
 * slow one. So a stage is not a constant drizzle of ghosts — it is a run of
 * PHASES that alternate pressure with room to breathe, and the quota is spent
 * across them rather than metered out evenly.
 */

/** What a phase is trying to do to the player. */
export type PhaseKind = 'calm' | 'build' | 'rush' | 'trick' | 'breather';

interface Phase {
  kind: PhaseKind;
  /** Seconds this phase runs for. */
  time: number;
  /** Multiplies the base spawn interval — below 1 is busier. */
  rate: number;
  /** Chance a spawn is one of the scene's featured (harder) ghosts. */
  featured: number;
  /** Chance this phase plants an obstacle when it starts. */
  obstacle: number;
}

/**
 * The shape of a stage, as a sequence of phases. It always opens calm and it
 * always closes on a rush, so every stage has the same emotional arc even
 * though the middle is generated.
 */
const PHASE_TABLE: Record<PhaseKind, Omit<Phase, 'kind' | 'time'>> = {
  calm: { rate: 1.45, featured: 0.1, obstacle: 0.25 },
  build: { rate: 1.0, featured: 0.3, obstacle: 0.45 },
  rush: { rate: 0.62, featured: 0.5, obstacle: 0.3 },
  trick: { rate: 1.15, featured: 0.65, obstacle: 0.85 },
  breather: { rate: 2.2, featured: 0.0, obstacle: 0.15 },
};

export class Spawner {
  private rng: Rng;
  private scene: Scene;
  private quota: number;
  private difficulty: number;

  private phases: Phase[] = [];
  private phaseAt = 0;
  private phaseT = 0;
  private timer = 0;

  /** Ghosts released so far. The stage ends when this reaches the quota. */
  released = 0;
  /** Last side used, so the guard can see it. */
  private lastSide: Side = 1;

  /** 0-based position of this stage within its scene, for the introduction ramp. */
  private within: number;

  constructor(seed: number, scene: Scene, quota: number, difficulty: number, within = 0) {
    this.rng = new Rng(seed ^ 0x5bf03635);
    this.scene = scene;
    this.quota = quota;
    this.difficulty = difficulty;
    this.within = within;
    this.buildPhases();
    this.timer = 0.8;
  }

  /**
   * A stage is: calm, then three or four generated middles, then a rush.
   * The middles are drawn without letting the same kind run twice, so the
   * player never gets two breathers in a row and never two rushes either.
   */
  private buildPhases(): void {
    const middles: PhaseKind[] = ['build', 'rush', 'trick', 'breather'];
    const n = 3 + this.rng.int(2);
    const seq: PhaseKind[] = ['calm'];
    let prev: PhaseKind = 'calm';
    for (let i = 0; i < n; i++) {
      const options = middles.filter((m) => m !== prev);
      const pick = this.rng.pick(options);
      seq.push(pick);
      prev = pick;
    }
    seq.push('rush');
    this.phases = seq.map((kind) => ({
      kind,
      time: kind === 'breather' ? this.rng.range(3, 5) : this.rng.range(7, 12),
      ...PHASE_TABLE[kind],
    }));
  }

  phase(): Phase {
    return this.phases[Math.min(this.phaseAt, this.phases.length - 1)];
  }

  done(): boolean {
    return this.released >= this.quota;
  }

  /** Progress through the stage, 0..1 — the HUD and the music both read it. */
  progress(): number {
    return Math.min(1, this.released / this.quota);
  }

  update(dt: number, arena: Arena): void {
    if (this.done()) return;

    this.phaseT += dt;
    const ph = this.phase();
    if (this.phaseT >= ph.time && this.phaseAt < this.phases.length - 1) {
      this.phaseAt++;
      this.phaseT = 0;
      if (this.rng.chance(this.phase().obstacle)) this.plantObstacle(arena);
    }

    this.timer -= dt;
    if (this.timer > 0) return;

    this.release(arena);
    const base = Math.max(T.SPAWN.min, T.SPAWN.base - T.SPAWN.diffK * this.difficulty);
    /*
     * The governor thins the wave as well as slowing it.
     *
     * It used to only scale enemy speed, which is half the lever: a player who
     * is drowning is drowning in the NUMBER of ghosts as much as in their
     * speed, and slower ghosts that arrive just as often still pile up. Dividing
     * the interval by the same scale means a struggling player gets fewer of
     * them too — which is what the OFDP-style governor is actually for, and
     * what turned stage 16 from a wall into a stage.
     */
    const govern = Math.max(0.6, Math.min(2.2, arena.speedScale));
    this.timer =
      (base * this.phase().rate * this.rng.range(T.SPAWN.jitter[0], T.SPAWN.jitter[1])) / govern;
  }

  private release(arena: Arena): void {
    let side = this.pickSide(arena);
    const kind = this.pickKind();

    /*
     * Never put a person in front of a ghost.
     *
     * A strike always resolves against the NEAREST thing in the box, so a
     * villager that ends up ahead of a ghost makes that lane unanswerable: hit
     * and you lose a heart to the villager, wait and you lose one to the ghost.
     * It is not a hard choice, it is no choice, and it was the single biggest
     * killer in the measured runs — stage 16 lost four runs in five to a
     * `child+ghost` or `villager+ghost` pair.
     *
     * The fix is at the source rather than in the strike rules, because the
     * strike rule is the one the prototype established and the one the player
     * learns first. Send the person down the quiet lane instead; if both lanes
     * are busy, this spawn simply is not a person.
     */
    if (kind.role === 'friendly') {
      const busy = (s: Side): boolean =>
        arena.enemies.some((e) => !e.dead && e.side === s && e.kind.role !== 'friendly' && e.x < 150);
      if (busy(side)) {
        const other = -side as Side;
        if (busy(other)) return;
        side = other;
      }
    }

    const e = arena.spawnEnemy(kind.key, side);

    /*
     * The guard from the prototype, kept honest: if this ghost would arrive in
     * range at nearly the same moment as one already walking in on the other
     * side, push it back rather than let the player face an unanswerable pair.
     * It relaxes at high difficulty, which is where that pressure becomes the
     * point rather than a bug.
     */
    if (this.difficulty < 0.7) {
      const mine = e.x / e.spd;
      for (const other of arena.enemies) {
        if (other === e || other.dead || other.side === side) continue;
        if (Math.abs(other.x / other.spd - mine) < T.SPAWN.sameSideGuard) {
          e.x += 70;
          break;
        }
      }
    }

    this.released++;
    this.lastSide = side;
  }

  /**
   * Sides are not a coin flip. A true coin flip produces long single-side runs
   * that read as the game forgetting one hand exists, so a repeat is damped.
   */
  private pickSide(arena: Arena): Side {
    const left = arena.enemies.filter((e) => !e.dead && e.side === -1).length;
    const right = arena.enemies.filter((e) => !e.dead && e.side === 1).length;
    if (left > right + 2) return 1;
    if (right > left + 2) return -1;
    const repeat = this.rng.chance(0.38);
    return (repeat ? this.lastSide : -this.lastSide) as Side;
  }

  private pickKind(): EnemyKind {
    const pool = poolForScene(this.scene.index);
    const featured = this.rng.chance(this.phase().featured);
    /*
     * A scene introduces its cast two at a time, not four at once.
     *
     * GDD §6.3 says each scene brings two new ghosts and re-uses two, and
     * building it the other way was measurable: the haunted house handed the
     * player a feint, a shield, a duellist and a sprinter in the same stage,
     * and the clear rate fell off a cliff — 100% on stage 15, 58% on stage 16,
     * with every stage after it back above 75%. That is not difficulty, it is
     * a stage that teaches four things at once.
     */
    const introduced = this.within === 0 ? 2 : this.within === 1 ? 3 : 4;
    const newHere = this.scene.featured.slice(0, introduced);
    return this.rng.weighted(pool, (k) => {
      let w = 1;
      // A ghost this scene has not introduced yet does not appear at all.
      if (this.scene.featured.includes(k.key) && !newHere.includes(k.key)) return 0;
      // The scene's own ghosts are what the stage is about.
      if (newHere.includes(k.key)) w *= featured ? 6 : 1.6;
      // Ghosts from older scenes thin out but never vanish.
      w *= 1 / (1 + (this.scene.index - k.scene) * 0.55);
      // Friendlies are a spice, not a diet — except in the market, which is
      // the scene whose whole rule is that it is full of people.
      if (k.role === 'friendly') w *= this.scene.rule === 'crowded' ? 1.4 : 0.55;
      // Duels are events. More than one at a time is not an event.
      if (k.role === 'duel') w *= 0.12;
      /*
       * A healer is worth finding, so it stays rare enough to be a decision —
       * but not as rare as it was. It is now the only way back to full hearts
       * in a stage: the mounts used to soak roughly four hits a stage between
       * them, and when they came out the back half of the campaign turned into
       * a cliff. Recovery had to come from somewhere, and a ghost you cross the
       * screen to reach is a better answer than a shorter stage.
       */
      if (k.role === 'healer') w *= 0.85;
      return w;
    });
  }

  private plantObstacle(arena: Arena): void {
    const pool = obstaclesForScene(this.scene.index);
    if (pool.length === 0) return;
    const kind = this.rng.weighted(pool, (o) => {
      let w = 1;
      // The scene's own furniture dominates; older scenes' furniture lingers.
      w *= 1 / (1 + (this.scene.index - o.scene) * 0.7);
      // A trick phase is where the lying obstacles belong.
      if (this.phase().kind === 'trick' && o.family === 'veil') w *= 3.5;
      return w;
    });
    const side: Side = this.rng.chance(0.5) ? -1 : 1;
    // Never plant a second one of the same kind on the same side; two smoke
    // clouds on one lane is not twice as interesting, it is just a blind side.
    const clash = arena.obstacles.some((o) => !o.dead && o.side === side && o.kind.key === kind.key);
    if (clash) return;
    arena.spawnObstacle(kind.key, side);
  }

  /** Used by the boss stages, which spawn their own adds rather than a quota. */
  static laneStart(): number {
    return FIELD.LANE;
  }
}
