import { character, type Character } from '@/config/characters';
import { enemyKind, type EnemyKind } from '@/config/enemies';
import { mount, type Mount } from '@/config/mounts';
import { obstacleKind, type ObstacleKind } from '@/config/obstacles';
import type { Scene } from '@/config/stages';
import { FIELD, MOUNT, OBSTACLE, T } from '@/config/tuning';
import { Rng } from './Rng';
import type { Duel, Enemy, GameEvent, Obstacle, Projectile, Side, Weapon } from './types';

/**
 * The fight itself: one player in the middle, two lanes, and everything on them.
 *
 * This file is the whole game and it imports neither three.js nor the DOM —
 * CLAUDE.md §4 makes that a hard rule, and it is what lets `npm run bot` play
 * thousands of stages in a second to check the balance claims the GDD makes.
 *
 * The order of things inside a frame matters and is fixed:
 *   1. timers run down
 *   2. obstacles update (they decide what the lanes mean this frame)
 *   3. enemies move, subject to what the obstacles just decided
 *   4. projectiles move
 *   5. arrivals are resolved
 * A strike, by contrast, is applied the instant it is asked for — never queued
 * to the next update — because CLAUDE.md §3 puts input latency at one frame and
 * a queue is how that gets lost.
 */

/**
 * Whether a strike can land on this obstacle at all.
 *
 * Most furniture has hit points and yields to them. Hazards have none and
 * cannot be struck away — you wait them out. The gong is the exception that
 * makes the rule worth naming: it has no hit points either, but hitting it is
 * the entire point of it, and leaving that to `hp > 0` is how it ended up
 * unhittable the first time.
 */
function strikable(o: Obstacle): boolean {
  return o.kind.hp > 0 || o.kind.rule === 'gong';
}

/** How close a ghost has to get before it hurts you. */
const REACH_PLAYER = 16;
/**
 * How often the shaman's blessing turns an ordinary ghost into a person.
 *
 * The GDD wrote it at 10%, and at 10% the shaman was measurably the weakest
 * character in the game — 16.6 stages against 22 to 24 for everyone else,
 * outside the +/-15% parity the design gate demands. A person in a lane is not
 * a small tax: it removes a target AND blocks whatever is behind it. Six per
 * cent keeps the character's identity (this fighter's world has more bystanders
 * in it) at a price the rest of the kit can actually pay for.
 */
const BLESSING_RATE = 0.06;

/** Seconds a struck gong stays quiet. Roughly two beats at a middling tempo. */
const GONG_COOLDOWN = 1.1;
/**
 * Bare-handed hits a shield soaks before it comes apart.
 *
 * The shield started out as an absolute: no weapon, no ultimate, no kill. That
 * reads well on paper and played terribly — the bot lost 42 of 48 runs on stage
 * 16, the stage that introduces them, because a shield arriving while you
 * happen to hold no weapon is not a puzzle, it is a heart taken with no move
 * available. Chipping it keeps the lesson (a shield is expensive) and removes
 * the dead end. The proper answers still bypass it outright, which is what
 * keeps them worth having.
 */
const SHIELD_PLATES = 2;
/** Where a duelling ghost plants itself. */
const DUEL_X = 54;
/** Seconds per step of a duel sequence. */
const DUEL_TIME_PER = 0.62;
/** A ghost stopped by a blocking obstacle waits this far behind it. */
const BLOCK_GAP = 8;

export interface ArenaOptions {
  seed: number;
  characterKey: string;
  mountKey: string;
  scene: Scene;
  /** Difficulty 0..1, which the stage sets and the governor then moves. */
  difficulty: number;
}

export class Arena {
  readonly rng: Rng;
  readonly char: Character;
  readonly mountKind: Mount;
  readonly scene: Scene;

  // --- player ---------------------------------------------------------------
  hearts: number = T.HEARTS;
  /** Whiff stun: while positive, no strike lands. */
  stun = 0;
  /** Attack animation timer, purely for the renderer. */
  atkT = 0;
  atkSide: Side = 1;
  inv = 0;
  hitFlash = 0;
  /** Ultimate gauge, 0..1. */
  ult = 0;
  /** Seconds the ultimate's effect is still running. */
  ultActive = 0;
  ultSide: Side = 1;
  weapon: Weapon | null = null;

