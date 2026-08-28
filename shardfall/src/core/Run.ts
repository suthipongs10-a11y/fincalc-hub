import { T, PROTO } from '@/config/tuning';
import { GUNS, GUN_KEYS, type Gun, type GunKey } from '@/config/guns';
import { BOX, DIRT, EMPTY, GEM, Grid, STONE } from './Grid';
import { genTo } from './LevelGen';
import { makeRunRng, type RunRng } from './Rng';
import { moveX, moveY, overlaps } from './Physics';
import { spawnShot, stepBullet, type Bullet, type BulletWorld } from './Bullet';
import { stompable, updateEnemy, type Enemy } from './Enemy';
import { createPlayer, depthOf, gainHeart, jump, refill, steer, tickTimers, tryShootKick, type Player } from './Player';
import { rewardAt } from './Combo';
import { drowned, waterSpeed } from './Water';
import { approach } from './math';
import type { RunEvent } from './events';

/**
 * One descent, start to drowning.
 *
 * This is the whole game as far as the rules are concerned: everything the
 * player can do happens inside `step`, and the only way anything else learns
 * about it is the event list. `render/` may read this state; nothing here may
 * read `render/` — ARCH.md section 1.
 *
 * `step` advances by a FIXED slice of time. The caller runs it as many times as
 * the frame needs. That is not tidiness: the Daily Dive promises one seed is
 * one descent on every device, and physics that follows the display's refresh
 * rate would hand a 120 Hz phone a different run from a 60 Hz one.
 */

export interface StepInput {
  /** The finger is down, or the key is held. */
  hold: boolean;
  /** -1, 0 or 1. The dead zone is decided by the input layer, not here. */
  dirX: number;
  /** True on the frame the press started — jump, or light the boots. */
  press: boolean;
}

export type ItemKind = 'gem' | 'heart' | 'gun' | 'ammo';

export interface Item {
  x: number;
  y: number;
  vy: number;
  kind: ItemKind;
  got: boolean;
}

export type RunState = 'playing' | 'over';

export class Run {
  /** The fixed simulation step. 120 Hz: fine enough that a fast bullet still
   *  tests every tile it crosses, cheap enough to run 1,000 bot runs. */
  static readonly DT = 1 / 120;

  readonly grid = new Grid();
  readonly rng: RunRng;
  readonly player: Player;
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  items: Item[] = [];
  events: RunEvent[] = [];

  state: RunState = 'playing';
  gunKey: GunKey;
  /** Seconds since the run began. Enemy bobbing reads it, so it is core state. */
  time = 0;
  camY = 0;
  waterY = -T.H * 0.6;
  /**
   * Where the player and camera were at the start of this step.
   *
   * Kept here so the renderer can draw between two simulation states. The
   * simulation runs at a fixed 120 Hz and a display may not be a divisor of
   * that — 90 Hz alternates one and two steps a frame — and without something
   * to interpolate against, that alternation is visible as a shimmer on every
   * edge. This is state, not rendering: nothing in this file reads it.
   */
  prev = { x: 0, y: 0, camY: 0 };
  /** Deepest point reached, in metres. The score. */
  depth = 0;
  gems = 0;
  /** Blocks broken this run — the bot reports it, missions will use it. */
  dug = 0;
  private fireT = 0;

  constructor(readonly seed: number, gunKey: GunKey = 'pistol') {
    this.rng = makeRunRng(seed);
    this.gunKey = gunKey;
    this.player = createPlayer(GUNS[gunKey].ammo);
    this.prev = { x: this.player.x, y: this.player.y, camY: this.camY };
    genTo(this.grid, Math.ceil(T.H / T.TILE) + PROTO.genAhead, this.rng.gen, this.enemies);
  }

  get gun(): Gun {
    return GUNS[this.gunKey];
  }

  private emit(e: RunEvent): void {
    this.events.push(e);
  }

  /** Centre of the player, which is what most effects want to be told about. */
  private get px(): number {
    return this.player.x + this.player.w / 2;
  }
  private get py(): number {
    return this.player.y + this.player.h / 2;
  }

  // ---------------------------------------------------------------- world ---

