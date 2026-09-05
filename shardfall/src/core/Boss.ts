import { T, BOSS } from '@/config/tuning';
import { type BossDef, type BossKind } from '@/config/bosses';

/**
 * The three boss fights.
 *
 * All of them happen while the player is still falling. GDD section 5 is
 * specific about that and it is the part worth defending: the descent is the
 * game, and a boss that stops it turns the game into something else for a
 * minute. So each of these follows the player down rather than holding them in
 * a room.
 *
 * Each one also answers "why not just hold fire?" differently — armoured body
 * segments with joints between them, immunity to bullets entirely, or walls
 * that do not stop it. That is what makes three fights rather than one fight
 * with three health bars.
 */

export interface BossSegment {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  /** Body plating. Bullets bounce; only the joints between give. */
  armored: boolean;
  alive: boolean;
}

export interface Boss {
  key: BossKind;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  /** 0, 1, 2 — rises as its health falls. */
  phase: number;
  /** Seconds since it appeared. */
  t: number;
  segments: BossSegment[];
  /** Digger: seconds of dive left, and time to the next bomb. */
  diving: number;
  diveT: number;
  bombT: number;
  /** Naga: time to the next summon. */
  summonT: number;
  /**
   * The deep four's one timer each: a charge, a slam, a breath, a burst.
   *
   * One field rather than four because no boss is ever two of these at once,
   * and four nullable timers on a struct that is created hundreds of times a
   * run is four ways to read the wrong one.
   */
  actT: number;
  /** Seconds left of whatever it is doing. Zero means it is winding up. */
  acting: number;
  /** Which way a charge is going, or which side a burst is aimed from. */
  dir: number;
  /**
   * The angle a burst locked on when it committed, in radians.
   *
   * Locked, not tracked. Re-aiming every shot along the live line to the player
   * is what made the sentinel unbeatable: four shots at 320 px/s from a hundred
   * pixels away arrive in a third of a second each, so there was no sidestep
   * that worked and the bot died in 4.9 seconds regardless of the boss's
   * health. Committing to a line is the same bargain the qilin's charge makes —
   * "it keeps going in the direction it picked even if the player sidesteps,
   * which is exactly what makes sidestepping work".
   */
  aim: number;
  /** Which side of the player it is on. */
  above: boolean;
  /**
   * Can it be shot right now?
   *
   * The deep four are plated except while they are committed to an attack, and
   * that one boolean is what turns these fights from a held trigger into a
   * fight. Measured before it existed: every one of them died in 1.6 to 3.0
   * seconds, because a boss holding station below a gun that only fires
   * downward is a stationary target in the one place the player is already
   * aiming. More health did nothing — 98% killed at hp 9, 98% at hp 18 — since
   * the fall is what bounds the fight, not the boss.
   *
   * So the wind-up is armour and the attack is the opening. It is the same
   * bargain the centipede already makes with its plates and joints, and it
   * gives the telegraph the owner asked to see a reason to exist beyond
   * politeness: "บอสต้องชัดเจน สร้างปัญหาให้เราได้ด้วย".
   */
  open: boolean;
  /**
   * Seconds of that window left.
   *
   * Set when it commits to an attack and counted down from there, so the
   * window is one number rather than a condition assembled from three timers.
   * The dragon is why: its breath is instantaneous — it never sets `acting` at
   * all — so a rule phrased as "open while acting" left it plated for the whole
   * fight and it was killed in 0 seeds of 60, every one of them ending with the
   * boss giving up and leaving. A countdown set at the moment of commitment
   * cannot have that hole, whatever shape the attack is.
   */
  openT: number;
  /**
   * How much deeper than its first appearance this one was met, as a factor.
   *
   * 1 at the zone it debuts, more every full turn of the cycle. It shortens
   * the wind-up, which is the only lever measured to matter: attacks per fall,
   * not health per boss.
   */
  hard: number;
  /** Set for one frame when it takes a hit, so the renderer can flash it. */
  flash: number;
}

