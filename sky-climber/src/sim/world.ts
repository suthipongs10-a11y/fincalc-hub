import { CHARGE, EXTRA, FLIGHT, GROWTH, T } from '@/config/tuning';
import { BIOMES, biomeIndexAt } from '@/config/biomes';
import {
  BOX_FRUIT_COINS,
  REDUNDANT_HEART_COINS,
  boxTable,
} from '@/config/items';
import { ASH_LEDGE_ID, LevelGen } from '@/sim/levelgen';
import { createTrace, traceJump } from '@/sim/aim';
import { Rng } from '@kit/core/rng';
import { windAt, type WindSample } from '@/sim/wind';
import {
  clamp,

  lavaSpeed,
  launch,
  overlaps,
  pxToM,
} from '@/sim/physics';
import type {
  DeathCause,
  Enemy,
  Fireball,
  Input,
  ItemKind,
  Pickup,
  Platform,
  Player,
  RunConfig,
  SimEvent,
} from '@/sim/types';

export type RunState = 'playing' | 'dead' | 'cleared';

const MAX_HEARTS = 5;
const FIRE_INTERVAL = 1.2;
const FIRE_SPEED = 260;
const COMBO_MAX_TRACK = 99;
/** Fixed simulation timestep. Decoupling this from the render frame keeps the
 *  jump feel identical on a 60 Hz and a 120 Hz screen. */
export const FIXED_DT = 1 / 120;

/**
 * The entire game simulation. Contains no Phaser, no DOM and no timers: call
 * `step()` with a delta and an input snapshot and read the public fields.
 */
export class World {
  readonly gen: LevelGen;
  readonly player: Player;
  readonly fireballs: Fireball[] = [];
  readonly cfg: RunConfig;

  /** World y of the lava surface, in px. Set from the player in the ctor. */
  lavaY = 0;
  /** World y at the bottom edge of the screen. */
  camY = -T.H * 0.25;
  state: RunState = 'playing';
  cause: DeathCause = null;
  metres = 0;
  maxMetres = 0;
  coins = 0;
  stomps = 0;
  /** Consecutive perfect landings; resets on any non-perfect landing. */
  perfectStreak = 0;
  perfects = 0;
  /** Power-ups picked up this run (coins/fruit excluded). */
  items = 0;
  combo = 0;
  maxCombo = 0;
  seconds = 0;
  biome = 0;
  /** Set once per run when the player passes their previous personal best. */
  beatenBest = false;

  private rng: Rng;
  private events: SimEvent[] = [];
  private acc = 0;
  /** Camera position at the previous tick, for render interpolation. */
  prevCamY = -T.H * 0.25;
  /** Ticks since the last prune; pruning every tick is pure waste. */
  private sincePrune = 0;
  private nextFireId = 1;
  private prevBest: number;
  /**
   * Charge the aim assist will substitute on release, or -1 when it has no
   * lock. Recomputed on a timer rather than every tick: it depends on where the
   * player is standing, not on how far the meter has swung.
   */
  aimCharge = -1;
  /**
   * The ash ledge: a full-width crust that rides just above the lava.
   *
   * Owned here rather than by the generator because it is a safety net, not a
   * step in the climb. Keeping it out of `LevelGen.platforms` is what lets the
   * reachability contract keep meaning "every GENERATED platform is reachable
   * from the one below it" — with the ledge in that array the M1 gate started
   * measuring a shelf 2000 px away as an unreachable step.
   */
  private readonly ashLedge: Platform = {
    id: ASH_LEDGE_ID,
    x: 0,
    px: 0,
    y: -2000,
    w: T.W,
    vx: 0,
    homeX: T.W / 2,
    range: 0,
    hasSpring: false,
    crumble: -1,
    crumbling: false,
    gone: false,
    respawn: 0,
    biome: 0,
  };
  /**
   * A ladder below the level's floor.
   *
   * The generator only builds upward from y=0, so the world has no bottom —
   * and the lava starts a full leash (1536 px) below the player. Fall in the
   * opening seconds and the ash ledge catches you 1200 px UNDER the first
   * platform, with nothing in jump range and no way back: rescued into a dead
   * end, which the bot gate reported as unreachable platforms.
   *
   * Owned here rather than by the generator for the same reason as the ledge:
   * it is not part of the climb, and putting it in `LevelGen.platforms` makes
   * the reachability contract measure a descent as a step.
   */
  private readonly startLadder: Platform[] = Array.from({ length: 11 }, (_, i) => {
    const w = 150;
    // Alternating sides, so climbing back out is a normal sequence of jumps
    // rather than a straight vertical shaft nobody can ascend.
    const x = i % 2 === 0 ? T.W / 2 - w / 2 : T.W / 2 - w / 2 + (i % 4 === 1 ? 70 : -70);
    return {
      id: -100 - i,
      x: clamp(x, 0, T.W - w),
      px: clamp(x, 0, T.W - w),
      y: -140 * (i + 1),
      w,
      vx: 0,
      homeX: T.W / 2,
      range: 0,
      hasSpring: false,
      crumble: -1,
      crumbling: false,
      gone: false,
      respawn: 0,
      biome: 0,
    };
  });

