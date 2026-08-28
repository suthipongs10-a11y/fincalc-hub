import { T, PROTO, PLACEMENT, RULES } from '@/config/tuning';
import { GUNS, GUN_KEYS, type Gun, type GunKey } from '@/config/guns';
import {
  BIGROCK, BOX, CRACKED, EMPTY, GEM, HIDDEN, HOT, TNT, breakable, materialOf,
} from '@/config/materials';
import { biomeAtM, loopAtM, loopSpeed, type Biome } from '@/config/biomes';
import { Grid } from './Grid';
import { LevelGen } from './LevelGen';
import { makeRunRng, type RunRng } from './Rng';
import { moveX, moveY, overlaps } from './Physics';
import { spawnShot, stepBullet, type Bullet, type BulletWorld } from './Bullet';
import { bulletProof, defOf, splitInto, stompable, updateEnemy, type Enemy } from './Enemy';
import {
  createPlayer, depthOf, gainHeart, jump, refill, steer, tickTimers, tryShootKick, type Player,
} from './Player';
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
  /** True on the frame a press begins — jump, or light the boots. */
  press: boolean;
}

export type ItemKind = 'gem' | 'heart' | 'gun' | 'ammo';

export interface Item {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: ItemKind;
  got: boolean;
}

/** A lit stick of dynamite, counting down where it stands. */
export interface Fuse {
  c: number;
  r: number;
  t: number;
}

/** A piece of a big rock, on its way down onto whatever is beneath it. */
export interface Chunk {
  x: number;
  y: number;
  vy: number;
  w: number;
  h: number;
  dead: boolean;
  /** A limestone spear runs enemies through instead of stopping on the first. */
  pierces: boolean;
}

export type RunState = 'playing' | 'over';

export class Run {
  /** The fixed simulation step. 120 Hz: fine enough that a fast bullet still
   *  tests every tile it crosses, cheap enough to run 1,000 bot runs. */
  static readonly DT = 1 / 120;

