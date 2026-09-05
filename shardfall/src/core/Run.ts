import { T, ELITE, EVOLVE, FREE_PLAYTEST, HAZARD, MOUNT, PROTO, PLACEMENT, RULES, ZONE, BOSS } from '@/config/tuning';
import { GUNS, GUN_KEYS, type Gun, type GunKey } from '@/config/guns';
import { styleOf, type Style, type StyleId } from '@/config/styles';
import {
  BIGROCK, BOX, CRACKED, DIRT, EMPTY, GEM, GRAVEL, HIDDEN, HOT, PACKED, REST, TNT,
  breakable, hazardOf, hazardOn, materialOf,
} from '@/config/materials';
import {
  EVOLUTIONS, REPEATABLE, STOCK, UPGRADES, UPGRADE_CHOICES, evolutionOf, gunPriceOf, priceOf, upgradeOf,
  type EvolutionId,
  type StockId, type UpgradeId,
} from '@/config/items';
import { mountOf, mountsAtM, type Mount, type MountId } from '@/config/mounts';
import { POWER_IDS, powerOf, type Power, type PowerId } from '@/config/powers';
import { zoneAtM, zoneOfLayer } from './Zone';
import {
  BOSSES, bossChases, bossForZone, bossHardAt, bossHpAt, type BossKind,
} from '@/config/bosses';
import {
  blastBoss, bossParts, hitBoss, makeBoss, updateBoss, type Boss,
} from './Boss';
import { makeEnemy } from './Enemy';
import {
  biomeAtM, lapRule, loopAtM, loopSpeed, type Biome, type SpecialRule,
} from '@/config/biomes';
import { Grid } from './Grid';
import { LevelGen } from './LevelGen';
import { makeRunRng, type RunRng } from './Rng';
import { moveX, moveY, overlaps } from './Physics';
import { spawnShot, stepBullet, type Bullet, type BulletWorld } from './Bullet';
import { bulletProof, defOf, splitInto, stompable, updateEnemy, type Enemy } from './Enemy';
import {
  createPlayer, depthOf, gainHeart, jump, refill, steer, tickTimers, tryShootKick, type Player,
} from './Player';
import { rewardAt } from './Combo';
import { drowned, waterSpeed } from './Water';
import { approach } from './math';
import type { RunEvent } from './events';

/**
 * One descent, start to drowning.
 *
 * This is the whole game as far as the rules are concerned: everything the
 * player can do happens inside `step`, and the only way anything else learns
 * about it is the event list. `render/` may read this state; nothing here may
 * read `render/` — ARCH.md section 1.
 *
 * `step` advances by a FIXED slice of time. The caller runs it as many times as
 * the frame needs. That is not tidiness: the Daily Dive promises one seed is
 * one descent on every device, and physics that follows the display's refresh
 * rate would hand a 120 Hz phone a different run from a 60 Hz one.
 */

export interface StepInput {
  /** The finger is down, or the key is held. */
  hold: boolean;
  /** -1, 0 or 1. The dead zone is decided by the input layer, not here. */
  dirX: number;
  /** True on the frame a press begins — jump, or light the boots. */
  press: boolean;
}

export type ItemKind = 'gem' | 'heart' | 'gun' | 'ammo' | 'mount' | 'power' | 'boon';

/**
 * Which shape a run takes.
 *
 * `classic` is the game as designed: 120 m zones with a rest room between
 * them, a shop, and one upgrade card in three. `endless` never stops.
 */
export type RunMode = 'classic' | 'endless';

export interface Item {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: ItemKind;
  got: boolean;
  /** Which creature this is, when `kind` is 'mount'. */
  mount?: MountId;
  /** Which power-up this is, when `kind` is 'power'. */
  power?: PowerId;
  /** Which run upgrade this is, when `kind` is 'boon'. Endless mode only. */
  boon?: UpgradeId;
  /**
   * Which gun this is, when `kind` is 'gun'.
   *
   * A specific one, always. A pod that hands over a random gun is a lottery;
   * a pod you can see the colour of is a decision about whether the detour is
   * worth it — which is what the owner asked for by naming Contra.
   */
  gun?: GunKey;
  /** Seconds before it can be picked up: a thrown creature runs first. */
  wait?: number;
  /**
   * It hangs in the air and slides wall to wall instead of falling.
   *
   * The owner asked for buffs "ลอยอยู่ด้านล่างไป มา ให้ผู้เล่นเก็บเอาเอง". A
   * dropped buff lands on the nearest floor and waits, which makes taking it a
   * question about whether to stop; one crossing the shaft below you is a
   * question about timing, and that is a different decision worth having.
   */
  drift?: boolean;
}

/** A lit stick of dynamite, counting down where it stands. */
export interface Fuse {
  c: number;
  r: number;
  t: number;
}

/** Dynamite the ghost digger drops. Shooting one is the whole fight. */
/** A fireball or a bullet a boss threw. */
export interface BossShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds left before it burns out on its own. */
  life: number;
  /** A dragon's fire looks and sounds different from a sentinel's round. */
  fire: boolean;
  dead: boolean;
}

export interface Bomb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuse: number;
  /** Seconds before a shot can set it off. Stops point-blank accidents. */
  arming: number;
  dead: boolean;
}

/** A piece of a big rock, on its way down onto whatever is beneath it. */
export interface Chunk {
  x: number;
  y: number;
  vy: number;
  w: number;
  h: number;
  dead: boolean;
  /** A limestone spear runs enemies through instead of stopping on the first. */
  pierces: boolean;
}

/**
 * How far below the player to look for the rest floor, in rows.
 *
 * A jump off it reaches about two rows, so four is comfortable slack without
 * being enough to reach the NEXT room, which is half a zone away.
 */
const REST_REACH = 4;

/** No input at all. What the player is handed while the shop is open. */
const STILL: StepInput = { hold: false, dirX: 0, press: false };

export type RunState = 'playing' | 'over';
/** Diving, or standing in a rest room with the water held off. */
export type Phase = 'diving' | 'resting';

/**
 * Which zone's room a rest floor at this row opens.
 *
 * Taken from the tile rather than from the player, because the floor is the
 * seam: a player standing on top of it is in the zone above, and the same
 * player one pixel below it is in the zone under. Keyed on depth, one slab of
 * stone was two rooms and the second one handed out a free set of cards.
 */
function restZoneAt(row: number): number {
  return zoneOfLayer(Math.floor(row / T.GEN.rowsPerLayer));
}

export class Run {
  /** The fixed simulation step. 120 Hz: fine enough that a fast bullet still
   *  tests every tile it crosses, cheap enough to run 1,000 bot runs. */
  static readonly DT = 1 / 120;

  readonly grid = new Grid();
  readonly rng: RunRng;
  readonly gen: LevelGen;
  readonly player: Player;
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  items: Item[] = [];
  fuses: Fuse[] = [];
  chunks: Chunk[] = [];
  bombs: Bomb[] = [];
  /**
   * What the deep bosses throw at you.
   *
   * Separate from `bullets`, which are yours: these hurt the player and cannot
   * hurt anything else, so sharing one list would mean a flag on every bullet
   * checked at every collision. Two short lists is cheaper and cannot be wrong.
   */
  shots: BossShot[] = [];
  /** The boss currently being fought, if any. */
  boss: Boss | null = null;
  /** Zones whose boss has already appeared. */
  private bossDone = new Set<number>();
  /** Zones whose boss has already been warned about. */
  private bossWarned = new Set<number>();
  private bossReward = 0;
  /**
   * A chaser is waiting out the rest room rather than fighting.
   *
   * Held rather than removed: the boss object keeps its health, its phase and
   * its timers, so what comes back down is the same fight you walked away from.
   */
  /**
   * A chaser waiting in the room above, as two numbers rather than a live boss.
   *
   * See `enterRest`: keeping the object alive across the room is what wedged
   * four runs in three hundred inside it.
   */
  private pendingChase: { key: BossKind; hp: number; hard: number } | null = null;
  /** Rooms the current chaser has followed the player through. */
  private chased = 0;
  private bossProof = false;
  events: RunEvent[] = [];

  state: RunState = 'playing';
  phase: Phase = 'diving';
  gunKey: GunKey;
  /** The second module, once the run has twin guns. */
  gunKeyB: GunKey | null = null;
  /** Upgrades taken this run. They last exactly one descent. */
  /** The style's rules, looked up once. */
  private readonly styleDef: Style;
  readonly upgrades = new Set<UpgradeId>();
  /**
   * The evolutions this run has announced. Bookkeeping for the one-shot
   * announcement and the end-of-run count, not the rule: whether a pair is
   * live is always `evolved()`, read off the cards themselves.
   */
  readonly evolutions = new Set<EvolutionId>();
  /**
   * How many times each stacking upgrade has been taken.
   *
   * The set answers "do I have this", which is all sixteen switches ever
   * needed. The four numeric ones need "how many", and keeping that beside the
   * set rather than replacing it means every existing `has()` call site is
   * untouched and cannot be quietly wrong.
   */
  private readonly stacks = new Map<UpgradeId, number>();
  /** The three (or four) cards on offer in the rest room. */
  offer: UpgradeId[] = [];
  /** Which zone's rest room the player is standing in. */
  restZone = -1;
  /** How many boons endless mode has already sent past. */
  private boonsGiven = 0;
  /** Cells the green depth will close again, and when. */
  private regrow: Array<{ c: number; r: number; tile: number; at: number }> = [];
  /** Zones whose rest room has already been used, so it opens only once. */
  private restDone = new Set<number>();
  /** Absorbs one hit. Bought in the shop. */
  shield = 0;
  /**
   * The creature being ridden, if any.
   *
   * One at a time, on purpose — `config/mounts.ts` explains why the limit is
   * the whole design rather than a restriction on it.
   */
  mount: Mount | null = null;
  /** Depth at which the next creature turns up. */
  private nextMountM: number = MOUNT.firstM;
  /** Hidden blocks the firefly has already pointed out, so it says it once. */
  private lit = new Set<number>();
  /**
   * Power-ups running, and the seconds left on each.
   *
   * The ones with no clock — a pocket bomb, which waits for a landing — sit
   * here at `Infinity` until whatever spends them does. That keeps "is it on"
   * a single question with a single answer, rather than two lists to forget
   * to check.
   */
  readonly powers = new Map<PowerId, number>();
  /** Where the generator wants a drifting buff; drained into `items` each step. */
  private readonly drifts: Array<{ x: number; y: number }> = [];
  /** The obstacle the player is standing in, so entering one is announced once. */
  private inHazard = '';
  /**
   * Seconds a rising column has been carrying the player.
   *
   * A column lifts, and then it gives out. Without this the bubbles were a
   * trap rather than an obstacle: a body settles at a rise of about 210 px/s,
   * bobs at the top of the column, and never comes down — twenty-two runs in
   * six hundred ended that way and none of them was the level's fault.
   */
  private lifted = 0;
  /** Seconds since the body was last inside a lifting column. */
  private liftGap = 0;
  /** Enemies killed this run, for the upgrade that pays in hearts. */
  kills = 0;
  /** Combos the run may carry through a landing, from the combo upgrade. */
  comboSaves = 0;
  private spikeCool = 0;
  private droneT = 0;
  /** Re-entry guard for exploding dirt. */
  private blasting = false;
  /** Seconds since the run began. Enemy bobbing reads it, so it is core state. */
  time = 0;
  camY = 0;
  waterY = -T.H * 0.6;
  /**
   * Where the player and camera were at the start of this step.
   *
   * Kept here so the renderer can draw between two simulation states. The
   * simulation runs at a fixed 120 Hz and a display may not be a divisor of
   * that — 90 Hz alternates one and two steps a frame — and without something
   * to interpolate against, that alternation is visible as a shimmer on every
   * edge. This is state, not rendering: nothing in this file reads it.
   */
  prev = { x: 0, y: 0, camY: 0 };
  /** Deepest point reached, in metres. The score. */
  depth = 0;
  /**
   * The last biome announced, so a crossing is announced exactly once.
   *
   * Seeded with the world a run starts in rather than left empty. Empty needed
   * a "skip the first call" flag to stop the game announcing FARMLAND over the
   * title as it left — and that flag also swallowed the first real crossing of
   * any run that did not begin its life at the top, which is every run a test
   * or a continue sets up. Naming the starting world removes the special case
   * instead of guarding it.
   */
  private saidBiome = biomeAtM(0).key;
  /** The last lap announced, so a new condition is announced exactly once. */
  private saidLap = 0;
  gems = 0;
  /*
   * Three tallies a run reports when it ends, for the daily missions.
   *
   * Counted here rather than by watching the event stream because an event is
   * a notification and these are facts about the run: the stream can be drained
   * by one listener and missed by another, and a mission that pays out or does
   * not depending on who read the queue first is a bug waiting for a rewrite.
   */
  bossesBeaten = 0;
  mountsRidden = 0;
  powersTaken = 0;
  /** Blocks broken this run — the bot reports it, missions will use it. */
  dug = 0;
  private fireT = 0;