  /** Chain plus ledge plus the starting ladder. Rebuilt in place each tick. */
  private readonly allPlatforms: Platform[] = [];

  /** Reused: the wind is sampled every tick and must not allocate. */
  private windSample: WindSample = { ax: 0, ay: 0 };
  /** Previous frame's hold, so a flap can fire on the press edge. */
  private wasHeld = false;
  private aimCooldown = 0;
  private aimTrace = createTrace();
  private reviveUsed = false;

  constructor(cfg: RunConfig, previousBestMetres = 0) {
    this.cfg = cfg;
    this.prevBest = previousBestMetres;
    this.rng = new Rng(cfg.seed ^ 0x5f3759df);
    this.gen = new LevelGen(cfg.seed, cfg.diffOffsetM);
    this.player = {
      x: T.W / 2,
      y: 8,
      px: T.W / 2,
      py: 8,
      vx: 0,
      vy: 0,
      w: 14,
      h: 14,
      onGround: true,
      standingOn: this.gen.platforms[0].id,
      facing: 1,
      charge: 0,
      chargeDir: 1,
      charging: false,
      level: 1,
      power: 'none',
      hearts: clamp(cfg.hearts, 1, MAX_HEARTS),
      invuln: 0,
      orb: 0,
      fireCooldown: 0,
      gliding: false,
      wings: 0,
      flapCooldown: 0,
      balloon: 0,
      magnet: 0,
      aura: 0,
      scope: 0,
      slow: 0,
    };
    // Exactly one rubber-band gap below the player, so the first tick has
    // nothing to correct and the lava speed is honest from frame one.
    this.lavaY = this.player.y - T.H * T.LAVA_RUBBERBAND_GAP;
    this.gen.ensureAbove(T.H * 2);
    // Populate the combined list AFTER the level is seeded: the getter is
    // public and a freshly constructed world must report the real level, not
    // the single ground platform it starts from.
    this.ashLedge.y = this.lavaY + World.ASH_GAP;
    this.syncPlatforms();
  }

  /**
   * How far the renderer is between the last simulation tick and the next,
   * in [0, 1).
   *
   * The simulation runs at a fixed 120Hz so that runs stay deterministic, but
   * screens do not. On a 90Hz display a frame consumes 1.33 ticks, so without
   * interpolation the player visibly travels one step on some frames and two
   * on others; at 144Hz some frames advance nothing at all. Drawing at
   * `prev + (cur - prev) * alpha` makes motion even on any refresh rate while
   * leaving the simulation untouched.
   */
  get alpha(): number {
    return Math.min(1, this.acc / FIXED_DT);
  }

  /** Drain the events produced since the last call. */
  drainEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** True when a rewarded-ad revive is still available this run. */
  get canRevive(): boolean {
    return !this.reviveUsed;
  }

  /** Advance the simulation. `dt` is wall-clock seconds; stepping is fixed. */
  /**
   * Advance the world by `dt` of real time in fixed steps.
   *
   * `input` may be a value or a function. A human's input is a value — a finger
   * is either down or not, and sampling it once per frame is exactly right. A
   * bot's is not: it decides per tick, and handing it one sample per RENDERED
   * frame halves its decisions on a 60Hz display. Measured on the demo seed
   * that is the difference between a 1147 m run and a 547 m one, which would
   * have made the showcase depend on the viewer's refresh rate.
   */
  step(dt: number, input: Input | (() => Input)): void {
    if (this.state !== 'playing') return;
    // Cap the accumulator so a backgrounded tab cannot fast-forward the run.
    this.acc = Math.min(this.acc + dt, 0.25);
    const poll = typeof input === 'function';
    while (this.acc >= FIXED_DT) {
      this.acc -= FIXED_DT;
      this.tick(FIXED_DT, poll ? input() : input);
      if (this.state !== 'playing') break;
    }
  }

  /** Rewarded-ad revive: back on the last platform, lava pushed down. */
  revive(): boolean {
    if (this.reviveUsed || this.state !== 'dead') return false;
    this.reviveUsed = true;
    this.state = 'playing';
    this.cause = null;
    const p = this.gen.platforms.find((pl) => pl.y > this.lavaY + 60) ?? this.gen.platforms[0];
    this.player.x = p.x + p.w / 2;
    this.player.y = p.y + this.player.h / 2;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.onGround = true;
    this.player.standingOn = p.id;
    this.player.hearts = 1;
    this.player.invuln = 3;
    this.player.charging = false;
    this.player.charge = 0;
    // Measured from the player, matching the constructor, so a revive gives
    // exactly the same breathing room a fresh run does.
    this.lavaY = this.player.y - T.H * T.LAVA_RUBBERBAND_GAP;
    this.combo = 0;
    // A revive teleports; without resyncing the snapshot the renderer would
    // interpolate the player across the whole screen for one frame.
    this.player.px = this.player.x;
    this.player.py = this.player.y;
    this.prevCamY = this.camY;
    return true;
  }

  // -- main tick ------------------------------------------------------------