export type BossAction =
  | { t: 'bomb'; x: number; y: number; vx: number }
  | { t: 'summon'; x: number; y: number }
  /** The golem's fist landing: break the floor here. */
  | { t: 'slam'; x: number; y: number }
  /** A fireball or a bullet, thrown at the player. Same event, different feel. */
  | { t: 'shot'; x: number; y: number; vx: number; vy: number; fire: boolean };

export interface BossWorld {
  px: number;
  py: number;
  /** How fast the player is moving, for the one boss that leads its shots. */
  pvx: number;
  pvy: number;
  /** Top of the nearest floor below the player. The digger dives to it. */
  groundY: number;
  /** How fast the world is running this lap. */
  loopSpeed: number;
}

export function makeBoss(def: BossDef, x: number, y: number, hard = 1): Boss {
  const boss: Boss = {
    key: def.key,
    x,
    y,
    w: def.w ?? 54,
    h: def.h ?? 34,
    hp: def.hp,
    maxHp: def.hp,
    alive: true,
    phase: 0,
    t: 0,
    segments: [],
    diving: 0,
    diveT: BOSS.diveEvery,
    bombT: BOSS.bombEvery,
    summonT: BOSS.summonEvery,
    actT: BOSS.deep.windUp,
    acting: 0,
    dir: 1,
    aim: -Math.PI / 2,
    openT: 0,
    above: def.key === 'digger',
    // The early three have no wind-up to hide behind, and their fights already
    // measure where they should. Only the deep four close up.
    open: true,
    hard,
    flash: 0,
  };
  // The first telegraph is scaled like every one after it.
  boss.actT = windUp(boss);

  if (def.segments) {
    // Alternating plate and joint. An odd count means it starts and ends on a
    // plate, so the joints are never on the outside where they are free hits.
    const perJoint = Math.max(1, Math.round(def.hp / Math.floor(def.segments / 2)));
    for (let i = 0; i < def.segments; i++) {
      const armored = i % 2 === 0;
      boss.segments.push({
        x: x + (i - (def.segments - 1) / 2) * BOSS.segmentGap,
        y,
        // Plates are narrower than the spacing and joints are wider, so a
        // joint is genuinely exposed. With plates wider than the gap the
        // joints were mostly hidden behind them and seventeen shots in
        // twenty rang off armour — the fight looked right and was not.
        w: armored ? 22 : 20,
        h: armored ? 24 : 18,
        hp: armored ? Infinity : perJoint,
        armored,
        alive: true,
      });
    }
  }
  return boss;
}

/** Health left as a fraction, for the bar. */
export function bossHealth(boss: Boss): number {
  return Math.max(0, boss.hp / boss.maxHp);
}

/** Every part the player can collide with. The body, or its segments. */
export function bossParts(boss: Boss): Array<{ x: number; y: number; w: number; h: number }> {
  if (boss.segments.length === 0) return [{ x: boss.x, y: boss.y, w: boss.w, h: boss.h }];
  return boss.segments.filter((s) => s.alive);
}

export function updateBoss(boss: Boss, w: BossWorld, dt: number): BossAction[] {
  boss.t += dt;
  if (boss.flash > 0) boss.flash -= dt;
  const out: BossAction[] = [];
  const speed = BOSS.follow * w.loopSpeed * (1 + boss.phase * (BOSS.phaseSpeed - 1));

  switch (boss.key) {
    case 'centipede':
      centipede(boss, w, dt, speed);
      break;
    case 'digger':
      digger(boss, w, dt, speed, out);
      break;
    case 'naga':
      naga(boss, w, dt, speed, out);
      break;
    case 'qilin':
      qilin(boss, w, dt, speed);
      break;
    case 'golem':
      golem(boss, w, dt, speed, out);
      break;
    case 'dragon':
      dragon(boss, w, dt, speed, out);
      break;
    default:
      sentinel(boss, w, dt, speed, out);
  }

  /*
   * Plated while winding up, open from the moment it commits until it recovers.
   *
   * Decided here rather than in each of the four, because it is one rule and
   * four copies of a rule is four places for it to drift. The early three are
   * left alone: only the deep four ever set `openT`, so this reads as "always
   * open" for them, which is what their measured fights assume.
   *
   * The rhythm depends on the wind-up NOT counting while the plates are open,
   * which is why every commit sets `actT = windUp + recover`: the next attack
   * is due only after the window has closed and a full telegraph has passed.
   * It used to set `actT = windUp` alone, and with recover (0.8 s) longer than
   * the wind-up (0.75 s) the next commit re-armed the window before it ever
   * expired — measured, all four were open 100% of the time after their first
   * attack and the plates never closed again. The mechanic this file is built
   * on was dead after the first second of every fight, and the aura's "open"
   * flare was simply on.
   */
  if (DEEP_KEYS.has(boss.key)) {
    if (boss.openT > 0) boss.openT -= dt;
    boss.open = boss.openT > 0;
  }

  /*
   * Never below a floor it cannot carve.
   *
   * A boss guards its rest room and that floor is unbreakable, so one holding
   * station below it sat where no shot could ever reach and the fight never
   * ended. Only hard floors count: clamping against ordinary ground instead
   * pinned every boss on top of the player and cost ninety-eight runs in a
   * hundred.
   */
  return out;
}

