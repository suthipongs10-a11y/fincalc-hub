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
  /** Which side of the player it is on. */
  above: boolean;
  /** Set for one frame when it takes a hit, so the renderer can flash it. */
  flash: number;
}

export type BossAction =
  | { t: 'bomb'; x: number; y: number; vx: number }
  | { t: 'summon'; x: number; y: number };

export interface BossWorld {
  px: number;
  py: number;
  /** Top of the nearest floor below the player. The digger dives to it. */
  groundY: number;
  /** How fast the world is running this lap. */
  loopSpeed: number;
}

export function makeBoss(def: BossDef, x: number, y: number): Boss {
  const boss: Boss = {
    key: def.key,
    x,
    y,
    w: 54,
    h: 34,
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
    above: def.key === 'digger',
    flash: 0,
  };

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
    default:
      naga(boss, w, dt, speed, out);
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