  /**
   * Mount gauge, 0..1. It fills from kills and drains while ridden, and both
   * the mounting and the dismounting happen on their own — the control scheme
   * in CLAUDE.md §1 is locked to two taps and a hold, so a mount cannot have a
   * button. Riding is therefore a rhythm the run falls into rather than a
   * resource to sit on, which is the better version anyway.
   */
  mountCharge = 0;
  mounted = false;
  /** Seconds since mounting, for the animation and the mount i-frames. */
  mountT = 0;
  /** Buffalo: hits this mount will still soak. */
  armour = 0;
  /** Tiger: strikes since the last doubled one. */
  strikeCount = 0;
  /** Boar: seconds until the next free charge. */
  boarT = 0;

  // --- world ----------------------------------------------------------------
  enemies: Enemy[] = [];
  obstacles: Obstacle[] = [];
  projectiles: Projectile[] = [];
  duel: Duel | null = null;

  // --- score ----------------------------------------------------------------
  score = 0;
  combo = 0;
  maxCombo = 0;
  kills = 0;
  misses = 0;
  /** Ghosts killed toward the stage's quota — friendlies and obstacles do not count. */
  quotaDone = 0;

  // --- speed governor (GDD §2, from OFDP) -----------------------------------
  /** Multiplies every enemy's speed. The governor moves it, nothing else. */
  speedScale = 1;
  private strikesInWindow = 0;
  private missesInWindow = 0;

  difficulty: number;
  time = 0;
  over = false;

  /** Drained by whoever is listening. Cleared every time it is read. */
  events: GameEvent[] = [];

  constructor(opts: ArenaOptions) {
    this.rng = new Rng(opts.seed);
    this.char = character(opts.characterKey);
    this.mountKind = mount(opts.mountKey);
    this.scene = opts.scene;
    this.difficulty = opts.difficulty;
  }

  // ==========================================================================
  // queries
  // ==========================================================================

  /**
   * How far out a strike reaches on this side, right now.
   *
   * Character and mount both scale it, and a lit fire obstacle eats into it —
   * which is the entire point of that obstacle: the lane still works, on worse
   * terms, and you can see the terms.
   */
  rangeOn(side: Side): number {
    let r = T.RANGE * this.char.reach;
    if (this.mounted) r *= this.mountKind.reach;
    if (!this.ignoresObstacles()) {
      for (const o of this.obstacles) {
        if (o.dead || o.side !== side || !o.on) continue;
        if (o.kind.rule === 'fire') r -= OBSTACLE.fireRangeLoss;
      }
    }
    return Math.max(24, r);
  }

  /** The turtle's rule: lane furniture stops applying. */
  ignoresObstacles(): boolean {
    return this.mounted && this.mountKind.rule === 'trample';
  }

  /** Whiff stun for the current loadout, including standing over mud. */
  private stunFor(side: Side): number {
    let s = T.MISS_STUN * this.char.stun;
    if (this.mounted) s *= this.mountKind.stun;
    if (!this.ignoresObstacles()) {
      for (const o of this.obstacles) {
        if (!o.dead && o.side === side && o.on && o.kind.rule === 'mud') s += OBSTACLE.mudStunAdd;
      }
    }
    return s;
  }

  /** The parry window, doubled by the naga. */
  private parryWindow(): number {
    const base = T.PROJECTILE.parryWindow;
    if (this.char.passive === 'deflect') return base * 2.2;
    if (this.mounted && this.mountKind.rule === 'parry') return base * 2;
    return base;
  }

  /** Combo multiplier, from the thresholds in T.COMBO. */
  multiplier(): number {
    const m = T.COMBO.mult;
    if (this.combo >= 50) return m[50];
    if (this.combo >= 25) return m[25];
    if (this.combo >= 10) return m[10];
    return 1;
  }

  private emit(e: GameEvent): void {
    this.events.push(e);
  }

  /** Read and clear. */
  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ==========================================================================
  // spawning
  // ==========================================================================