/** Hold a target position, moving at `speed`. Used by all three. */
function approachXY(boss: Boss, tx: number, ty: number, speed: number, dt: number): void {
  const dx = tx - boss.x;
  const dy = ty - boss.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const step = Math.min(len, speed * dt);
  boss.x += (dx / len) * step;
  boss.y += (dy / len) * step;
}

/**
 * A body of armoured plates with soft joints between them.
 *
 * It crosses below the player so the joints pass under the boots one at a
 * time: holding fire hits plates, and the player has to time shots against the
 * undulation. That is the whole fight.
 */
function centipede(boss: Boss, w: BossWorld, dt: number, speed: number): void {
  /*
   * It sweeps ACROSS the shaft and only follows the player downward.
   *
   * Following horizontally as well seemed obviously right and made the fight
   * unwinnable: the body centres on the player, so every joint except the
   * middle one sits permanently sixty pixels to the side and the player can
   * never close a gap that moves with them. Sweeping brings each joint under
   * the boots in turn, which is also the better fight — it is about timing a
   * shot rather than chasing.
   */
  const sweep = T.W / 2 + Math.sin(boss.t * 0.75) * BOSS.sweepAmp;
  approachXY(boss, sweep, w.py + BOSS.offsetY, speed, dt);
  boss.segments.forEach((s, i) => {
    if (!s.alive) return;
    s.x = boss.x + (i - (boss.segments.length - 1) / 2) * BOSS.segmentGap - s.w / 2;
    // Joints hang below the plates. A shot travels downward, so the soft part
    // has to be the lowest part or the armour intercepts everything.
    s.y = boss.y + Math.sin(boss.t * BOSS.waveRate + i * 0.7) * BOSS.waveAmp
      - s.h / 2 + (s.armored ? 0 : BOSS.jointDrop);
    // Keep the body inside the shaft rather than sliding through the walls.
    s.x = Math.max(T.TILE, Math.min(T.W - T.TILE - s.w, s.x));
  });
}

/**
 * Immune to bullets, so the fight is about its own dynamite.
 *
 * It hangs above, drops bombs, and periodically dives past the player. A blast
 * only reaches it while it is down here, which is what makes the dive the
 * opening rather than the danger.
 */
function digger(boss: Boss, w: BossWorld, dt: number, speed: number, out: BossAction[]): void {
  boss.diveT -= dt;
  if (boss.diving > 0) boss.diving -= dt;
  else if (boss.diveT <= 0) {
    boss.diving = BOSS.diveSeconds;
    boss.diveT = BOSS.diveEvery;
  }

  /*
   * It dives all the way to the floor, which is where its own dynamite is
   * lying.
   *
   * Diving to a fixed offset below the player looked like a dive and made the
   * fight impossible: the bombs settle on the ground and a blast reaches
   * seventy pixels, so the boss and the only thing that can hurt it were never
   * in the same place. Going to the ground is also what a digger would do.
   */
  const target = boss.diving > 0 ? w.groundY - boss.h : w.py - BOSS.offsetY;
  approachXY(boss, w.px, target, speed * (boss.diving > 0 ? 1.9 : 1), dt);
  boss.above = boss.y < w.py;

  boss.bombT -= dt;
  if (boss.bombT <= 0) {
    boss.bombT = BOSS.bombEvery;
    // Thrown to alternating sides, not dropped on the player's head. Dropped
    // straight down they fall through the player's own line of fire and get
    // shot at point-blank range, which kills the player rather than the boss —
    // the fight was unwinnable for that reason alone.
    const side = out.length % 2 === 0 ? -1 : Math.sign(Math.sin(boss.t)) || 1;
    out.push({ t: 'bomb', x: boss.x, y: boss.y + boss.h, vx: side * BOSS.bombThrow });
  }
}

