import { T, PROTO, ELITE, ENEMY } from '@/config/tuning';
import { AFFIXES, ENEMIES, ROLE_SPEED, enemyDef, type Affix, type EnemyDef, type Role } from '@/config/enemies';
import type { Rng } from './Rng';
import { Grid } from './Grid';

/**
 * One creature, and the five ways a creature can behave.
 *
 * Every enemy in the game is one of these five roles plus a handful of flags —
 * see `config/enemies.ts` for why. What lives here is only movement: what an
 * enemy does to the player, and what happens when it dies, belongs to `Run`,
 * because those are rules about the run rather than about the creature.
 */

export interface Enemy {
  /** Key into `config/enemies.ts`. */
  key: string;
  role: Role;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  hp: number;
  alive: boolean;
  /** Phase, so a row of the same creature does not move in lockstep. */
  ph: number;
  /** The line a flier patrols, or the ceiling an ambusher hangs from. */
  by: number;
  /** Shot and survived: now unstompable and coming for you. */
  angry: boolean;
  /** An ambusher that has let go. */
  sprung: boolean;
  /** Seconds until the next hop. */
  hop: number;
  /** Which wall a clinger holds: -1 left, 1 right. */
  side: number;
  /** Splits remaining. Counts down so children do not split forever. */
  splits: number;
  /** Size relative to the definition — a split child is smaller. */
  scale: number;
  /** The one word in front of its name, past the first lap. */
  affix: Affix | null;
  /** A plated one's plate: the first hit of any kind takes this, not a life. */
  plate: boolean;
}

export function defOf(e: Enemy): EnemyDef {
  return ENEMIES[e.key] ?? enemyDef('worm');
}

/** Speed in px/s for this creature, before direction. */
export function speedOf(e: Enemy, loopSpeed = 1): number {
  const d = defOf(e);
  return ROLE_SPEED[d.role] * d.speed * loopSpeed;
}

export function makeEnemy(key: string, x: number, y: number, dir: number, ph = 0): Enemy {
  const d = enemyDef(key);
  return {
    key,
    role: d.role,
    x,
    y,
    w: d.w,
    h: d.h,
    vx: dir * ROLE_SPEED[d.role] * d.speed,
    vy: 0,
    hp: d.hp,
    alive: true,
    ph,
    by: y,
    angry: false,
    sprung: !d.ambush,
    hop: 0,
    side: dir < 0 ? -1 : 1,
    splits: d.splits ?? 0,
    scale: 1,
    affix: null,
    plate: false,
  };
}

/**
 * Roll the word in front of a deep creature's name.
 *
 * Nothing on the first lap: the roster is still new there. From `fromLoop`
 * the chance climbs a step a lap and stops at the cap, and the affix drawn is
 * one the creature can carry. One rule, so what is in the shaft on lap four
 * can be worked out from this function and nowhere else.
 */
export function rollAffix(rng: Rng, loop: number, def: EnemyDef): Affix | null {
  if (loop < ELITE.fromLoop) return null;
  const chance = Math.min(ELITE.chanceMax, (loop - ELITE.fromLoop + 1) * ELITE.chancePerLoop);
  if (!rng.chance(chance)) return null;
  const fits = AFFIXES.filter((a) => a.fits(def));
  return fits.length ? rng.pick(fits).id : null;
}

/** Give a creature its affix, and whatever the affix changes about it at birth. */
export function applyAffix(e: Enemy, affix: Affix | null): Enemy {
  e.affix = affix;
  e.plate = affix === 'plated';
  // A swarm comes apart the way an ice giant does; the giant's own rule and
  // count do the rest when it dies.
  if (affix === 'swarm' && e.splits === 0) e.splits = 1;
  return e;
}

/**
 * Can this be landed on?
 *
 * Two ways to say no: it was born spiked, or it was shot and survived. GDD
 * section 5 asks for the second explicitly — an enemy that turns dangerous
 * when you fail to kill it is what teaches the player that not everything
 * should be shot.
 */
export function stompable(e: Enemy): boolean {
  return e.role !== 'spike' && !e.angry;
}

/** Bullets simply do not work on some of them. Stomp it or leave it. */
export function bulletProof(e: Enemy): boolean {
  return defOf(e).armored === true;
}

export interface EnemyWorld {
  grid: Grid;
  /** Where the player is, for the ones that care. */
  px: number;
  py: number;
  time: number;
  /** Enemies speed up each lap of the world. */
  loopSpeed: number;
}

export function updateEnemy(e: Enemy, w: EnemyWorld, dt: number): void {
  const d = defOf(e);
  if (d.stationary && !e.angry) return;

  switch (e.role) {
    case 'flier':
      // A role is a design slot, not a way of moving: role 3 is "pressure
      // from above", and the farmland fills it with something that jumps
      // rather than flies. The flag picks the movement.
      if (d.hops) ground(e, d, w, dt);
      else flier(e, d, w, dt);
      return;
    case 'wall':
      clinger(e, d, w, dt);
      return;
    default:
      ground(e, d, w, dt);
  }
}