  spawnEnemy(key: string, side: Side, atX?: number): Enemy {
    const kind: EnemyKind = enemyKind(key);
    const base = T.ENEMY_SPD.base + T.ENEMY_SPD.perDiff * this.difficulty;
    const e: Enemy = {
      kind,
      side,
      x: atX ?? FIELD.LANE + this.rng.range(0, 60),
      hp: kind.hp,
      spd: base * kind.spd * this.speedScale,
      dead: false,
      deadT: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      hurt: 0,
      ph: this.rng.range(0, Math.PI * 2),
      climb: 0,
      hidden: false,
      throwT: this.rng.range(0.6, 1.4),
      feinted: false,
      illusion: false,
      shield: kind.role === 'shield' ? SHIELD_PLATES : 0,
    };
    /*
     * The shaman's blessing turns some ordinary ghosts friendly. It is written
     * as a spawn-time swap rather than a flag the strike code checks, so that
     * every other system — the renderer, the codex, the score — sees a friendly
     * and needs to know nothing about the shaman at all.
     */
    if (this.char.passive === 'blessing' && kind.role === 'normal' && this.rng.chance(BLESSING_RATE)) {
      e.kind = enemyKind('villager');
    }
    this.enemies.push(e);
    return e;
  }

  spawnObstacle(key: string, side: Side, atX?: number): Obstacle {
    const kind: ObstacleKind = obstacleKind(key);
    const o: Obstacle = {
      kind,
      side,
      x: atX ?? FIELD.LANE * this.rng.range(OBSTACLE.spawnAt[0], OBSTACLE.spawnAt[1]),
      hp: kind.hp,
      t: 0,
      on: kind.family !== 'hazard',
      fall: 0,
      cool: 0,
      dead: false,
      deadT: 0,
    };
    /*
     * A falling thing lands somewhere in front of the player — and it has to
     * land INSIDE the strike box, or it is a heart taken with no move
     * available.
     *
     * The first version dropped them anywhere out to 90 against a 72px box, so
     * roughly a third of every lantern in the game was unanswerable. It did not
     * look like a bug from the outside: hearts simply went missing on the
     * stages that use them, and the bot lost 41 of 48 runs on the first of
     * those stages. The ceiling here is deliberately under the box even after a
     * fire hazard has eaten into it.
     *
     * Only pick the spot when the caller did not: overriding an explicit
     * position meant `spawnObstacle(key, side, x)` ignored its own argument.
     */
    if (kind.family === 'falling' && atX === undefined) {
      o.x = this.rng.range(24, T.RANGE - OBSTACLE.fireRangeLoss - 6);
    }
    this.obstacles.push(o);
    return o;
  }

  private spawnProjectile(from: Enemy): void {
    this.projectiles.push({
      side: from.side,
      x: from.x,
      spd: 150 + 60 * this.difficulty,
      returned: false,
      dead: false,
      col: from.kind.accent,
    });
  }

  // ==========================================================================
  // input
  // ==========================================================================

  /**
   * A tap on one side. Applied immediately — see the note at the top of the
   * file about latency.
   */
  strike(side: Side): void {
    if (this.over) return;
    if (this.stun > 0) return;

    this.atkT = 0.14;
    this.atkSide = side;
    this.strikesInWindow++;

    if (this.duel) {
      this.duelInput(side);
      return;
    }

    // 1. A thrown thing beats everything else: it is the only target with a
    //    window rather than a distance, and missing it costs a heart.
    const proj = this.projectiles.find(
      (p) => !p.dead && !p.returned && p.side === side && p.x <= this.parryWindow() * p.spd
    );
    if (proj) {
      proj.returned = true;
      proj.spd *= 1.8;
      this.emit({ kind: 'parry', side, x: proj.x, col: proj.col });
      this.addCombo();
      return;
    }

    // 2. Otherwise the nearest thing in range on that side, ghost or furniture.
    const range = this.rangeOn(side);
    const target = this.nearestEnemy(side, range);
    const wall = this.ignoresObstacles() ? null : this.nearestObstacle(side, range);

    if (wall && (!target || wall.x < target.x)) {
      this.hitObstacle(wall, side);
      return;
    }
    if (!target) {
      this.whiff(side);
      return;
    }
    this.hitEnemy(target, side);
  }

  private nearestEnemy(side: Side, range: number): Enemy | null {
    let best: Enemy | null = null;
    for (const e of this.enemies) {
      if (e.dead || e.side !== side || e.hidden) continue;
      if (e.x > range || e.x < -8) continue;
      if (!best || e.x < best.x) best = e;
    }
    // The slingshot kid can reach past the box, for half the damage. It is
    // resolved here so that "in range" stays one idea everywhere else.
    if (!best && this.char.passive === 'sniper') {
      for (const e of this.enemies) {
        if (e.dead || e.side !== side || e.hidden) continue;
        if (e.x > range * 1.6 || e.x < -8) continue;
        // A pellet at that range cannot get through a plate.
        if (e.shield > 0) continue;
        if (!best || e.x < best.x) best = e;
      }
    }
    return best;
  }

