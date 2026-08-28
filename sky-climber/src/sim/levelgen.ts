import { EXTRA, T } from '@/config/tuning';
import { BIOMES, biomeIndexAt } from '@/config/biomes';
import { ITEMS } from '@/config/items';
import {
  clamp,
  difficulty,
  lerp,
  maxOffsetFor,
  maxRise,
  minReachWorstCase,
  windDriftFor,
} from '@/sim/physics';
import { Rng } from '@kit/core/rng';
import type { Enemy, ItemKind, Pickup, Platform, QBox } from '@/sim/types';

/**
 * Procedural level generator with a hard reachability guarantee.
 *
 * Contract (CLAUDE.md §4): for every consecutive pair of platforms,
 *   dy < VY_MAX^2 / 2G   and   |dx| <= reachDX(dy) * reachFactor - reachPad
 * Enforced here and verified by tests/levelgen.test.ts plus scripts/bot-play.ts.
 */

export interface GenGuards {
  /** Platforms at the start of a run that never carry an enemy or move. */
  safePlatforms: number;
  /** An enemy never spawns on a platform narrower than this. */
  minEnemyWidth: number;
  /** Longest run of consecutive enemy-carrying platforms allowed. */
  maxEnemyStreak: number;
  /** A flyer must sit at least this far horizontally off the direct path. */
  flyerClearance: number;
}

/**
 * Extra px added to the minimum offset when placing, on top of the hard
 * reachability floor. The floor guarantees a landing exists; the cushion
 * guarantees it is wide enough to hit without frame-perfect charging.
 */
const PLACEMENT_CUSHION = 14;

export const DEFAULT_GUARDS: GenGuards = {
  safePlatforms: 3,
  minEnemyWidth: 80,
  maxEnemyStreak: 3,
  flyerClearance: 45,
};

/**
 * Reserved id for the ash ledge.
 *
 * The ledge is owned by the World, not by the generator: it is a safety net,
 * not a step in the climb. Keeping it out of `LevelGen.platforms` is what lets
 * the reachability contract — and the M1 gate built on it — keep meaning
 * "every GENERATED platform is reachable from the one below it".
 */
export const ASH_LEDGE_ID = 0;

/**
 * Is this a platform the generator produced, rather than a safety structure?
 *
 * Id convention, and the reason there is one: generated chain platforms are
 * POSITIVE, the ash ledge is 0, and the starting ladder is NEGATIVE. Only the
 * positive ones are part of the climb, and only they are covered by the
 * reachability contract — a net or a ladder is not a step, and counting one as
 * a step made the M1 gate report a rescue as an unreachable jump.
 */
export function isChainPlatform(p: { id: number }): boolean {
  return p.id > 0;
}

export class LevelGen {
  readonly platforms: Platform[] = [];
  readonly enemies: Enemy[] = [];
  readonly pickups: Pickup[] = [];
  readonly boxes: QBox[] = [];

  private rng: Rng;
  private nextId = 1;
  /** Height of the highest platform generated so far, in world px. */
  private topY = 0;
  private enemyStreak = 0;
  /** Platform index whose air-gap has not yet been considered for a flyer. */
  private pendingFlyerFrom = -1;

  constructor(
    private seed: number,
    private diffOffsetM = 0,
    private guards: GenGuards = DEFAULT_GUARDS
  ) {
    this.rng = new Rng(seed);
    this.reset();
  }

  reset(): void {
    this.platforms.length = 0;
    this.enemies.length = 0;
    this.pickups.length = 0;
    this.boxes.length = 0;
    this.rng = new Rng(this.seed);
    this.nextId = 1;
    this.topY = 0;
    this.enemyStreak = 0;
    this.pendingFlyerFrom = -1;

    // Ground platform: wide, centred, always safe.
    this.platforms.push({
      id: this.nextId++,
      x: T.W / 2 - 90,
      px: T.W / 2 - 90,
      y: 0,
      w: 180,
      vx: 0,
      homeX: T.W / 2,
      range: 0,
      hasSpring: false,
      crumble: -1,
      crumbling: false,
      gone: false,
      respawn: 0,
      biome: 0,
    });
  }

  /** Generate platforms until the top of the level is at least `y` px high. */
  ensureAbove(y: number): void {
    let budget = 400; // hard stop so a bad config can never spin forever
    while (this.topY < y && budget-- > 0) this.step();
  }

  /** Drop everything that has fallen far below the camera. */
  prune(belowY: number): void {
    dropBelow(this.platforms, belowY);
    dropBelow(this.enemies, belowY);
    dropBelow(this.pickups, belowY);
    dropBelow(this.boxes, belowY);
  }