  readonly grid = new Grid();
  readonly rng: RunRng;
  readonly gen: LevelGen;
  readonly player: Player;
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  items: Item[] = [];
  fuses: Fuse[] = [];
  chunks: Chunk[] = [];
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
    this.gen = new LevelGen(this.rng.gen);
    this.gunKey = gunKey;
    this.player = createPlayer(GUNS[gunKey].ammo);
    this.prev = { x: this.player.x, y: this.player.y, camY: this.camY };
    this.gen.to(this.grid, Math.ceil(T.H / T.TILE) + PROTO.genAhead, this.enemies);
  }

  get gun(): Gun {
    return GUNS[this.gunKey];
  }

  /** The biome the player is currently in. Read by the rules and the HUD. */
  get biome(): Biome {
    return biomeAtM(Math.max(0, this.depth));
  }

  /** How many times round the world the player has been. */
  get loop(): number {
    return loopAtM(Math.max(0, this.depth));
  }

  private emit(e: RunEvent): void {
    this.events.push(e);
  }

  private get px(): number {
    return this.player.x + this.player.w / 2;
  }
  private get py(): number {
    return this.player.y + this.player.h / 2;
  }

  private static cellX(c: number): number {
    return c * T.TILE + T.TILE / 2;
  }
  private static cellY(r: number): number {
    return r * T.TILE + T.TILE / 2;
  }

  // ---------------------------------------------------------------- world ---

  /**
   * Land damage on a block.
   *
   * The three outcomes matter to the player, not just to the code: a block that
   * breaks, a block that cracks and holds — which is the only way hp is
   * legible without a health bar — and a block nothing can get through.
   */
  damageTile = (c: number, r: number, dmg: number): 'broke' | 'damaged' | 'blocked' => {
    const tile = this.grid.tile(c, r);
    if (tile === EMPTY) return 'blocked';

    const x = Run.cellX(c);
    const y = Run.cellY(r);

    // A lit stick has already been dealt with; shooting it again does nothing.
    if (tile === TNT) {
      this.light(c, r, 0);
      return 'damaged';
    }
    if (tile === HIDDEN) this.emit({ t: 'reveal', x, y });

    const result = this.grid.hit(c, r, dmg);
    if (result === 'blocked') return 'blocked';

    const mat = materialOf(tile);
    if (result === 'damaged') {
      this.emit({
        t: 'crack', c, r, tile, x, y,
        left: (mat?.hp ?? 1) - this.grid.damage(c, r),
      });
      return 'damaged';
    }

    this.grid.set(c, r, mat?.becomes ?? EMPTY);
    this.dug++;
    this.emit({ t: 'break', c, r, tile, x, y, pieces: mat?.debris ?? T.JUICE.debrisMin });

    if (tile === GEM) this.drop(x, y, 'gem');
    if (tile === BOX) this.dropFrom(x, y, PLACEMENT.boxDrops);
    if (tile === HIDDEN) this.dropFrom(x, y, PLACEMENT.hiddenDrops);
    if (mat?.dropsChunk) this.spawnChunk(x, y, mat.chunkPierces === true);
    return 'broke';
  };

  /** Compatibility with the bullet code, which only cares "did it give way". */
  breakTile = (c: number, r: number): boolean => this.damageTile(c, r, 1) !== 'blocked';

  /** Start a fuse under a stick of dynamite, unless one is already burning. */
  private light(c: number, r: number, delay: number): void {
    if (this.fuses.some((f) => f.c === c && f.r === r)) return;
    const seconds = delay || (materialOf(TNT)?.fuse ?? 0.4);
    this.fuses.push({ c, r, t: seconds });
    this.emit({ t: 'fuse', x: Run.cellX(c), y: Run.cellY(r), seconds });
  }

  /**
   * A blast: everything breakable in the neighbourhood, and anything alive
   * standing in it. Sticks caught in the blast light with a short fuse rather
   * than going off at once, so a chain reads as a chain instead of a single
   * bang — GDD section 3.2 calls that the moment people record.
   */
  private explode(c: number, r: number): void {
    const R = PLACEMENT.blastRadius;
    const x = Run.cellX(c);
    const y = Run.cellY(r);
    this.grid.set(c, r, EMPTY);

    let cleared = 0;
    for (let dr = -R; dr <= R; dr++) {
      for (let dc = -R; dc <= R; dc++) {
        const cc = c + dc;
        const rr = r + dr;
        const tile = this.grid.tile(cc, rr);
        if (tile === EMPTY) continue;
        if (tile === TNT) {
          this.light(cc, rr, PLACEMENT.chainFuse);
          continue;
        }
        if (!breakable(tile)) continue;
        if (this.damageTile(cc, rr, 255) === 'broke') cleared++;
      }
    }

    const reach = (R + 0.5) * T.TILE;
    for (const e of this.enemies) {
      if (e.alive && Math.abs(e.x + e.w / 2 - x) < reach && Math.abs(e.y + e.h / 2 - y) < reach) {
        this.kill(e);
      }
    }
    // The fuse only means something if standing next to it is a mistake.
    if (Math.abs(this.px - x) < reach && Math.abs(this.py - y) < reach) {
      this.hurt(this.px < x ? -PROTO.hurtKnock : PROTO.hurtKnock, 'enemy');
    }

    this.emit({ t: 'explode', x, y, cells: cleared });
  }

  private spawnChunk(x: number, y: number, pierces: boolean): void {
    this.chunks.push({
      x, y, vy: 0,
      w: T.TILE * (pierces ? 0.4 : 0.7),
      h: T.TILE * (pierces ? 1.1 : 0.7),
      dead: false,
      pierces,
    });
    this.emit({ t: 'chunk', x, y });
  }

  private drop(x: number, y: number, kind: ItemKind, pop: number = PROTO.gemPop): void {
    // Sideways as well as up: GDD section 3.2 asks drops to bounce out of the
    // block rather than rise from it, so a broken seam scatters.
    this.items.push({
      x, y,
      vx: this.rng.play.range(-PLACEMENT.dropKickX, PLACEMENT.dropKickX),
      vy: pop,
      kind, got: false,
    });
  }

  private dropFrom(x: number, y: number, table: Readonly<Record<string, number>>): void {
    let roll = this.rng.play.float();
    for (const [kind, p] of Object.entries(table)) {
      roll -= p;
      if (roll < 0) {
        this.drop(x, y, kind as ItemKind, PROTO.boxPop);
        return;
      }
    }
    this.drop(x, y, 'gem', PROTO.boxPop);
  }

  private kill(e: Enemy): void {
    if (!e.alive) return;
    e.alive = false;
    const d = defOf(e);
    const x = e.x + e.w / 2;
    const y = e.y + e.h / 2;
    this.gems += PROTO.killGems + (d.bounty ?? 0);
    this.emit({ t: 'kill', x, y, kind: e.key });
    // A golem comes apart into rock that keeps falling, so killing one in the
    // wrong place is its own problem.
    if (d.crumbles) this.spawnChunk(x, y, false);
    for (const child of splitInto(e)) this.enemies.push(child);
  }

  private damage = (e: Enemy, dmg: number, x: number, y: number): void => {
    // Some things simply cannot be shot. The player has to find another way in,
    // which is the whole point of putting one in the water.
    if (bulletProof(e)) {
      this.emit({ t: 'clang', x, y });
      return;
    }
    e.hp -= dmg;
    this.emit({ t: 'hit', x, y });
    if (e.hp <= 0) {
      this.kill(e);
      return;
    }
    // Shot and survived: GDD section 5 asks for enemies that turn dangerous
    // when you fail to finish them, so that shooting is a decision.
    if (defOf(e).enrage && !e.angry) {
      e.angry = true;
      this.emit({ t: 'enrage', x, y, kind: e.key });
    }
  };

  private spark = (x: number, y: number): void => {
    this.emit({ t: 'spark', x, y });
  };

  /** What the enemies are allowed to know about the world. */
  private get enemyWorld() {
    return {
      grid: this.grid,
      px: this.px,
      py: this.py,
      time: this.time,
      loopSpeed: loopSpeed(this.loop),
    };
  }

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

    // Ice: the ground stops holding, so a change of direction costs distance.
    const grip = this.biome.special === 'slippery' ? RULES.slipperyGrip : 18;
    steer(p, input.dirX, dt, grip);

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
      if (p.combo > 1) {
        const paid = p.combo * PROTO.comboGems;
        this.gems += paid;
        this.emit({ t: 'score', x: this.px, y: p.y, n: paid });
      }
      this.emit({ t: 'land', x: this.px, y: p.y + p.h, combo: p.combo });
      p.combo = 0;
      p.squash = 0.7;
      refill(p);
      this.standOnCracked();
    }
    tickTimers(p, dt);
    this.stepBiomeRule(dt);

    this.stepFuses(dt);
    this.stepChunks(dt);

    // --- bullets ---
    for (const b of this.bullets) {
      stepBullet(b, this.bulletWorld, dt);
      if (b.y > this.camY + T.H + PROTO.bulletCull) b.dead = true;
    }
    if (this.bullets.some((b) => b.dead)) this.bullets = this.bullets.filter((b) => !b.dead);

    // --- enemies ---
    for (const e of this.enemies) {
      if (!e.alive) continue;
      updateEnemy(e, this.enemyWorld, dt);
      if (e.role !== 'flier' && e.y > this.waterY + 2000) e.alive = false;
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

    this.stepItems(dt);

    // --- camera, depth, water ---
    this.camY = approach(this.camY, p.y - T.H * PROTO.camAnchor, PROTO.camEase, dt);
    this.depth = Math.max(this.depth, depthOf(p));

    this.waterY += waterSpeed(this.depth, p.y, this.waterY) * dt;
    if (drowned(this.waterY, p.y)) this.gameOver('water');

    // --- stream the world ---
    this.gen.to(
      this.grid,
      Math.ceil((this.camY + T.H) / T.TILE) + PROTO.genAhead,
      this.enemies
    );
    this.grid.prune(Math.floor((this.waterY - PROTO.pruneAbove) / T.TILE));
  }

  /**
   * What the ground does when you land on it.
   *
   * Two blocks break underfoot and they mean opposite things: cracked ground
   * is a floor that betrays you, and a bubble is a prize you can only claim by
   * landing on it — shooting one wastes it, which is the "shoot or stomp"
   * decision GDD section 3.1 asks for.
   */
  private standOnCracked(): void {
    const p = this.player;
    const r = Math.floor((p.y + p.h) / T.TILE);
    const c0 = Math.floor(p.x / T.TILE);
    const c1 = Math.floor((p.x + p.w - 1) / T.TILE);
    for (let c = c0; c <= c1; c++) {
      const tile = this.grid.tile(c, r);
      const mat = materialOf(tile);
      if (!mat?.stepBreak) continue;
      if (mat.grants === 'air') {
        p.air = p.airMax;
        refill(p);
        this.emit({ t: 'pickup', x: Run.cellX(c), y: Run.cellY(r), kind: 'air' });
      }
      this.damageTile(c, r, 255);
    }
  }

  /**
   * The biome's own rule, ticked once a step.
   *
   * Underwater the air runs out unless the player keeps finding bubbles; on
   * lava, standing still on hot rock costs a heart. Both exist to make the
   * player move differently in that biome rather than just look at a different
   * colour — which is the whole test GDD section 2 sets for a biome.
   */
  private stepBiomeRule(dt: number): void {
    const p = this.player;
    const special = this.biome.special;

    if (special === 'drowning') {
      p.air -= dt;
      if (p.air <= 0) {
        p.air = RULES.air.damageEvery;
        this.hurt(0, 'enemy');
      }
    } else if (p.air < p.airMax) {
      // Above water it comes back, so the meter never follows you out.
      p.air = Math.min(p.airMax, p.air + dt * 6);
    }

    if (special === 'scorching' && p.ground) {
      const r = Math.floor((p.y + p.h) / T.TILE);
      const c = Math.floor((p.x + p.w / 2) / T.TILE);
      if (this.grid.tile(c, r) === HOT) {
        p.burn += dt;
        if (p.burn >= RULES.burnGrace) {
          p.burn = 0;
          this.hurt(0, 'enemy');
        }
        return;
      }
    }
    if (p.burn > 0) p.burn = Math.max(0, p.burn - dt * 2);
  }

  private stepFuses(dt: number): void {
    if (this.fuses.length === 0) return;
    const going: Fuse[] = [];
    for (const f of this.fuses) {
      f.t -= dt;
      if (f.t > 0) going.push(f);
      else this.explode(f.c, f.r);
    }
    this.fuses = going.filter((f) => this.grid.tile(f.c, f.r) === TNT);
  }

  /**
   * Rock falling out of a broken boulder.
   *
   * It only threatens what is below it, never the player: GDD section 3.1
   * describes it as a way to crush enemies, and a hazard the player cannot see
   * coming from directly overhead would punish the one move the whole game is
   * built on.
   */
  private stepChunks(dt: number): void {
    if (this.chunks.length === 0) return;
    for (const k of this.chunks) {
      const cap = k.pierces ? RULES.spearFallMax : PLACEMENT.chunkFallMax;
      k.vy = Math.min(k.vy + T.G * dt, cap);
      k.y += k.vy * dt;

      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (Math.abs(e.x + e.w / 2 - k.x) < (e.w + k.w) / 2 && Math.abs(e.y + e.h / 2 - k.y) < (e.h + k.h) / 2) {
          this.damage(e, k.pierces ? RULES.spearDamage : PLACEMENT.chunkDamage, k.x, k.y);
          this.emit({ t: 'crush', x: k.x, y: k.y });
          // A falling spear runs the whole column through — GDD section 2
          // calls a stalactite dropped onto a queue of enemies a free combo.
          if (!k.pierces) {
            k.dead = true;
            break;
          }
        }
      }
      if (k.dead) continue;

      const r = Math.floor((k.y + k.h / 2) / T.TILE);
      const c = Math.floor(k.x / T.TILE);
      if (this.grid.solid(c, r)) {
        this.emit({ t: 'crush', x: k.x, y: k.y });
        k.dead = true;
      } else if (k.y > this.camY + T.H + PROTO.bulletCull) {
        k.dead = true;
      }
    }
    this.chunks = this.chunks.filter((k) => !k.dead);
  }

  private stepItems(dt: number): void {
    for (const it of this.items) {
      it.vy += PROTO.itemG * dt;
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.vx *= 0.96;
      const r = Math.floor((it.y + 6) / T.TILE);
      const c = Math.floor(it.x / T.TILE);
      if (this.grid.solid(c, r)) {
        it.y = r * T.TILE - 6;
        it.vy = 0;
        it.vx *= 0.7;
      }
      if (Math.hypot(this.px - it.x, this.py - it.y) < PROTO.pickupRadius) {
        it.got = true;
        this.collect(it);
      }
    }
    this.items = this.items.filter((it) => !it.got && it.y < this.camY + T.H + 200);
  }

  private payReward(combo: number, x: number, y: number): void {
    const kind = rewardAt(combo);
    if (!kind) return;
    const p = this.player;
    if (kind === 'gems') {
      this.gems += PROTO.comboBonusGems;
      this.emit({ t: 'score', x, y, n: PROTO.comboBonusGems });
    }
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

export { BIGROCK, CRACKED, EMPTY, GEM, TNT };