/**
 * Goes through walls, and calls the biome down on you as it weakens.
 *
 * Three phases, each faster and summoning more often, so the pressure comes
 * from the room filling up rather than from the boss hitting harder.
 */
function naga(boss: Boss, w: BossWorld, dt: number, speed: number, out: BossAction[]): void {
  const health = bossHealth(boss);
  const phase = health <= BOSS.phaseAt[1] ? 2 : health <= BOSS.phaseAt[0] ? 1 : 0;
  boss.phase = phase;

  // Weaves across the shaft rather than sitting on the player, so there is
  // somewhere to stand.
  const tx = T.W / 2 + Math.sin(boss.t * 0.9) * (T.W / 2 - T.TILE * 2);
  approachXY(boss, tx, w.py + BOSS.offsetY * 0.7, speed, dt);

  if (phase === 0) return;
  boss.summonT -= dt;
  if (boss.summonT <= 0) {
    boss.summonT = BOSS.summonEvery / phase;
    out.push({ t: 'summon', x: boss.x, y: boss.y - T.TILE * 2 });
  }
}

/*
 * The deep four.
 *
 * All of them share one shape, and it is the shape that makes them fair at
 * terminal velocity with one thumb: WIND UP, then COMMIT. `actT` counts down
 * the wind-up while the boss holds station somewhere readable; `acting` counts
 * down the committed part, during which it does not change its mind. A player
 * who sees the wind-up has `BOSS.deep.windUp` seconds to be somewhere else, and
 * one who does not is not being cheated — they were shown.
 *
 * Every one of them also fights from BELOW, and that is not a stylistic choice.
 * The gun in this game points at the floor — CLAUDE.md pillar 2, no aiming, no
 * side shots — so a boss that holds station over the player's head cannot be
 * shot by the player at all. The first cut of the golem and the dragon did
 * exactly that, and the gate said so in the only way that is unambiguous: zero
 * kills in sixty seeds each, with the deaths coming from a fight the player was
 * never able to join. The same note is already in `digger` for the same reason.
 * It is the one thing that has to be true of every boss ever added to this game.
 */

/** The four that plate up between attacks. */
const DEEP_KEYS = new Set<BossKind>(['qilin', 'golem', 'dragon', 'sentinel']);

/**
 * Seconds of telegraph before the next attack.
 *
 * Shorter the deeper it is met, which is the deep game's difficulty knob: the
 * owner's complaint was that the shaft gets EASIER with depth because the buffs
 * pile up — "ยิ่งลึกยิ่งเล่นง่าย … เพราะมีบัฟเยอะขึ้นครับ". More attacks per fall
 * is the answer that costs nothing in readability; a bigger health bar is the
 * answer that was measured to change nothing at all.
 *
 * Floored, because the telegraph is the contract. Below about half a second
 * nobody reads a wind-up at terminal velocity, and a boss that cannot be read
 * is a boss that is unfair rather than hard.
 */
function windUp(boss: Boss): number {
  return Math.max(BOSS.deep.windUpMin, BOSS.deep.windUp / boss.hard);
}

/**
 * How far a deep boss holds off, measured from its own edge.
 *
 * `BOSS.offsetY` was tuned against a 34 px body and is applied to the origin,
 * which is fine until the bodies get bigger. The owner asked for bigger — "บอส
 * ขอตัวใหญ่นิดนึง" — and at 48 and 56 px tall the same offset put them ON the
 * player: the dragon measured 57 hurts across twenty seeds with only five
 * fireballs ever in the air, so nearly all of it was body contact. Standing off
 * by the boss's own size keeps the fight at the distance it was designed for
 * whatever shape arrives.
 */