  private nearestObstacle(side: Side, range: number): Obstacle | null {
    let best: Obstacle | null = null;
    for (const o of this.obstacles) {
      if (o.dead || o.side !== side) continue;
      if (!strikable(o)) continue;
      if (o.x > range) continue;
      if (!best || o.x < best.x) best = o;
    }
    return best;
  }

  /** A shield yields to a weapon, an ultimate, or a returned projectile. */
  private canBreakShield(): boolean {
    return this.weapon !== null || this.ultActive > 0;
  }

  private whiff(side: Side): void {
    this.stun = this.stunFor(side);
    this.combo = 0;
    this.misses++;
    this.missesInWindow++;
    this.emit({ kind: 'whiff', side });
  }

  private hitEnemy(e: Enemy, side: Side): void {
    if (e.illusion) {
      // The mirror's ghost. Striking it is a whiff that looks like a hit, so
      // the illusion is removed here rather than left to confuse twice.
      e.dead = true;
      this.whiff(side);
      return;
    }

    if (e.kind.role === 'friendly') {
      this.hearts--;
      this.combo = 0;
      this.stun = 0.45;
      this.killEnemy(e, side, true);
      this.emit({ kind: 'friendly', side, x: e.x, key: e.kind.key });
      if (this.hearts <= 0) this.gameOver();
      return;
    }

    if (e.kind.role === 'healer') {
      this.hearts = Math.min(T.HEARTS, this.hearts + 1);
      this.killEnemy(e, side);
      this.emit({ kind: 'heal', side, x: e.x, n: this.hearts });
      return;
    }

    if (e.kind.role === 'duel') {
      this.startDuel(e);
      return;
    }

    /*
     * A plate takes the hit instead of the ghost. It still counts as a landed
     * strike — the chain survives, the sound plays — so chipping a shield feels
     * like progress rather than like a wasted tap.
     */
    if (e.shield > 0 && !this.canBreakShield()) {
      e.shield--;
      e.x += T.KNOCK;
      e.hurt = 0.15;
      this.addCombo();
      this.emit({ kind: 'hit', side, x: e.x, col: e.kind.accent, n: e.hp, key: e.kind.key });
      return;
    }
    // A weapon, an ultimate or a returned throw goes straight through it.
    e.shield = 0;

    let dmg = 1;
    if (this.char.passive === 'sniper' && e.x > this.rangeOn(side)) dmg = 0.5;
    // The tiger's rule: every third strike lands twice.
    this.strikeCount++;
    if (this.mounted && this.mountKind.rule === 'double' && this.strikeCount % 3 === 0) dmg *= 2;
    if (this.weapon) {
      dmg = this.weapon.kind === 'blade' ? 2 : this.weapon.kind === 'gun' ? 3 : 2;
      this.weapon.uses--;
      if (this.weapon.uses <= 0) this.weapon = null;
    }

    e.hp -= dmg;
    if (e.hp <= 0) {
      this.killEnemy(e, side);
      // A jumper that dies does not jump. One that survives does.
    } else {
      e.x += T.KNOCK;
      e.hurt = 0.15;
      this.emit({ kind: 'hit', side, x: e.x, col: e.kind.col, n: e.hp, key: e.kind.key });
      this.addCombo();
      if (e.kind.role === 'jumper') {
        e.side = (e.side === 1 ? -1 : 1) as Side;
        e.x = Math.max(e.x, this.rangeOn(e.side) + 20);
      }
    }
  }

