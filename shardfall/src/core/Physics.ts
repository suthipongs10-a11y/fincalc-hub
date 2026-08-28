import { T } from '@/config/tuning';
import { Grid } from './Grid';

/**
 * AABB against the grid. No raycasts, no physics engine, no reading positions
 * back off a mesh — ARCH.md section 2 rules all three out, and this file is
 * where that promise is actually kept.
 *
 * Axes are resolved one at a time, X then Y, which is the oldest trick in
 * platformers and the reason a player can slide along a wall while falling
 * instead of catching on it. The order is the prototype's and is not
 * interchangeable: resolving Y first lets a player who is being pushed
 * sideways clip a corner.
 */

export interface Body {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
}

/** Move horizontally and push back out of whatever was in the way. */
export function moveX(b: Body, grid: Grid, dt: number): boolean {
  b.x += b.vx * dt;
  const r0 = Math.floor(b.y / T.TILE);
  const r1 = Math.floor((b.y + b.h - 1) / T.TILE);

  if (b.vx < 0) {
    const c = Math.floor(b.x / T.TILE);
    for (let r = r0; r <= r1; r++) {
      if (grid.solid(c, r)) {
        b.x = (c + 1) * T.TILE;
        b.vx = 0;
        return true;
      }
    }
  } else {
    const c = Math.floor((b.x + b.w - 1) / T.TILE);
    for (let r = r0; r <= r1; r++) {
      if (grid.solid(c, r)) {
        b.x = c * T.TILE - b.w;
        b.vx = 0;
        return true;
      }
    }
  }
  return false;
}

/**
 * Move vertically. Returns true when the body ended up standing on something.
 *
 * The downward test uses the feet exactly, with no one-pixel inset. The
 * prototype insets by a pixel, as most tilemap code does, and it makes resting
 * on a floor unstable: gravity sinks the body a fraction each step, the inset
 * says it has not touched yet, and the collision only fires once the sink
 * passes a whole pixel. Measured on a real run at 120 Hz, that meant the
 * player counted as standing on only 25% of steps and fired 150 landing events
 * in five seconds of standing still — which also let the gunboots light up
 * while stood on solid ground, because firing requires being airborne.
 *
 * Testing the feet row instead makes resting stable: a body whose feet sit
 * exactly on a block boundary is standing on that block, re-detects it every
 * step, and never sinks. A body a fraction above still falls.
 */
export function moveY(b: Body, grid: Grid, dt: number): boolean {
  b.y += b.vy * dt;
  const c0 = Math.floor(b.x / T.TILE);
  const c1 = Math.floor((b.x + b.w - 1) / T.TILE);

  if (b.vy >= 0) {
    const r = Math.floor((b.y + b.h) / T.TILE);
    for (let c = c0; c <= c1; c++) {
      if (grid.solid(c, r)) {
        b.y = r * T.TILE - b.h;
        b.vy = 0;
        return true;
      }
    }
  } else {
    const r = Math.floor(b.y / T.TILE);
    for (let c = c0; c <= c1; c++) {
      if (grid.solid(c, r)) {
        b.y = (r + 1) * T.TILE;
        b.vy = 0;
        return false;
      }
    }
  }
  return false;
}

export function overlaps(a: Body, b: Body): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
