import { T, PROTO } from '@/config/tuning';
import { Grid } from './Grid';

/**
 * The three enemies the prototype has, ported behaviour for behaviour.
 *
 * They are three because they teach three different things, which is why the
 * GDD builds all thirty later roles on the same shapes:
 *  - walker: stompable, so combos are possible at all
 *  - spiky:  looks stompable and is not, so the gun has a reason to exist
 *  - bat:    occupies the air you fall through, so falling is not free
 */

export type EnemyKind = 'walker' | 'spiky' | 'bat';

export interface Enemy {
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  hp: number;
  alive: boolean;
  /** Bats only: hover phase and the line they hover around. */
  ph: number;
  by: number;
}

/** Can this one be landed on? The whole point of the spiked kind is that it cannot. */
export function stompable(e: Enemy): boolean {
  return e.kind !== 'spiky';
}

export function updateEnemy(e: Enemy, grid: Grid, dt: number, tPlay: number): void {
  if (e.kind === 'bat') {
    e.x += e.vx * dt;
    if (e.x < T.TILE) {
      e.x = T.TILE;
      e.vx = Math.abs(e.vx);
    }
    if (e.x + e.w > T.W - T.TILE) {
      e.x = T.W - T.TILE - e.w;
      e.vx = -Math.abs(e.vx);
    }
    e.y = e.by + Math.sin(tPlay * PROTO.batBob.rate + e.ph) * PROTO.batBob.amp;
    return;
  }

  // Ground kinds fall, then walk — and turn at a wall ahead OR at a ledge,
  // which is what keeps them on their own platform instead of marching off it.
  e.vy += T.G * dt;
  e.y += e.vy * dt;

  const r = Math.floor((e.y + e.h) / T.TILE);
  const c0 = Math.floor(e.x / T.TILE);
  const c1 = Math.floor((e.x + e.w - 1) / T.TILE);
  let grounded = false;
  for (let c = c0; c <= c1; c++) {
    if (grid.solid(c, r)) {
      e.y = r * T.TILE - e.h;
      e.vy = 0;
      grounded = true;
      break;
    }
  }
  if (!grounded) return;

  const nx = e.x + e.vx * dt;
  const front = e.vx > 0 ? Math.floor((nx + e.w) / T.TILE) : Math.floor(nx / T.TILE);
  const mid = Math.floor((e.y + e.h / 2) / T.TILE);
  if (grid.solid(front, mid) || !grid.solid(front, r)) e.vx = -e.vx;
  else e.x = nx;
}