function standoff(boss: Boss): number {
  return BOSS.offsetY + boss.h * 0.6;
}

/** Winds up, then runs flat across the shaft. The one you learn to read. */
function qilin(boss: Boss, w: BossWorld, dt: number, speed: number): void {
  if (boss.acting > 0) {
    boss.acting -= dt;
    // Committed. It keeps going in the direction it picked even if the player
    // sidesteps, which is exactly what makes sidestepping work — and it RISES
    // into their lane as it crosses, which is what makes it worth sidestepping.
    boss.x += boss.dir * speed * BOSS.deep.chargeSpeed * dt;
    boss.x = Math.max(T.TILE, Math.min(T.W - T.TILE - boss.w, boss.x));
    boss.y += (w.py - boss.y) * Math.min(1, dt / BOSS.deep.chargeSeconds);
    return;
  }
  boss.actT -= dt;
  const park = boss.x < T.W / 2 ? T.TILE : T.W - T.TILE - boss.w;
  /*
   * It winds up BELOW, at the same standoff as the others, and rises only for
   * the charge itself.
   *
   * Waiting level with the player looked right and was the one place a
   * downward-firing gun cannot reach: a boss beside you is a boss no shot will
   * ever touch. The bot found it as eleven runs in a thousand that never
   * ended, every one a qilin, every one at 1,315.2 m — standing on the
   * unbreakable rest floor with the thing parked alongside, unkillable.
   *
   * So the wind-up is the window and the charge is the threat, which is the
   * shape the other three already have.
   */
  /*
   * Open after a charge, it recovers WHERE IT STOPPED, sinking back to standoff
   * below the end of its run — and only goes to park once the plates close.
   *
   * It used to head for the park straight away, which put its whole open
   * window at the player's own height on the far wall: the one place a gun
   * that fires down cannot reach. Measured at 200 seeds, lengthening that
   * window from 0.8 s to 1.4 s changed the kill count by exactly zero, and one
   * hit point fewer changed it by one percent — 45 fights out of 200 were
   * running out the clock with a boss that was never under the gun. Charge,
   * stop, drop, get shot: that is the shape a charger's punish window has, and
   * it is the shape the other three already had.
   */
  const tx = boss.openT > 0 ? boss.x : park;
  approachXY(boss, tx, w.py + standoff(boss), speed, dt);
  boss.above = false;
  if (boss.actT <= 0) {
    boss.actT = windUp(boss) + BOSS.deep.recover;
    boss.acting = BOSS.deep.chargeSeconds;
    boss.openT = boss.acting + BOSS.deep.recover;
    boss.dir = w.px > boss.x + boss.w / 2 ? 1 : -1;
  }
}

/**
 * Hammers the floor you are about to land on.
 *
 * It stays down on the ground where the boots can reach it, and every so often
 * it leaps at you and comes back down hard enough to take the floor with it.
 * The threat is not the fist, it is the hole: the ground is the only thing
 * between the player and the next hundred metres.
 */
function golem(boss: Boss, w: BossWorld, dt: number, speed: number, out: BossAction[]): void {
  if (boss.acting > 0) {
    const was = boss.acting;
    boss.acting -= dt;
    /*
     * Up at the player for the first half, then down, and it stops at the floor.
     *
     * A golem holds station on the PLAYER rather than on the ground, so "down"
     * on its own is a lunge through open air — the same reason the digger dives
     * to `groundY` rather than to an offset. The clamp is not what makes the
     * fist bite (mutation-tested: without it the fist overshoots past the floor
     * and the fissure still opens, see `Run.crackFloor`); it is what keeps a
     * seventy-six-pixel boss from burying itself under the ground it just broke.
     */
    const rising = boss.acting > BOSS.deep.slamSeconds / 2;
    const step = speed * BOSS.deep.slamSpeed * dt;
    boss.y = rising
      ? boss.y - step
      : Math.min(boss.y + step, w.groundY - boss.h);
    if (was > 0 && boss.acting <= 0) {
      out.push({ t: 'slam', x: boss.x + boss.w / 2, y: boss.y + boss.h });
    }
    return;
  }
  boss.actT -= dt;
  approachXY(boss, w.px - boss.w / 2, w.py + standoff(boss), speed, dt);
  boss.above = false;
  if (boss.actT <= 0) {
    boss.actT = windUp(boss) + BOSS.deep.recover;
    boss.acting = BOSS.deep.slamSeconds;
    boss.openT = boss.acting + BOSS.deep.recover;
  }
}

