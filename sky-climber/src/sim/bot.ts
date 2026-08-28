import { T } from '@/config/tuning';
import { launch } from '@/sim/physics';
import { createTrace, traceJump } from '@/sim/aim';
import { FIXED_DT } from '@/sim/world';
import { isChainPlatform } from '@/sim/levelgen';
import type { World } from '@/sim/world';
import type { Enemy, Input, Platform } from '@/sim/types';

/**
 * The bot player.
 *
 * Lives in `src/sim` rather than in `scripts/` because it has two jobs that
 * must never disagree: it is the reachability harness that gates every build,
 * and it is the demo the owner watches on the title screen. One implementation
 * means the thing on screen is the same thing the gate measured.
 *
 * It only uses inputs a human has — pick a side, hold to charge, release. It
 * cannot read the generator, teleport, or adjust its speed mid-air.
 *
 * The policy is a scored search rather than a set of rules. Every reachable
 * landing is simulated, then scored on height gained, danger at the landing
 * point, what the platform is made of, and what the jump collects on the way.
 * Rules would need an ordering; a score lets "a slightly lower platform with no
 * centipede on it" beat "the highest one" without anybody writing that down.
 */

/** How the bot weighs its options. Exposed so a weaker demo is one object away. */
export interface BotSkill {
  /** Charge steps searched per direction. Finer = better aim, more CPU. */
  chargeSteps: number;
  /**
   * Only accept a jump that lands on the LOWEST platform above the player.
   *
   * This is what makes the reachability gate mean anything. A bot free to land
   * anywhere will always find something, so it routes around a platform the
   * generator placed out of reach and the bug never surfaces. Pinning it to the
   * next platform in the chain is the whole test.
   */
  strictTarget: boolean;
  /** Reward per pixel of height gained. */
  heightWeight: number;
  /** Penalty for landing near a live enemy. */
  dangerWeight: number;
  /** Reward for landing on an enemy's head — free height, and it clears a path. */
  stompWeight: number;
  /** Reward for a jump that passes through a pickup. */
  pickupWeight: number;
  /** Reward for landing dead centre; also what earns the perfect-landing coins. */
  precisionWeight: number;
  /** Penalty for choosing a platform that crumbles under you. */
  crumbleWeight: number;
  /** Reward for landing on a spring. */
  springWeight: number;
  /** Extra weight on raw height once the lava is closing in. */
  panicHeightWeight: number;
  /** Seconds of hesitation before committing to a jump. 0 = frame-perfect. */
  reactionDelay: number;
  /**
   * How much the BEST FOLLOW-UP jump from a candidate landing counts.
   *
   * Without this the bot is greedy over exactly one jump, and greedy is not
   * skilled: measured head-to-head over 200 seeds it beat the naive bot on 101
   * and lost on 85, with a 10th-percentile delta of -200 m — it kept taking a
   * high platform that had nowhere to go next. Set to 0 to disable the second
   * search entirely.
   */
  lookaheadWeight: number;
  /** Candidates carried into the lookahead pass, best-scoring first. */
  lookaheadCandidates: number;
  /** Penalty for a landing that only just clears the platform lip. */
  edgeWeight: number;
  /** Reward for a jump that collects wings or a balloon. */
  flightWeight: number;
}

export const EXPERT: BotSkill = {
  chargeSteps: 60,
  strictTarget: false,
  // Height is a rate now (px/s, typically 100-400), so every other weight is
  // sized against that rather than against a raw pixel count. The first pass
  // had danger at 260 against a rise of ~150, which bought safety at the cost
  // of the climb and left the bot no faster overall.
  heightWeight: 0.7,
  dangerWeight: 150,
  stompWeight: 90,
  pickupWeight: 45,
  // Precision and edge safety have to OUTWEIGH the rate term, not merely
  // tune it. Dividing height by cycle time rewards the smallest charge that
  // still reaches — which is the most marginal jump available, clearing the
  // lip by a pixel. Left unchecked the bot picked those every time and its
  // median depth collapsed from 316 m to 37 m.
  precisionWeight: 120,
  crumbleWeight: 60,
  springWeight: 110,
  panicHeightWeight: 2.2,
  reactionDelay: 0,
  lookaheadWeight: 0.55,
  lookaheadCandidates: 8,
  edgeWeight: 320,
  flightWeight: 240,
};