  private tick(dt: number, input: Input): void {
    this.syncPlatforms();
    this.snapshot();
    this.seconds += dt;
    this.updateInput(dt, input);
    this.updatePlayer(dt);
    this.updatePlatforms(dt);
    this.updateEnemies(dt);
    this.updateFireballs(dt);
    this.collide();
    this.updateLava(dt);
    this.updateCamera(dt);
    this.updateProgress();
  }

  /**
   * Refresh the combined platform list.
   *
   * Length is reset and entries overwritten rather than the array being rebuilt,
   * because this runs 120 times a second and a fresh array per tick is exactly
   * the kind of garbage that shows up as a hitch mid-jump.
   */
  private syncPlatforms(): void {
    const src = this.gen.platforms;
    const all = this.allPlatforms;
    const ladder = this.startLadder;
    all.length = src.length + ladder.length + 1;
    let n = 0;
    for (let i = 0; i < src.length; i++) all[n++] = src[i];
    for (let i = 0; i < ladder.length; i++) all[n++] = ladder[i];
    all[n] = this.ashLedge;
  }

  /** Record where everything was, so the renderer can draw between ticks. */
  private snapshot(): void {
    this.player.px = this.player.x;
    this.player.py = this.player.y;
    this.prevCamY = this.camY;
    for (const pl of this.gen.platforms) pl.px = pl.x;
    for (const e of this.gen.enemies) {
      e.px = e.x;
      e.py = e.y;
    }
    for (const f of this.fireballs) {
      f.px = f.x;
      f.py = f.y;
    }
  }

  private updateInput(dt: number, input: Input): void {
    const p = this.player;
    if (input.dir !== 0) p.facing = input.dir;

    if (p.onGround) {
      p.gliding = false;
      if (input.held) {
        if (!p.charging) {
          p.charging = true;
          p.chargeDir = 1;
        }
        // The meter runs back down instead of pinning at full, so holding a
        // beat too long can be corrected rather than committing to a maximum
        // jump. Without this, overshooting the power is unrecoverable.
        const rate = p.chargeDir > 0 ? 1 : CHARGE.downRate;
        p.charge += (p.chargeDir * rate * dt) / T.CHARGE_TIME;
        if (p.charge >= 1) {
          p.charge = 1;
          p.chargeDir = CHARGE.bounce ? -1 : 1;
        } else if (p.charge <= CHARGE.floor) {
          p.charge = CHARGE.floor;
          p.chargeDir = 1;
        }
        // Aim assist: lock onto the platform this direction is pointing at and
        // solve for the charge that lands dead centre on it.
        if (p.scope > 0) {
          this.aimCooldown -= dt;
          if (this.aimCooldown <= 0) {
            this.aimCooldown = 0.2;
            this.aimCharge = this.solveAim(p.facing);
          }
        } else {
          this.aimCharge = -1;
        }
      } else if (p.charging) {
        this.doJump(p.scope > 0 && this.aimCharge >= 0 ? this.aimCharge : p.charge);
        p.charging = false;
        p.charge = 0;
        p.chargeDir = 1;
      }
    } else {
      // Mid-air the hold means glide, and only with the feather.
      p.charging = false;
      p.charge = 0;
      p.chargeDir = 1;
      this.aimCharge = -1;
      p.gliding = input.held && p.power === 'feather' && p.vy < 0;

      // Wings turn the same one finger into a second verb. A PRESS flaps, not
      // a hold: holding is already the glide, and a hold-to-fly would let a
      // player pin the screen and never come down.
      if (p.wings > 0 && input.held && !this.wasHeld && p.flapCooldown <= 0) {
        p.vy = Math.max(p.vy, FLIGHT.wingFlapVy);
        // Steer toward the side being touched. Clamped to the same horizontal
        // speed a jump can reach, so flapping can never outrun the trajectory
        // the reachability contract is built on.
        if (input.dir !== 0) {
          p.vx = clamp(p.vx + input.dir * FLIGHT.wingFlapVx, -T.VX_MAX, T.VX_MAX);
        }
        p.flapCooldown = FLIGHT.wingFlapCooldown;
        p.gliding = false;
        this.events.push({ t: 'flap' });
      }
    }
    this.wasHeld = input.held;
  }

  /**
   * Search the charge range for the jump that lands closest to the centre of
   * the lowest platform above the player, in the given direction.
   *
   * Runs a handful of times a second while aiming, not every tick — the answer
   * only changes when the player or the platforms move.
   */
  private solveAim(facing: 1 | -1): number {
    const p = this.player;
    let bestCharge = -1;
    let bestY = Infinity;
    let bestErr = Infinity;

    for (let charge = 0; charge <= 1.0001; charge += 0.025) {
      const { vx, vy } = launch(charge);
      const tr = traceJump(
        p.x, p.y, vx * facing, vy, p.w / 2, p.h / 2,
        this.allPlatforms, 300, FIXED_DT, this.aimTrace,
        // Aim assist solves for a landing, so it must solve in the real wind.
        p.charge * T.CHARGE_TIME, this.cfg.seed
      );
      if (tr.landedOn < 0) continue;
      const pl = this.allPlatforms.find((q) => q.id === tr.landedOn);
      if (!pl || pl.y <= p.y + 12) continue;
      const err = Math.abs(tr.points[tr.landedAt].x - (pl.x + pl.w / 2));
      // Lowest reachable platform first; among charges that reach it, the one
      // that lands nearest its centre.
      if (pl.y < bestY - 0.001 || (Math.abs(pl.y - bestY) < 0.001 && err < bestErr)) {
        bestY = pl.y;
        bestErr = err;
        bestCharge = charge;
      }
    }
    return bestCharge;
  }