  constructor(
    readonly seed: number,
    gunKey: GunKey = 'pistol',
    /**
     * `endless` takes the rest rooms out and puts what they gave into the shaft.
     *
     * The owner's words: "ขอโหมดที่ไม่มีห้องพัก เล่นยาวเลย บัฟให้เป็นของที่
     * ซ่อนอยู่ในบล็อคและลอยอยู่ด้านล่างไป มา ให้ผู้เล่นเก็บเอาเอง". So it is
     * not simply the same run with the shop removed — the upgrade card you
     * would have been handed every 120 m becomes a boon drifting across the
     * shaft that you have to go and catch. Same reward, taken rather than
     * given, and nothing stops the fall.
     */
    readonly mode: RunMode = 'classic',
    /** Which set of rules this run is played under. GDD section 8.1. */
    readonly style: StyleId = 'standard',
    /**
     * The Daily Dive: today's seed, standard rules, one life. The run itself
     * plays exactly as any other — what the flag changes is outside it: no
     * continue is offered, and the result is kept as today's.
     */
    readonly daily = false
  ) {
    this.styleDef = styleOf(style);
    this.rng = makeRunRng(seed);
    this.gen = new LevelGen(this.rng.gen, mode === 'classic');
    this.gunKey = gunKey;
    this.player = createPlayer(GUNS[gunKey].ammo);
    // What a style changes at birth. Everything else it changes is read where
    // the rule lives, so a style is a row of numbers rather than a branch.
    const st = this.styleDef;
    if (st.hearts !== undefined) {
      this.player.hearts = st.hearts;
      this.player.heartsMax = st.hearts;
    }
    if (st.ammoBonus) {
      this.player.ammoBonus += st.ammoBonus;
      this.player.ammoMax += st.ammoBonus;
      this.player.ammo = this.player.ammoMax;
    }
    this.prev = { x: this.player.x, y: this.player.y, camY: this.camY };
    this.gen.to(this.grid, Math.ceil(T.H / T.TILE) + PROTO.genAhead, this.enemies, this.drifts);
    this.takeDrifts();
  }

  get gun(): Gun {
    return GUNS[this.gunKey];
  }

  /** Does the run have this upgrade? */
  has(id: UpgradeId): boolean {
    return this.upgrades.has(id);
  }

  /** How many times a stacking upgrade has been taken. Zero if never. */
  stackOf(id: UpgradeId): number {
    return this.stacks.get(id) ?? 0;
  }

  /**
   * Does the run hold both halves of this evolution?
   *
   * Derived from the cards and never stored, so there is no way for a run to
   * hold both cards and not have the evolution, however the cards arrived.
   */
  evolved(id: EvolutionId): boolean {
    const [a, b] = evolutionOf(id).pair;
    return this.has(a) && this.has(b);
  }

  /** Is this power-up running? */
  on(id: PowerId): boolean {
    return (this.powers.get(id) ?? 0) > 0;
  }

  /**
   * The largest, or the smallest, value of one field across what is running.
   *
   * Two power-ups can be up at once, but they never multiply: two rafts are
   * more raft, not slower water. A stack of multipliers is not something the
   * player can read while falling, so the strongest single one wins.
   *
   * Which end is "strongest" depends on the field and cannot be guessed from
   * the numbers — a bigger magnet is stronger, a smaller `calm` is stronger —
   * so the caller says. Guessing it from the fallback is what the first
   * version did, and it silently returned "nothing is running" for every
   * field whose good direction is downward: the wings did not hold a fall,
   * the raft did not slow the water, and the time crystal did nothing at all.
   */
  private strongest(
    pick: (p: Power) => number | undefined,
    fallback: number,
    keep: (a: number, b: number) => number
  ): number {
    let out = fallback;
    for (const id of this.powers.keys()) {
      if (!this.on(id)) continue;
      const v = pick(powerOf(id));
      if (v !== undefined) out = keep(out, v);
    }
    return out;
  }

  private most(pick: (p: Power) => number | undefined, fallback: number): number {
    return this.strongest(pick, fallback, Math.max);
  }

  private least(pick: (p: Power) => number | undefined, fallback: number): number {
    return this.strongest(pick, fallback, Math.min);
  }

  /** How much slower everything hostile is moving. 1 when nothing is on. */
  get slowFactor(): number {
    return this.least((p) => p.slow, 1);
  }

  /** Which zone the player is in. One zone is one biome. */
  get zone(): number {
    return zoneAtM(Math.max(0, this.depth));
  }

  /** What one shop item costs right now. */
  priceFor(id: StockId): number {
    const item = STOCK.find((s) => s.id === id);
    if (!item) return Infinity;
    if (FREE_PLAYTEST) return 0;
    return priceOf(item, this.zone, this.has('regular') ? ZONE.restDiscount : 0);
  }

  /** The biome the player is currently in. Read by the rules and the HUD. */
  get biome(): Biome {
    return biomeAtM(Math.max(0, this.depth));
  }

  /**
   * Say so, once, when the shaft crosses into a new world.
   *
   * Compared by key rather than by depth band: the world loops, so the same
   * biome is entered again a thousand metres down, and comparing the metre it
   * started at would either fire every loop as if it were new or never fire
   * again. Comparing what you are IN gets both right for free.
   *
   * `depth` only ever grows, so this cannot fire twice for one crossing on a
   * bounce back up. And the world a run opens in is already named, so it never
   * announces itself over the title screen on its way out.
   */
  private announceBiome(): void {
    const b = this.biome;
    if (b.key === this.saidBiome) return;
    this.saidBiome = b.key;
    this.emit({ t: 'biome', key: b.key, rule: b.special, index: b.index });
  }

  /**
   * Say so when the world comes round again under a new condition.
   *
   * Same shape as `announceBiome` and for the same reason: compared against
   * what was last said rather than against a depth, so it fires once per lap
   * however the run got there.
   */
  private announceLap(): void {
    const loop = this.loop;
    if (loop === this.saidLap) return;
    this.saidLap = loop;
    const rule = lapRule(loop);
    if (rule) this.emit({ t: 'lap', loop, rule });
  }

  /**
   * Is this rule in force here?
   *
   * Either because the biome owns it, or because the whole lap is running under
   * it — see `lapRule`. Every rule check goes through this rather than reading
   * `biome.special` directly: seven call sites each asking the biome is seven
   * places a lap condition would have to be remembered, and six of them would
   * eventually be right.
   */
  ruleOn(rule: SpecialRule): boolean {
    return this.biome.special === rule || lapRule(this.loop) === rule;
  }

  /**
   * Metres until this zone's boss arrives, or `-1` when none is coming.
   *
   * Read by the HUD for the countdown. Live rather than event-driven because a
   * warning that fires once and then sits still is a warning you stop reading —
   * the number has to be going down for it to mean anything.
   */
  toBossM(): number {
    if (this.boss || this.phase !== 'diving') return -1;
    const zone = this.zone;
    if (this.bossDone.has(zone) || !bossForZone(zone)) return -1;
    const until = (zone + 1) * T.ZONE_M - this.depth - BOSS.bandM;
    return until <= BOSS.warnM ? Math.max(0, until) : -1;
  }

  /** The name of the boss this zone is about to hand you, if any. */
  bossComing(): string | null {
    return this.toBossM() < 0 ? null : bossForZone(this.zone)?.name ?? null;
  }

  /** How many times round the world the player has been. */
  get loop(): number {
    return loopAtM(Math.max(0, this.depth));
  }

  private emit(e: RunEvent): void {
    this.events.push(e);
  }

  /** Every crystal the run earns comes through here, so the collector
   *  multiplier cannot be forgotten at one of the six places they are paid. */
  private addGems(n: number): void {
    /*
     * Gold: the depth pays, without touching where crystals are PUT.
     *
     * The first version scattered gem tiles across the gold floor and the
     * generator's own test caught it: crystals come in seams, not as singles,
     * and a depth that broke that rule would have looked like a bug rather
     * than like treasure. Paying more for the same seams says the same thing
     * and leaves the shape of the world alone.
     */
    const rich = this.ruleOn('rich') ? RULES.richPay : 1;
    // Every `richvein` card taken adds its step to the payout, so a deep run
    // that keeps choosing it is visibly worth more per crystal than one that
    // did not — which is the point of a card you can take again.
    const vein = 1 + this.stackOf('richvein') * (upgradeOf('richvein').step ?? 0);
    const paid = Math.round(
      (this.has('collector') ? n * ZONE.collectorMult : n) * rich * vein * (this.styleDef.gems ?? 1)
    );
    this.gems += paid;
    /*
     * And every one of them says so.
     *
     * The owner, playing: "ช่วงแรกๆคะแนนไม่ขึ้น" — the score does not go up
     * early on. Measured, a beginner's run raised a floating number 0.02 times:
     * once in fifty runs. Crystals from a pickup, a kill and a stomp all
     * arrived in silence, because only two of the six paying sites bothered to
     * emit. Six sites is exactly why: a rule spread across six call sites is a
     * rule that is missing from four of them.
     *
     * So it goes where the money goes. The position is the player rather than
     * the thing that paid, because the renderer spawns the number over their
     * head anyway — and a `score` event is now, by construction, impossible to
     * earn without.
     */
    if (paid > 0) this.emit({ t: 'score', x: this.px, y: this.py, n: paid });
  }

  private get px(): number {
    return this.player.x + this.player.w / 2;
  }
  private get py(): number {
    return this.player.y + this.player.h / 2;
  }

  private static cellX(c: number): number {
    return c * T.TILE + T.TILE / 2;
  }
  private static cellY(r: number): number {
    return r * T.TILE + T.TILE / 2;
  }

  // ---------------------------------------------------------------- world ---

  /**
   * Land damage on a block.
   *
   * The three outcomes matter to the player, not just to the code: a block that
   * breaks, a block that cracks and holds — which is the only way hp is
   * legible without a health bar — and a block nothing can get through.
   */
  damageTile = (c: number, r: number, dmg: number): 'broke' | 'damaged' | 'blocked' => {
    const tile = this.grid.tile(c, r);
    if (tile === EMPTY) return 'blocked';

    const x = Run.cellX(c);
    const y = Run.cellY(r);

    // A lit stick has already been dealt with; shooting it again does nothing.
    if (tile === TNT) {
      this.light(c, r, 0);
      return 'damaged';
    }
    if (tile === HIDDEN) this.emit({ t: 'reveal', x, y });

    const result = this.grid.hit(c, r, dmg);
    if (result === 'blocked') return 'blocked';

    const mat = materialOf(tile);
    if (result === 'damaged') {
      this.emit({
        t: 'crack', c, r, tile, x, y,
        left: (mat?.hp ?? 1) - this.grid.damage(c, r),
      });
      return 'damaged';
    }

    this.grid.set(c, r, mat?.becomes ?? EMPTY);
    this.dug++;
    // A harvester ant turns digging itself into the reload, which is what
    // makes it worth riding through a zone where everything has to be shot.
    if (this.mount?.scavenge) {
      this.player.ammo = Math.min(this.player.ammoMax, this.player.ammo + 1);
    }
    this.maybeMount(x, y);
    this.emit({ t: 'break', c, r, tile, x, y, pieces: mat?.debris ?? T.JUICE.debrisMin });

    // Exploding dirt: soil comes apart in a three-by-three. Guarded against
    // itself so one shot cannot cascade across the whole level.
    if (!this.blasting && this.has('blastdirt') && (tile === DIRT || tile === PACKED)) {
      this.blasting = true;
      // Crystal Blast: the crystals that already charge the gun widen the hole.
      const R = this.evolved('crystalblast') && this.gems >= ZONE.crystalShotPer
        ? EVOLVE.crystalBlastRadius
        : ZONE.blastDirtRadius;
      for (let dr = -R; dr <= R; dr++) {
        for (let dc = -R; dc <= R; dc++) {
          const t2 = this.grid.tile(c + dc, r + dr);
          if (t2 === DIRT || t2 === PACKED) this.damageTile(c + dc, r + dr, 255);
        }
      }
      this.blasting = false;
    }

    if (tile === GEM) this.drop(x, y, 'gem');
    if (tile === BOX) this.dropFrom(x, y, PLACEMENT.boxDrops);
    if (tile === HIDDEN) this.dropFrom(x, y, PLACEMENT.hiddenDrops);
    if (mat?.dropsChunk) this.spawnChunk(x, y, mat.chunkPierces === true);
    /*
     * Green: the soil closes behind you.
     *
     * Only plain soil, and only where the biome says so. Remembering the cell
     * and the tile rather than a general "regrow everything" is what keeps this
     * from filling in a ? block you emptied or a gap the generator promised —
     * the free way down through a layer has to stay free, and a rule that could
     * seal it would break the one invariant the whole game rests on.
     */
    /*
     * Clear crystal: brittle. A break runs through what is beside it.
     *
     * Guarded by the same `blasting` latch the dirt-blast upgrade uses, so a
     * crack cannot start a crack that starts a crack — one hit clears a small
     * patch, not the entire depth. It only ever REMOVES blocks, so a layer's
     * free way down cannot be sealed by it.
     */
    if (this.ruleOn('glassy') && !this.blasting) {
      this.blasting = true;
      const R = RULES.glassyCrack;
      for (let dr = -R; dr <= R; dr++) {
        for (let dc = -R; dc <= R; dc++) {
          if (dc === 0 && dr === 0) continue;
          const t2 = this.grid.tile(c + dc, r + dr);
          if (t2 === DIRT || t2 === PACKED || t2 === GRAVEL) {
            this.damageTile(c + dc, r + dr, 255);
          }
        }
      }
      this.blasting = false;
    }
    if (this.ruleOn('regrowing') && (tile === DIRT || tile === PACKED)) {
      this.regrow.push({ c, r, tile, at: this.time + RULES.regrowAfter });
    }
    return 'broke';
  };

  /** Compatibility with the bullet code, which only cares "did it give way". */
  breakTile = (c: number, r: number): boolean => this.damageTile(c, r, 1) !== 'blocked';

  /** Start a fuse under a stick of dynamite, unless one is already burning. */
  private light(c: number, r: number, delay: number): void {
    if (this.fuses.some((f) => f.c === c && f.r === r)) return;
    const seconds = delay || (materialOf(TNT)?.fuse ?? 0.4);
    this.fuses.push({ c, r, t: seconds });
    this.emit({ t: 'fuse', x: Run.cellX(c), y: Run.cellY(r), seconds });
  }

  /**
   * A blast: everything breakable in the neighbourhood, and anything alive
   * standing in it. Sticks caught in the blast light with a short fuse rather
   * than going off at once, so a chain reads as a chain instead of a single
   * bang — GDD section 3.2 calls that the moment people record.
   */
  private explode(c: number, r: number): void {
    this.grid.set(c, r, EMPTY);
    this.blastAt(Run.cellX(c), Run.cellY(r));
  }