  private hitObstacle(o: Obstacle, side: Side): void {
    if (o.kind.rule === 'gong') {
      /*
       * The gong is not in the way — it is an offer: a lane with one in it is
       * never a whiff, so it is somewhere to put a tap you would otherwise
       * waste.
       *
       * It has to go quiet after being struck. Without the cooldown it is an
       * infinite combo machine — the bot found a 1,044 chain standing in front
       * of one — and an infinite combo is an infinite score, an infinite
       * multiplier and a band stuck at maximum tempo. It rings again on the
       * next beat or so, which also ties it to the music it belongs to.
       */
      if (o.cool > 0) {
        this.whiff(side);
        return;
      }
      o.cool = GONG_COOLDOWN;
      this.addCombo();
      this.score += o.kind.score * this.multiplier();
      this.emit({ kind: 'gong', side, x: o.x, col: o.kind.col });
      return;
    }
    o.hp--;
    if (o.hp > 0) {
      this.emit({ kind: 'hit', side, x: o.x, col: o.kind.col, n: o.hp, key: o.kind.key });
      this.addCombo();
      return;
    }
    o.dead = true;
    this.score += o.kind.score * this.multiplier();
    this.addCombo();
    this.emit({ kind: 'break', side, x: o.x, col: o.kind.col, key: o.kind.key });

    if (o.kind.rule === 'stall') this.weapon = { kind: 'skewer', uses: 3 };
    if (o.kind.rule === 'firecracker') this.chainExplode(side, o.x);
    // A bone pile does not simply vanish: what is left of it fouls the ground,
    // so clearing the lane and having clean footing are two different jobs.
    if (o.kind.rule === 'rubble') this.spawnObstacle('mud', side, o.x).on = true;
  }

  private killEnemy(e: Enemy, side: Side, silent = false): void {
    e.dead = true;
    e.deadT = 0;
    e.vx = this.rng.range(240, 420);
    e.vy = -this.rng.range(180, 340);
    e.rot = this.rng.range(4, 11) * side;
    if (silent) return;

    this.kills++;
    this.quotaDone++;
    this.score += e.kind.score * this.multiplier();
    this.addCombo();
    this.emit({ kind: 'kill', side, x: e.x, col: e.kind.col, key: e.kind.key });

    if (e.kind.role === 'armed') {
      this.weapon = {
        kind: e.kind.key === 'gunner' ? 'gun' : e.kind.key === 'skewer' ? 'skewer' : 'blade',
        uses: 3,
      };
    }

    this.ult = Math.min(1, this.ult + this.char.ultPerKill);
    if (!this.mounted) this.mountCharge = Math.min(1, this.mountCharge + MOUNT.chargePerKill);

    if (this.combo > 0 && this.combo % T.COMBO.finisherEvery === 0) {
      this.emit({ kind: 'finisher', side, x: e.x, n: this.combo });
    }
  }

  private addCombo(): void {
    // The rooster's rule. Everything downstream — score, music, finishers —
    // reads the combo, so raising it here raises all three at once, which is
    // exactly the feel that mount is meant to have.
    const step = this.mounted && this.mountKind.rule === 'combo' ? 2 : 1;
    this.combo += step;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
  }

  /** Firecrackers: clear the lane, and stun the player if they are close. */
  private chainExplode(side: Side, at: number): void {
    for (const e of this.enemies) {
      if (e.dead || e.side !== side) continue;
      if (Math.abs(e.x - at) > 90) continue;
      if (e.kind.role === 'friendly') continue;
      this.killEnemy(e, side);
    }
    if (at < 60) this.stun = Math.max(this.stun, 0.2);
  }

  // ==========================================================================
  // ultimate
  // ==========================================================================

  /** Fired by Input once a hold passes T.HOLD_ULT with a full gauge. */
  fireUlt(side: Side): void {
    if (this.over || this.ult < 1) return;
    this.ult = 0;
    this.ultSide = side;
    this.ultActive = this.char.ult === 'oil' ? 3 : this.char.ult === 'bind' ? 4 : this.char.ult === 'dance' ? 5 : 0.4;
    this.emit({ kind: 'ult', side, n: 1 });

    // Hell's caltrops: an ultimate fired through them comes back at you. It is
    // the one obstacle that punishes the button you were saving up for.
    if (!this.ignoresObstacles()) {
      const spiked = this.obstacles.some((o) => !o.dead && o.side === side && o.on && o.kind.rule === 'caltrop');
      if (spiked) this.hurt(true);
    }

    const sweep: Side[] = this.char.ult === 'sweep' || this.char.ult === 'chain' || this.char.ult === 'dance' ? [-1, 1] : [side];
    for (const s of sweep) {
      const reach = this.char.ult === 'sweep' ? this.rangeOn(s) * 2 : FIELD.LANE;
      for (const e of this.enemies) {
        if (e.dead || e.side !== s || e.x > reach) continue;
        if (e.kind.role === 'friendly') continue;
        this.killEnemy(e, s);
      }
      for (const o of this.obstacles) {
        if (o.dead || o.side !== s || o.kind.hp <= 0 || o.x > reach) continue;
        o.dead = true;
        this.emit({ kind: 'break', side: s, x: o.x, col: o.kind.col, key: o.kind.key });
      }
    }
  }