  /** Metres of the highest generated platform, for tests and the bot. */
  get topMetres(): number {
    return this.topY / T.PX_PER_M;
  }

  private step(): void {
    const index = this.platforms.length;
    const prev = this.platforms[index - 1];
    const metres = this.topY / T.PX_PER_M + this.diffOffsetM;
    const diff = difficulty(metres);
    const biome = biomeIndexAt(this.topY / T.PX_PER_M);

    // --- vertical gap -------------------------------------------------------
    const dyMin = T.GEN.dyMin + T.GEN.dyDiffAdd[0] * diff;
    const dyMax = T.GEN.dyMax + T.GEN.dyDiffAdd[1] * diff;
    // Never let rounding push a gap onto the physical ceiling.
    let dy = clamp(this.rng.range(dyMin, dyMax), T.GEN.dyMin, maxRise - 1);

    // --- width --------------------------------------------------------------
    const wLo = lerp(T.GEN.wMin[0], T.GEN.wMin[1], diff);
    const wHi = lerp(T.GEN.wMax[0], T.GEN.wMax[1], diff);
    let w = Math.round(this.rng.range(wLo, wHi));

    // --- horizontal offset -------------------------------------------------
    // The reachability contract must hold for every position a MOVING platform
    // can drift to, not just where it spawned. So the previous platform's patrol
    // range is subtracted from the budget before placing this one, and whatever
    // slack is left is what this platform may spend on its own patrol range.
    // The reachable set is an ANNULUS, not a disc, and it must hold from every
    // spot the player can be standing on the previous platform — they cannot
    // walk, so where they landed is where they must jump from. Standing on the
    // edge nearest the target is the worst case for the minimum.
    const prevHalf = prev.w / 2;
    let allowed = 0;
    let minOff = 0;
    for (let i = 0; i < 24; i++) {
      allowed = Math.max(
        10,
        maxOffsetFor(dy) - prev.range - Math.max(0, prevHalf - w / 2) - windDriftFor(dy)
      );
      minOff = Math.max(
        0,
        minReachWorstCase(dy) - w / 2 + T.GEN.reachPad + prevHalf + prev.range + windDriftFor(dy)
      );
      if (minOff + 8 <= allowed) break;
      // No legal band at this height. Two ways out, and BOTH are needed:
      //
      //   - lower the gap, which shrinks the reach a tall charge forces;
      //   - widen the platform, which is the only lever that works once an
      //     updraft is in play. An updraft cancels part of gravity and puts a
      //     floor under the horizontal distance a jump covers, and that floor
      //     does not fall as `dy` does — so height alone cannot rescue the
      //     band, and the loop used to give up and place a platform whose whole
      //     span sat inside the dead zone.
      const canLower = dy > T.GEN.dyMin;
      const canWiden = w < T.GEN.wMax[0];
      if (!canLower && !canWiden) break;
      if (canLower) dy = Math.max(T.GEN.dyMin, dy * 0.94);
      if (canWiden) w = Math.min(T.GEN.wMax[0], Math.round(w * 1.08) + 2);
    }
    minOff = Math.min(minOff, Math.max(0, allowed - 8));
    // Placing a platform exactly at the minimum leaves a landing window only a
    // few px wide, and the slowest jump that reaches the gap only grazes it.
    // Keep a cushion so every gap has a real margin for error, not a pixel one.
    const placeMin = Math.min(minOff + PLACEMENT_CUSHION, Math.max(minOff, allowed - 8));
    const prevCx = prev.homeX;
    const cx = this.pickCentre(prevCx, placeMin, allowed, w);

    const y = this.topY + dy;
    const isSafe = index < this.guards.safePlatforms;

    // A patrol range eats into BOTH ends of the reachability band: drifting
    // away breaks the maximum, drifting closer breaks the minimum. Budget it
    // against whichever end has less slack.
    const dxHome = Math.abs(cx - prevCx);
    const slackMax = Math.max(0, allowed - dxHome);
    const slackMin = Math.max(0, dxHome - minOff);
    const edgeRoom = Math.min(cx - w / 2, T.W - w / 2 - cx);
    const wantMove = !isSafe && this.rng.chance(T.SPAWN.moving);
    const range = wantMove
      ? Math.min(this.rng.range(30, 70), slackMax, slackMin, Math.max(0, edgeRoom))
      : 0;
    // A patrol shorter than this reads as a jitter, not a moving platform.
    const moving = range >= 12;

    const platform: Platform = {
      id: this.nextId++,
      x: cx - w / 2,
      px: cx - w / 2,
      y,
      w,
      vx: moving ? this.rng.range(30, 60) * (this.rng.chance(0.5) ? 1 : -1) : 0,
      homeX: cx,
      range: moving ? range : 0,
      hasSpring: !isSafe && this.rng.chance(T.SPAWN.spring),
      // A crumbling platform is a "keep moving" prompt, so it ramps in with
      // difficulty and never carries a spring (which would strand the player).
      crumble:
        !isSafe && !moving && this.rng.chance(EXTRA.crumbleChance * diff)
          ? EXTRA.crumbleTime
          : -1,
      crumbling: false,
      gone: false,
      respawn: 0,
      biome,
    };
    this.platforms.push(platform);
    this.topY = y;

    this.maybeGroundEnemy(platform, metres, biome, isSafe);
    this.maybePickups(platform, isSafe);
    this.maybeFlyer(index, biome, metres, isSafe);
  }