  /**
   * One blast, wherever it happens.
   *
   * Dynamite in the wall and dynamite dropped by the ghost digger have to do
   * exactly the same thing, or the boss fight becomes a special case that
   * behaves differently from the mechanic it is built on.
   */
  /**
   * The golem's fist: a wide, shallow fissure, and nothing else.
   *
   * Not `blastAt`, which is what it used to call, for two reasons that only a
   * measurement found. The first is that a blast is round and the golem's own
   * body already carves every tile it overlaps as it moves, so the fist landed
   * in a hole it had made itself: across 12 seeds the slam broke exactly zero
   * blocks and the whole attack was scenery. The second is that `blastAt` is
   * also the way into an armoured boss — it calls `blastBoss` — so the golem
   * was punching itself in the face every time it hit the ground.
   *
   * Wide and shallow is also the right shape for the thing it is supposed to
   * be: the floor is all that stands between the player and the next hundred
   * metres, and a fist that opens two thirds of the shaft is a fist that
   * matters without ever touching them.
   */
  private crackFloor(x: number, y: number): void {
    const c = Math.floor(x / T.TILE);
    const r = Math.floor(y / T.TILE);
    const half = Math.round(BOSS.deep.slamWidth / T.TILE);
    for (let dc = -half; dc <= half; dc++) {
      for (let dr = 0; dr <= 1; dr++) {
        if (breakable(this.grid.tile(c + dc, r + dr))) this.damageTile(c + dc, r + dr, 255);
      }
    }
  }

  private blastAt(x: number, y: number, mine = false): void {
    const R = PLACEMENT.blastRadius;
    const c = Math.floor(x / T.TILE);
    const r = Math.floor(y / T.TILE);

    let cleared = 0;
    for (let dr = -R; dr <= R; dr++) {
      for (let dc = -R; dc <= R; dc++) {
        const cc = c + dc;
        const rr = r + dr;
        const tile = this.grid.tile(cc, rr);
        if (tile === EMPTY) continue;
        if (tile === TNT) {
          this.light(cc, rr, PLACEMENT.chainFuse);
          continue;
        }
        if (!breakable(tile)) continue;
        if (this.damageTile(cc, rr, 255) === 'broke') cleared++;
      }
    }

    const reach = (R + 0.5) * T.TILE;
    for (const e of this.enemies) {
      if (e.alive && Math.abs(e.x + e.w / 2 - x) < reach && Math.abs(e.y + e.h / 2 - y) < reach) {
        this.kill(e);
      }
    }
    // The one way into an armoured boss.
    if (this.boss && blastBoss(this.boss, x, y, 1)) {
      this.emit({ t: 'bossHit', x, y });
      if (!this.boss.alive) this.bossDown();
    }
    /*
     * The fuse only means something if standing next to it is a mistake.
     *
     * Except when the blast is your own grenade. The boots point down and the
     * shot goes off on the floor you are hovering over, so a weapon that hurt
     * its owner here would hurt them on every single shot — that is not a
     * risk to weigh, it is a gun that does not work. Dynamite in the wall is
     * still a hazard you set off, and still costs a heart.
     */
    if (!mine && Math.abs(this.px - x) < reach && Math.abs(this.py - y) < reach) {
      this.hurt(this.px < x ? -PROTO.hurtKnock : PROTO.hurtKnock, 'enemy');
    }

    this.emit({ t: 'explode', x, y, cells: cleared });
  }

  private spawnChunk(x: number, y: number, pierces: boolean): void {
    this.chunks.push({
      x, y, vy: 0,
      w: T.TILE * (pierces ? 0.4 : 0.7),
      h: T.TILE * (pierces ? 1.1 : 0.7),
      dead: false,
      pierces,
    });
    this.emit({ t: 'chunk', x, y });
  }

  private drop(x: number, y: number, kind: ItemKind, pop: number = PROTO.gemPop): void {
    // Sideways as well as up: GDD section 3.2 asks drops to bounce out of the
    // block rather than rise from it, so a broken seam scatters.
    const it: Item = {
      x, y,
      vx: this.rng.play.range(-PLACEMENT.dropKickX, PLACEMENT.dropKickX),
      vy: pop,
      kind, got: false,
    };
    this.nameDrop(it);
    this.items.push(it);
  }

  /**
   * A creature comes out of the shaft, every `MOUNT.everyM` metres.
   *
   * Out of a broken block rather than off a spawn table, because that is the
   * one thing the player is always doing: a creature you find by digging is a
   * reward for playing the game, and one that waits in the open air below you
   * is a reward for falling past it.
   *
   * Which creature is drawn from the ones this depth has unlocked, so the cast
   * grows on the way down — CLAUDE.md section 1, pillar 3.
   */
  private maybeMount(x: number, y: number): void {
    if (this.depth < this.nextMountM) return;
    this.nextMountM = this.depth + MOUNT.everyM;
    const pool = mountsAtM(this.depth);
    const pick = this.rng.play.pick(pool);
    this.items.push({
      x, y,
      vx: this.rng.play.range(-PLACEMENT.dropKickX, PLACEMENT.dropKickX),
      vy: MOUNT.pop,
      kind: 'mount',
      mount: pick.id,
      got: false,
    });
  }

  /**
   * The creature leaves, and it leaves as an object rather than a number.
   *
   * It is thrown clear and can be caught again, which is the difference
   * between "you lost it" and "there it goes" — the second one is a chase, and
   * a chase is the interesting version of a mistake.
   */
  private throwMount(hit: boolean): void {
    const m = this.mount;
    if (!m) return;
    this.mount = null;
    this.lit.clear();
    this.items.push({
      x: this.px,
      y: this.py,
      vx: this.rng.play.sign() * MOUNT.boltX,
      vy: MOUNT.boltY,
      kind: 'mount',
      mount: m.id,
      got: false,
      wait: MOUNT.recatch,
    });
    this.emit({ t: 'dismount', x: this.px, y: this.py, id: m.id, hit });
  }

  private dropFrom(x: number, y: number, table: Readonly<Record<string, number>>): void {
    let roll = this.rng.play.float();
    for (const [kind, p] of Object.entries(table)) {
      roll -= p;
      if (roll < 0) {
        // Gunsmith: a block drops a crystal or a gun, and nothing else.
        const k = this.styleDef.gunsOnly && kind !== 'gem' ? 'gun' : (kind as ItemKind);
        this.drop(x, y, k, PROTO.boxPop);
        return;
      }
    }
    this.drop(x, y, 'gem', PROTO.boxPop);
  }

  /**
   * Fill in which one a drop actually is.
   *
   * A gun and a power-up are both "one of several", and both have to be
   * decided at the moment they leave the block rather than at the moment they
   * are touched — that is the whole difference between a pod you can read on
   * the way down and a surprise.
   */
  private nameDrop(it: Item): void {
    if (it.kind === 'gun') {
      it.gun = this.rng.play.pick(GUN_KEYS.filter((k) => k !== this.gunKey));
    }
    if (it.kind === 'power') {
      it.power = this.rng.play.pick(POWER_IDS);
    }
  }

  private kill(e: Enemy): void {
    if (!e.alive) return;
    e.alive = false;
    const d = defOf(e);
    const x = e.x + e.w / 2;
    const y = e.y + e.h / 2;
    this.addGems(PROTO.killGems + (d.bounty ?? 0));
    this.kills++;
    if (this.has('bloodmoney') && this.kills % ZONE.bloodEvery === 0) gainHeart(this.player);
    // Bounty: the corpse leaves a crystal to go and get. Different from the
    // gems a kill already pays straight into the count — this one is
    // somewhere to be, and it goes through collector and richvein on pickup.
    if (this.evolved('bounty')) {
      for (let i = 0; i < EVOLVE.bountyGems; i++) {
        this.items.push({
          x, y,
          vx: this.rng.play.range(-120, 120),
          vy: this.rng.play.range(-260, -120),
          kind: 'gem',
          got: false,
        });
      }
    }
    // Ember: the floor under the corpse is left hot — the lava chimney's own
    // tile under the lava chimney's own rule — so where you killed it is the
    // one place not to stand still.
    if (e.affix === 'ember') {
      const c = Math.floor(x / T.TILE);
      const r = Math.floor((e.y + e.h + 1) / T.TILE);
      const under = this.grid.tile(c, r);
      if (under !== EMPTY && under !== REST && breakable(under)) this.grid.set(c, r, HOT);
    }
    this.emit({ t: 'kill', x, y, kind: e.key, ...(e.affix ? { affix: e.affix } : {}) });
    // A golem comes apart into rock that keeps falling, so killing one in the
    // wrong place is its own problem.
    if (d.crumbles) this.spawnChunk(x, y, false);
    for (const child of splitInto(e)) this.enemies.push(child);
  }

  private damage = (e: Enemy, dmg: number, x: number, y: number): void => {
    // Some things simply cannot be shot. The player has to find another way in,
    // which is the whole point of putting one in the water.
    if (bulletProof(e)) {
      this.emit({ t: 'clang', x, y });
      return;
    }
    // Plated: the first hit of any kind takes the plate, not a life.
    if (e.plate) {
      e.plate = false;
      this.emit({ t: 'clang', x, y });
      return;
    }
    e.hp -= dmg;
    this.emit({ t: 'hit', x, y });
    if (e.hp <= 0) {
      this.kill(e);
      return;
    }
    // Shot and survived: GDD section 5 asks for enemies that turn dangerous
    // when you fail to finish them, so that shooting is a decision.
    if (defOf(e).enrage && !e.angry) {
      e.angry = true;
      this.emit({ t: 'enrage', x, y, kind: e.key });
    }
  };

  private spark = (x: number, y: number): void => {
    this.emit({ t: 'spark', x, y });
  };

  /**
   * A shot arriving somewhere that is not a block or an enemy.
   *
   * Dynamite in mid-air goes off, which is the ghost digger fight in one line.
   * A boss takes the hit, rings off its plating, or is missed entirely — and
   * the player has to be able to hear the difference or they cannot learn
   * where the joints are.
   */
  private shootSpecial = (b: Bullet, x: number, y: number): boolean => {
    for (const bomb of this.bombs) {
      if (bomb.dead || bomb.arming > 0) continue;
      if (Math.abs(bomb.x - x) < 12 && Math.abs(bomb.y - y) < 12) {
        bomb.dead = true;
        this.blastAt(bomb.x, bomb.y);
        return true;
      }
    }

    if (!this.boss) return false;
    /*
     * The digger is armoured except while it is down here digging.
     *
     * Making the blast the ONLY way in read well on paper and was unwinnable
     * in practice: it needed the boss, a bomb and the player to line up inside
     * seventy pixels, on a timer, while the boss was actively diving at the
     * player. Exposing it during the dive is the readable version of the same
     * idea — and its dynamite still hurts it, so the trick GDD describes stays
     * the fast way rather than the only way.
     */
    /*
     * And the deep four are plated except while they are committed.
     *
     * See `Boss.open`. Without it every one of them died in under three
     * seconds to a held trigger, because a boss below a downward-only gun is a
     * target the player is already aiming at.
     */
    const armoured = (this.bossProof && this.boss.diving <= 0) || !this.boss.open;
    const result = hitBoss(this.boss, x, y, b.dmg, armoured);
    if (result === null) return false;
    if (result === 'clang') this.emit({ t: 'clang', x, y });
    else {
      this.emit({ t: 'bossHit', x, y });
      if (!this.boss.alive) this.bossDown();
    }
    return true;
  };

  /** What the enemies are allowed to know about the world. */
  private get enemyWorld() {
    return {
      grid: this.grid,
      px: this.px,
      py: this.py,
      time: this.time,
      // A time crystal reaches everything hostile through this one number,
      // which is the same number the loop uses to speed them up each pass.
      loopSpeed: loopSpeed(this.loop) * this.slowFactor,
    };
  }

  private get bulletWorld(): BulletWorld {
    return {
      grid: this.grid,
      enemies: this.enemies,
      breakTile: this.breakTile,
      damage: this.damage,
      spark: this.spark,
      special: this.shootSpecial,
      // `mine`: a grenade is the player's own, so it does not cost them a heart.
      blast: (x, y) => this.blastAt(x, y, true),
    };
  }

  private hurt(knock: number, reason: 'enemy' | 'spike'): void {
    const p = this.player;
    /*
     * The rest room is safe. All of it, not just from the water.
     *
     * The room says so in its own words — "น้ำหยุดไล่" — and only the water was
     * ever actually stopped. Everything else kept ticking while the player read
     * the upgrade cards, and the owner found the worst case of that: the fourth
     * rest room sits at 480 m, which is exactly where the underwater biome
     * begins, so the air meter emptied while they were choosing and then took a
     * heart every 2.2 seconds until there were none left. Killed at a shop
     * counter, by a rule about swimming.
     *
     * The guard goes here rather than on the five systems that can currently
     * deal damage, because the list of those is not fixed: it is the funnel
     * every one of them already goes through, so the next thing that can hurt
     * is covered by this the day it is written. Damage is refused rather than
     * paused — nothing accumulates and lands the moment the player leaves.
     */
    if (this.phase === 'resting') return;
    if (p.inv > 0) return;
    // A star is the one thing that stops a hit before anything else is spent:
    // not the creature, not the shield, not a heart.
    if (this.on('star')) return;
    /*
     * The creature takes the hit and bolts.
     *
     * Ahead of the shield, which is the shop's: a creature is found on the way
     * down and a shield is bought with crystals, so spending the found one
     * first is what keeps the purchase worth making. It is also the loud
     * option — you watch your own mistake run away from you, and you can go
     * after it.
     */
    if (this.mount) {
      this.throwMount(true);
      p.inv = T.INV_TIME;
      p.vy = PROTO.hurtLift;
      p.vx = knock;
      return;
    }
    // A shield is the one thing money buys that changes an outcome, so it has
    // to be spent visibly rather than quietly reducing damage.
    if (this.shield > 0) {
      this.shield--;
      p.inv = T.INV_TIME;
      p.vy = PROTO.hurtLift;
      p.vx = knock;
      this.emit({ t: 'shielded', x: this.px, y: this.py });
      return;
    }
    p.hearts--;
    p.inv = T.INV_TIME;
    p.vy = PROTO.hurtLift;
    p.vx = knock;
    p.combo = 0;
    this.emit({ t: 'hurt', x: this.px, y: this.py, reason });
    if (p.hearts <= 0) this.gameOver('hearts');
  }