  // ==========================================================================
  // duel
  // ==========================================================================

  private startDuel(e: Enemy): void {
    const len = e.kind.key === 'nemesis' ? 12 : 5 + this.rng.int(5);
    const seq: Side[] = [];
    for (let i = 0; i < len; i++) seq.push(this.rng.chance(0.5) ? -1 : 1);
    e.x = DUEL_X;
    this.duel = { enemy: e, seq, at: 0, time: len * DUEL_TIME_PER };
    this.emit({ kind: 'duelStart', side: e.side, n: len });
  }

  private duelInput(side: Side): void {
    const d = this.duel;
    if (!d) return;
    if (d.seq[d.at] !== side) {
      this.duel = null;
      d.enemy.x = DUEL_X + 40;
      this.emit({ kind: 'duelFail', side });
      this.hurt();
      return;
    }
    d.at++;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.emit({ kind: 'hit', side, x: d.enemy.x, col: d.enemy.kind.accent, n: d.seq.length - d.at });
    if (d.at >= d.seq.length) {
      this.duel = null;
      this.killEnemy(d.enemy, side);
      this.emit({ kind: 'duelWin', side, n: d.seq.length });
    }
  }

  // ==========================================================================
  // damage
  // ==========================================================================

  hurt(ignoreArmour = false): void {
    if (this.inv > 0 || this.over) return;
    // The buffalo's plate. It is spent rather than reduced, so the player can
    // count it: one hit, gone, and it grows back while you keep riding.
    if (!ignoreArmour && this.armour > 0) {
      this.armour--;
      this.inv = 0.5;
      this.emit({ kind: 'hurt', n: 0 });
      return;
    }
    this.hearts--;
    this.inv = T.INV_TIME;
    this.hitFlash = T.HIT_FLASH;
    this.combo = 0;
    this.missesInWindow++;
    this.emit({ kind: 'hurt', n: this.hearts });
    if (this.hearts <= 0) this.gameOver();
  }

  private gameOver(): void {
    this.over = true;
    this.emit({ kind: 'gameOver', n: this.score });
  }

  // ==========================================================================
  // update
  // ==========================================================================

  update(dt: number): void {
    if (this.over) return;
    this.time += dt;

    // 1. timers
    if (this.stun > 0) this.stun -= dt;
    if (this.atkT > 0) this.atkT -= dt;
    if (this.inv > 0) this.inv -= dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;
    if (this.ultActive > 0) this.ultActive -= dt;

    this.updateMount(dt);

    // 2. obstacles decide what the lanes mean this frame
    this.updateObstacles(dt);

    // 3. enemies
    this.updateEnemies(dt);

    // 4. projectiles
    this.updateProjectiles(dt);

    // 5. duel clock
    if (this.duel) {
      this.duel.time -= dt;
      if (this.duel.time <= 0) {
        this.duel.enemy.x = DUEL_X + 40;
        this.duel = null;
        this.emit({ kind: 'duelFail' });
        this.hurt();
      }
    }

    this.governor();
  }

  private updateMount(dt: number): void {
    if (this.mounted) {
      this.mountT += dt;
      this.mountCharge -= MOUNT.drainPerSec * this.mountKind.drain * dt;
      // The buffalo regrows its plate while ridden, capped at one.
      if (this.mountKind.rule === 'armour' && this.armour < 1 && this.mountT > 1.5) this.armour = 1;
      // The boar charges on its own into whichever lane is busier.
      if (this.mountKind.rule === 'charge') {
        this.boarT -= dt;
        if (this.boarT <= 0) {
          this.boarT = 2.2;
          this.boarCharge();
        }
      }
      if (this.mountCharge <= 0) {
        this.mountCharge = 0;
        this.mounted = false;
        this.armour = 0;
        this.emit({ kind: 'unmount' });
      }
      return;
    }
    if (this.mountCharge >= 1) {
      this.mounted = true;
      this.mountT = 0;
      this.inv = Math.max(this.inv, MOUNT.mountIframes);
      this.armour = this.mountKind.rule === 'armour' ? 1 : 0;
      this.boarT = 1.2;
      this.strikeCount = 0;
      this.emit({ kind: 'mount', key: this.mountKind.key });
    }
  }

