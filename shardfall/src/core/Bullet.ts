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
  if (b.life <= 0) {
    b.dead = true;
    return;
  }

  const steps = Math.max(1, Math.ceil((b.vy * dt) / PROTO.bulletStepPx));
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
          b.dead = true;
        }
        break;
      }
    }
  }
}