/**
 * The original harness policy: nearest platform above, no awareness of anything
 * else. Kept because the reachability gate wants a bot that does NOT dodge —
 * if a clever bot routes around an unreachable platform, the gate stops seeing
 * the generator bug it exists to catch.
 */
export const NAIVE: BotSkill = {
  ...EXPERT,
  // Finer than the expert's search: this policy has exactly one legal target
  // and no alternatives, so a landing window 20 px wide has to be found rather
  // than stepped over.
  chargeSteps: 80,
  strictTarget: true,
  // Zero, so that among the jumps that reach the one legal target the choice
  // is decided purely by landing precision — the original harness policy, and
  // the behaviour the reachability gate was calibrated against.
  heightWeight: 0,
  dangerWeight: 0,
  lookaheadWeight: 0,
  edgeWeight: 0,
  flightWeight: 0,
  stompWeight: 0,
  pickupWeight: 0,
  crumbleWeight: 0,
  springWeight: 0,
  panicHeightWeight: 1,
};

/** One scored option from the primary search, before lookahead. */
interface Candidate {
  dir: -1 | 1;
  charge: number;
  score: number;
  landX: number;
  landY: number;
  targetId: number;
  intent: BotStatus['intent'];
}

interface Plan {
  dir: -1 | 1;
  /**
   * Charge level to release at, read against the sim's own meter.
   *
   * NOT a duration. Counting held time drifts against the meter by up to one
   * tick, and the bot then jumps at a charge it never evaluated: on seed 7 it
   * planned 0.6167 (which lands) and the sim executed 0.6222 (which lands on
   * nothing and falls into the lava). Releasing on the meter is also what a
   * human does — they watch the ring, not a stopwatch.
   */
  targetCharge: number;
  /** Platform id this plan aims at, so a vanished target can be re-planned. */
  targetId: number;
}

export interface BotStatus {
  /** What the bot decided to do with the last jump, for the demo overlay. */
  intent: 'climb' | 'stomp' | 'item' | 'spring' | 'escape' | 'wait' | 'fly';
  /** Platform ids the bot rejected this decision, for debugging. */
  considered: number;
}

/** Radius around a landing point the bot treats as contested by an enemy. */
const DANGER_RADIUS = 34;
/** A jump is considered to collect a pickup within this distance of its path. */
const PICKUP_RADIUS = 20;
/** Landing closer than this to a platform lip counts as a risky landing. */
const EDGE_MARGIN = 16;
/** Reward for staying on the generator's guaranteed-reachable chain. */
const CHAIN_BONUS = 260;

export class Bot {
  private plan: Plan | null = null;
  private trace = createTrace();
  /** Second buffer: the lookahead traces while the primary result is still live. */
  private trace2 = createTrace();
  private candidates: Candidate[] = [];
  private wait = 0;
  /** Alternates so each flap is a fresh press rather than a held finger. */
  private flapHeld = false;
  /** Counts jumps the search could not solve — the reachability gate reads it. */
  stuck = 0;
  /**
   * Geometry of the last unsolvable jump.
   *
   * A gate that only reports a count tells you something broke but not what,
   * and the answer has twice now been "not the thing I assumed". Recording the
   * actual target makes the failure self-describing.
   */
  lastStuck: {
    y: number;
    targetId: number;
    dy: number;
    dxNear: number;
    dxFar: number;
    targetW: number;
  } | null = null;
  status: BotStatus = { intent: 'climb', considered: 0 };

  constructor(private skill: BotSkill = EXPERT) {}