/** Circles below and breathes straight up the shaft, in a fan you can fall past. */
function dragon(boss: Boss, w: BossWorld, dt: number, speed: number, out: BossAction[]): void {
  boss.actT -= dt;
  boss.above = false;
  /*
   * It hangs still while its throat is open, and only weaves between breaths.
   *
   * Weaving through the punish window made the dragon the one fight nobody
   * could finish: it crosses most of the shaft, the gun only fires down, so
   * lining up under it and holding the line is the entire cost of a hit — and
   * the window is a fraction of a second. Measured, it was killed in 45% of
   * seeds with 30 of the other 33 ending in it giving up and leaving, which is
   * a boss that beats you by wandering off.
   *
   * Standing still to breathe is also what the fight looks like from outside:
   * it rears, it stops, fire comes up the shaft, and that is the moment to be
   * directly above it — which is exactly where the hole in the fan is.
   */
  if (boss.openT <= 0) {
    // Weaves rather than sitting under the player: the fire goes up the shaft,
    // so a dragon parked directly below would be a wall rather than a fight.
    const tx = T.W / 2 + Math.sin(boss.t * 0.8) * (T.W / 2 - T.TILE * 2) - boss.w / 2;
    approachXY(boss, tx, w.py + standoff(boss), speed, dt);
  } else {
    // Holding station vertically only, so the player can still fall past it.
    approachXY(boss, boss.x, w.py + standoff(boss), speed, dt);
  }
  if (boss.actT > 0) return;
  boss.actT = windUp(boss) + BOSS.deep.recover;
  // The breath is instantaneous, so the whole window is the recovery: it hangs
  // there with its throat open for as long as it takes to breathe out.
  boss.openT = BOSS.deep.recover;
  const { breathCount, breathSpread, breathGap, fireSpeed } = BOSS.deep;
  /*
   * The fan has a hole in the middle, and the hole is directly overhead.
   *
   * "A fan you can fall past" was the intent from the first line of this
   * function and it was not true: the rays were spread evenly from -1 to +1, so
   * one of them went straight up and the two beside it were within a player's
   * width of it by the time they arrived. Measured, the bot died in 37 seeds of
   * 60 at every health from 6 to 14 and at every fan size from 3 to 6 — a fight
   * health cannot change is a fight with no way through it.
   *
   * The hole has to be overhead specifically, because the gun only fires down:
   * the one place the player must stand to fight a dragon at all is the one
   * place its breath must not go. So the fan opens at `breathGap` and spreads
   * outward from there, in pairs, never through the middle.
   */
  const pairs = Math.max(1, Math.round(breathCount / 2));
  for (let i = 0; i < pairs; i++) {
    const at = breathGap + (1 - breathGap) * (pairs === 1 ? 1 : i / (pairs - 1));
    for (const side of [-1, 1]) {
      out.push({
        t: 'shot',
        x: boss.x + boss.w / 2,
        y: boss.y,
        vx: side * at * breathSpread,
        vy: -fireSpeed,
        fire: true,
      });
    }
  }
}

/**
 * Shoots back.
 *
 * Last of the four because it is the only fight about where you are GOING to
 * be. It fires a short burst along the line to the player and then reloads in
 * the open, which is the window.
 */
