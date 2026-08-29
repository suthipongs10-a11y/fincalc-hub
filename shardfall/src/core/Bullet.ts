import { T, PROTO } from '@/config/tuning';
import type { Gun } from '@/config/guns';
import type { Enemy } from './Enemy';
import type { Grid } from './Grid';
import type { Rng } from './Rng';

/**
 * Shots from the gunboots. They only ever travel downward.
 *
 * The sub-stepping is not an optimisation, it is the whole reason the laser
 * works: at 2400 px/s a shot covers most of a tile in one frame, and a single
 * position test per frame would let it pass straight through a floor without
 * touching it. Capping each step at `bulletStepPx` means fast guns dig rather
 * than teleport — the prototype learned this and so the port keeps it.
 */

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  pierce: number;
  life: number;
  col: string;
  dead: boolean;
  /** Enemies already hit, so one piercing shot cannot hit the same one twice. */
  hit?: Set<Enemy>;
  /**
   * Bounces left before the shot gives up.
   *
   * The bouncer's whole point: a shot that survives the floor keeps travelling
   * sideways and reaches what the boots are not pointed at. It is the answer
   * to "I want to shoot sideways" that costs no second button — pillar 2.
   */
  bounce?: number;
  /**
   * A corkscrew: sideways speed swings between +/- this, at `weaveRate`.
   *
   * Held as a target amplitude rather than baked into `vx` at spawn, because
   * the whole shot is the swing — a weave that is only an initial angle is a
   * diagonal, and a diagonal is what the SMG's jitter already gives you.
   */
  weave?: number;
  weaveRate?: number;
  /** Seconds since it left the boots. Only a weaving shot reads it. */
  age: number;
  /** It goes off where it lands. */
  blast?: boolean;
}

/** What a bullet is allowed to do to the world. Kept narrow so tests can fake it. */
export interface BulletWorld {
  grid: Grid;
  enemies: Enemy[];
  /** Break a breakable tile. Returns false for stone, which stops the shot. */
  breakTile(c: number, r: number): boolean;
  damage(e: Enemy, dmg: number, x: number, y: number): void;
  spark(x: number, y: number): void;
  /**
   * Anything that is neither a block nor an enemy — dropped dynamite, a boss.
   * Returns true when the shot is spent on it. One hook rather than a list of
   * special cases inside the bullet, which knows about none of them.
   */
  special?(b: Bullet, x: number, y: number): boolean;
  /**
   * Set off a blast here — the grenade's whole behaviour.
   *
   * A hook rather than something this file does, for the same reason as
   * `breakTile`: a blast reaches enemies, the boss, dynamite in the wall and
   * the score, and a bullet that knew about any of those would be a bullet the
   * tests could not run without the rest of the game.
   */
  blast?(x: number, y: number): void;
}

/** How much of its speed a bounced shot keeps. Enough to leave the ground. */
const BOUNCE_KEEP = 0.72;

/**
 * One trigger pull. A multi-pellet gun fans out evenly — a spread you can aim —
 * while a single-pellet gun jitters randomly, which is what makes the SMG feel
 * loose and the pistol exact.
 */
export function spawnShot(gun: Gun, x: number, y: number, rng: Rng): Bullet[] {
  const out: Bullet[] = [];
  for (let i = 0; i < gun.n; i++) {
    const vx =
      gun.n > 1
        ? ((i - (gun.n - 1) / 2) / ((gun.n - 1) / 2)) * gun.spread
        : rng.range(-gun.spread, gun.spread);
    out.push({
      ...(gun.bounce !== undefined ? { bounce: gun.bounce } : {}),
      ...(gun.weave !== undefined ? { weave: gun.weave, weaveRate: gun.weaveRate ?? 12 } : {}),
      ...(gun.blast === true ? { blast: true } : {}),
      age: 0,
      x,
      y,
      vx,
      vy: gun.spd,
      dmg: gun.dmg,
      pierce: gun.pierce,
      life: gun.life,
      col: gun.col,
      dead: false,
    });
  }
  return out;
}

export function stepBullet(b: Bullet, world: BulletWorld, dt: number): void {
  b.life -= dt;
  b.age += dt;
  if (b.life <= 0) {
    // A grenade that reaches the end of its fuse in open air goes off there.
    // Anything else simply expires: only the grenade has a fuse rather than a
    // range, and the difference has to be visible or the gun reads as unlucky.
    if (b.blast === true) world.blast?.(b.x, b.y);
    b.dead = true;
    return;
  }

  // The corkscrew, recomputed each step rather than integrated, so a shot's
  // path depends only on how long it has been alive — the same seed digs the
  // same hole on every machine, which section 1 makes non-negotiable.
  if (b.weave !== undefined) b.vx = Math.sin(b.age * (b.weaveRate ?? 12)) * b.weave;

  /*
   * Sub-step on how far the shot actually moves, not on how far it falls.
   *
   * This read `b.vy` alone until the auger arrived, which was harmless while
   * every shot went essentially straight down — and wrong the moment one did
   * not. A corkscrew crosses a tile sideways in a couple of frames, and a step
   * count that ignores `vx` lets it pass through the wall beside it exactly the
   * way a fast shot used to pass through the floor under it. Same bug, other
   * axis, and the comment at the top of this file has always said why it
   * matters.
   */
  const speed = Math.hypot(b.vx, b.vy);
  const steps = Math.max(1, Math.ceil((speed * dt) / PROTO.bulletStepPx));
  for (let s = 0; s < steps && !b.dead; s++) {
    b.x += (b.vx * dt) / steps;
    b.y += (b.vy * dt) / steps;

    const c = Math.floor(b.x / T.TILE);
    const r = Math.floor(b.y / T.TILE);
    if (world.grid.solid(c, r)) {
      if (world.breakTile(c, r)) {
        // Broke through. A piercing shot spends one charge and keeps digging.
        if (b.pierce > 0) {
          b.pierce--;
          continue;
        }
      } else {
        world.spark(b.x, b.y);
      }
      /*
       * A bouncer rides it instead of ending on it.
       *
       * Off whatever it met — a floor it could not break, or one it just did.
       * The shot is lifted clear of the cell it hit and given most of its
       * speed back upward, so it arcs along the ground rather than skimming
       * it: a bounce the player cannot see happen is not a bounce.
       */
      if (b.bounce !== undefined && b.bounce > 0) {
        b.bounce--;
        b.y = r * T.TILE - 2;
        b.vy = -Math.abs(b.vy) * BOUNCE_KEEP;
        if (Math.abs(b.vx) < 40) b.vx = b.vx >= 0 ? 120 : -120;
        continue;
      }
      if (b.blast === true) world.blast?.(b.x, b.y);
      b.dead = true;
      break;
    }

    if (world.special?.(b, b.x, b.y)) {
      b.dead = true;
      break;
    }

    for (const e of world.enemies) {
      if (!e.alive || b.hit?.has(e)) continue;
      if (b.x > e.x && b.x < e.x + e.w && b.y > e.y && b.y < e.y + e.h) {
        world.damage(e, b.dmg, b.x, b.y);
        if (b.pierce > 0) {
          b.pierce--;
          (b.hit ??= new Set()).add(e);
        } else {
          if (b.blast === true) world.blast?.(b.x, b.y);
          b.dead = true;
        }
        break;
      }
    }
  }
}