/** stomp, spike and tank all walk the floor; only their numbers differ. */
function ground(e: Enemy, d: EnemyDef, w: EnemyWorld, dt: number): void {
  // An ambusher hangs from its ceiling until the player is underneath.
  if (!e.sprung) {
    if (Math.abs(w.px - (e.x + e.w / 2)) > ENEMY.ambushRange || w.py < e.y) return;
    e.sprung = true;
  }

  // An enraged one stops patrolling and comes at you along the ground.
  if (e.angry) {
    const dir = Math.sign(w.px - (e.x + e.w / 2)) || 1;
    e.vx = dir * speedOf(e, w.loopSpeed) * ENEMY.chaseMax;
  }

  e.vy += T.G * dt;
  e.y += e.vy * dt;

  const r = Math.floor((e.y + e.h) / T.TILE);
  const c0 = Math.floor(e.x / T.TILE);
  const c1 = Math.floor((e.x + e.w - 1) / T.TILE);
  let grounded = false;
  for (let c = c0; c <= c1; c++) {
    if (w.grid.solid(c, r)) {
      e.y = r * T.TILE - e.h;
      e.vy = 0;
      grounded = true;
      break;
    }
  }
  if (!grounded) return;

  if (d.hops) {
    e.hop -= dt;
    if (e.hop <= 0) {
      e.hop = ENEMY.hopEvery[0] + (e.ph % 1) * (ENEMY.hopEvery[1] - ENEMY.hopEvery[0]);
      e.vy = ENEMY.hopVy;
      return;
    }
  }

  const nx = e.x + e.vx * dt;
  const front = e.vx > 0 ? Math.floor((nx + e.w) / T.TILE) : Math.floor(nx / T.TILE);
  const mid = Math.floor((e.y + e.h / 2) / T.TILE);
  // Turn at a wall ahead OR at a ledge — the second is what keeps a walker on
  // its own platform instead of marching off it on the first step.
  if (w.grid.solid(front, mid) || !w.grid.solid(front, r)) e.vx = -e.vx;
  else e.x = nx;
}

/** Fliers own the air the player falls through. */
function flier(e: Enemy, d: EnemyDef, w: EnemyWorld, dt: number): void {
  if (d.chases || e.angry) {
    // Accelerate toward the player rather than snapping: a chaser you can
    // sidestep is tense, one that tracks perfectly is just damage.
    const max = speedOf(e, w.loopSpeed) * ENEMY.chaseMax;
    const dx = w.px - (e.x + e.w / 2);
    const dy = w.py - (e.y + e.h / 2);
    const len = Math.hypot(dx, dy) || 1;
    e.vx += (dx / len) * ENEMY.chaseAccel * dt;
    e.vy += (dy / len) * ENEMY.chaseAccel * dt;
    const speed = Math.hypot(e.vx, e.vy);
    if (speed > max) {
      e.vx = (e.vx / speed) * max;
      e.vy = (e.vy / speed) * max;
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.by = e.y;
  } else {
    e.x += e.vx * dt;
    e.y = e.by + Math.sin(w.time * ENEMY.flierBob.rate + e.ph) * ENEMY.flierBob.amp;
  }

  // Fliers that are not ghosts still respect the two walls; nothing flies out
  // of the shaft.
  if (e.x < T.TILE) {
    e.x = T.TILE;
    e.vx = Math.abs(e.vx);
  }
  if (e.x + e.w > T.W - T.TILE) {
    e.x = T.W - T.TILE - e.w;
    e.vx = -Math.abs(e.vx);
  }
}

/**
 * Wall-clingers patrol the sides.
 *
 * They exist to punish the easiest route: hugging an edge and dropping
 * straight down past everything in the middle. GDD section 5 lists the role
 * for exactly that reason.
 */
function clinger(e: Enemy, d: EnemyDef, w: EnemyWorld, dt: number): void {
  const speed = speedOf(e, w.loopSpeed);
  e.x = e.side < 0 ? T.TILE : T.W - T.TILE - e.w;

  if (e.angry || d.chases) {
    e.y += Math.sign(w.py - (e.y + e.h / 2)) * speed * dt;
    return;
  }

  e.vy = e.vy || speed;
  e.y += e.vy * dt;
  if (Math.abs(e.y - e.by) > ENEMY.wallSpan) {
    e.y = e.by + Math.sign(e.y - e.by) * ENEMY.wallSpan;
    e.vy = -e.vy;
  }
}

/** The children a splitting enemy leaves behind. */
export function splitInto(e: Enemy): Enemy[] {
  if (e.splits <= 0) return [];
  const out: Enemy[] = [];
  const n = defOf(e).splits ?? 2;
  for (let i = 0; i < n; i++) {
    const child = makeEnemy(e.key, e.x, e.y, i % 2 === 0 ? -1 : 1, e.ph + i);
    child.scale = e.scale * ENEMY.splitScale;
    child.w = Math.round(defOf(e).w * child.scale);
    child.h = Math.round(defOf(e).h * child.scale);
    child.hp = Math.max(1, Math.round(defOf(e).hp * child.scale));
    child.splits = e.splits - 1;
    child.vx = (i % 2 === 0 ? -1 : 1) * ENEMY.splitKick;
    child.vy = -80;
    child.by = child.y;
    out.push(child);
  }
  return out;
}

/** Kept for the depth-based fallbacks in older code paths. */
export const DEFAULT_ENEMY = 'worm';
export { PROTO };