  // -------------------------------------------------------------- boss ---

  /**
   * Bring the boss in for the last stretch of its zone.
   *
   * It arrives while the player is still falling, which is the shape GDD
   * section 5 asks for — the descent never stops for it.
   */
  private stepBoss(dt: number): void {
    const zone = this.zone;
    /*
     * A chaser left in the room above catches up as soon as the dive resumes.
     *
     * It arrives with the health it had, which is what makes outrunning one a
     * debt rather than an escape — the owner asked for exactly this: "บอสถ้าไม่
     * โดนจัดการ มันจะตามเราลงมาเรื่อยๆ".
     */
    const chaser = this.pendingChase;
    if (chaser && !this.boss && this.phase === 'diving') {
      const def = BOSSES.find((b) => b.key === chaser.key);
      if (def) {
        this.pendingChase = null;
        this.boss = makeBoss(
          def, T.W / 2 - (def.w ?? 54) / 2, this.player.y + BOSS.offsetY, chaser.hard
        );
        this.boss.hp = chaser.hp;
        this.bossReward = def.reward;
        this.bossProof = def.bulletProof === true;
        this.emit({ t: 'bossIn', key: def.key, name: def.name });
      } else {
        this.pendingChase = null;
      }
    }

    if (!this.boss && !this.bossDone.has(zone)) {
      const def = bossForZone(zone);
      const untilRest = (zone + 1) * T.ZONE_M - this.depth;
      /*
       * Say it is coming before it comes.
       *
       * Once per boss, guarded by `bossWarned` rather than by a depth window,
       * because depth only ever grows but the window is crossed on whichever
       * frame the player happens to be falling fast through it — and at
       * terminal velocity that is not guaranteed to be any frame at all.
       */
      if (def && !this.bossWarned.has(zone) && untilRest <= BOSS.bandM + BOSS.warnM) {
        this.bossWarned.add(zone);
        this.emit({ t: 'bossWarn', key: def.key, name: def.name });
      }
      if (def && untilRest <= BOSS.bandM) {
        this.bossDone.add(zone);
        // Deeper turns of the cycle are the same boss with more health, so the
        // fourth sentinel is not the first sentinel again.
        this.boss = makeBoss(
          { ...def, hp: bossHpAt(def, zone) },
          T.W / 2 - (def.w ?? 54) / 2,
          this.player.y + BOSS.offsetY,
          bossHardAt(zone)
        );
        this.bossReward = def.reward;
        this.bossProof = def.bulletProof === true;
        this.emit({ t: 'bossIn', key: def.key, name: def.name });
      }
    }

    const boss = this.boss;
    if (!boss) return;
    // Nothing works while the shop is open. The room is the one pause in the
    // game and a boss carving through it is the bug it has already had once.
    if (this.phase === 'resting') return;

    for (const action of updateBoss(boss, {
      px: this.px,
      py: this.py,
      pvx: this.player.vx,
      pvy: this.player.vy,
      groundY: this.groundBelow(),
      loopSpeed: loopSpeed(this.loop),
    }, dt)) {
      if (action.t === 'bomb') {
        this.bombs.push({
          x: action.x, y: action.y, vx: action.vx, vy: 0,
          fuse: BOSS.bombFuse, arming: BOSS.bombArm, dead: false,
        });
        this.emit({ t: 'fuse', x: action.x, y: action.y, seconds: BOSS.bombFuse });
      } else if (action.t === 'slam') {
        this.crackFloor(action.x, action.y);
        this.emit({ t: 'crush', x: action.x, y: action.y });
        /*
         * And the shock runs along the floor.
         *
         * Without this the slam was scenery: it removed ground, which is a
         * problem later, and did nothing at the moment it landed — the bot took
         * zero damage from this boss in forty seeds. Standing on the floor it
         * hits is now the mistake, which is what makes "get in the air" the
         * answer and gives the fight a shape.
         */
        /*
         * And there is deliberately no shockwave along the floor.
         *
         * Two versions of one were built and both were measured to do nothing.
         * The first required `player.ground`, which is true for 0.4% of the
         * frames of a boss fight — this is a falling game, the point of the
         * boots is that you hover — so it could not fire at all. The second
         * dropped that and reached upward instead, and across 136 slams in 60
         * seeds it reached the player 61 times and cost them exactly zero
         * hearts: a player being ground down by a golem's body is already
         * inside their invulnerability window every time the fist lands.
         *
         * So the fist's threat is the one the design always claimed it was —
         * "the threat is not the fist, it is the hole" — and the hole is real:
         * the floor is the only thing between the player and the next hundred
         * metres, and this takes it away. A third dead knob was not worth
         * keeping to say the same thing twice.
         */
      } else if (action.t === 'shot') {
        this.shots.push({
          x: action.x, y: action.y, vx: action.vx, vy: action.vy,
          life: BOSS.shotLife, fire: action.fire, dead: false,
        });
        this.emit({ t: 'bossShot', x: action.x, y: action.y, fire: action.fire });
      } else {
        // It calls the biome's own enemies down, not a special boss minion.
        const key = this.rng.play.pick(this.biome.enemies);
        this.enemies.push(makeEnemy(key, action.x, action.y, this.rng.play.sign()));
      }
    }

    /*
     * Never below the floor it is guarding.
     *
     * Both `Boss.ts` and `groundBelow` carry a comment explaining why this
     * matters — "a boss holding station below it sat where no shot could ever
     * reach and the fight never ended" — and neither file contained the code.
     * The three original bosses never went far enough down to find out; the
     * qilin holds station under the player, so the moment the player stood on
     * the rest floor it sank underneath and became unkillable. The bot named
     * it exactly: eleven runs in a thousand, every one a qilin, every one at
     * 1,315.2 m, which is one layer above the room at the end of zone ten.
     *
     * Only the rest floor counts. Clamping against ordinary ground is what the
     * same comment says cost ninety-seven runs in a hundred: it pins the boss
     * on top of the player for the whole descent.
     */
    /*
     * A chase that has gone on this long breaks off, wherever the player is.
     *
     * The room-count bound assumes the player reaches a room. A boss they can
     * neither kill nor get past means they never will, and then nothing ends —
     * see `BOSS.chaseSeconds`. It leaves with its reward, exactly as one the
     * player outran does.
     */
    if (boss.t > BOSS.chaseSeconds) {
      this.emit({ t: 'bossFled', key: boss.key });
      this.boss = null;
      this.pendingChase = null;
      this.chased = 0;
      return;
    }

    const guarded = this.restFloorBelow();
    if (guarded !== null && boss.y + boss.h > guarded) boss.y = guarded - boss.h;

    /*
     * A boss carves its way through the level.
     *
     * Not decoration — it is what makes the fight possible at all. A boss that
     * holds station 150 px below the player has whole floors between them, and
     * a pistol shot dies in the first block it touches: the first version of
     * this fight was unwinnable for exactly that reason, and it took a
     * diagnostic to see it rather than a play-through. Bedrock and the rest
     * floor still stop it, so the arena keeps its shape.
     */
    for (const part of bossParts(boss)) {
      const c0 = Math.floor(part.x / T.TILE);
      const c1 = Math.floor((part.x + part.w) / T.TILE);
      const r0 = Math.floor(part.y / T.TILE);
      const r1 = Math.floor((part.y + part.h) / T.TILE);
      for (let rr = r0; rr <= r1; rr++) {
        for (let cc = c0; cc <= c1; cc++) {
          if (breakable(this.grid.tile(cc, rr))) this.damageTile(cc, rr, 255);
        }
      }
    }

    // Touching it hurts, whichever part.
    if (this.player.inv <= 0) {
      for (const part of bossParts(boss)) {
        if (overlaps(this.player, part as typeof this.player)) {
          this.hurt(this.px < part.x ? -PROTO.hurtKnock : PROTO.hurtKnock, 'enemy');
          break;
        }
      }
    }

    // Standing on the rest floor with the boss still up is the fight: the
    // player has a floor to refill from and the water still coming.
  }

  /**
   * Top of the nearest floor under the player.
   *
   * `restOnly` asks specifically for a rest-room floor, which is the one thing
   * a boss must never sink below — it is unbreakable and it is where the fight
   * ends up. Scattered bedrock does NOT count: it is a cell or two wide and a
   * boss goes round it, and treating it as a wall pinned bosses on top of the
   * player through the whole descent, killing ninety-seven runs in a hundred.
   */
  /**
   * The rest-room floor under the player, if one is close below.
   *
   * `null` when there is none in range, which is most of the time — a boss is
   * only ever near one in the last stretch of its zone, and clamping against a
   * floor that is not there would be clamping against nothing.
   */
  private restFloorBelow(): number | null {
    const c = Math.floor(this.px / T.TILE);
    const from = Math.floor((this.player.y + this.player.h) / T.TILE);
    for (let r = from; r < from + 30; r++) {
      if (materialOf(this.grid.tile(c, r))?.name === 'rest') return r * T.TILE;
    }
    return null;
  }

  private groundBelow(): number {
    const c = Math.floor(this.px / T.TILE);
    const from = Math.floor((this.player.y + this.player.h) / T.TILE);
    for (let r = from; r < from + 30; r++) {
      if (this.grid.solid(c, r)) return r * T.TILE;
    }
    return this.player.y + T.H / 2;
  }

  /** Fifty crystals across the screen — GDD calls this the clip people record. */
  private bossDown(): void {
    const boss = this.boss;
    if (!boss) return;
    const reward = this.bossReward;
    const x = boss.x + boss.w / 2;
    const y = boss.y + boss.h / 2;
    for (let i = 0; i < reward; i++) {
      this.items.push({
        x: x + this.rng.play.range(-60, 60),
        y: y + this.rng.play.range(-40, 40),
        vx: this.rng.play.range(-220, 220),
        vy: this.rng.play.range(-320, -60),
        kind: 'gem',
        got: false,
      });
    }
    this.bossesBeaten += 1;
    // Tidebreak: the kill shoves the water back up the shaft — straight up and
    // never down, the same rule the yantra keeps.
    if (this.evolved('tidebreak')) {
      this.waterY = Math.min(this.waterY, this.player.y - T.H * EVOLVE.tideBreak);
    }
    this.chased = 0;
    this.pendingChase = null;
    this.emit({ t: 'bossDown', key: boss.key, x, y, reward });
    this.boss = null;
    // If they were already standing on the room it was guarding, it opens now.
    const p = this.player;
    if (p.ground) {
      const rr = Math.floor((p.y + p.h) / T.TILE);
      const cc = Math.floor(this.px / T.TILE);
      if (materialOf(this.grid.tile(cc, rr))?.name === 'rest') this.enterRest(restZoneAt(rr));
    }
  }