  /** Produce the input for one simulation tick. */
  step(world: World): Input {
    const p = world.player;

    if (!p.onGround) {
      this.plan = null;
      return this.fly(world);
    }

    if (this.plan === null) {
      if (this.wait > 0) {
        this.wait -= FIXED_DT;
        this.status.intent = 'wait';
        return { dir: 0, held: false };
      }
      this.plan = this.decide(world);
      if (this.plan === null) return { dir: 0, held: false };
      if (this.skill.reactionDelay > 0) this.wait = this.skill.reactionDelay;
    }

    const plan = this.plan;
    // Release on the frame the meter first reaches the planned level. The
    // meter has already advanced past `charge` by the time the sim reads a
    // released input, so compare against the value one tick short of target.
    const step = FIXED_DT / T.CHARGE_TIME;
    const done = p.charge + step >= plan.targetCharge;
    if (done) this.plan = null;
    // Releasing IS the jump, so the frame that lets go still points the right
    // way — direction is what the sim latches when the charge is committed.
    return { dir: plan.dir, held: !done };
  }

  /**
   * What to do in the air.
   *
   * Flapping is a press, not a hold, so the bot has to release between flaps —
   * `flapHeld` is that alternation. It flaps to stop a fall and to climb while
   * the wings last, which is the whole reason wings exist: a missed jump stops
   * being fatal.
   */
  private fly(world: World): Input {
    const p = world.player;

    if (p.wings > 0) {
      // Flap near the top of the arc, not continuously.
      //
      // Flapping the moment the rise decays keeps the player airborne but
      // never lets them land — and landing is how the next set of wings is
      // collected. Measured: continuous flapping cost 60 m of median depth
      // against flapping at the stall.
      const gap = p.y - world.lavaY;
      const wantHeight = p.vy < 40 || gap < T.H * 0.55;
      if (wantHeight && p.flapCooldown <= 0) {
        // Alternate so the sim sees a rising edge; a held finger never flaps.
        this.flapHeld = !this.flapHeld;
        return { dir: this.steer(world), held: this.flapHeld };
      }
      this.flapHeld = false;
      return { dir: 0, held: false };
    }

    // The feather glide costs height but caps the fall; only worth it when the
    // fall is what would kill.
    if (p.power === 'feather' && p.vy < 0 && p.y - world.lavaY < T.H * 0.5) {
      return { dir: 0, held: true };
    }
    return { dir: 0, held: false };
  }

  /**
   * Which way to lean the next flap.
   *
   * Away from whatever is about to be flown into, and otherwise toward the
   * middle of the screen — the edges are where a climb runs out of options,
   * because a wall bounce throws away most of the horizontal speed.
   */
  private steer(world: World): -1 | 0 | 1 {
    const p = world.player;
    let threat = 0;
    for (const e of world.enemies) {
      if (!e.alive || e.kind === 'bomb') continue;
      // Only what is ahead and close enough to matter within a flap or two.
      if (e.y < p.y - 20 || e.y > p.y + 180) continue;
      const dx = e.x - p.x;
      if (Math.abs(dx) > 90) continue;
      threat += dx > 0 ? -1 : 1;
    }
    if (threat !== 0) return threat > 0 ? 1 : -1;
    const margin = 70;
    if (p.x < margin) return 1;
    if (p.x > T.W - margin) return -1;
    return 0;
  }

  /** Discard any in-progress plan, e.g. after a death or a scene restart. */
  reset(): void {
    this.plan = null;
    this.wait = 0;
    this.stuck = 0;
  }