  /**
   * Break a block. Stone and empty are not breakable, and saying so is what
   * stops a bullet — so this returning false is load-bearing, not a guard.
   */
  breakTile = (c: number, r: number): boolean => {
    const t = this.grid.tile(c, r);
    if (t === EMPTY || t === STONE) return false;

    this.grid.set(c, r, EMPTY);
    this.dug++;
    const x = c * T.TILE + T.TILE / 2;
    const y = r * T.TILE + T.TILE / 2;
    this.emit({ t: 'break', c, r, tile: t, x, y, pieces: T.JUICE.debrisMin });

    if (t === GEM) this.items.push({ x, y, vy: PROTO.gemPop, kind: 'gem', got: false });
    if (t === BOX) {
      const kind: ItemKind = this.rng.play.chance(PROTO.boxHeartChance)
        ? 'heart'
        : this.rng.play.chance(PROTO.boxGunChance)
          ? 'gun'
          : 'ammo';
      this.items.push({ x, y, vy: PROTO.boxPop, kind, got: false });
    }
    return true;
  };

  private damage = (e: Enemy, dmg: number, x: number, y: number): void => {
    e.hp -= dmg;
    this.emit({ t: 'hit', x, y });
    if (e.hp <= 0) {
      e.alive = false;
      this.gems += PROTO.killGems;
      this.emit({ t: 'kill', x: e.x + e.w / 2, y: e.y + e.h / 2, kind: e.kind });
    }
  };

  private spark = (x: number, y: number): void => {
    this.emit({ t: 'spark', x, y });
  };

  private get bulletWorld(): BulletWorld {
    return {
      grid: this.grid,
      enemies: this.enemies,
      breakTile: this.breakTile,
      damage: this.damage,
      spark: this.spark,
    };
  }

  private hurt(knock: number, reason: 'enemy' | 'spike'): void {
    const p = this.player;
    if (p.inv > 0) return;
    p.hearts--;
    p.inv = T.INV_TIME;
    p.vy = PROTO.hurtLift;
    p.vx = knock;
    p.combo = 0;
    this.emit({ t: 'hurt', x: this.px, y: this.py, reason });
    if (p.hearts <= 0) this.gameOver('hearts');
  }

  private gameOver(reason: 'water' | 'hearts'): void {
    if (this.state === 'over') return;
    this.state = 'over';
    this.emit({ t: 'gameover', reason });
  }

  // ----------------------------------------------------------------- step ---