  // -- spawners -------------------------------------------------------------

  /**
   * Choose a platform centre whose distance from `prevCx` lands inside
   * [minOff, maxOff] and which still fits on screen. Falls back to the furthest
   * legal point when the screen is too narrow to honour the minimum.
   */
  private pickCentre(prevCx: number, minOff: number, maxOff: number, w: number): number {
    const half = w / 2;
    const lo = half;
    const hi = T.W - half;
    const right: [number, number] = [
      Math.max(lo, prevCx + minOff),
      Math.min(hi, prevCx + maxOff),
    ];
    const left: [number, number] = [
      Math.max(lo, prevCx - maxOff),
      Math.min(hi, prevCx - minOff),
    ];
    const rw = Math.max(0, right[1] - right[0]);
    const lw = Math.max(0, left[1] - left[0]);

    if (rw + lw > 0) {
      // Weight by available width so neither side is starved near an edge.
      const useRight = this.rng.next() * (rw + lw) < rw;
      const [a, b] = useRight && rw > 0 ? right : lw > 0 ? left : right;
      return this.rng.range(a, b);
    }
    // No legal band (very wide platform on a narrow screen): take the furthest
    // point we can still fit, which maximises the chance of a landing.
    const far = prevCx <= T.W / 2 ? hi : lo;
    return clamp(far, lo, hi);
  }

  private maybeGroundEnemy(p: Platform, metres: number, biome: number, isSafe: boolean): void {
    if (isSafe) return;
    if (p.w < this.guards.minEnemyWidth) return;
    if (this.enemyStreak >= this.guards.maxEnemyStreak) {
      this.enemyStreak = 0;
      return;
    }
    const chance = Math.min(T.SPAWN.enemyBase + metres * T.SPAWN.enemyPerM, T.SPAWN.enemyMax);
    if (!this.rng.chance(chance)) {
      this.enemyStreak = 0;
      return;
    }
    // Ground enemies are the walker and the hopper. Flyers and bombs float in
    // the gaps between platforms and are placed separately.
    const defs = BIOMES[biome].enemies.filter((e) => e.kind !== 'flyer' && e.kind !== 'bomb');
    const def = this.rng.pick(defs);
    const h = 16 * (def.tall ?? 1);
    this.enemies.push({
      id: this.nextId++,
      defId: def.id,
      kind: def.kind,
      x: p.x + p.w / 2,
      y: p.y + h / 2,
      px: p.x + p.w / 2,
      py: p.y + h / 2,
      vx: def.kind === 'walker' ? def.speed * (this.rng.chance(0.5) ? 1 : -1) : 0,
      vy: 0,
      w: 16,
      h,
      alive: true,
      unstompable: def.unstompable ?? false,
      platformId: p.id,
      homeX: p.x + p.w / 2,
      homeY: p.y + h / 2,
      timer: def.kind === 'hopper' ? this.rng.range(0, def.speed) : 0,
      telegraph: 0,
      fuse: -1,
    });
    this.enemyStreak++;
  }

  private maybeFlyer(index: number, biome: number, metres: number, isSafe: boolean): void {
    // Needs both endpoints of a gap, so it always trails one platform behind.
    if (this.pendingFlyerFrom >= 0) {
      const a = this.platforms[this.pendingFlyerFrom];
      const b = this.platforms[this.pendingFlyerFrom + 1];
      if (a && b) {
        this.placeFlyer(a, b, biome, metres);
        this.placeBomb(a, b, biome, metres);
      }
    }
    this.pendingFlyerFrom = isSafe ? -1 : index - 1;
  }