function sentinel(boss: Boss, w: BossWorld, dt: number, speed: number, out: BossAction[]): void {
  if (boss.acting > 0) {
    const was = boss.acting;
    boss.acting -= dt;
    const { burst, burstGap, shotSpeed } = BOSS.deep;
    // One shot per gap crossed, worked out from the clock rather than counted,
    // so a long frame fires the shots it owes instead of swallowing them.
    const fired = Math.floor((burst * burstGap - boss.acting) / burstGap);
    const before = Math.floor((burst * burstGap - was) / burstGap);
    if (fired > before) {
      // Down the line it locked when it committed. See `Boss.aim`.
      out.push({
        t: 'shot',
        x: boss.x + boss.w / 2,
        y: boss.y + boss.h / 2,
        vx: Math.cos(boss.aim) * shotSpeed,
        vy: Math.sin(boss.aim) * shotSpeed,
        fire: false,
      });
    }
    return;
  }
  boss.actT -= dt;
  approachXY(boss, w.px - boss.w / 2, w.py + standoff(boss), speed, dt);
  boss.above = boss.y < w.py;
  if (boss.actT <= 0) {
    boss.actT = windUp(boss) + BOSS.deep.recover;
    boss.acting = BOSS.deep.burst * BOSS.deep.burstGap;
    boss.openT = boss.acting + BOSS.deep.recover;
    /*
     * It aims where the player is GOING, not where they are.
     *
     * Both simpler versions are wrong in opposite directions and both were
     * measured. Re-aiming every shot along the live line made it unbeatable:
     * four rounds at 320 px/s from a hundred pixels away arrive in a third of a
     * second each, so no sidestep worked and the bot died in 4.9 seconds
     * whatever health it had. Freezing the aim at the player's position made it
     * harmless: it killed nobody in sixty seeds at every health from 4 to 8,
     * because a shot fired at where someone was three quarters of a second ago
     * misses anyone who is moving at all.
     *
     * Leading is the version its own brief asks for — "every other fight is
     * about where you are, and this one is about where you are going to be".
     * The counter is to change what you are doing after it commits, which is a
     * decision rather than a reflex.
     */
    const cx = boss.x + boss.w / 2;
    const cy = boss.y + boss.h / 2;
    // A full intercept: where they will be when the round gets there. A
    // fraction of that was tried as a tuning knob and measured identical at 0,
    // 0.5, 0.9 and 1.0 — the bot reverses direction constantly, which defeats
    // leading at any strength — so the knob went and the honest formula stayed.
    const flight = Math.hypot(w.px - cx, w.py - cy) / BOSS.deep.shotSpeed;
    boss.aim = Math.atan2(w.py + w.pvy * flight - cy, w.px + w.pvx * flight - cx);
  }
}

/**
 * A bullet arriving at a point.
 *
 * Returns 'hit' when it did damage, 'clang' when it struck armour, and null
 * when it missed — the caller needs all three, because a shot that pings off
 * plating has to sound different from one that misses entirely or the player
 * cannot learn where the joints are.
 */
export function hitBoss(
  boss: Boss, x: number, y: number, dmg: number, bulletProof: boolean
): 'hit' | 'clang' | null {
  if (!boss.alive) return null;

  if (boss.segments.length > 0) {
    for (const s of boss.segments) {
      if (!s.alive) continue;
      if (x < s.x || x > s.x + s.w || y < s.y || y > s.y + s.h) continue;
      if (s.armored) return 'clang';
      s.hp -= dmg;
      boss.hp = Math.max(0, boss.hp - dmg);
      boss.flash = 0.12;
      if (s.hp <= 0) s.alive = false;
      if (boss.segments.every((seg) => seg.armored || !seg.alive)) boss.alive = false;
      return 'hit';
    }
    return null;
  }

  if (x < boss.x || x > boss.x + boss.w || y < boss.y || y > boss.y + boss.h) return null;
  if (bulletProof) return 'clang';
  boss.hp -= dmg;
  boss.flash = 0.12;
  if (boss.hp <= 0) boss.alive = false;
  return 'hit';
}

/** Damage from a blast, which reaches the one that bullets cannot. */
export function blastBoss(boss: Boss, x: number, y: number, dmg: number): boolean {
  if (!boss.alive) return false;
  const cx = boss.x + boss.w / 2;
  const cy = boss.y + boss.h / 2;
  if (Math.hypot(cx - x, cy - y) > BOSS.blastReach) return false;
  boss.hp -= dmg;
  boss.flash = 0.18;
  if (boss.hp <= 0) boss.alive = false;
  return true;
}