  /**
   * Search every (direction, charge) pair and keep the best-scoring landing.
   *
   * Simulating the whole space each time the bot touches down is affordable
   * because it happens once per jump, not once per frame: 2 directions x 60
   * charges of a ~1s trace, roughly twice a second.
   */
  private decide(world: World): Plan | null {
    const p = world.player;
    const s = this.skill;
    const byId = new Map<number, Platform>();
    for (const pl of world.platforms) byId.set(pl.id, pl);

    // Rank of each platform in the chain above the player: 0 is the next one
    // up, 1 the one after it. Everything else is off-chain.
    const chainRank = new Map<number, number>();
    const above = world.platforms
      .filter((pl) => pl.y > p.y + 12 && !pl.gone)
      .sort((a, b) => a.y - b.y);
    for (let i = 0; i < Math.min(3, above.length); i++) chainRank.set(above[i].id, i);

    // How urgent is height? Panic scales the height term and drops everything
    // that is merely nice to have.
    const gap = p.y - world.lavaY;
    const panic = Math.max(0, Math.min(1, 1 - gap / (T.H * 0.8)));
    const heightW = s.heightWeight * (1 + panic * (s.panicHeightWeight - 1));

    // In strict mode the bot is only allowed to aim at the next platform in
    // the chain, so a platform the generator put out of reach is a hard miss
    // rather than a detour.
    const required = s.strictTarget ? this.nextAbove(world) : null;
    if (s.strictTarget && required?.gone) {
      this.wait = 0.15;
      this.status.intent = 'wait';
      return null;
    }

    // How fast danger is closing on the spot the bot is about to stand on,
    // per second of charge held. Computed once: it does not vary by candidate.
    const standRisk = this.standRisk(world);

    const cands = this.candidates;
    cands.length = 0;
    let considered = 0;

    for (const dir of [1, -1] as const) {
      for (let i = 0; i <= s.chargeSteps; i++) {
        const charge = i / s.chargeSteps;
        const { vx, vy } = launch(charge);
        const tr = traceJump(
          p.x, p.y, vx * dir, vy, p.w / 2, p.h / 2,
          world.platforms, 300, FIXED_DT, this.trace,
          // The jump happens after the charge is held, not now.
          charge * T.CHARGE_TIME, world.seed
        );

        if (required && tr.landedOn !== required.id) continue;
        // A jump must land somewhere known, even when it stomps on the way.
        // Scoring a stomp that ends in open air let the bot launch itself off
        // the side with no plan for where it came down — the source of its
        // 10 m disaster runs.
        if (tr.landedOn < 0) continue;
        const stomp = required ? false : this.stompAlong(world, tr.count);

        const target = byId.get(tr.landedOn);
        // A landing on a platform that is currently gone is not a landing.
        if (target?.gone) continue;
        considered++;

        let score = 0;
        let intent: BotStatus['intent'] = 'climb';

        if (target) {
          const rise = target.y - p.y;
          // Climb the chain, and only leave it for a reason.
          //
          // The generator guarantees the NEXT platform up is reachable with
          // margin; nothing guarantees that about the one three above. A bot
          // free to pick any landing wanders off that guarantee and its 10th
          // percentile collapses even while its average looks fine. So the
          // chain gets a standing bonus and every clever term has to outbid it.
          score += rise * heightW;
          const rank = chainRank.get(tr.landedOn);
          if (rank === 0) score += CHAIN_BONUS;
          else if (rank === 1) score += CHAIN_BONUS * 0.6;
          // Dropping to a lower platform is legal and occasionally the only way
          // out of a corner, but it is never progress.
          if (rise <= 0) score -= 400;

          const landX = tr.points[tr.landedAt].x;
          const centre = target.x + target.w / 2;
          const off = Math.abs(landX - centre);
          // Centre landings pay coins and leave the most room for the platform
          // to drift before the next jump.
          score += (1 - Math.min(1, off / Math.max(1, target.w / 2))) * s.precisionWeight;

          // How much room is left between the landing point and the lip. A
          // jump that clears the edge by 3px is a coin flip the moment the
          // platform drifts or the charge quantises, so it is worth far less
          // than the height it buys.
          const margin = Math.min(landX - target.x, target.x + target.w - landX);
          if (margin < EDGE_MARGIN) score -= (1 - margin / EDGE_MARGIN) * s.edgeWeight;

          if (target.crumble > 0) {
            score -= s.crumbleWeight;
            intent = 'climb';
          }
          if (target.hasSpring) {
            score += s.springWeight;
            intent = 'spring';
          }
          // Landing where an enemy will be is how this bot used to die: 54% of
          // its deaths were enemy contact because it never looked.
          const danger = this.dangerAt(world, landX, target.y, tr.landedAt * FIXED_DT);
          score -= danger * s.dangerWeight;
        }

        if (stomp) {
          // A stomp is worth more than it looks: STOMP_BOUNCE is 640 px/s of
          // free lift that costs no charge time, and it removes the enemy that
          // would have contested the platform above.
          score += s.stompWeight;
          intent = 'stomp';
        }

        // Flying THROUGH an enemy is a hit, and checking only the landing point
        // missed every one of them. Half of this bot's deaths were enemy
        // contact while it believed it had dodged.
        score -= this.pathDanger(world, tr.landedAt >= 0 ? tr.landedAt : tr.count) * s.dangerWeight;
        // Charging means standing still, and standing still next to a walker is
        // how the bot kept dying while believing its landing was safe. A long
        // charge with something closing in has to cost more than a short one.
        score -= standRisk * (charge * T.CHARGE_TIME) * s.dangerWeight;

        const pickups = this.pickupsAlong(world, tr.count);
        if (pickups > 0 && panic < 0.7) {
          score += pickups * s.pickupWeight;
          if (intent === 'climb') intent = 'item';
        }
        // Flight is worth detouring for even when the lava is close, because
        // it is the thing that gets you away from the lava.
        const flight = this.flightAlong(world, tr.count);
        if (flight > 0) {
          score += flight * s.flightWeight;
          intent = 'fly';
        }

        if (panic > 0.6) intent = 'escape';

        cands.push({
          dir,
          charge,
          score,
          landX: tr.points[tr.landedAt].x,
          landY: tr.points[tr.landedAt].y,
          targetId: tr.landedOn,
          intent,
        });
      }
    }

    // Second pass: of the best few options, prefer the one that still has a
    // good jump available AFTER it. Only the shortlist gets this treatment —
    // running it over every candidate would multiply the search by 60.
    if (s.lookaheadWeight > 0 && cands.length > 1) {
      cands.sort((a, b) => b.score - a.score);
      const n = Math.min(s.lookaheadCandidates, cands.length);
      for (let i = 0; i < n; i++) {
        const c = cands[i];
        c.score += this.followUpRate(world, c) * s.lookaheadWeight;
      }
      cands.length = n;
    }

    let best: Plan | null = null;
    let bestScore = -Infinity;
    let bestIntent: BotStatus['intent'] = 'climb';
    for (const c of cands) {
      if (c.score <= bestScore) continue;
      bestScore = c.score;
      bestIntent = c.intent;
      best = { dir: c.dir, targetCharge: c.charge, targetId: c.targetId };
    }

    this.status = { intent: bestIntent, considered };

    if (!best) {
      // Nothing in the whole search space landed anywhere. For the gate this is
      // the failure it looks for; for the demo it just means jump and hope.
      const above = this.nextAbove(world);
      if (above?.gone) {
        // It reforms in a couple of seconds. Waiting is what a player does;
        // jumping past it would mean clearing two gaps at once.
        this.wait = 0.15;
        this.status.intent = 'wait';
        return null;
      }
      const t = above ?? this.nextAbove(world);
      // The gate's claim is about GENERATED platforms. Failing to reach a net
      // or a ladder is not a claim about the generator, and counting it as one
      // is how a rescue got reported as a level-design bug.
      if (!t || isChainPlatform(t)) this.stuck++;
      this.lastStuck = t
        ? {
            y: p.y,
            targetId: t.id,
            dy: t.y - p.y,
            dxNear: t.x - p.x,
            dxFar: t.x + t.w - p.x,
            targetW: t.w,
          }
        : null;
      return { dir: p.x < T.W / 2 ? 1 : -1, targetCharge: 1, targetId: -1 };
    }
    return best;
  }