  private boarCharge(): void {
    let lead: Enemy | null = null;
    for (const e of this.enemies) {
      if (e.dead || e.hidden || e.kind.role === 'friendly') continue;
      if (!lead || e.x < lead.x) lead = e;
    }
    if (lead && lead.x < FIELD.LANE * 0.8) this.killEnemy(lead, lead.side);
  }

  private updateObstacles(dt: number): void {
    for (const o of this.obstacles) {
      o.t += dt;
      if (o.cool > 0) o.cool -= dt;
      if (o.dead) {
        o.deadT += dt;
        continue;
      }
      if (o.kind.family === 'hazard' && o.kind.rule !== 'gong') {
        // A hazard pulses so it is a rhythm rather than a wall of bad news.
        const cycle = OBSTACLE.hazardOn + OBSTACLE.hazardOff;
        o.on = o.t % cycle < OBSTACLE.hazardOn;
      }
      if (o.kind.family === 'falling') {
        o.fall += dt / OBSTACLE.fallTime;
        if (o.fall >= 1) {
          o.dead = true;
          // A lantern that lands costs a heart. A firecracker that lands goes
          // off harmlessly — it only matters if you break it in the air.
          if (o.kind.rule === 'lantern') this.hurt();
          this.emit({ kind: 'break', side: o.side, x: o.x, col: o.kind.col, key: o.kind.key });
        }
      }
      if (o.kind.rule === 'cart') {
        o.x -= (40 + 30 * this.difficulty) * dt;
        if (o.x <= REACH_PLAYER) {
          o.dead = true;
          this.hurt();
        }
      }
      if (o.kind.rule === 'mirror' && o.t > 0.8 && !o.dead) {
        // The mirror shows one ghost that is not there, once.
        const already = this.enemies.some((e) => e.illusion && !e.dead && e.side === o.side);
        if (!already && this.rng.chance(dt * 0.7)) {
          const ghost = this.spawnEnemy('sheet', o.side, o.x - 20);
          ghost.illusion = true;
        }
      }
    }
    this.obstacles = this.obstacles.filter((o) => !(o.dead && o.deadT > 1.2));

    // Veils decide, every frame, which ghosts are hidden.
    for (const e of this.enemies) e.hidden = false;
    if (this.ignoresObstacles()) return;
    for (const o of this.obstacles) {
      if (o.dead) continue;
      if (o.kind.rule !== 'smoke' && o.kind.rule !== 'cloth') continue;
      if (o.kind.rule === 'smoke' && o.t > OBSTACLE.smokeHide + 2) continue;
      const edge = this.rangeOn(o.side);
      for (const e of this.enemies) {
        if (e.dead || e.side !== o.side) continue;
        /*
         * Behind the veil, from the player's point of view — but never once it
         * is close enough to hit.
         *
         * A hidden ghost is not a legal target, so a veil that reached into the
         * strike box was asking the player to answer something it refused to
         * show them. Scene 4 introduces all three veils at once and its first
         * stage was the worst in the game because of it. Hiding the approach
         * and revealing the arrival keeps the tension — you cannot count what
         * is coming — and gives back the half second GDD §4 promises.
         */
        if (e.x <= edge + 24) continue;
        if (e.x > o.x && e.x < o.x + 70) e.hidden = true;
      }
    }
  }

  private updateEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (e.dead) {
        e.deadT += dt;
        continue;
      }
      if (e.hurt > 0) e.hurt -= dt;

      // Frozen by an ultimate that freezes.
      const frozen = this.ultActive > 0 && (this.char.ult === 'bind' || this.char.ult === 'dance');
      if (frozen) continue;

      /*
       * A duel stops the world.
       *
       * A duel asks for up to nine presses in a fixed order, which is up to
       * five seconds during which every input the player has is spoken for. If
       * the rest of the lane keeps walking, those five seconds are five seconds
       * of unanswerable arrivals — stage 18, the first stage that puts a
       * duellist in a full wave, cleared 0% of the time. Everyone else waits.
       */
      if (this.duel) continue;

      // Blocked by furniture in front of it.
      const wall = this.blockerFor(e);
      if (wall) {
        e.climb += dt;
        if (e.climb < OBSTACLE.climbTime) {
          e.x = wall.x + BLOCK_GAP;
          continue;
        }
      } else {
        e.climb = 0;
      }