  private doJump(charge: number): void {
    const p = this.player;
    const { vx, vy } = launch(charge);
    p.vx = vx * p.facing;
    p.vy = vy;
    p.onGround = false;
    p.standingOn = -1;
    this.events.push({ t: 'jump', power: charge });
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.h = GROWTH.heights[Math.min(GROWTH.levels, Math.max(1, p.level)) - 1];

    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.orb > 0) p.orb = Math.max(0, p.orb - dt);
    if (p.magnet > 0) {
      p.magnet = Math.max(0, p.magnet - dt);
      this.pullPickups(dt);
    }
    if (p.scope > 0) p.scope = Math.max(0, p.scope - dt);
    if (p.slow > 0) p.slow = Math.max(0, p.slow - dt);

    if (p.power === 'chili') {
      p.fireCooldown -= dt;
      if (p.fireCooldown <= 0) {
        p.fireCooldown = FIRE_INTERVAL;
        if (this.fireballs.filter((f) => f.alive).length < 2) {
          this.fireballs.push({
            id: this.nextFireId++,
            x: p.x + p.facing * 10,
            y: p.y,
            px: p.x + p.facing * 10,
            py: p.y,
            vx: FIRE_SPEED * p.facing,
            vy: 0,
            bounces: 0,
            alive: true,
          });
        }
      }
    }

    if (p.wings > 0) p.wings = Math.max(0, p.wings - dt);
    if (p.flapCooldown > 0) p.flapCooldown = Math.max(0, p.flapCooldown - dt);
    if (p.balloon > 0) p.balloon = Math.max(0, p.balloon - dt);

    if (p.onGround) return;

    p.vy -= T.G * dt;

    // Wind. Sampled from the same pure function the trajectory guide uses, so
    // the dotted line never promises a landing the wind will not deliver.
    const wind = windAt(p.y, this.cfg.seed, this.windSample);
    if (wind.ax !== 0) p.vx += wind.ax * dt;
    if (wind.ay !== 0) p.vy += wind.ay * dt;

