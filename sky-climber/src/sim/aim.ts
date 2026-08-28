import { T } from '@/config/tuning';
import type { Platform } from '@/sim/types';
import { windAt, type WindSample } from '@/sim/wind';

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
  /** May be longer than the traced path; only the first `count` are valid. */
  points: TracePoint[];
  /** Number of valid entries in `points`. */
  count: number;
  /** Platform id the jump lands on, or -1 if it lands on nothing in range. */
  landedOn: number;
  /** Index into `points` where the landing happens, or -1. */
  landedAt: number;
  /** Number of wall bounces before landing. */
  bounces: number;
}

/** Create a result whose buffers can be handed back to `traceJump` each frame. */
export function createTrace(): TraceResult {
  return { points: [], count: 0, landedOn: -1, landedAt: -1, bounces: 0 };
}

/**
 * Scratch for the drifting-platform copies. Reused across calls because the
 * preview traces a fresh path every frame while the player is charging, and
 * allocating a fresh list plus a Map sixty times a second is exactly the kind
 * of garbage that shows up as a hitch mid-charge.
 */
interface MovingCopy {
  id: number;
  x: number;
  w: number;
  vx: number;
  homeX: number;
  range: number;
}
const movingScratch: MovingCopy[] = [];
const movingById = new Map<number, MovingCopy>();
/** Reused wind sample; a trace runs 300 steps and must not allocate per step. */
const windScratch: WindSample = { ax: 0, ay: 0 };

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
  dt: number,
  out: TraceResult = createTrace(),
  /**
   * Seconds to advance the moving platforms BEFORE the jump starts.
   *
   * The live preview leaves this at 0: it answers "where do I land if I release
   * now". A planner cannot — it decides on touchdown and then holds the charge
   * for up to CHARGE_TIME, by which point a 47 px/s platform has drifted 35 px
   * and the landing it planned is not there any more.
   */
  preRoll = 0,
  /**
   * Run seed, so the trace feels the same wind the sim will apply.
   *
   * Omitting it traces still air. That is only ever right for a caller that has
   * no run — the guide MUST pass it: a dotted line that ignores a 105 px/s^2
   * crosswind promises a landing the player will miss by 40 px, which is worse
   * than showing no line at all.
   */
  seed?: number
): TraceResult {
  const points = out.points;
  let count = 0;
  const push = (x: number, y: number) => {
    const p = points[count];
    if (p) {
      p.x = x;
      p.y = y;
    } else {
      points[count] = { x, y };
    }
    count++;
  };

  // Local copies so we can drift moving platforms without mutating the world.
  let movingCount = 0;
  movingById.clear();
  for (const p of platforms) {
    if (p.vx === 0) continue;
    let m = movingScratch[movingCount];
    if (!m) {
      m = { id: 0, x: 0, w: 0, vx: 0, homeX: 0, range: 0 };
      movingScratch[movingCount] = m;
    }
    m.id = p.id;
    m.x = p.x;
    m.w = p.w;
    m.vx = p.vx;
    m.homeX = p.homeX;
    m.range = p.range;
    movingById.set(m.id, m);
    movingCount++;
  }

  for (let r = 0; r < Math.round(preRoll / dt); r++) {
    for (let mi = 0; mi < movingCount; mi++) {
      const m = movingScratch[mi];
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
  }

  let x = px;
  let y = py;
  let vx = vx0;
  let vy = vy0;
  let bounces = 0;
  const windy = seed !== undefined;

  for (let i = 0; i < steps; i++) {
    for (let mi = 0; mi < movingCount; mi++) {
      const m = movingScratch[mi];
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
    if (windy) {
      const w = windAt(y, seed, windScratch);
      vx += w.ax * dt;
      vy += w.ay * dt;
    }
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
    push(x, y);

    if (vy >= 0) continue; // only a descending crossing can land
    // A step moves at most |vy|*dt (~8px), so only platforms whose landing
    // plane is within that band can possibly be crossed this step.
    const band = Math.abs(vy) * dt + halfH + 12;
    for (const p of platforms) {
      if (p.gone) continue;
      if (Math.abs(p.y - y) > band) continue;
      const live = movingById.get(p.id);
      const lx = live ? live.x : p.x;
      // The player's CENTRE is tracked, so the landing plane sits half a body
      // above the platform top. Getting this wrong misses by 7-11px every jump.
      const plane = p.y + 4 + halfH;
      if (prevY < plane || y >= plane) continue;
      if (x < lx - 2 || x > lx + p.w + 2) continue;
      out.count = count;
      out.landedOn = p.id;
      out.landedAt = count - 1;
      out.bounces = bounces;
      return out;
    }
  }
  out.count = count;
  out.landedOn = -1;
  out.landedAt = -1;
  out.bounces = bounces;
  return out;
}