  /**
   * Best climb rate available from a candidate landing point.
   *
   * A coarse search — a tenth of the charge resolution of the real one —
   * because it only has to separate "there is a way on from here" from "this is
   * a dead end", and it runs for every shortlisted candidate.
   */
  private followUpRate(world: World, c: Candidate): number {
    const p = world.player;
    let best = 0;
    for (const dir of [1, -1] as const) {
      for (let i = 0; i <= 10; i++) {
        const charge = i / 10;
        const { vx, vy } = launch(charge);
        const tr = traceJump(
          c.landX, c.landY + p.h / 2, vx * dir, vy, p.w / 2, p.h / 2,
          world.platforms, 300, FIXED_DT, this.trace2, 0, world.seed
        );
        if (tr.landedOn < 0 || tr.landedOn === c.targetId) continue;
        const rise = tr.points[tr.landedAt].y - c.landY;
        if (rise <= 0) continue;
        const cycle = Math.max(0.25, charge * T.CHARGE_TIME + tr.landedAt * FIXED_DT);
        best = Math.max(best, rise / cycle);
      }
    }
    return best;
  }

  /**
   * The lowest GENERATED platform above the player — the strict policy's target.
   *
   * Safety structures are excluded even though the player may land on them.
   * The reachability gate asks one question: is the next step of the climb
   * reachable? Letting the bot aim at the ash ledge or the ladder made it
   * report 78 of 79 "unreachable platforms" against a net riding the lava,
   * which is not a step and was never meant to be jumped to.
   */
  private nextAbove(world: World): Platform | null {
    const p = world.player;
    // Below the level floor the player is in the rescue zone, and the way back
    // up is the ladder — which is deliberately NOT part of the chain. Ignoring
    // it there leaves the bot staring at the ground platform 1000 px overhead
    // and calling it unreachable, which is how this policy first reported 78
    // of 79 "generator failures" against structures built to save it.
    const inRescueZone = p.y < 0;
    let best: Platform | null = null;
    for (const pl of world.platforms) {
      if (!inRescueZone && !isChainPlatform(pl)) continue;
      if (pl.y <= p.y + 12) continue;
      if (!best || pl.y < best.y) best = pl;
    }
    return best;
  }