  /**
   * A boss's fireballs and bullets, flying.
   *
   * They stop on solid rock, which matters: it means the floor between you and
   * a dragon is cover, and a sentinel has to have a line on you. A shot that
   * ignored the level would turn both fights into "take damage on a timer".
   *
   * `hurt()` is the one door damage comes through, so a shot in the rest room
   * cannot hurt anybody — the same guard that already covers the water, the air
   * and the burn.
   */
  private stepShots(dt: number): void {
    if (this.shots.length === 0) return;
    const p = this.player;
    for (const s of this.shots) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.life <= 0 || s.x < 0 || s.x > T.W || s.y > this.camY + T.H * 1.5) {
        s.dead = true;
        continue;
      }
      /*
       * It burns through soil, and stops on rock.
       *
       * The deep four all fight from BELOW the player, because the gun only
       * fires downward and a boss overhead cannot be shot at all. That put a
       * floor between every boss and its own target: measured, the bot took
       * essentially no damage from any of them — one or two deaths in sixty
       * seeds — because the fire and the bullets were hitting the ground the
       * player was standing on.
       *
       * So they eat it. Soft ground is cover that lasts a moment and hard rock
       * is cover that holds, which is a better rule than either "shots pass
       * through walls" (nowhere to hide) or what it was (nothing gets through).
       * It also makes the fight rearrange the shaft, which is the trouble the
       * owner asked a boss to cause.
       */
      if (this.grid.solid(Math.floor(s.x / T.TILE), Math.floor(s.y / T.TILE))) {
        s.dead = true;
        this.emit({ t: 'spark', x: s.x, y: s.y });
        continue;
      }
      if (s.x > p.x && s.x < p.x + p.w && s.y > p.y && s.y < p.y + p.h) {
        s.dead = true;
        this.hurt(s.vx < 0 ? PROTO.hurtKnock : -PROTO.hurtKnock, 'enemy');
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  /** Dropped dynamite: falls, lands, and goes off — or goes off when shot. */
  private stepBombs(dt: number): void {
    if (this.bombs.length === 0) return;
    for (const b of this.bombs) {
      if (b.arming > 0) b.arming -= dt;
      b.vy = Math.min(b.vy + T.G * dt, PLACEMENT.chunkFallMax);
      b.x += b.vx * dt;
      b.x = Math.max(T.TILE + 4, Math.min(T.W - T.TILE - 4, b.x));
      b.y += b.vy * dt;
      b.vx *= 0.985;
      const r = Math.floor((b.y + 8) / T.TILE);
      const c = Math.floor(b.x / T.TILE);
      if (this.grid.solid(c, r)) {
        b.y = r * T.TILE - 8;
        b.vy = 0;
        b.vx *= 0.6;
      }
      b.fuse -= dt;
      if (b.fuse <= 0) {
        b.dead = true;
        this.blastAt(b.x, b.y);
      }
    }
    this.bombs = this.bombs.filter((b) => !b.dead);
  }

  // -------------------------------------------------------------- rest ---

  /**
   * Landing on the floor between two biomes.
   *
   * The water stops, nothing can reach the player, and the only pause in the
   * game begins. GDD section 2 asks for exactly this — a game that never lets
   * up has no shape, and the moment of standing still is what makes the next
   * 120 m feel like a decision rather than a continuation.
   */
  private enterRest(zone: number): void {
    if (this.phase === 'resting' || this.restDone.has(zone)) return;
    /*
     * The water is pushed back to a fixed head start.
     *
     * Freezing it, which is all this used to do, is not a rest: a player who
     * arrives with the water at their heels leaves with the water still at
     * their heels, and the room they were given to breathe in turns out to
     * have been a countdown they were not allowed to spend. Every zone now
     * starts from the same distance, so "I got to the room" always means the
     * same thing.
     */
    this.waterY = Math.min(this.waterY, this.player.y - T.H * ZONE.restHeadStart);
    // Reaching the room ends the fight. The boss breaks off and the reward
    // goes with it: beating one is worth 60-120 crystals, so outrunning it is
    // a real choice with a real cost rather than a way to skip content.
    /*
     * Reaching the room ends the fight — unless it is one of the deep four.
     *
     * The early three break off and the reward goes with them, which is a real
     * choice with a real cost while the player is still learning. The owner
     * asked for the opposite once the run is deep: "บอสถ้าไม่โดนจัดการ มันจะตาม
     * เราลงมาเรื่อยๆ". So a chaser is not lost, it is HELD: it stops moving
     * while the room is open (the room is safe, and a boss circling the shop is
     * a boss nobody can shop past), and it comes back down with you carrying
     * exactly the health you left it.
     *
     * That turns outrunning one from a way out into a debt. You can take a
     * dragon into the next zone on two hits, but it arrives with two hits.
     */
    if (this.boss?.alive) {
      // It follows you through `BOSS.chaseZones` rooms and then gives up. Not
      // for ever: a chase with no end is a run with no end, and the bot found
      // that in one seed of two hundred — a fight it could not close, in a game
      // where the rest room no longer ended one.
      if (bossChases(this.boss.key) && this.chased < BOSS.chaseZones) {
        /*
         * It leaves the room and comes back in the next zone with the health
         * you left it — remembered, not held.
         *
         * The first version kept the boss object alive and froze it while the
         * shop was open. That put a live boss inside the one piece of state the
         * rest room owns, and the bot found what it costs: four runs in three
         * hundred wedged INSIDE the room at zone ten and never came out. Being
         * stuck in a rest room is the one failure this game has shipped twice
         * already; it does not get a third airing for a feature.
         *
         * A note is all the feature needs. Nothing survives the room but two
         * numbers.
         */
        this.chased++;
        this.pendingChase = { key: this.boss.key, hp: this.boss.hp, hard: this.boss.hard };
        this.emit({ t: 'bossWaits', key: this.boss.key });
      } else {
        this.emit({ t: 'bossFled', key: this.boss.key });
        this.chased = 0;
      }
      this.boss = null;
    }
    this.phase = 'resting';
    this.restZone = zone;
    this.restDone.add(zone);
    this.offer = this.drawOffer();
    // The combo upgrade refreshes its one free landing each zone.
    if (this.has('comborun')) this.comboSaves = 1;
    this.emit({ t: 'rest', zone, offer: this.offer.slice() });
  }

  /**
   * Cards the player has not already taken — plus the ones that can come again.
   *
   * The `REPEATABLE` half is the whole point: sixteen one-shot cards and one
   * card per zone means an empty rest room from zone 17, which is where the
   * owner found it and reported it. Four cards that are numbers rather than
   * switches can be dealt forever, so a deep run always has a decision waiting
   * at the bottom of the zone.
   */
  private drawOffer(): UpgradeId[] {
    // Ironclad: the room stops the water and sells, and hands you nothing.
    if (this.styleDef.noUpgrades) return [];
    const pool = UPGRADES.map((u) => u.id).filter(
      (id) => !this.upgrades.has(id) || REPEATABLE.includes(id)
    );
    const want = UPGRADE_CHOICES + (this.has('regular') ? 1 : 0);
    const out: UpgradeId[] = [];
    while (out.length < want && pool.length > 0) {
      out.push(pool.splice(this.rng.play.int(0, pool.length), 1)[0]);
    }
    return out;
  }

  /** Take one of the cards on offer. */
  chooseUpgrade(id: UpgradeId): boolean {
    if (this.phase !== 'resting' || !this.offer.includes(id)) return false;
    this.upgrades.add(id);
    this.stacks.set(id, this.stackOf(id) + 1);
    this.offer = [];
    this.applyUpgrade(id);
    this.emit({ t: 'upgrade', id });
    return true;
  }

  /** The upgrades that change something the moment they are taken. */
  private applyUpgrade(id: UpgradeId): void {
    const p = this.player;
    if (id === 'collector') {
      // Doubling crystals costs a heart of headroom — GDD's own trade-off.
      p.heartsMax = Math.max(1, p.heartsMax - 1);
      p.hearts = Math.min(p.hearts, p.heartsMax);
    }
    if (id === 'twinguns') {
      const others = GUN_KEYS.filter((k) => k !== this.gunKey);
      this.gunKeyB = this.rng.play.pick(others);
    }
    if (id === 'comborun') this.comboSaves = 1;
    // The stacking four. Hearts and the magazine land immediately; the payout
    // and the water are read where they are used, so they need nothing here.
    if (id === 'overheart' && p.heartsMax < T.HEARTS_MAX) {
      p.heartsMax++;
      p.hearts++;
    }
    if (id === 'bigmag') {
      const step = upgradeOf('bigmag').step ?? 2;
      p.ammoBonus += step;
      p.ammoMax += step;
      p.ammo = p.ammoMax;
    }
    /*
     * Did this card complete a pair? Checked here, the one place both the rest
     * room's card and the endless boon come through, so an evolution is made
     * the same way however its second half arrived. Announced once: a
     * stacking card taken again after the pair is made is not news.
     */
    for (const evo of EVOLUTIONS) {
      if (!evo.pair.includes(id) || this.evolutions.has(evo.id) || !this.evolved(evo.id)) continue;
      this.evolutions.add(evo.id);
      this.emit({ t: 'evolve', id: evo.id, a: evo.pair[0], b: evo.pair[1] });
    }
  }

  /**
   * Would buying this change anything?
   *
   * A heart bought at full hearts used to take the crystals and do nothing
   * visible: `gainHeart` banks toward an extra maximum, and once the maximum is
   * at its ceiling it banks nothing at all. The button was live, the purchase
   * went through, and the owner reported the shop as broken — correctly, from
   * where he was sitting. A stall that cannot do anything now says so instead
   * of taking the money.
   */
  wouldDo(id: StockId): boolean {
    const p = this.player;
    // Only one bomb is held at a time — the landing that spends it is the
    // whole mechanic, so a stack of them would be a stack of one.
    if (id === 'bomb') return !this.on('pocketbomb');
    if (id !== 'heart') return true;
    return p.hearts < p.heartsMax || p.heartsMax < T.HEARTS_MAX;
  }

  /**
   * The number a stall moves, as it stands right now.
   *
   * Every row in the shop changed something the rest room did not show. The
   * magazine and the shield count are HUD numbers hidden behind the panel; a
   * heart bought at full hearts moves neither counter at all, because
   * `gainHeart` banks it and only the fourth one raises the maximum. So the
   * owner pressed a row, watched the screen not change, and reported the shop
   * as unclickable — and from where he was sitting that is exactly what it
   * looked like. It had taken the press and done the thing, silently.
   *
   * One rule fixes all four rows rather than four special cases: a stall shows
   * the number it is about to move, and `refresh` re-reads it after every
   * purchase. `now` always goes up when the row is pressed, which is the
   * property that makes a press legible; `of` is the ceiling it climbs toward,
   * or 0 for the counters that have none.
   */
  stockHave(id: StockId): { now: number; of: number; banking: boolean } {
    const p = this.player;
    if (id === 'battery') return { now: p.ammoMax, of: 0, banking: false };
    if (id === 'shield') return { now: this.shield, of: 0, banking: false };
    if (id === 'bomb') return { now: this.on('pocketbomb') ? 1 : 0, of: 1, banking: false };
    // A heart moves one of two numbers depending on whether the bar has room,
    // and the row has to name the one that is actually about to move.
    if (p.hearts < p.heartsMax || p.heartsMax >= T.HEARTS_MAX) {
      return { now: p.hearts, of: p.heartsMax, banking: false };
    }
    return { now: p.heartsBanked, of: T.BONUS_HEART_STACK, banking: true };
  }

  /** Spend crystals in the rest room. */
  buy(id: StockId): boolean {
    if (this.phase !== 'resting') return false;
    if (!this.wouldDo(id)) return false;
    const price = this.priceFor(id);
    if (this.gems < price) return false;
    this.gems -= price;
    const p = this.player;
    if (id === 'heart') gainHeart(p);
    if (id === 'battery') {
      p.ammoBonus += 2;
      p.ammoMax += 2;
      p.ammo = p.ammoMax;
    }
    if (id === 'shield') this.shield += 1;
    // Straight through the pickup path, so a bought bomb announces itself,
    // sounds and shows in the status row exactly as a found one does.
    if (id === 'bomb') this.takePower('pocketbomb');
    this.emit({ t: 'bought', id, price });
    return true;
  }

  /** What a gun off the rack costs here, after any discount the run has earned. */
  gunPrice(): number {
    if (FREE_PLAYTEST) return 0;
    return gunPriceOf(this.zone, this.has('regular') ? ZONE.restDiscount : 0);
  }

  /**
   * Buy a named gun from the rack.
   *
   * Separate from `buy` because it takes an argument the stock list does not
   * have — the whole point is that you choose which one, where the shelf it
   * replaced sold you a random one. A pod in the shaft is still the fast way
   * to change gun; this is the way to get the gun you actually want, and the
   * only way to meet the ones a run never happens to drop.
   */
  buyGun(key: GunKey): boolean {
    if (this.phase !== 'resting') return false;
    if (key === this.gunKey) return false;
    const price = this.gunPrice();
    if (this.gems < price) return false;
    this.gems -= price;
    this.gunKey = key;
    const p = this.player;
    p.ammoMax = GUNS[key].ammo + p.ammoBonus;
    refill(p);
    // The same event a pod fires, so the sound, the float and the HUD all
    // react to a bought gun exactly as they do to a found one.
    this.emit({ t: 'pickup', x: this.px, y: this.py, kind: 'gun', gun: key });
    return true;
  }

  /** Open the floor and carry on down. */
  leaveRest(): void {
    if (this.phase !== 'resting') return;
    this.openRestFloor();
    this.phase = 'diving';
    this.offer = [];
    this.emit({ t: 'dive', zone: this.restZone });
  }

  /**
   * Cut the way on, in the rest floor — wherever that floor actually is.
   *
   * It used to cut at the row under the player's feet and assume those feet
   * were on the floor. They are not always: the shop overlay sits inside the
   * same box the input layer listens on, so a tap on "dive" also registered
   * as a press, the player jumped, and the hole was cut in the open air they
   * were passing through. Nothing opened, the water started again, and they
   * came down on a sealed floor with nothing to shoot — which is the run
   * over, twice, in the owner's hands: "ติดที่ห้องพักอีกแล้ว ... ไม่มีช่องให้ลง
   * น้ำมา ตายเฉย".
   *
   * So it looks for the floor instead of assuming it, from the feet down far
   * enough to cover any jump.
   */
  private openRestFloor(): boolean {
    const p = this.player;
    const c = Math.floor(this.px / T.TILE);
    const from = Math.floor(p.y / T.TILE);
    for (let r = from; r < from + REST_REACH; r++) {
      if (this.grid.tile(c, r) !== REST) continue;
      // Three wide, so the player can drop through without lining up.
      for (const cc of [c - 1, c, c + 1]) {
        if (cc > 0 && cc < T.COLS - 1 && this.grid.tile(cc, r) === REST) {
          this.grid.set(cc, r, EMPTY);
        }
      }
      return true;
    }
    return false;
  }

  /**
   * Get back up where you fell, once paid for.
   *
   * Both ways of dying have to be undone or a continue is a lie half the time:
   * hearts come back, and the water is pushed back off the screen — reviving
   * with the flood at your ankles is a continue that lasts a second and a half.
   * The upgrade cards, the gun and the depth all survive, because what a player
   * is buying back is the run, not a fresh one that starts deep.
   *
   * Whether it can be afforded is not this file's business: `src/core/` knows
   * nothing about wallets (CLAUDE.md section 1), so the caller pays first.
   */
  revive(): void {
    if (this.state !== 'over') return;
    const p = this.player;
    p.hearts = Math.max(1, Math.min(p.heartsMax, ZONE.reviveHearts));
    p.inv = Math.max(p.inv, T.INV_TIME);
    this.waterY = Math.min(this.waterY, p.y - T.H * ZONE.reviveHeadStart);
    this.lifted = 0;
    /*
     * And the fight is reset too, not just the water.
     *
     * A continue used to hand the player two hearts and drop them back exactly
     * where a boss had killed them, with that boss still on top of them and its
     * fireballs still in the air — which spends a continue on about a second of
     * play. The water already gets pushed back for this reason; a boss is the
     * other thing in the game that is actively trying to end the run.
     *
     * The boss keeps its health. It is a breather, not a rescue.
     */
    this.shots.length = 0;
    if (this.boss?.alive) {
      this.boss.y = p.y + BOSS.offsetY + this.boss.h;
      this.boss.acting = 0;
      this.boss.actT = BOSS.deep.windUp;
    }
    this.state = 'playing';
    this.emit({ t: 'revive', x: this.px, y: this.py });
  }

  private gameOver(reason: 'water' | 'hearts'): void {
    if (this.state === 'over') return;
    this.state = 'over';
    this.emit({ t: 'gameover', reason });
  }

  // ----------------------------------------------------------------- step ---

  step(given: StepInput): void {
    if (this.state !== 'playing') return;
    const dt = Run.DT;
    const p = this.player;
    /*
     * Nothing the player does moves them while the shop is open.
     *
     * The room is the one pause in the game and it should behave like one,
     * but the reason is more practical than that: the overlay is inside the
     * box the input layer listens on, so every tap on a card was also a tap
     * on the world, and the jump it produced is what left people leaving the
     * room in mid-air with the floor still shut. Freezing the body here fixes
     * that at the rules rather than hoping every button stops propagating.
     */
    const input: StepInput = this.phase === 'resting' ? STILL : given;
    this.prev.x = p.x;
    this.prev.y = p.y;
    this.prev.camY = this.camY;
    this.time += dt;

    if (input.press) {
      if (p.ground) {
        jump(p);
        // A bullfrog throws you further off every floor you leave.
        if (this.mount?.bounce) p.vy *= this.mount.bounce;
        // A jump that blasts the floor is a different move: it makes leaving
        // the ground an attack rather than a retreat.
        if (this.has('jumpblast')) {
          // Blast Chain: leaving the floor with a bang re-arms the one landing
          // that keeps the chain, so a run that jumps off every floor never has
          // to drop its combo — and pays for every jump in water.
          if (this.evolved('blastchain')) this.comboSaves = Math.max(this.comboSaves, 1);
          p.vy += ZONE.jumpBlastLift;
          const r = Math.floor((p.y + p.h + 2) / T.TILE);
          const c = Math.floor(this.px / T.TILE);
          const R = ZONE.jumpBlastRadius;
          for (let dc = -R; dc <= R; dc++) this.damageTile(c + dc, r, 255);
        }
        this.emit({ t: 'jump', x: this.px, y: this.py });
      } else {
        tryShootKick(p);
      }
    }

    // Ice: the ground stops holding, so a change of direction costs distance.
    const grip = this.ruleOn('slippery') ? RULES.slipperyGrip : 18;
    steer(p, input.dirX, dt, grip);

    // --- gunboots ---
    /*
     * Amethyst: barely any gravity.
     *
     * A scale on `G` rather than a new movement mode, so every other rule that
     * reads a fall — the hover cap, the wings, the mud, terminal velocity —
     * keeps working without knowing this depth exists.
     */
    const gravity = T.G * (this.ruleOn('weightless') ? RULES.weightlessG : 1);
    p.shooting = input.hold && !p.ground && p.ammo > 0;
    if (p.shooting) {
      p.vy += gravity * dt;
      if (p.vy > T.HOVER_VY) p.vy = T.HOVER_VY;
      this.fireT -= dt;
      if (this.fireT <= 0) {
        this.fireT = 1 / this.gun.rate;
        p.ammo--;
        const bonus = this.has('crystalshot')
          ? Math.min(ZONE.crystalShotMax, Math.floor(this.gems / ZONE.crystalShotPer))
          : 0;
        for (const b of spawnShot(this.gun, this.px, p.y + p.h, this.rng.play)) {
          b.dmg += bonus;
          /*
           * Rose crystal: shots ring off the walls instead of stopping in them.
           *
           * The bouncer's own field, handed to every gun for the length of this
           * depth — so the depth changes what your gun DOES rather than adding
           * a thing to dodge, and a player who already knows the bouncer knows
           * exactly what is happening. A gun that bounces already keeps its own,
           * bigger number.
           */
          if (this.ruleOn('ringing')) {
            b.bounce = Math.max(b.bounce ?? 0, RULES.ringBounces);
          }
          this.bullets.push(b);
        }
        // Ejected casings answer the "I want to shoot sideways" itch without
        // adding a second button, which pillar 2 forbids.
        if (this.has('casings')) this.ejectCasings();
        this.emit({ t: 'shoot', x: this.px, y: p.y + p.h, gun: this.gunKey });
      }
    } else {
      p.vy += gravity * dt;
    }
    /*
     * Amber: the vents blow across the shaft, and swap sides as you descend.
     *
     * Sideways only. This was an updraft first and the bot found the result in
     * one gate — a thousand runs, none past 1081 m, which is where this biome
     * begins. Anything that opposes the fall can stop it; a crosswind cannot,
     * because it never touches vertical speed. What it costs is arriving over
     * the gap you meant to, which is what this game is about anyway.
     *
     * The side is a function of the row band, so it is the same wind on every
     * machine for a seed, and a player can learn to read the change coming.
     */
    if (this.ruleOn('gusty') && !p.ground) {
      const band = Math.floor(p.y / (T.TILE * RULES.gustBand));
      const dir = (((band * 73856093) >>> 0) & 1) === 0 ? 1 : -1;
      p.vx += dir * RULES.gustPush * dt;
    }
    /*
     * Wings: a second, lower terminal velocity, for nothing.
     *
     * Applied here rather than earlier for the same reason `FALL_MAX` is —
     * it is a cap on how fast a body may end a step falling, not a nudge
     * before gravity gets its turn, and a cap applied before gravity is a cap
     * the player never actually falls at. The magazine is the resource the
     * whole control scheme runs on (GDD section 1), so ten seconds of holding
     * the fall without spending it is a real change rather than a small one.
     */
    const glide = this.least((pw) => pw.glide, Infinity);
    // A floater's cap is the wings' cap, permanent and gentler.
    p.vy = Math.min(p.vy, glide, T.FALL_MAX * (this.styleDef.fall ?? 1));

    // --- move ---
    moveX(p, this.grid, dt);
    const wasGround = p.ground;
    p.ground = moveY(p, this.grid, dt);
    if (p.ground && !wasGround) {
      // `addGems` raises the number; it does not need telling twice.
      if (p.combo > 1) this.addGems(p.combo * PROTO.comboGems);
      this.emit({ t: 'land', x: this.px, y: p.y + p.h, combo: p.combo });
      // One landing a zone that does not break the chain, if the run took it.
      if (p.combo > 1 && this.comboSaves > 0) this.comboSaves--;
      else p.combo = 0;
      p.squash = 0.7;
      refill(p);
      // A pocket bomb is spent by landing, which is what makes it a decision:
      // you choose where it goes off by choosing where to come down.
      if (this.on('pocketbomb')) {
        this.powers.delete('pocketbomb');
        this.emit({ t: 'powerEnd', id: 'pocketbomb' });
        this.blastAt(this.px, p.y + p.h);
      }
      // Twin modules swap on every landing, so the run alternates two guns
      // without a button — the same constraint the whole scheme is built on.
      if (this.gunKeyB) {
        const next = this.gunKeyB;
        this.gunKeyB = this.gunKey;
        this.gunKey = next;
        p.ammoMax = GUNS[this.gunKey].ammo + p.ammoBonus;
        refill(p);
      }
      this.standOnCracked();
    }

    /*
     * Standing on the floor of a rest room opens it — every frame, not only on
     * the frame the player lands.
     *
     * The floor of a rest room cannot be broken, so a player standing on one
     * that has not opened has no way down, nothing to shoot and nothing to do
     * but drown. That is one missed landing edge away from happening on the
     * only screen in the game that is supposed to be safe, so it is checked
     * from the state rather than from the transition.
     */
    if (p.ground && this.phase === 'diving') {
      const onRest = materialOf(
        this.grid.tile(Math.floor(this.px / T.TILE), Math.floor((p.y + p.h) / T.TILE))
      )?.name === 'rest';
      /*
       * Two different things, and the old code only did the first.
       *
       * A room that has not been used yet opens. A room that HAS been used
       * and still has an unbroken floor under the player is the failure case
       * — `enterRest` returns immediately for it, so a player standing there
       * had nothing at all happen to them while the water came up. Standing
       * on an unbroken rest floor now always cuts it, whatever went wrong
       * upstream: it is the only floor in the game a shot cannot get through,
       * so it is the only one where being stuck is fatal rather than costly.
       */
      if (onRest) {
        /*
         * Which room this is comes from the FLOOR, not from how deep the
         * player happens to be.
         *
         * The floor sits exactly on the seam between two zones, and
         * `openRestFloor` cuts a hole three columns wide out of fifteen. Land
         * on it from above and the depth still reads the zone above the seam;
         * drop through the hole and it reads the zone below. So the same slab
         * of stone was two different rooms depending on which side you touched
         * it from — and the twelve columns still standing were a second free
         * pick of cards, every time a shot bounced the player back onto them.
         * The owner had it happen twice: "กดยิงแล้วตัวเด้งกลับขึ้นไป เกมมันให้
         * เลือกบัฟซ้ำอีกครั้ง".
         *
         * The tile knows which zone it opens. Ask it.
         */
        const row = Math.floor((p.y + p.h) / T.TILE);
        const zone = restZoneAt(row);
        if (this.restDone.has(zone)) this.openRestFloor();
        else this.enterRest(zone);
      }
    }
    // Big: the body itself breaks what it moves through. Run AFTER the move,
    // so it clears the ground the player has already been stopped by rather
    // than the ground they are about to reach — which is what makes it feel
    // like shouldering through a wall instead of teleporting past one.
    if (this.on('giant')) this.smash();

    tickTimers(p, dt);
    this.stepPowers(dt);
    this.stepRegrow();
    this.stepHazards(dt);
    this.stepMount();
    this.stepBiomeRule(dt);
    this.stepUpgrades(dt);

    this.stepFuses(dt);
    this.stepChunks(dt);
    this.stepBombs(dt);
    this.stepShots(dt);
    this.stepBoss(dt);

    // --- bullets ---
    for (const b of this.bullets) {
      stepBullet(b, this.bulletWorld, dt);
      if (b.y > this.camY + T.H + PROTO.bulletCull) b.dead = true;
    }
    if (this.bullets.some((b) => b.dead)) this.bullets = this.bullets.filter((b) => !b.dead);

    // --- enemies ---
    for (const e of this.enemies) {
      if (!e.alive) continue;
      updateEnemy(e, this.enemyWorld, dt);
      if (e.role !== 'flier' && e.y > this.waterY + 2000) e.alive = false;
      if (p.inv > 0 || !overlaps(p, e)) continue;

      // A star kills whatever it touches, from any side. It is the only time
      // in the game a spiked back is not a problem.
      if (this.on('star')) {
        this.kill(e);
        continue;
      }

      const fromTop = p.vy > 0 && p.y + p.h - e.y < PROTO.stompReach;
      if (fromTop && stompable(e) && e.plate) {
        // Plated: the landing breaks the plate and bounces you off — no kill,
        // no combo, no refill. The same creature costs one more landing, and
        // a moment of grace so the bounce itself is not the hit that hurts.
        e.plate = false;
        p.vy = -T.STOMP_BOUNCE;
        p.squash = 1.2;
        p.inv = Math.max(p.inv, ELITE.plateGrace);
        this.emit({ t: 'clang', x: e.x + e.w / 2, y: e.y });
      } else if (fromTop && stompable(e)) {
        e.alive = false;
        p.vy = -T.STOMP_BOUNCE * (this.mount?.bounce ?? 1);
        p.combo++;
        if (p.combo > p.comboBest) p.comboBest = p.combo;
        p.squash = 1.4;
        refill(p);
        this.addGems(PROTO.stompGems);
        this.emit({ t: 'stomp', x: e.x + e.w / 2, y: e.y + e.h / 2, combo: p.combo });
        if (this.has('stompblast')) this.stompBlast(e.x + e.w / 2, e.y + e.h / 2);
        this.payReward(p.combo, e.x + e.w / 2, e.y);
      } else if (fromTop && this.mount?.armour) {
        /*
         * Scales, against a spiked back.
         *
         * It bounces you off unharmed — it does NOT kill the thing and it
         * pays no combo. A spiked enemy is "looks stompable and is not", and
         * it is the reason the gun exists (GDD section 5); a creature that
         * turned it into a stomp would delete one of the five roles the whole
         * bestiary is built from.
         */
        /*
         * Off, and to one side.
         *
         * Straight up was a trampoline: the player came down on the same
         * spiked back, bounced again, and did it forever — the bot found one
         * stationary porcupine that ended twenty-three runs in six hundred by
         * sitting under a pangolin. Glancing off sends the body down beside
         * the thing rather than back onto it, which is also what bouncing off
         * something looks like.
         */
        p.vy = -T.STOMP_BOUNCE * MOUNT.armourBounce;
        p.vx = (this.px < e.x + e.w / 2 ? -1 : 1) * PROTO.hurtKnock;
        p.squash = 1.2;
        this.emit({ t: 'clang', x: e.x + e.w / 2, y: e.y });
      } else if (fromTop) {
        this.hurt(p.vx < 0 ? PROTO.spikeKnock : -PROTO.spikeKnock, 'spike');
      } else if (this.has('spikearmor') && this.spikeCool <= 0 && e.w <= 24) {
        // Spiked armour: brushing a small one kills it instead of you, then
        // needs time to recover — so it changes how you move rather than
        // switching side collisions off.
        this.spikeCool = ZONE.spikeArmorCooldown;
        this.kill(e);
        // Spike Blast: the kill goes off the way a stomp would have.
        if (this.evolved('spikeblast')) this.stompBlast(e.x + e.w / 2, e.y + e.h / 2);
      } else {
        this.hurt((p.x < e.x ? -1 : 1) * PROTO.hurtKnock, 'enemy');
      }
    }
    if (this.enemies.some((e) => !e.alive)) this.enemies = this.enemies.filter((e) => e.alive);

    this.stepItems(dt);

    // --- camera, depth, water ---
    this.camY = approach(this.camY, p.y - T.H * PROTO.camAnchor, PROTO.camEase, dt);
    this.depth = Math.max(this.depth, depthOf(p));
    this.announceBiome();
    this.announceLap();

    // The rest room is the one place the water stops. That is what makes it a
    // rest rather than a shop counter you are being chased past.
    if (this.phase === 'diving') {
      /*
       * The one-shot card, then the stacking one.
       *
       * `deepdive` multiplies rather than subtracts, and is floored, so a run
       * that takes it eight times still has water coming — a chase you can
       * switch off is not a chase, and the water is the only clock this game
       * has.
       */
      const dives = this.stackOf('deepdive') * (upgradeOf('deepdive').step ?? 0);
      const slow =
        (this.has('slowwater') ? 1 - ZONE.slowWater : 1) *
        Math.max(ZONE.deepDiveFloor, 1 - dives);
      // An otter swims with it rather than away from it; a raft rides it; a
      // time crystal holds it with everything else. The strongest one wins
      // rather than all three multiplying, so the player can read what is
      // helping them.
      const calm = Math.min(
        this.mount?.calm ?? 1,
        this.least((pw) => pw.calm, 1),
        this.slowFactor
      );
      this.waterY += waterSpeed(this.depth, p.y, this.waterY) * slow * calm * dt;
      if (drowned(this.waterY, p.y)) this.gameOver('water');
    }

    // --- stream the world ---
    this.gen.to(
      this.grid,
      Math.ceil((this.camY + T.H) / T.TILE) + PROTO.genAhead,
      this.enemies,
      this.drifts
    );
    this.takeDrifts();
    this.endlessBoon();
    this.grid.prune(Math.floor((this.waterY - PROTO.pruneAbove) / T.TILE));
  }

  /**
   * Turn the positions the generator reported into buffs hanging in the air.
   *
   * Which buff each one is, is rolled here rather than in `LevelGen`, because
   * the power table is `Run`'s business and the generator's job is the shape of
   * the world. Same seeded stream either way, so a seed still means one
   * descent — that is the whole reason it is `this.rng.play` and not `Math`.
   */
  private takeDrifts(): void {
    if (this.drifts.length === 0) return;
    for (const at of this.drifts) {
      const it: Item = {
        x: at.x,
        y: at.y,
        vx: this.rng.play.sign() * PLACEMENT.driftSpeed,
        vy: 0,
        // Gunsmith: what drifts past is a gun too.
        kind: this.styleDef.gunsOnly ? 'gun' : 'power',
        got: false,
        drift: true,
      };
      this.nameDrop(it);
      this.items.push(it);
    }
    this.drifts.length = 0;
  }

  /**
   * In endless, the upgrade you would have been offered comes past instead.
   *
   * One per zone's worth of depth, which is exactly the cadence of the rest
   * room it replaces — the reward schedule is the part that was tuned, and it
   * would be strange to throw that away along with the room. It is always one
   * you do not already hold, so a long run keeps handing out new ones rather
   * than eventually offering nothing.
   */
  private endlessBoon(): void {
    if (this.mode !== 'endless' || this.styleDef.noUpgrades) return;
    const due = Math.floor(this.depth / T.ZONE_M);
    if (due <= this.boonsGiven) return;
    this.boonsGiven = due;
    const left = UPGRADES.map((u) => u.id).filter((id) => !this.upgrades.has(id));
    if (left.length === 0) return;
    this.items.push({
      x: this.rng.play.range(T.TILE * 2, T.W - T.TILE * 2),
      // Below the player, so it is something to fall towards.
      y: this.player.y + T.H * 0.7,
      vx: this.rng.play.sign() * PLACEMENT.driftSpeed,
      vy: 0,
      kind: 'boon',
      boon: this.rng.play.pick(left),
      got: false,
      drift: true,
    });
  }

  /**
   * A stomp that goes off.
   *
   * It reaches blocks and enemies alike, which is what turns a combo chain
   * into a way of clearing a path rather than only a way of scoring.
   */
  private stompBlast(x: number, y: number): void {
    const reach = ZONE.stompBlast;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.abs(e.x + e.w / 2 - x) < reach && Math.abs(e.y + e.h / 2 - y) < reach) {
        this.damage(e, 2, e.x + e.w / 2, e.y + e.h / 2);
      }
    }
    const c = Math.floor(x / T.TILE);
    const r = Math.floor(y / T.TILE);
    for (let dr = 0; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) this.damageTile(c + dc, r + dr, 2);
    }
    this.emit({ t: 'explode', x, y, cells: 0 });
  }

  /** Two shells out of the sides of the boots, doing very little. */
  private ejectCasings(): void {
    const p = this.player;
    for (const dir of [-1, 1]) {
      this.bullets.push({
        x: this.px, y: p.y + p.h - 6,
        vx: dir * ZONE.casingSpeed, vy: 40,
        dmg: ZONE.casingDamage, pierce: 0, life: 0.18, age: 0,
        col: '#ffe08a', dead: false,
      });
    }
  }

  /** Upgrades that tick rather than trigger. */
  private stepUpgrades(dt: number): void {
    if (this.spikeCool > 0) this.spikeCool -= dt;
    if (!this.has('drone')) return;
    this.droneT -= dt;
    if (this.droneT > 0) return;
    this.droneT = 1 / ZONE.droneRate;
    // The drone shoots sideways at whichever side the nearest enemy is on —
    // the player still never aims, which is what pillar 2 protects.
    const p = this.player;
    let dir = p.face;
    let best = Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.abs(e.y + e.h / 2 - this.py);
      if (d < best && d < T.TILE * 3) {
        best = d;
        dir = e.x + e.w / 2 < this.px ? -1 : 1;
      }
    }
    if (this.evolved('twindrone') && this.gunKeyB) {
      // Twin Drone: the second gun's whole pattern, turned on its side. Its
      // spread ran across the shaft; fired sideways that becomes up and down.
      for (const b of spawnShot(GUNS[this.gunKeyB], this.px + dir * 14, this.py, this.rng.play)) {
        const spread = b.vx;
        b.vx = dir * Math.abs(b.vy);
        b.vy = spread;
        this.bullets.push(b);
      }
      return;
    }
    this.bullets.push({
      x: this.px + dir * 14, y: this.py,
      vx: dir * ZONE.droneSpeed, vy: 0,
      dmg: 1, pierce: 0, life: 0.5, age: 0,
      col: '#a5f3ff', dead: false,
    });
  }

  /**
   * What the ground does when you land on it.
   *
   * Two blocks break underfoot and they mean opposite things: cracked ground
   * is a floor that betrays you, and a bubble is a prize you can only claim by
   * landing on it — shooting one wastes it, which is the "shoot or stomp"
   * decision GDD section 3.1 asks for.
   */
  private standOnCracked(): void {
    const p = this.player;
    const r = Math.floor((p.y + p.h) / T.TILE);
    const c0 = Math.floor(p.x / T.TILE);
    const c1 = Math.floor((p.x + p.w - 1) / T.TILE);
    for (let c = c0; c <= c1; c++) {
      const tile = this.grid.tile(c, r);
      const mat = materialOf(tile);
      if (!mat?.stepBreak) continue;
      if (mat.grants === 'air') {
        p.air = p.airMax;
        refill(p);
        this.emit({ t: 'pickup', x: Run.cellX(c), y: Run.cellY(r), kind: 'air' });
      }
      this.damageTile(c, r, 255);
    }
  }

  /**
   * The obstacles the player is standing in, or on.
   *
   * Four families and one pass: whatever is out right now either hurts, holds,
   * lifts, or was never there in the first place. The tiles the box overlaps
   * are checked, and — when the player is standing — the row under the feet as
   * well, because the two solid obstacles are floors and a body resting on a
   * floor does not overlap it.
   *
   * What holds you is a speed cap rather than a multiplier: a multiplier means
   * nothing without knowing the step length — 0.38 a step at 120 Hz stops a
   * body dead and 0.38 a second barely slows one — while "a fall through this
   * runs at 105 instead of 760" is the same obstacle on every device.
   */
  private stepHazards(dt: number): void {
    const p = this.player;
    let hold = Infinity;
    let lift = 0;
    let harm = false;
    let name = '';

    const look = (c: number, r: number): void => {
      const rule = hazardOf(this.grid.tile(c, r));
      if (!rule || !hazardOn(rule, c, r, this.time)) return;
      if (rule.hold !== undefined) hold = Math.min(hold, rule.hold);
      if (rule.lift !== undefined) lift = Math.max(lift, rule.lift);
      if (rule.harm) harm = true;
      name = materialOf(this.grid.tile(c, r))?.name ?? name;
    };

    const c0 = Math.floor(p.x / T.TILE);
    const c1 = Math.floor((p.x + p.w - 1) / T.TILE);
    const r0 = Math.floor(p.y / T.TILE);
    const r1 = Math.floor((p.y + p.h - 1) / T.TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) look(c, r);
    if (p.ground) {
      const rFeet = Math.floor((p.y + p.h) / T.TILE);
      for (let c = c0; c <= c1; c++) look(c, rFeet);
    }

    if (Number.isFinite(hold)) {
      // A cap, both ways sideways and downward only in the fall — climbing out
      // of a mud pot is meant to be possible, just not quick.
      if (p.vy > hold) p.vy = hold;
      p.vx = Math.max(-hold, Math.min(hold, p.vx));
    }
    /*
     * A column that has let you land has lost, and does not get a fresh burst.
     *
     * `liftHold` bounds how long a vent can push and `liftRest` stops a body
     * settled on its lip from refilling it every step — and seed 1205 reached
     * the same trap through a third door. It LANDS inside the column, bounces,
     * and the bounce arc keeps it clear for longer than `liftRest`, so every
     * bounce came off a full 2.2 s burst: the bot rode that loop from 974.5 m
     * to the end of its run.
     *
     * Spending the burst on contact closes the class rather than the case. It
     * cannot touch a player who never lands in a vent, and for one who does it
     * says the obvious thing: you are standing on the floor the column was
     * supposed to keep you off.
     */
    if (lift > 0 && p.ground) this.lifted = HAZARD.liftHold;

    if (lift > 0) {
      // It carries, then it gives out. Whatever is left of the burst is what
      // it can still push with, so the last of a column feels like the last
      // of it rather than switching off.
      this.lifted = Math.min(HAZARD.liftHold, this.lifted + dt);
      this.liftGap = 0;
      const left = 1 - this.lifted / HAZARD.liftHold;
      if (left > 0) p.vy = approach(p.vy, -lift * left, HAZARD.liftGrab, dt);
      /*
       * And a jet always leaves an empty player one round.
       *
       * Landing is the only thing that reloads the boots, and digging down is
       * the only thing that gets you to the ground — so a player who runs dry
       * inside a steam column can do neither, for ever. The bot found it as
       * four runs in three hundred that simply stopped: bobbing in a one-pixel
       * band at 2,383 m, `ammo=0`, thrown back up every time the column caught
       * them again. Two of the four happen without any boss involved at all,
       * so this is not the plating's bug — it is a hole the plating made
       * easier to fall into, because armour is somewhere to waste a magazine.
       *
       * A single round, and only at zero, so there is nothing here to farm:
       * enough to shoot the floor out and fall to a landing, which is where
       * the real reload is. The `liftHold` run-down was supposed to cover this
       * and does not — a body on the lip of a column leaves and re-enters
       * faster than the burst drains, which is the case its own comment
       * anticipates.
       */
      if (p.ammo === 0) p.ammo = 1;
    } else {
      // Out of it: the column refills twice as fast as it empties, so leaving
      // one and coming back is worth doing. But properly out of it — a body
      // settled on the lip of a column leaves it and re-enters every couple of
      // steps, and refilling on those would mean the burst never ran down.
      this.liftGap += dt;
      if (this.liftGap >= HAZARD.liftRest) this.lifted = Math.max(0, this.lifted - dt * 2);
    }
    if (harm) this.hurt(0, 'spike');

    // Announced on the way in, not on every frame spent inside.
    if (name !== this.inHazard) {
      this.inHazard = name;
      if (name) this.emit({ t: 'hazard', x: this.px, y: this.py, kind: name });
    }
  }

  /**
   * Everything the player's own body is touching comes apart.
   *
   * One cell of slack around the box, so a body pressed against a wall clears
   * it rather than grinding along it. Bedrock and the rest floor still hold —
   * being big is not being allowed everywhere, and a rest room you could
   * shoulder through would stop being a room.
   */
  private smash(): void {
    const p = this.player;
    // A whole cell of slack each way, counted in cells rather than pixels: a
    // 20 px body sits inside a 24 px column, so "two pixels out" is usually
    // still the same column and the wall it is pressed against never breaks.
    const c0 = Math.floor(p.x / T.TILE) - 1;
    const c1 = Math.floor((p.x + p.w - 1) / T.TILE) + 1;
    const r0 = Math.floor(p.y / T.TILE) - 1;
    const r1 = Math.floor((p.y + p.h - 1) / T.TILE) + 1;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (breakable(this.grid.tile(c, r))) this.damageTile(c, r, 255);
      }
    }
  }

  /**
   * The two rules that have to be checked rather than applied.
   *
   * The rest of `config/mounts.ts` is a multiplier read at the point it
   * matters. These two need to look at the world every step: a mole eats
   * whatever soil it is standing on, and a firefly lights whatever hidden
   * block it happens to be near.
   */
  private stepMount(): void {
    const m = this.mount;
    if (!m) return;
    const p = this.player;

    if (m.digs && p.ground) {
      // Only soil. Rock still stops you, which is what keeps a mole a change
      // of pace rather than an autopilot to the bottom of the zone.
      const r = Math.floor((p.y + p.h) / T.TILE);
      const c0 = Math.floor(p.x / T.TILE);
      const c1 = Math.floor((p.x + p.w - 1) / T.TILE);
      for (let c = c0; c <= c1; c++) {
        const tile = this.grid.tile(c, r);
        if (tile === DIRT || tile === PACKED) this.damageTile(c, r, 255);
      }
    }

    if (m.reveal) {
      /*
       * The block is NOT broken — it is pointed at.
       *
       * Opening it would hand over the prize for free and delete the thing a
       * hidden block is for. The light says where; the player still has to
       * spend a round on it. Each cell is announced once, or the sound would
       * fire 120 times a second while standing next to one.
       */
      const cr = Math.floor(this.px / T.TILE);
      const rr = Math.floor(this.py / T.TILE);
      for (let dr = -m.reveal; dr <= m.reveal; dr++) {
        for (let dc = -m.reveal; dc <= m.reveal; dc++) {
          const c = cr + dc;
          const r = rr + dr;
          if (this.grid.tile(c, r) !== HIDDEN) continue;
          const id = r * T.COLS + c;
          if (this.lit.has(id)) continue;
          this.lit.add(id);
          this.emit({ t: 'reveal', x: Run.cellX(c), y: Run.cellY(r) });
        }
      }
    }
  }

  /**
   * The biome's own rule, ticked once a step.
   *
   * Underwater the air runs out unless the player keeps finding bubbles; on
   * lava, standing still on hot rock costs a heart. Both exist to make the
   * player move differently in that biome rather than just look at a different
   * colour — which is the whole test GDD section 2 sets for a biome.
   */
  private stepBiomeRule(dt: number): void {
    const p = this.player;
    const special = this.biome.special;

    /*
     * Gills: the meter simply does not run. The eel turns up a zone before
     * the water does, so carrying one down is the reward for reading ahead.
     *
     * Nor does it run in the rest room. `hurt` already refuses there so the
     * meter could no longer kill anybody, but a player who left the room with
     * it sitting on empty would take a heart in the first two seconds of the
     * next zone — a rest that costs you a heart shortly afterwards is not a
     * rest. The room is a pocket of air, so it fills back up like the surface.
     */
    if (special === 'drowning' && !this.mount?.gills && this.phase !== 'resting') {
      p.air -= dt;
      if (p.air <= 0) {
        p.air = RULES.air.damageEvery;
        this.hurt(0, 'enemy');
      }
    } else if (p.air < p.airMax) {
      // Above water it comes back, so the meter never follows you out.
      p.air = Math.min(p.airMax, p.air + dt * 6);
    }

    // Same for the lava biome's burn timer: standing still is what it punishes,
    // and standing still is the whole of what the room is for.
    if (this.phase === 'resting') p.burn = 0;

    // A hot tile burns wherever it is. The lava chimney lays them; an ember
    // elite leaves one under its corpse in any biome. The tile is the rule.
    if (p.ground) {
      const r = Math.floor((p.y + p.h) / T.TILE);
      const c = Math.floor((p.x + p.w / 2) / T.TILE);
      if (this.grid.tile(c, r) === HOT) {
        p.burn += dt;
        if (p.burn >= RULES.burnGrace) {
          p.burn = 0;
          this.hurt(0, 'enemy');
        }
        return;
      }
    }
    if (p.burn > 0) p.burn = Math.max(0, p.burn - dt * 2);
  }

  private stepFuses(dt: number): void {
    if (this.fuses.length === 0) return;
    const going: Fuse[] = [];
    for (const f of this.fuses) {
      f.t -= dt;
      if (f.t > 0) going.push(f);
      else this.explode(f.c, f.r);
    }
    this.fuses = going.filter((f) => this.grid.tile(f.c, f.r) === TNT);
  }

  /**
   * Rock falling out of a broken boulder.
   *
   * It only threatens what is below it, never the player: GDD section 3.1
   * describes it as a way to crush enemies, and a hazard the player cannot see
   * coming from directly overhead would punish the one move the whole game is
   * built on.
   */
  private stepChunks(dt: number): void {
    if (this.chunks.length === 0) return;
    for (const k of this.chunks) {
      const cap = k.pierces ? RULES.spearFallMax : PLACEMENT.chunkFallMax;
      k.vy = Math.min(k.vy + T.G * dt, cap);
      k.y += k.vy * dt;

      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (Math.abs(e.x + e.w / 2 - k.x) < (e.w + k.w) / 2 && Math.abs(e.y + e.h / 2 - k.y) < (e.h + k.h) / 2) {
          this.damage(e, k.pierces ? RULES.spearDamage : PLACEMENT.chunkDamage, k.x, k.y);
          this.emit({ t: 'crush', x: k.x, y: k.y });
          // A falling spear runs the whole column through — GDD section 2
          // calls a stalactite dropped onto a queue of enemies a free combo.
          if (!k.pierces) {
            k.dead = true;
            break;
          }
        }
      }
      if (k.dead) continue;

      // Rock falling on the player is a real hazard — that is why an upgrade
      // exists to remove it. It only ever comes from something the player
      // broke, so it is always something they can see coming.
      if (!this.has('rockproof') && !this.mount?.armour &&
          Math.abs(this.px - k.x) < (this.player.w + k.w) / 2 &&
          Math.abs(this.py - k.y) < (this.player.h + k.h) / 2) {
        this.hurt(this.px < k.x ? -PROTO.hurtKnock : PROTO.hurtKnock, 'enemy');
        this.emit({ t: 'crush', x: k.x, y: k.y });
        k.dead = true;
        continue;
      }

      const r = Math.floor((k.y + k.h / 2) / T.TILE);
      const c = Math.floor(k.x / T.TILE);
      if (this.grid.solid(c, r)) {
        this.emit({ t: 'crush', x: k.x, y: k.y });
        k.dead = true;
      } else if (k.y > this.camY + T.H + PROTO.bulletCull) {
        k.dead = true;
      }
    }
    this.chunks = this.chunks.filter((k) => !k.dead);
  }

  private stepItems(dt: number): void {
    for (const it of this.items) {
      if (it.drift === true) {
        /*
         * A drifter ignores gravity and turns at anything solid, which is the
         * shaft walls most of the time and a shelf the rest. No damping: it
         * keeps the same speed forever, so a player can read where it will be
         * a second from now and aim their fall at it. Friction would make that
         * unreadable and, worse, would eventually park it against a wall.
         */
        it.x += it.vx * dt;
        const ahead = Math.floor((it.x + Math.sign(it.vx) * 7) / T.TILE);
        const row = Math.floor(it.y / T.TILE);
        if (this.grid.solid(ahead, row)) {
          it.x -= it.vx * dt;
          it.vx = -it.vx;
        }
      } else {
        it.vy += PROTO.itemG * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.vx *= 0.96;
        const r = Math.floor((it.y + 6) / T.TILE);
        const c = Math.floor(it.x / T.TILE);
        if (this.grid.solid(c, r)) {
          it.y = r * T.TILE - 6;
          it.vy = 0;
          it.vx *= 0.7;
        }
      }
      if (it.wait !== undefined && it.wait > 0) {
        it.wait -= dt;
        continue;
      }
      // A dung beetle rolls things toward itself, which is the answer to ice:
      // you cannot stop where you meant to, so the crystals come to you.
      const reach =
      PROTO.pickupRadius * (this.mount?.magnet ?? 1) * this.most((p) => p.magnet, 1);
      if (Math.hypot(this.px - it.x, this.py - it.y) < reach) {
        it.got = true;
        this.collect(it);
      }
    }
    this.items = this.items.filter((it) => !it.got && it.y < this.camY + T.H + 200);
  }

  private payReward(combo: number, x: number, y: number): void {
    const kind = rewardAt(combo);
    if (!kind) return;
    const p = this.player;
    if (kind === 'gems') this.addGems(PROTO.comboBonusGems);
    if (kind === 'ammo') {
      p.ammoBonus++;
      p.ammoMax++;
      p.ammo = p.ammoMax;
    }
    if (kind === 'heart') gainHeart(p);
    this.emit({ t: 'reward', x, y, kind, combo });
  }

  private collect(it: Item): void {
    const p = this.player;
    if (it.kind === 'gem') {
      this.addGems(PROTO.gemValue);
      if (this.has('crystalammo')) {
        p.ammo = Math.min(p.ammoMax, p.ammo + ZONE.crystalAmmoRounds);
      }
    }
    if (it.kind === 'heart') gainHeart(p);
    if (it.kind === 'ammo') refill(p);
    if (it.kind === 'mount' && it.mount) {
      // Taking one means giving up the other. That is the decision, and it is
      // made in the air with the water coming, which is the only place this
      // game makes decisions.
      if (this.mount) this.throwMount(false);
      this.mount = mountOf(it.mount);
      this.lit.clear();
      this.mountsRidden += 1;
      this.emit({ t: 'mount', x: it.x, y: it.y, id: it.mount });
      return;
    }
    if (it.kind === 'power' && it.power) {
      this.takePower(it.power);
      return;
    }
    if (it.kind === 'boon' && it.boon !== undefined && !this.upgrades.has(it.boon)) {
      // The same grant the rest room's card makes, so an upgrade behaves
      // identically however it was come by.
      this.upgrades.add(it.boon);
      this.applyUpgrade(it.boon);
      this.emit({ t: 'upgrade', id: it.boon });
    }
    if (it.kind === 'gun') {
      // The one on the pod, not a fresh roll: what you saw is what you get.
      this.gunKey = it.gun ?? this.rng.play.pick(GUN_KEYS.filter((k) => k !== this.gunKey));
      // The new gun brings its own magazine, but rounds earned at combo 15 are
      // the run's, not the gun's — losing them to a lucky ? box would punish
      // the player for picking up a reward.
      p.ammoMax = GUNS[this.gunKey].ammo + p.ammoBonus;
      refill(p);
    }
    this.emit({
      t: 'pickup', x: it.x, y: it.y, kind: it.kind,
      ...(it.gun ? { gun: it.gun } : {}),
    });
  }

  /**
   * Take a power-up.
   *
   * The ones with a clock start it, or restart it if the same one is already
   * running — a second star should feel like more star, not like nothing. The
   * ones without a clock either happen here and are gone (the yantra shoves
   * the water down) or wait at `Infinity` for whatever spends them.
   */
  private takePower(id: PowerId): void {
    this.powersTaken += 1;
    const power = powerOf(id);
    const p = this.player;
    /*
     * The ones that happen and are over.
     *
     * They must not land in `this.powers`: that map is what the status row
     * reads, and a bar showing "Heart Vessel" forever after the heart was
     * already given is a bar that lies about what is running. `push` was the
     * first of these and the three survival buffs are the rest.
     */
    let instant = power.push !== undefined;
    if (power.push !== undefined) {
      // Straight down, and never upward: a player who is already far ahead
      // keeps the lead they earned, exactly as the rest room does.
      this.waterY = Math.min(this.waterY, p.y - T.H * power.push);
    }
    if (power.vessel !== undefined) {
      instant = true;
      // A bigger bar, and filled: a raised ceiling you then have to go and
      // fill is a reward you feel two minutes later, or never.
      p.heartsMax = Math.min(T.HEARTS_MAX, p.heartsMax + power.vessel);
      p.hearts = Math.min(p.heartsMax, p.hearts + power.vessel);
    }
    if (power.mend !== undefined) {
      instant = true;
      p.hearts = Math.min(p.heartsMax, p.hearts + power.mend);
    }
    if (power.ward !== undefined) {
      instant = true;
      // The same counter the shop's shield fills. "A hit that costs no heart"
      // is one idea and it should stay one number, however it was come by.
      this.shield += power.ward;
    }
    if (!instant) this.powers.set(id, power.seconds > 0 ? power.seconds : Infinity);
    this.emit({
      t: 'power', x: this.px, y: this.py, id, seconds: power.seconds,
    });
  }

  /**
   * Put the green depth's soil back where it was.
   *
   * Never into the player, and never into a cell something else has since
   * filled: a block that grew back inside a body would be a death nobody could
   * see coming, and this depth is meant to make you keep moving, not to kill
   * you for standing still in the wrong pixel.
   */
  private stepRegrow(): void {
    if (this.regrow.length === 0) return;
    const p = this.player;
    let kept = 0;
    for (const cell of this.regrow) {
      if (this.time < cell.at) {
        this.regrow[kept++] = cell;
        continue;
      }
      if (this.grid.tile(cell.c, cell.r) !== EMPTY) continue;
      const x = Run.cellX(cell.c);
      const y = Run.cellY(cell.r);
      const clear =
        p.x + p.w <= x - T.TILE / 2 || p.x >= x + T.TILE / 2 ||
        p.y + p.h <= y - T.TILE / 2 || p.y >= y + T.TILE / 2;
      if (!clear) {
        // Occupied. Try again next step rather than dropping it, so the soil
        // closes the moment the player is out of the way.
        this.regrow[kept++] = cell;
        continue;
      }
      this.grid.set(cell.c, cell.r, cell.tile);
      this.emit({ t: 'regrow', x, y });
    }
    this.regrow.length = kept;
  }

  /** Count the clocks down, and say when one runs out. */
  private stepPowers(dt: number): void {
    if (this.powers.size === 0) return;
    for (const [id, left] of this.powers) {
      if (!Number.isFinite(left)) continue;
      const next = left - dt;
      if (next > 0) {
        this.powers.set(id, next);
        continue;
      }
      this.powers.delete(id);
      this.emit({ t: 'powerEnd', id });
    }
  }

  /** Drain the events collected since the last call. */
  drain(): RunEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }
}

export { BIGROCK, CRACKED, EMPTY, GEM, TNT };
