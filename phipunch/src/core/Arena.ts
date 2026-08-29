import { character, type Character } from '@/config/characters';
import { enemyKind, type EnemyKind } from '@/config/enemies';
import { mount, type Mount } from '@/config/mounts';
import { obstacleKind, type ObstacleKind } from '@/config/obstacles';
import { BOONS, BOON_EVERY, punchesFor, type Boon, type PunchMove } from '@/config/skills';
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
 * cent got it inside the gate; after the move list went in it drifted back to
 * the bottom, so it is 4.5 now. The character's identity survives either way —
 * this fighter's world simply has more bystanders in it.
 */
const BLESSING_RATE = 0.045;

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

  // --- moves and boons ------------------------------------------------------
  /** The move list for this character, and where we are in it. */
  readonly punches: readonly PunchMove[];
  /**
   * The move that will be thrown NEXT, not the one just thrown.
   *
   * This ordering is load-bearing. `rangeOn` reads the move, and the strike box
   * painted on the floor reads `rangeOn` — so if the move were chosen at the
   * moment of the strike, the box the player aimed with would belong to the
   * previous move and the box the strike used would belong to the new one.
   * Measured, that cost the bot two thirds of its average combo and half the
   * campaign; felt, it is the "hitbox is off" complaint. Deciding in advance
   * makes the guide on the floor a promise the strike keeps.
   */
  move: PunchMove;
  /** The move currently being animated. The renderer poses the rig from this. */
  thrown: PunchMove;
  private punchAt = 0;
  /** Strikes left before the next boon roll. */
  private boonIn: number;
  /** The boon currently running, and how long it has left. */
  boon: Boon | null = null;
  boonT = 0;
  /** Multiplies every enemy's speed while a slowing boon runs. */
  boonSlow = 1;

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
    this.punches = punchesFor(this.char.key);
    this.move = this.punches[0];
    this.thrown = this.punches[0];
    this.boonIn = BOON_EVERY.min + this.rng.int(BOON_EVERY.max - BOON_EVERY.min);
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
      /*
       * A blessed soul hurries away, and that is what makes the passive
       * balanceable at all.
       *
       * The cost of the blessing is not that it removes a target — it is that
       * the person it leaves behind BLOCKS the lane, because a strike always
       * resolves against the nearest thing in the box. No amount of score or
       * gauge pays for a blocked lane, which is why the shaman sat at the
       * bottom of the roster through six rounds of tuning at three different
       * blessing rates and two different stat lines. Letting them run keeps
       * the flavour and the "do not hit this" tension while handing the lane
       * back in a fraction of the time.
       */
      e.spd *= 1.9;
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

    /*
     * Throw the move that was already chosen, then choose the next one.
     *
     * It walks the list rather than picking at random: a random pick repeats,
     * and two identical strikes in a row is the exact thing the move list
     * exists to prevent. The occasional skip keeps it from being a metronome.
     */
    this.thrown = this.move;
    this.punchAt = (this.punchAt + (this.rng.chance(0.22) ? 2 : 1)) % this.punches.length;
    this.move = this.punches[this.punchAt];
    this.atkT = this.thrown.time;
    this.atkSide = side;
    this.strikesInWindow++;
    this.rollBoon();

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
    /*
     * The slingshot reaches past the box for reduced damage. At half it was too
     * reduced: everything tough took twice as long to put down, and the kid came
     * out bottom of the roster once the bot started making the mistakes that
     * make a slow kill expensive. Two thirds still makes the long shot a worse
     * trade than closing the distance, which is the point of it.
     */
    if (this.char.passive === 'sniper' && e.x > this.rangeOn(side)) dmg = 0.65;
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
  // boons — the special moves that fire on their own (GDD 6.2)
  // ==========================================================================

  /**
   * Count down to the next boon and fire one when it comes up.
   *
   * Tied to strikes rather than to the clock on purpose: it is a reward for
   * playing, so a player who is fighting hard sees them and a player who is
   * standing still does not.
   */
  private rollBoon(): void {
    if (--this.boonIn > 0) return;
    this.boonIn = BOON_EVERY.min + this.rng.int(BOON_EVERY.max - BOON_EVERY.min);
    const boon = this.rng.weighted(BOONS, (b) => b.weight);
    this.fireBoon(boon);
  }

  fireBoon(boon: Boon): void {
    this.boon = boon;
    this.boonT = boon.time;
    this.emit({ kind: 'boon', key: boon.key, col: boon.col, n: 1 });

    const clear = (side: Side, only?: (e: Enemy) => boolean): void => {
      for (const e of this.enemies) {
        if (e.dead || e.side !== side || e.kind.role === 'friendly') continue;
        if (only && !only(e)) continue;
        this.killEnemy(e, side);
      }
    };
    const fuller = (): Side => {
      const l = this.enemies.filter((e) => !e.dead && e.side === -1).length;
      const r = this.enemies.filter((e) => !e.dead && e.side === 1).length;
      return (l > r ? -1 : 1) as Side;
    };

    switch (boon.effect) {
      case 'lightning':
        clear(fuller());
        break;
      case 'stampede':
        clear(-1);
        clear(1);
        break;
      case 'holyWater':
        // Only the ordinary ones. The tough, the shielded and the duellists are
        // the fight; a boon that removed those would remove the stage.
        for (const s2 of [-1, 1] as Side[]) clear(s2, (e) => e.kind.hp === 1 && e.kind.role === 'normal');
        break;
      case 'firecrackers': {
        const side = fuller();
        this.chainExplode(side, 60);
        break;
      }
      case 'blessing':
        this.hearts = Math.min(T.HEARTS, this.hearts + 1);
        break;
      case 'spirit':
        this.ult = 1;
        break;
      case 'mud':
      case 'dance':
        // Both are states rather than events; `updateBoon` runs them.
        break;
    }
  }

  private updateBoon(dt: number): void {
    if (!this.boon) return;
    if (this.boon.time > 0) {
      this.boonT -= dt;
      if (this.boonT <= 0) {
        this.boon = null;
        this.boonSlow = 1;
        return;
      }
      this.boonSlow = this.boon.effect === 'mud' ? 0.35 : this.boon.effect === 'dance' ? 0 : 1;
      return;
    }
    // An instant boon is only kept around long enough for the renderer to see
    // it. Clearing the slow here matters: an instant boon landing on top of a
    // running mud or dance replaced `boon` without ever ending it, and the
    // field stayed at a third speed for the rest of the stage.
    this.boonSlow = 1;
    this.boonT -= dt;
    if (this.boonT < -0.6) this.boon = null;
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
    this.updateBoon(dt);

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

      e.x -= e.spd * this.boonSlow * dt;

      // A feint switches lanes once, just before it would be in range.
      if (e.kind.role === 'feint' && !e.feinted && e.x < this.rangeOn(e.side) + 34) {
        e.feinted = true;
        e.side = (e.side === 1 ? -1 : 1) as Side;
        e.x += 26;
      }

      if (e.kind.role === 'thrower') {
        e.throwT -= dt;
        /*
         * At most two things in the air at once.
         *
         * A thrown thing has a deadline rather than a distance — it must be
         * answered inside the parry window or it costs a heart — and the player
         * has one tap at a time. The riverbank is the only scene with two
         * throwers in its pool, and it was the hardest stretch in the game by a
         * distance, with thrown objects the single largest cause of lost
         * hearts. Two is what a pair of hands can answer.
         */
        const inFlight = this.projectiles.filter((q) => !q.dead && !q.returned).length;
        if (e.throwT <= 0 && e.x > 70 && inFlight < 2) {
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