      e.x -= e.spd * dt;

      // A feint switches lanes once, just before it would be in range.
      if (e.kind.role === 'feint' && !e.feinted && e.x < this.rangeOn(e.side) + 34) {
        e.feinted = true;
        e.side = (e.side === 1 ? -1 : 1) as Side;
        e.x += 26;
      }

      if (e.kind.role === 'thrower') {
        e.throwT -= dt;
        if (e.throwT <= 0 && e.x > 70) {
          e.throwT = this.rng.range(1.6, 2.6);
          this.spawnProjectile(e);
        }
      }

      if (e.x <= REACH_PLAYER) {
        /*
         * An illusion is a trick of the light and cannot touch you.
         *
         * It could, and that was the worst bug in the game: the mirror spawns a
         * ghost that is not a legal target, so striking it whiffs — and then it
         * walked into the player and took a heart anyway. Unhittable and
         * lethal is not a puzzle, and it is why the stage that introduces
         * mirrors cleared at 58% while every stage after it was above 75%.
         */
        if (e.illusion) {
          e.dead = true;
          continue;
        }
        if (e.kind.role === 'friendly') {
          /*
           * Walks past. That is the whole of it, and the reason it is hard.
           *
           * Letting one through is the shaman's payment: GDD §3 promises the
           * blessing makes the game harder AND worth more, and without the
           * second half the shaman was simply the weakest character — it came
           * out 19% behind the rest in the bot runs, outside the ±15% the
           * design gate allows.
           */
          if (e.x < -FIELD.LANE) {
            e.dead = true;
            if (this.char.passive === 'blessing') {
              this.score += 25 * this.multiplier();
              this.ult = Math.min(1, this.ult + this.char.ultPerKill);
            }
          }
          continue;
        }
        if (e.kind.role === 'duel') {
          this.startDuel(e);
          continue;
        }
        e.dead = true;
        e.deadT = 0;
        e.vx = 260;
        e.vy = -280;
        e.rot = 4;
        this.hurt();
      }
    }
    this.enemies = this.enemies.filter((e) => !(e.dead && e.deadT > 1.3) && e.x > -FIELD.LANE - 80);
  }

  /** The nearest un-broken blocking obstacle between a ghost and the player. */
  private blockerFor(e: Enemy): Obstacle | null {
    if (this.ignoresObstacles()) return null;
    let best: Obstacle | null = null;
    for (const o of this.obstacles) {
      if (o.dead || o.side !== e.side) continue;
      if (o.kind.family !== 'block' || o.kind.rule === 'cart') continue;
      if (o.x >= e.x) continue;
      if (!best || o.x > best.x) best = o;
    }
    return best;
  }

  private updateProjectiles(dt: number): void {
    // Thrown things wait out a duel too, for the same reason the walkers do.
    if (this.duel) return;
    for (const p of this.projectiles) {
      if (p.dead) continue;
      if (p.returned) {
        p.x += p.spd * dt;
        // A returned throw takes out the first thing it meets on the way out.
        for (const e of this.enemies) {
          if (e.dead || e.side !== p.side || e.kind.role === 'friendly') continue;
          if (Math.abs(e.x - p.x) < 20) {
            this.killEnemy(e, p.side);
            p.dead = true;
            break;
          }
        }
        if (p.x > FIELD.LANE + 60) p.dead = true;
        continue;
      }
      p.x -= p.spd * dt;
      if (p.x <= REACH_PLAYER) {
        p.dead = true;
        this.hurt();
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  /**
   * The speed governor from GDD §2: play well and the fight speeds up, struggle
   * and it slows down. It is checked on a window of strikes rather than on a
   * clock so that it measures the player, not the stage.
   */
  private governor(): void {
    if (this.strikesInWindow < T.GOVERNOR.window) return;
    const missed = this.missesInWindow;
    if (missed <= T.GOVERNOR.missUp) this.speedScale *= 1 + T.GOVERNOR.up;
    else if (missed >= T.GOVERNOR.missDown) this.speedScale *= 1 - T.GOVERNOR.down;
    this.speedScale = Math.max(0.6, Math.min(2.2, this.speedScale));
    this.strikesInWindow = 0;
    this.missesInWindow = 0;
    // Ghosts already walking keep the speed they were born with; only new ones
    // feel the change, which stops the screen lurching under the player.
  }
}