  /**
   * How contested a landing point is, 0..1.
   *
   * Enemies are projected forward to the moment of landing rather than read at
   * their current position: a walker crossing at 40 px/s is 40 px away from
   * where it looks by the time a one-second jump comes down.
   */
  private dangerAt(world: World, x: number, y: number, dt: number): number {
    let worst = 0;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      const ex = this.projectX(e, dt);
      const ey = e.kind === 'walker' ? e.y : e.y + e.vy * Math.min(dt, 0.6);
      const dx = Math.abs(ex - x);
      const dy = Math.abs(ey - y);
      if (dy > 46) continue;
      const d = Math.hypot(dx, dy * 0.7);
      if (d > DANGER_RADIUS) continue;
      // An unstompable enemy is pure danger; a stompable one is only a threat
      // from the side, so it weighs less.
      const weight = e.unstompable ? 1 : 0.55;
      worst = Math.max(worst, (1 - d / DANGER_RADIUS) * weight);
    }
    return worst;
  }

  /**
   * Worst contact along the flight path, 0..1.
   *
   * Samples the arc against enemies projected to the time the arc reaches each
   * point. A descending contact from directly above is a stomp, not a hit, so
   * it is excluded — otherwise the bot would refuse the very jumps that earn
   * it the bounce.
   */
  private pathDanger(world: World, upTo: number): number {
    const pts = this.trace.points;
    let worst = 0;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      for (let i = 4; i < upTo; i += 4) {
        const a = pts[i - 4];
        const b = pts[i];
        if (!a || !b) break;
        const t = i * FIXED_DT;
        const ex = this.projectX(e, t);
        const dx = Math.abs(b.x - ex);
        const dy = Math.abs(b.y - e.y);
        if (dx > e.w / 2 + 9 || dy > e.h / 2 + 9) continue;
        // Coming down on its head is a stomp; anything else is contact.
        const descending = b.y < a.y;
        if (descending && !e.unstompable && b.y > e.y) continue;
        worst = Math.max(worst, e.unstompable ? 1 : 0.8);
      }
    }
    return worst;
  }

  /**
   * Risk per second of standing where the player is now, 0..1.
   *
   * Charging is the only time the player is stationary, and it lasts up to
   * 0.75s. An enemy two body-widths away closes that in well under a second.
   */
  private standRisk(world: World): number {
    const p = world.player;
    if (p.invuln > 0 || p.orb > 0) return 0;
    let worst = 0;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (Math.abs(e.y - p.y) > 30) continue;
      const dx = Math.abs(e.x - p.x);
      if (dx > 130) continue;
      // Closing speed toward the player, ignoring enemies moving away.
      const closing = (e.x < p.x ? e.vx : -e.vx) > 0 ? Math.abs(e.vx) : 0;
      if (closing <= 0) continue;
      const reach = Math.max(0.05, (dx - (e.w + p.w) / 2) / closing);
      worst = Math.max(worst, Math.min(1, 0.75 / reach) * (e.unstompable ? 1 : 0.8));
    }
    return worst;
  }

  /** Where an enemy will be in `dt` seconds, clamped to its patrol. */
  private projectX(e: Enemy, dt: number): number {
    if (e.kind === 'flyer') {
      // Flyers oscillate; over a jump-length window their mean position is a
      // better guess than a straight-line projection.
      return e.homeX;
    }
    return e.x + e.vx * Math.min(dt, 1.2);
  }

  /**
   * Does this jump come down on an enemy's head?
   *
   * Only counts a descending contact — the sim gives the bounce for a stomp
   * from above, and running into the same enemy sideways is a hit.
   */
  private stompAlong(world: World, count: number): boolean {
    const pts = this.trace.points;
    for (const e of world.enemies) {
      if (!e.alive || e.unstompable) continue;
      for (let i = 1; i < count; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        if (!a || !b) break;
        if (b.y >= a.y) continue; // ascending: not a stomp
        const t = i * FIXED_DT;
        const ex = this.projectX(e, t);
        if (Math.abs(b.x - ex) > e.w / 2 + 8) continue;
        if (Math.abs(b.y - (e.y + e.h / 2)) > 12) continue;
        return true;
      }
    }
    return false;
  }

  /** Does this jump's arc collect wings or a balloon? */
  private flightAlong(world: World, count: number): number {
    const pts = this.trace.points;
    let n = 0;
    for (const it of world.pickups) {
      if (it.taken) continue;
      if (it.kind !== 'wings' && it.kind !== 'balloon') continue;
      for (let i = 0; i < count; i += 2) {
        const pt = pts[i];
        if (!pt) break;
        if (Math.abs(pt.x - it.x) < PICKUP_RADIUS && Math.abs(pt.y - it.y) < PICKUP_RADIUS) {
          n++;
          break;
        }
      }
    }
    return n;
  }

  /** How many pickups this jump's arc passes through. */
  private pickupsAlong(world: World, count: number): number {
    const pts = this.trace.points;
    let n = 0;
    for (const it of world.pickups) {
      if (it.taken) continue;
      for (let i = 0; i < count; i += 2) {
        const pt = pts[i];
        if (!pt) break;
        if (Math.abs(pt.x - it.x) < PICKUP_RADIUS && Math.abs(pt.y - it.y) < PICKUP_RADIUS) {
          n++;
          break;
        }
      }
    }
    return n;
  }
}