  step(input: StepInput): void {
    if (this.state !== 'playing') return;
    const dt = Run.DT;
    const p = this.player;
    this.prev.x = p.x;
    this.prev.y = p.y;
    this.prev.camY = this.camY;
    this.time += dt;

    if (input.press) {
      if (p.ground) {
        jump(p);
        this.emit({ t: 'jump', x: this.px, y: this.py });
      } else {
        tryShootKick(p);
      }
    }

    steer(p, input.dirX, dt);

    // --- gunboots ---
    p.shooting = input.hold && !p.ground && p.ammo > 0;
    if (p.shooting) {
      p.vy += T.G * dt;
      if (p.vy > T.HOVER_VY) p.vy = T.HOVER_VY;
      this.fireT -= dt;
      if (this.fireT <= 0) {
        this.fireT = 1 / this.gun.rate;
        p.ammo--;
        for (const b of spawnShot(this.gun, this.px, p.y + p.h, this.rng.play)) {
          this.bullets.push(b);
        }
        this.emit({ t: 'shoot', x: this.px, y: p.y + p.h, gun: this.gunKey });
      }
    } else {
      p.vy += T.G * dt;
    }
    p.vy = Math.min(p.vy, T.FALL_MAX);

    // --- move ---
    moveX(p, this.grid, dt);
    const wasGround = p.ground;
    p.ground = moveY(p, this.grid, dt);
    if (p.ground && !wasGround) {
      if (p.combo > 1) this.gems += p.combo * PROTO.comboGems;
      this.emit({ t: 'land', x: this.px, y: p.y + p.h, combo: p.combo });
      p.combo = 0;
      p.squash = 0.7;
      refill(p);
    }
    tickTimers(p, dt);

    // --- bullets ---
    for (const b of this.bullets) {
      stepBullet(b, this.bulletWorld, dt);
      if (b.y > this.camY + T.H + PROTO.bulletCull) b.dead = true;
    }
    if (this.bullets.some((b) => b.dead)) this.bullets = this.bullets.filter((b) => !b.dead);

    // --- enemies ---
    for (const e of this.enemies) {
      if (!e.alive) continue;
      updateEnemy(e, this.grid, dt, this.time);
      if (e.kind !== 'bat' && e.y > this.waterY + 2000) e.alive = false;
      if (p.inv > 0 || !overlaps(p, e)) continue;

      const fromTop = p.vy > 0 && p.y + p.h - e.y < PROTO.stompReach;
      if (fromTop && stompable(e)) {
        e.alive = false;
        p.vy = -T.STOMP_BOUNCE;
        p.combo++;
        if (p.combo > p.comboBest) p.comboBest = p.combo;
        p.squash = 1.4;
        refill(p);
        this.gems += PROTO.stompGems;
        this.emit({ t: 'stomp', x: e.x + e.w / 2, y: e.y + e.h / 2, combo: p.combo });
        this.payReward(p.combo, e.x + e.w / 2, e.y);
      } else if (fromTop) {
        this.hurt(p.vx < 0 ? PROTO.spikeKnock : -PROTO.spikeKnock, 'spike');
      } else {
        this.hurt((p.x < e.x ? -1 : 1) * PROTO.hurtKnock, 'enemy');
      }
    }
    if (this.enemies.some((e) => !e.alive)) this.enemies = this.enemies.filter((e) => e.alive);

    // --- loose items ---
    for (const it of this.items) {
      it.vy += PROTO.itemG * dt;
      it.y += it.vy * dt;
      const r = Math.floor((it.y + 6) / T.TILE);
      const c = Math.floor(it.x / T.TILE);
      if (this.grid.solid(c, r)) {
        it.y = r * T.TILE - 6;
        it.vy = 0;
      }
      if (Math.hypot(this.px - it.x, this.py - it.y) < PROTO.pickupRadius) {
        it.got = true;
        this.collect(it);
      }
    }
    this.items = this.items.filter((it) => !it.got && it.y < this.camY + T.H + 200);

    // --- camera, depth, water ---
    this.camY = approach(this.camY, p.y - T.H * PROTO.camAnchor, PROTO.camEase, dt);
    this.depth = Math.max(this.depth, depthOf(p));

    this.waterY += waterSpeed(this.depth, p.y, this.waterY) * dt;
    if (drowned(this.waterY, p.y)) this.gameOver('water');

    // --- stream the world ---
    genTo(
      this.grid,
      Math.ceil((this.camY + T.H) / T.TILE) + PROTO.genAhead,
      this.rng.gen,
      this.enemies
    );
    this.grid.prune(Math.floor((this.waterY - PROTO.pruneAbove) / T.TILE));
  }

  private payReward(combo: number, x: number, y: number): void {
    const kind = rewardAt(combo);
    if (!kind) return;
    const p = this.player;
    if (kind === 'gems') this.gems += PROTO.comboBonusGems;
    if (kind === 'ammo') {
      p.ammoBonus++;
      p.ammoMax++;
      p.ammo = p.ammoMax;
    }
    if (kind === 'heart') gainHeart(p);
    this.emit({ t: 'reward', x, y, kind, combo });
  }

  private collect(it: Item): void {
    const p = this.player;
    if (it.kind === 'gem') this.gems++;
    if (it.kind === 'heart') gainHeart(p);
    if (it.kind === 'ammo') refill(p);
    if (it.kind === 'gun') {
      const others = GUN_KEYS.filter((k) => k !== this.gunKey);
      this.gunKey = this.rng.play.pick(others);
      // The new gun brings its own magazine, but rounds earned at combo 15 are
      // the run's, not the gun's — losing them to a lucky ? box would punish
      // the player for picking up a reward.
      p.ammoMax = GUNS[this.gunKey].ammo + p.ammoBonus;
      refill(p);
    }
    this.emit({ t: 'pickup', x: it.x, y: it.y, kind: it.kind });
  }

  /** Drain the events collected since the last call. */
  drain(): RunEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }
}

export { DIRT, EMPTY, GEM, STONE, BOX };
