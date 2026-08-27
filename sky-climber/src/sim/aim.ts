import { T } from '@/config/tuning';
import type { Platform } from '@/sim/types';

/**
 * Shared jump prediction, used by three callers that MUST agree:
 *   - the trajectory preview (so the dotted line ends where the player lands),
 *   - scripts/bot-play.ts (so the reachability harness is honest),
 *   - future aim assist / tutorial hints.
 *
 * It reproduces the World integrator exactly: gravity first, then move, then
 * wall bounce — and it advances moving platforms alongside the jump, because a
 * platform that has drifted 50px by landing time is the difference between a
 * hit and a miss.
 */

export interface TracePoint {
  x: number;
  y: number;
}

export interface TraceResult {
  points: TracePoint[];
  /** Platform id the jump lands on, or -1 if it lands on nothing in range. */
  landedOn: number;
  /** Index into `points` where the landing happens, or -1. */
  landedAt: number;
  /** Number of wall bounces before landing. */
  bounces: number;
}

/**
 * Trace a jump through the live platform set.
 * `platforms` is treated as read-only: drifting copies are kept internally.
 */
export function traceJump(
  px: number,
  py: number,
  vx0: number,
  vy0: number,
  halfW: number,
  halfH: number,
  platforms: readonly Platform[],
  steps: number,
  dt: number
): TraceResult {
  const points: TracePoint[] = [];
  // Local copies so we can drift moving platforms without mutating the world.
  const moving = platforms
    .filter((p) => p.vx !== 0)
    .map((p) => ({ id: p.id, x: p.x, w: p.w, y: p.y, vx: p.vx, homeX: p.homeX, range: p.range }));
  const movingById = new Map(moving.map((m) => [m.id, m]));

  let x = px;
  let y = py;
  let vx = vx0;
  let vy = vy0;
  let bounces = 0;

  for (let i = 0; i < steps; i++) {
    for (const m of moving) {
      m.x += m.vx * dt;
      const lo = Math.max(0, m.homeX - m.range) - m.w / 2;
      const hi = Math.min(T.W, m.homeX + m.range) - m.w / 2;
      if (m.x < lo) {
        m.x = lo;
        m.vx = -m.vx;
      } else if (m.x > hi) {
        m.x = hi;
        m.vx = -m.vx;
      }
    }

    const prevY = y;
    vy -= T.G * dt;
    x += vx * dt;
    y += vy * dt;
    if (x < halfW) {
      x = halfW + (halfW - x);
      vx = -vx * T.WALL_BOUNCE;
      bounces++;
    } else if (x > T.W - halfW) {
      x = T.W - halfW - (x - (T.W - halfW));
      vx = -vx * T.WALL_BOUNCE;
      bounces++;
    }
    points.push({ x, y });

    if (vy >= 0) continue; // only a descending crossing can land
    // A step moves at most |vy|*dt (~8px), so only platforms whose landing
    // plane is within that band can possibly be crossed this step.
    const band = Math.abs(vy) * dt + halfH + 12;
    for (const p of platforms) {
      if (Math.abs(p.y - y) > band) continue;
      const live = movingById.get(p.id);
      const lx = live ? live.x : p.x;
      // The player's CENTRE is tracked, so the landing plane sits half a body
      // above the platform top. Getting this wrong misses by 7-11px every jump.
      const plane = p.y + 4 + halfH;
      if (prevY < plane || y >= plane) continue;
      if (x < lx - 2 || x > lx + p.w + 2) continue;
      return { points, landedOn: p.id, landedAt: points.length - 1, bounces };
    }
  }
  return { points, landedOn: -1, landedAt: -1, bounces };
}
