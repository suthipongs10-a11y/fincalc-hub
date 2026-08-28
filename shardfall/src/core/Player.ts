import { T, PROTO, RULES } from '@/config/tuning';
import type { Body } from './Physics';
import { approach } from './math';

/**
 * The farmer in gunboots.
 *
 * Two rules here carry the whole control scheme, and both come straight from
 * the prototype:
 *
 * 1. Firing pushes you up once (`SHOOT_KICK`) and then holds you at a slow
 *    descent — but the kick is allowed ONCE per airtime, reset only by landing
 *    or by a stomp. Without that limit, tapping fire repeatedly is flight, and
 *    a game about falling has no tension left.
 * 2. Ammo refills on landing and on a stomp, never on a timer. That is what
 *    turns "shoot everything" into "choose what to shoot", and it is why a
 *    combo is worth chasing: each stomp hands the magazine back mid-air.
 */

export interface Player extends Body {
  ground: boolean;
  hearts: number;
  /** Grows past HEARTS_START through combos and surplus hearts, up to HEARTS_MAX. */
  heartsMax: number;
  /** Hearts picked up while full; every BONUS_HEART_STACK of them raise the cap. */
  heartsBanked: number;
  /** Seconds of invulnerability left. */
  inv: number;
  ammo: number;
  /** Magazine size for this run: the gun's own, plus `ammoBonus`. */
  ammoMax: number;
  /** Extra rounds earned this run. Kept separate so swapping guns keeps them. */
  ammoBonus: number;
  combo: number;
  /** Highest combo reached this run, for the score screen. */
  comboBest: number;
  shooting: boolean;
  /** Which way the sprite looks: -1 or 1. */
  face: number;
  /** Squash-and-stretch, 1 at rest. Render-only, but cheap to keep here. */
  squash: number;
  /** Has the shoot-kick already been spent this airtime? */
  kicked: boolean;
  /** Seconds of air left. Only counts down where the biome says to. */
  air: number;
  airMax: number;
  /** Seconds spent standing on something hot. */
  burn: number;
}

export function createPlayer(ammoMax: number): Player {
  return {
    x: T.W / 2 - PROTO.player.w / 2,
    y: T.TILE * 3 - PROTO.player.h,
    w: PROTO.player.w,
    h: PROTO.player.h,
    vx: 0,
    vy: 0,
    ground: false,
    hearts: T.HEARTS_START,
    heartsMax: T.HEARTS_START,
    heartsBanked: 0,
    inv: 0,
    ammo: ammoMax,
    ammoMax,
    ammoBonus: 0,
    combo: 0,
    comboBest: 0,
    shooting: false,
    face: 1,
    squash: 1,
    kicked: false,
    air: RULES.air.max,
    airMax: RULES.air.max,
    burn: 0,
  };
}

/**
 * Horizontal intent from the input's -1/0/1, smoothed.
 *
 * `grip` is how hard the ground holds: 18 normally, far lower on ice, where
 * GDD section 2 asks a change of direction to cost distance. Air is always
 * looser than ground, because a body in mid-fall should not turn on a coin.
 */
export function steer(p: Player, dirX: number, dt: number, grip = 18): void {
  if (dirX) p.face = dirX;
  p.vx = approach(p.vx, dirX * T.MOVE_SPD, p.ground ? grip : 10, dt);
}

/** The one-per-airtime upward nudge when the boots light up. */
export function tryShootKick(p: Player): boolean {
  if (p.ground || p.ammo <= 0 || p.kicked || p.vy <= T.SHOOT_KICK) return false;
  p.vy = T.SHOOT_KICK;
  p.kicked = true;
  return true;
}

export function jump(p: Player): void {
  p.vy = T.JUMP_VY;
  p.ground = false;
  p.squash = 1.3;
}

/** Landing and stomping both hand the magazine back and re-arm the kick. */
export function refill(p: Player): void {
  p.ammo = p.ammoMax;
  p.kicked = false;
}

export function tickTimers(p: Player, dt: number): void {
  p.squash = approach(p.squash, 1, 12, dt);
  if (p.inv > 0) p.inv -= dt;
}

/** Depth in metres, measured from the floor the run starts on. */
export function depthOf(p: Player): number {
  return (p.y + p.h - T.TILE * PROTO.depthOriginRows) / T.PX_PER_M;
}

/**
 * Take a heart. Past the cap they bank instead, and every full stack raises the
 * cap by one — GDD section 1: "every 4 hearts over quota = +1 max heart".
 * That way a heart is never simply wasted, which matters when the ? boxes hand
 * them out at a rate the player does not control.
 */
export function gainHeart(p: Player): void {
  if (p.hearts < p.heartsMax) {
    p.hearts++;
    return;
  }
  if (p.heartsMax >= T.HEARTS_MAX) return;
  p.heartsBanked++;
  if (p.heartsBanked >= T.BONUS_HEART_STACK) {
    p.heartsBanked -= T.BONUS_HEART_STACK;
    p.heartsMax++;
    p.hearts++;
  }
}