  /**
   * Float a bomb in a gap.
   *
   * Placed like a flyer — off the direct line between the two platforms — so
   * it can never make a reachable gap impossible. Unlike a flyer it is a
   * reward as much as a hazard: stomping it launches the player far past what
   * the gap needed.
   */
  private placeBomb(a: Platform, b: Platform, biome: number, metres: number): void {
    // Rare early, common later: it is the tool that makes the top half fast.
    const chance = Math.min(0.06 + metres / 4000, 0.2);
    if (!this.rng.chance(chance)) return;
    const def = BIOMES[biome].enemies.find((e) => e.kind === 'bomb');
    if (!def) return;

    const midX = (a.x + a.w / 2 + b.x + b.w / 2) / 2;
    const midY = (a.y + b.y) / 2;
    const side = this.rng.chance(0.5) ? 1 : -1;
    const x = clamp(midX + side * (this.guards.flyerClearance + this.rng.range(0, 40)), 24, T.W - 24);

    this.enemies.push({
      id: this.nextId++,
      defId: def.id,
      kind: 'bomb',
      x,
      y: midY,
      px: x,
      py: midY,
      vx: 0,
      vy: 0,
      w: 16,
      h: 16,
      alive: true,
      unstompable: false,
      platformId: -1,
      homeX: x,
      homeY: midY,
      timer: this.rng.range(0, 6),
      telegraph: 0,
      fuse: -1,
    });
  }

  private placeFlyer(a: Platform, b: Platform, biome: number, metres: number): void {
    const chance = Math.min(T.SPAWN.enemyBase + metres * T.SPAWN.enemyPerM, T.SPAWN.enemyMax) * 0.45;
    if (!this.rng.chance(chance)) return;
    const def = BIOMES[biome].enemies.find((e) => e.kind === 'flyer');
    if (!def) return;

    const midX = (a.x + a.w / 2 + b.x + b.w / 2) / 2;
    const midY = (a.y + b.y) / 2;
    // Push the flyer off the straight line between the two platforms so it can
    // never be the reason a reachable gap becomes impossible.
    const side = this.rng.chance(0.5) ? 1 : -1;
    const offset = this.guards.flyerClearance + this.rng.range(0, 45);
    const x = clamp(midX + side * offset, 20, T.W - 20);

    this.enemies.push({
      id: this.nextId++,
      defId: def.id,
      kind: 'flyer',
      x,
      y: midY,
      px: x,
      py: midY,
      vx: def.speed * side,
      vy: 0,
      w: 16,
      h: 16,
      alive: true,
      unstompable: def.unstompable ?? false,
      platformId: -1,
      homeX: x,
      homeY: midY,
      timer: this.rng.range(0, Math.PI * 2),
      telegraph: 0,
      fuse: -1,
    });
  }

  private maybePickups(p: Platform, isSafe: boolean): void {
    const cx = p.x + p.w / 2;
    if (this.rng.chance(T.SPAWN.fruit)) {
      this.pickups.push({
        id: this.nextId++,
        kind: 'fruit',
        x: clamp(cx + this.rng.range(-p.w / 3, p.w / 3), 12, T.W - 12),
        y: p.y + 22,
        taken: false,
        phase: this.rng.range(0, Math.PI * 2),
      });
    }
    if (isSafe) return;

    // Flight gets its own roll rather than a slot in the item table.
    //
    // Sharing the table made wings and a balloon appear 0.25 times per RUN —
    // measured — which is not a mechanic, it is a rumour. Flight is the second
    // verb the whole upper half of the game is built on, so it has to be in the
    // player's hands often enough to plan around.
    if (this.rng.chance(T.SPAWN.flight)) {
      this.pickups.push({
        id: this.nextId++,
        kind: this.rng.chance(0.55) ? 'wings' : 'balloon',
        x: clamp(cx + this.rng.range(-p.w / 4, p.w / 4), 12, T.W - 12),
        y: p.y + 26,
        taken: false,
        phase: this.rng.range(0, Math.PI * 2),
      });
    }

    if (this.rng.chance(T.SPAWN.item)) {
      // A `?` box is the delivery mechanism most of the time; the rest drop free.
      if (this.rng.chance(0.6)) {
        this.boxes.push({ id: this.nextId++, x: cx, y: p.y + 45, used: false });
      } else {
        // Every item that can drop free must be listed here — a kind missing
        // from this array can only ever come out of a box.
        const kinds: ItemKind[] = [
          'mushroom', 'chili', 'feather', 'orb', 'heart',
          'magnet', 'aura', 'scope', 'slow', 'rocket',
        ];
        const kind = this.rng.weighted(kinds.map((k) => ({ item: k, weight: ITEMS[k].weight })));
        this.pickups.push({
          id: this.nextId++,
          kind,
          x: cx,
          y: p.y + 24,
          taken: false,
          phase: this.rng.range(0, Math.PI * 2),
        });
      }
    }
  }
}

function dropBelow<T extends { y: number }>(arr: T[], y: number): void {
  let w = 0;
  for (let r = 0; r < arr.length; r++) {
    if (arr[r].y >= y) arr[w++] = arr[r];
  }
  arr.length = w;
}