    // The balloon pulls toward a steady rise rather than adding to velocity:
    // it should feel like being carried, and it must not stack with a jump
    // into something that leaves the screen.
    if (p.balloon > 0 && p.vy < FLIGHT.balloonRise) {
      p.vy = Math.min(FLIGHT.balloonRise, p.vy + FLIGHT.balloonPull * dt);
    }
    // Wings slow every fall, not just the flaps. Half the value of the item is
    // that a missed jump stops being fatal.
    if (p.wings > 0 && p.vy < -FLIGHT.wingFallCap) p.vy = -FLIGHT.wingFallCap;
    if (p.gliding && p.vy < -T.GLIDE_MAX_VY) p.vy = -T.GLIDE_MAX_VY;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Screen edges bounce, per CLAUDE.md §1.
    const half = p.w / 2;
    if (p.x < half) {
      p.x = half + (half - p.x);
      p.vx = -p.vx * T.WALL_BOUNCE;
      this.events.push({ t: 'wall' });
    } else if (p.x > T.W - half) {
      p.x = T.W - half - (p.x - (T.W - half));
      p.vx = -p.vx * T.WALL_BOUNCE;
      this.events.push({ t: 'wall' });
    }
  }

  /** Draw loose pickups toward the player while the magnet is active. */
  private pullPickups(dt: number): void {
    const p = this.player;
    for (const it of this.gen.pickups) {
      if (it.taken) continue;
      const dx = p.x - it.x;
      const dy = p.y - it.y;
      const dist = Math.hypot(dx, dy);
      if (dist > EXTRA.magnetRadius || dist < 0.001) continue;
      // Pull harder the closer it gets, so collection feels like a snap.
      const speed = EXTRA.magnetPull * (1 - dist / EXTRA.magnetRadius) + 60;
      it.x += (dx / dist) * speed * dt;
      it.y += (dy / dist) * speed * dt;
    }
  }

  private updatePlatforms(dt: number): void {
    // Crumbling platforms fall away and reform. They are never removed from the
    // list: the generator placed everything above them relative to them, so a
    // permanent hole would strand any player who fell back below it.
    for (const pl of this.gen.platforms) {
      if (pl.gone) {
        pl.respawn -= dt;
        if (pl.respawn <= 0) {
          pl.gone = false;
          pl.crumbling = false;
          pl.crumble = EXTRA.crumbleTime;
        }
        continue;
      }
      if (!pl.crumbling) continue;
      pl.crumble -= dt;
      if (pl.crumble <= 0) {
        pl.gone = true;
        pl.respawn = EXTRA.crumbleRespawn;
        if (this.player.standingOn === pl.id) {
          this.player.onGround = false;
          this.player.standingOn = -1;
        }
        this.events.push({ t: 'crumble' });
      }
    }

    for (const pl of this.gen.platforms) {
      if (pl.vx === 0) continue;
      pl.x += pl.vx * dt;
      const lo = Math.max(0, pl.homeX - pl.range) - pl.w / 2;
      const hi = Math.min(T.W, pl.homeX + pl.range) - pl.w / 2;
      if (pl.x < lo) {
        pl.x = lo;
        pl.vx = -pl.vx;
      } else if (pl.x > hi) {
        pl.x = hi;
        pl.vx = -pl.vx;
      }
      // Carry the player standing on it, so a moving platform feels solid.
      if (this.player.standingOn === pl.id && this.player.onGround) {
        this.player.x = clamp(this.player.x + pl.vx * dt, 8, T.W - 8);
      }
    }
  }

  /** Everything the slow power affects runs on this scaled delta. */
  private get worldDt(): number {
    return this.player.slow > 0 ? EXTRA.slowFactor : 1;
  }

  /**
   * Detonate a bomb: launch anything close, clear anything closer.
   *
   * The blast does not hurt the player. That is deliberate — the owner asked
   * for more toys and fewer deaths, and a bomb that can kill you is a trap the
   * player learns to walk around instead of a tool they learn to use.
   */
  private detonate(bomb: Enemy): void {
    bomb.alive = false;
    this.events.push({ t: 'explode', x: bomb.x, y: bomb.y });

    for (const e of this.gen.enemies) {
      if (!e.alive || e === bomb) continue;
      if (Math.hypot(e.x - bomb.x, e.y - bomb.y) > FLIGHT.bombRadius) continue;
      // A chained bomb lights rather than vanishes, so a cluster goes off in
      // sequence and reads as a chain instead of a single frame of carnage.
      if (e.kind === 'bomb') {
        if (e.fuse < 0) e.fuse = FLIGHT.bombFuse * 0.6;
        continue;
      }
      e.alive = false;
      this.coins += 1;
      this.events.push({ t: 'coin', amount: 1 });
    }

    const p = this.player;
    const d = Math.hypot(p.x - bomb.x, p.y - bomb.y);
    if (d <= FLIGHT.bombRadius * 1.6) {
      const falloff = 1 - Math.min(1, d / (FLIGHT.bombRadius * 1.6)) * 0.45;
      p.vy = Math.max(p.vy, FLIGHT.bombKick * falloff);
      p.onGround = false;
      p.standingOn = -1;
      this.events.push({ t: 'rocket' });
    }
  }

  private updateEnemies(dt: number): void {
    dt *= this.worldDt;
    for (const e of this.gen.enemies) {
      if (!e.alive) continue;
      // A lit fuse runs at real time, not world time: a bomb that a time-slow
      // could stall would break the chain-reaction rhythm.
      if (e.fuse >= 0) {
        e.fuse -= dt / this.worldDt;
        if (e.fuse <= 0) {
          this.detonate(e);
          continue;
        }
      }
      const def = BIOMES[biomeIndexAt(e.y / T.PX_PER_M)].enemies.find((d) => d.id === e.defId);
      switch (e.kind) {
        case 'walker': {
          const pl = this.gen.platforms.find((p) => p.id === e.platformId);
          e.x += e.vx * dt;
          if (pl) {
            e.y = pl.y + e.h / 2;
            const lo = pl.x + 8;
            const hi = pl.x + pl.w - 8;
            if (e.x < lo) {
              e.x = lo;
              e.vx = Math.abs(e.vx);
            } else if (e.x > hi) {
              e.x = hi;
              e.vx = -Math.abs(e.vx);
            }
          }
          break;
        }
        case 'bomb': {
          // Drifts on a slow figure-of-eight so it is easy to line up a stomp
          // but never quite where it was last time.
          e.timer += dt;
          e.x = e.homeX + Math.sin(e.timer * 0.8) * (def?.amplitude ?? 40);
          e.y = e.homeY + Math.sin(e.timer * 1.6) * 12;
          e.vx = Math.cos(e.timer * 0.8) * (def?.speed ?? 30);
          break;
        }
        case 'hopper': {
          const interval = def?.speed ?? 1.5;
          const amp = def?.amplitude ?? 70;
          e.timer -= dt;
          if (e.vy === 0 && e.timer <= 0) {
            if (e.unstompable && e.telegraph <= 0) {
              // Telegraph before an unavoidable strike, per GDD §5.4.
              e.telegraph = 0.5;
            } else if (!e.unstompable || e.telegraph <= 0.001) {
              e.vy = Math.sqrt(2 * T.G * amp);
              e.timer = interval;
              e.telegraph = 0;
            }
          }
          if (e.telegraph > 0) e.telegraph = Math.max(0, e.telegraph - dt);
          if (e.vy !== 0) {
            e.vy -= T.G * dt;
            e.y += e.vy * dt;
            if (e.y <= e.homeY) {
              e.y = e.homeY;
              e.vy = 0;
              e.timer = interval;
            }
          }
          break;
        }
        case 'flyer': {
          e.timer += dt;
          const amp = def?.amplitude ?? 60;
          const spd = def?.speed ?? 60;
          if (amp === 0) {
            // Horizontal-only soft homing (the kite). Never chases vertically.
            const dir = Math.sign(this.player.x - e.x) || 1;
            e.x = clamp(e.x + dir * spd * dt, 12, T.W - 12);
          } else if (e.defId === 'ufo') {
            e.x = e.homeX + Math.cos(e.timer * (spd / amp)) * amp;
            e.y = e.homeY + Math.sin(e.timer * (spd / amp)) * amp;
          } else {
            e.x = e.homeX + Math.sin(e.timer * (spd / amp)) * amp;
            e.y = e.homeY + Math.sin(e.timer * 2.2) * 12;
          }
          e.x = clamp(e.x, 12, T.W - 12);
          break;
        }
      }
    }
  }

  private updateFireballs(dt: number): void {
    for (const f of this.fireballs) {
      if (!f.alive) continue;
      f.vy -= T.G * 0.5 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.x < 4 || f.x > T.W - 4) f.alive = false;
      for (const pl of this.gen.platforms) {
        if (f.vy < 0 && f.x > pl.x && f.x < pl.x + pl.w && Math.abs(f.y - pl.y - 4) < 6) {
          f.vy = 220;
          if (++f.bounces > 2) f.alive = false;
        }
      }
      if (f.y < this.camY - 80) f.alive = false;
      for (const e of this.gen.enemies) {
        if (!e.alive || !f.alive) continue;
        if (overlaps(f.x, f.y, 8, 8, e.x, e.y, e.w, e.h)) {
          e.alive = false;
          f.alive = false;
          this.coins += 2;
          this.events.push({ t: 'coin', amount: 2 });
        }
      }
    }
    if (this.fireballs.length > 12) {
      this.fireballs.splice(0, this.fireballs.length - 12);
    }
  }

  // -- collisions -----------------------------------------------------------

  private collide(): void {
    this.collidePlatforms();
    this.collideBoxes();
    this.collidePickups();
    this.collideEnemies();
  }

  private collidePlatforms(): void {
    const p = this.player;
    if (p.vy > 0 || p.onGround) return;
    const feet = p.y - p.h / 2;
    const prevFeet = feet - p.vy * FIXED_DT; // where the feet were last tick

    // The combined list, so the ash ledge can catch a fall. That is its entire
    // purpose: without it here it renders and does nothing.
    for (const pl of this.allPlatforms) {
      if (pl.gone) continue;
      const top = pl.y + 4;
      // One-way: only catch the platform when crossing its top downwards.
      if (prevFeet < top || feet > top) continue;
      if (p.x < pl.x - 2 || p.x > pl.x + pl.w + 2) continue;

      // Captured before the velocity is cleared, or every landing reports zero.
      const landingVy = p.vy;
      p.y = top + p.h / 2;
      p.vy = 0;
      p.vx = 0;
      p.onGround = true;
      p.standingOn = pl.id;
      p.gliding = false;
      this.combo = 0;

      // Landing on the centre is the one skill expression available on every
      // single jump, so it pays and it escalates.
      const offset = Math.abs(p.x - (pl.x + pl.w / 2));
      if (offset <= EXTRA.perfectWindow) {
        this.perfectStreak++;
        this.perfects++;
        const bonus = EXTRA.perfectCoins + Math.min(EXTRA.perfectStreakCap, this.perfectStreak - 1);
        this.coins += bonus;
        this.events.push({ t: 'perfect', streak: this.perfectStreak });
        this.events.push({ t: 'coin', amount: bonus });
      } else {
        this.perfectStreak = 0;
      }

      // Standing on a crumbling platform starts its countdown.
      if (pl.crumble > 0) pl.crumbling = true;

      if (pl.hasSpring) {
        p.vy = T.VY_MAX * T.SPRING_MULT;
        p.onGround = false;
        p.standingOn = -1;
        this.events.push({ t: 'spring' });
      } else {
        // `impact` is the speed the player hit at, so the renderer can scale the
        // squash and the camera kick to how hard the landing actually was.
        this.events.push({ t: 'land', impact: Math.abs(landingVy) });
      }
      return;
    }
  }

  private collideBoxes(): void {
    const p = this.player;
    if (p.vy <= 0) return;
    for (const b of this.gen.boxes) {
      if (b.used) continue;
      if (!overlaps(p.x, p.y + p.h / 2, p.w, 8, b.x, b.y, 20, 20)) continue;
      b.used = true;
      p.vy = -60; // knocked back down, like hitting a solid block
      this.events.push({ t: 'box' });
      const table = boxTable(p.level, GROWTH.levels, p.power, p.hearts, MAX_HEARTS);
      const kind = this.rng.weighted(table.map((e) => ({ item: e.item, weight: e.weight })));
      if (kind === 'fruit') {
        this.coins += BOX_FRUIT_COINS;
        this.events.push({ t: 'coin', amount: BOX_FRUIT_COINS });
      } else {
        this.gen.pickups.push({
          id: 900000 + b.id,
          kind,
          x: b.x,
          y: b.y + 24,
          taken: false,
          phase: 0,
        });
      }
      return;
    }
  }

  private collidePickups(): void {
    const p = this.player;
    for (const it of this.gen.pickups) {
      if (it.taken) continue;
      if (!overlaps(p.x, p.y, p.w + 6, p.h + 6, it.x, it.y, 16, 16)) continue;
      it.taken = true;
      this.applyItem(it);
    }
  }

  private applyItem(it: Pickup): void {
    const p = this.player;
    switch (it.kind) {
      case 'fruit':
        this.coins += 1;
        this.events.push({ t: 'coin', amount: 1 });
        return;
      case 'mushroom':
        if (p.level < GROWTH.levels) {
          p.level++;
          this.events.push({ t: 'grow', level: p.level });
        } else {
          this.coins += GROWTH.surplusCoins;
          this.events.push({ t: 'coin', amount: GROWTH.surplusCoins });
        }
        break;
      case 'heart':
        if (p.hearts < MAX_HEARTS) {
          p.hearts++;
        } else {
          this.coins += REDUNDANT_HEART_COINS;
          this.events.push({ t: 'coin', amount: REDUNDANT_HEART_COINS });
        }
        break;
      case 'orb':
        p.orb = T.STAR_TIME;
        break;
      case 'magnet':
        p.magnet = EXTRA.magnetTime;
        break;
      case 'aura':
        // Charges stack to two: one is a mistake forgiven, two is a plan.
        p.aura = Math.min(2, p.aura + 1);
        this.events.push({ t: 'powerUp' });
        break;
      case 'scope':
        p.scope = EXTRA.scopeTime;
        this.events.push({ t: 'powerUp' });
        break;
      case 'slow':
        p.slow = EXTRA.slowTime;
        this.events.push({ t: 'powerUp' });
        break;
      case 'wings':
        p.wings = FLIGHT.wingTime;
        p.flapCooldown = 0;
        this.events.push({ t: 'powerUp' });
        break;
      case 'balloon':
        p.balloon = FLIGHT.balloonTime;
        // Detach immediately: standing on a platform under a balloon is a
        // stalemate, and the lift is the whole point.
        if (p.onGround) {
          p.onGround = false;
          p.standingOn = -1;
          p.vy = Math.max(p.vy, 60);
        }
        this.events.push({ t: 'powerUp' });
        break;
      case 'rocket':
        // One-shot climb. Cheap to grant, and the best feeling in the game.
        p.vy = Math.max(p.vy, 0) + EXTRA.rocketBoost;
        p.onGround = false;
        p.standingOn = -1;
        this.events.push({ t: 'rocket' });
        break;
      case 'chili':
      case 'feather':
        // A power needs a body big enough to carry it, so it also grows you.
        if (p.level < GROWTH.powerMinLevel) p.level = GROWTH.powerMinLevel;
        p.power = it.kind;
        p.fireCooldown = 0;
        this.events.push({ t: 'powerUp' });
        break;
    }
    this.items++;
    this.events.push({ t: 'item', kind: it.kind });
  }

  private collideEnemies(): void {
    const p = this.player;
    for (const e of this.gen.enemies) {
      if (!e.alive) continue;
      if (!overlaps(p.x, p.y, p.w, p.h, e.x, e.y, e.w, e.h)) continue;

      if (p.orb > 0) {
        e.alive = false;
        this.coins += 2;
        this.events.push({ t: 'coin', amount: 2 });
        continue;
      }

      const falling = p.vy < 0;
      const above = p.y - p.h / 2 >= e.y + e.h / 2 - 10;
      if (falling && above && e.kind === 'bomb') {
        // Stomping a bomb lights it rather than killing it. The fuse is the
        // whole toy: a beat of anticipation, then a blast that throws the
        // player far higher than any jump and clears the neighbourhood.
        if (e.fuse < 0) e.fuse = FLIGHT.bombFuse;
        p.vy = T.STOMP_BOUNCE * 0.55;
        p.onGround = false;
        p.standingOn = -1;
        continue;
      }
      if (falling && above && !e.unstompable) {
        e.alive = false;
        p.vy = T.STOMP_BOUNCE;
        p.onGround = false;
        p.standingOn = -1;
        this.stomps++;
        this.combo = Math.min(this.combo + 1, COMBO_MAX_TRACK);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.coins += this.combo;
        this.events.push({ t: 'stomp', combo: this.combo });
        this.events.push({ t: 'coin', amount: this.combo });
        continue;
      }
      this.hurt();
    }
  }

  private hurt(): void {
    const p = this.player;
    if (p.invuln > 0) return;
    // An aura charge eats the hit outright: that is the whole point of it.
    // The balloon pops instead of costing anything. It is the most forgiving
    // thing in the game on purpose: the owner's brief was that dying should be
    // hard, and a visible thing bursting reads as a save, not as a let-off.
    // Wings tear off. Symmetric with the balloon, and it matters more than it
    // looks: the player spends most of the upper game airborne and in reach of
    // flyers, so without this the flight kit quietly made the game deadlier.
    if (p.wings > 0) {
      p.wings = 0;
      p.invuln = T.INV_TIME;
      this.events.push({ t: 'balloonPop' });
      return;
    }
    if (p.balloon > 0 && FLIGHT.balloonPops) {
      p.balloon = 0;
      p.invuln = T.INV_TIME;
      this.events.push({ t: 'balloonPop' });
      return;
    }
    if (p.aura > 0) {
      p.aura--;
      p.invuln = T.INV_TIME;
      this.events.push({ t: 'auraBreak' });
      return;
    }

    p.invuln = T.INV_TIME;
    this.combo = 0;
    // A hit ends the perfect streak too: it is a skill run, not a damage sponge.
    this.perfectStreak = 0;

    // One level per hit, not everything. Five levels of buffer is what keeps a
    // game this demanding on the jump from also being brutal on contact.
    if (p.level > 1) {
      p.level--;
      if (p.level < GROWTH.powerMinLevel) p.power = 'none';
      this.events.push({ t: 'shrink', level: p.level });
      return;
    }
    if (p.power !== 'none') {
      p.power = 'none';
      this.events.push({ t: 'hurt' });
      return;
    }
    p.hearts--;
    this.events.push({ t: 'heartLost' });
    if (p.hearts <= 0) this.die('enemy');
  }

  private die(cause: DeathCause): void {
    this.state = 'dead';
    this.cause = cause;
    this.events.push({ t: 'gameover', cause });
  }

  // -- world systems --------------------------------------------------------

  /** Height the ash ledge floats above the lava surface, in px. */
  private static readonly ASH_GAP = 96;

  private updateLava(dt: number): void {
    const speed = lavaSpeed(this.maxMetres, this.cfg.lavaMult) * this.worldDt;
    this.lavaY += speed * dt;

    // Rubber band: never let a strong player leave the pressure behind.
    const gap = this.player.y - this.lavaY;
    const maxGap = T.H * T.LAVA_RUBBERBAND_GAP;
    if (gap > maxGap) this.lavaY = this.player.y - maxGap;

    // Ride the ledge on the lava. Kept a body's height clear of the surface so
    // landing on it is a rescue rather than the same death one frame later.
    this.ashLedge.px = this.ashLedge.x;
    this.ashLedge.y = this.lavaY + World.ASH_GAP;

    if (this.player.y - this.player.h / 2 <= this.lavaY) this.die('lava');
  }

  private updateCamera(dt: number): void {
    const target = this.player.y - T.H * 0.42;
    // Follow up quickly, down gently, so a fall reads as a fall.
    const rate = target > this.camY ? 9 : 4;
    this.camY += (target - this.camY) * Math.min(1, rate * dt);
    const floor = this.lavaY - T.H * 0.85;
    if (this.camY < floor) this.camY = floor;

    this.gen.ensureAbove(this.camY + T.H * 2);
    // Pruning walks four arrays; at 120Hz that is 120 sweeps a second to drop a
    // handful of entities. A few times a second is plenty.
    if (++this.sincePrune >= 30) {
      this.sincePrune = 0;
      // Prune against the LAVA, not the camera.
      //
      // Camera-relative pruning deleted every platform the player had passed,
      // which was harmless while a long fall was fatal anyway. With the ash
      // ledge catching them it became a trap: land on the ledge, look up, and
      // find the whole region above cleared with nothing in jump range — the
      // generator only ever builds upward from its high-water mark, so none of
      // it comes back. Nothing below the lava is reachable, so that is the only
      // safe boundary. It retains about a leash-length of platforms, ~16.
      this.gen.prune(this.lavaY - T.H * 0.2);
    }
  }

  private updateProgress(): void {
    this.metres = pxToM(this.player.y);
    if (this.metres > this.maxMetres) {
      this.maxMetres = this.metres;
      if (!this.beatenBest && this.prevBest > 0 && this.maxMetres > this.prevBest) {
        this.beatenBest = true;
        this.events.push({ t: 'newBest' });
      }
    }
    const b = biomeIndexAt(this.maxMetres);
    if (b !== this.biome) {
      this.biome = b;
      this.events.push({ t: 'biome', index: b });
    }
    if (this.cfg.goalM !== undefined && this.maxMetres >= this.cfg.goalM) {
      this.state = 'cleared';
      this.events.push({ t: 'goal' });
    }
  }

  // -- read-only views for the renderer ------------------------------------

  /** Hearts a full run starts with, so the HUD can size its row. */
  get maxHearts(): number {
    return MAX_HEARTS;
  }

  /** Run seed. The wind field is derived from it, so the guide needs it too. */
  get seed(): number {
    return this.cfg.seed;
  }

  get platforms(): readonly Platform[] {
    return this.allPlatforms;
  }
  get enemies(): readonly Enemy[] {
    return this.gen.enemies;
  }
  get pickups(): readonly Pickup[] {
    return this.gen.pickups;
  }
  get boxes(): readonly { id: number; x: number; y: number; used: boolean }[] {
    return this.gen.boxes;
  }
}

export type { ItemKind };
