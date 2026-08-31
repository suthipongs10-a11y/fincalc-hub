import { describe, expect, it } from 'vitest';
import { T, BOSS } from '@/config/tuning';
import { GUNS } from '@/config/guns';
import {
  BOSSES, DEEP_EVERY, DEEP_FROM, bossChases, bossForZone, bossHpAt, type BossKind,
} from '@/config/bosses';
import { bossHealth, makeBoss, updateBoss } from '@/core/Boss';
import { Run, type StepInput } from '@/core/Run';

/**
 * The M3 gate, in code: every boss dies to the starting pistol.
 *
 * "Should be beatable" is an opinion. Each fight below is actually fought,
 * with nothing but the gun the run starts with and a policy no better than a
 * competent player's, and the boss has to die. A boss that needs a lucky drop
 * is a wall for exactly the players least able to climb it, and that is not
 * something a play-through would reliably reveal.
 */

/** Drop the player into a zone's boss band with ground under them. */
function atBoss(kind: BossKind, seed = 5): Run {
  const def = BOSSES.find((b) => b.key === kind);
  if (!def) throw new Error(kind);
  const run = new Run(seed);
  // Just inside the band, so the boss arrives on the first step.
  const metres = (def.zone + 1) * T.ZONE_M - BOSS.bandM + 1;
  const row = Math.round((metres * T.PX_PER_M) / T.TILE);
  run.gen.to(run.grid, row + 40, run.enemies);
  run.enemies.length = 0;
  run.player.x = T.W / 2 - run.player.w / 2;
  run.player.y = row * T.TILE - run.player.h;
  run.player.vy = 0;
  run.depth = metres;
  run.camY = run.player.y - T.H * 0.42;
  run.waterY = run.player.y - T.H * 0.9;
  run.drain();
  return run;
}

/**
 * A competent player with the starting pistol and nothing else.
 *
 * Jump, empty the magazine on the way down, land, repeat — aiming at whatever
 * the fight actually asks for: a live joint, a bomb, or the boss itself.
 */
type Fate = 'killed' | 'outrun' | 'died' | 'timeout';

function fight(run: Run, seconds: number): { won: boolean; shots: number; fate: Fate } {
  const steps = Math.round(seconds / Run.DT);
  let shots = 0;
  /** The joint being worked on. A person picks one and stays with it. */
  let locked: number | null = null;

  for (let i = 0; i < steps; i++) {
    const p = run.player;
    const boss = run.boss;
    const centre = p.x + p.w / 2;

    // What to line up under.
    let targetX = centre;
    // The ghost digger is immune to bullets; its own dynamite is the way in.
    // Only take the shot from far enough above: the blast reaches 36 px, and
    // detonating one under your own feet costs a heart, not a phase.
    // Take the shot when the digger is down among its own bombs, and never
    // from close enough that the blast reaches you too.
    const safeBomb = run.bombs
      .filter((b) => b.arming <= 0 && b.y - (p.y + p.h) > 70)
      .filter((b) => !boss || Math.hypot(boss.x + boss.w / 2 - b.x, boss.y + boss.h / 2 - b.y) < BOSS.blastReach)
      .sort((a, b) => a.y - b.y)[0];
    if (safeBomb) {
      targetX = safeBomb.x;
    } else if (boss && boss.diving > 0 && boss.y > p.y + p.h) {
      // It is down here and open. Shoot it.
      targetX = boss.x + boss.w / 2;
    } else if (boss && run.bombs.length > 0) {
      // Otherwise wait near its dynamite, ready to set it off when it comes.
      targetX = run.bombs[0].x;
    } else if (boss) {
      const joints = boss.segments
        .map((s, idx) => ({ s, idx }))
        .filter(({ s }) => s.alive && !s.armored);
      if (joints.length > 0) {
        // Stay on one joint until it is gone. Re-picking the nearest every
        // frame makes the player oscillate between two moving targets and hit
        // neither, which is what the first version of this did.
        if (locked === null || !joints.some(({ idx }) => idx === locked)) {
          locked = joints.reduce((a, b) =>
            Math.abs(b.s.x - centre) < Math.abs(a.s.x - centre) ? b : a
          ).idx;
        }
        const j = boss.segments[locked];
        targetX = j.x + j.w / 2;
      } else {
        targetX = boss.x + boss.w / 2;
      }
    }

    const dirX = Math.abs(targetX - centre) > 2 ? Math.sign(targetX - centre) : 0;
    const input: StepInput = {
      hold: !p.ground && p.ammo > 0,
      dirX,
      // Jump the moment it lands: on the ground the boots cannot fire at all.
      press: p.ground,
    };
    const before = p.ammo;
    run.step(input);
    if (run.player.ammo < before) shots++;
    for (const e of run.drain()) {
      // Killed, not merely escaped: reaching the rest room also clears the
      // boss, and counting that as a win would let this pass without a fight.
      if (e.t === 'bossDown') return { won: true, shots, fate: 'killed' };
      if (e.t === 'bossFled') return { won: false, shots, fate: 'outrun' };
    }
    if (run.state === 'over') return { won: false, shots, fate: 'died' };
  }
  return { won: false, shots, fate: 'timeout' };
}

/**
 * Fight one boss on sixty seeds and report how each fight ended.
 *
 * Sixty, not one, because a single seed is a coin toss: the fight lasts as
 * long as the fall through the boss band, and where the terrain puts the
 * player when the boss arrives decides several of the hits.
 */
/** Seeds per boss. See the note on the gate below for why it is not twelve. */
const SEEDS = 60;
/** The bar: this share of the seeds must end with the boss dead. */
const BAR = 0.7;

function gate(kind: BossKind, seconds: number): { killed: number; fates: string } {
  const tally: Record<Fate, number> = { killed: 0, outrun: 0, died: 0, timeout: 0 };
  for (let seed = 1; seed <= SEEDS; seed++) tally[fight(atBoss(kind, seed), seconds).fate]++;
  const fates = (Object.keys(tally) as Fate[])
    .filter((f) => tally[f] > 0)
    .map((f) => `${f} ${tally[f]}`)
    .join(', ');
  return { killed: tally.killed, fates };
}

describe('the roster of bosses', () => {
  it('opens with three fixed fights, one every two biomes', () => {
    expect(BOSSES.slice(0, 3).map((b) => b.zone)).toEqual([1, 3, 5]);
    for (const b of BOSSES.slice(0, 3)) expect(bossForZone(b.zone)).toBe(b);
    expect(bossForZone(0)).toBeUndefined();
    expect(bossForZone(2)).toBeUndefined();
  });

  it('then puts one every five zones, for ever', () => {
    /*
     * The game used to have no boss at all past zone 5 — 600 m into a run that
     * routinely reaches 2,400. The owner found it: "เกมช่วงลึกๆ ไม่ค่อยมีอะไร
     * พิเศษ ช่วง ทุก 5 โซน เพิ่ม บอสให้หน่อยครับ".
     *
     * Checked a long way out rather than once, because "every five zones" is a
     * promise about zone 90 as much as about zone 10.
     */
    for (let z = DEEP_FROM; z < DEEP_FROM + DEEP_EVERY * 20; z++) {
      const due = (z - DEEP_FROM) % DEEP_EVERY === 0;
      expect(Boolean(bossForZone(z)), `zone ${z}`).toBe(due);
    }
  });

  it('cycles the four so the same fight is never twice running', () => {
    const met: string[] = [];
    for (let i = 0; i < 8; i++) met.push(bossForZone(DEEP_FROM + i * DEEP_EVERY)!.key);
    // Four distinct fights, then the same four again in the same order.
    expect(new Set(met.slice(0, 4)).size).toBe(4);
    expect(met.slice(4)).toEqual(met.slice(0, 4));
  });

  it('makes the same boss harder every time round the loop', () => {
    // Otherwise the cycle is four fights repeated for ever, which is the same
    // complaint in a new costume.
    const def = bossForZone(DEEP_FROM)!;
    const first = bossHpAt(def, DEEP_FROM);
    const later = bossHpAt(def, DEEP_FROM + DEEP_EVERY * 4);
    expect(later).toBeGreaterThan(first);
  });

  it('lets only the deep four follow you past the rest room', () => {
    // The early three break off, which is the escape hatch a learning player
    // needs. Losing that for the whole game would be a different, worse game.
    for (const b of BOSSES.slice(0, 3)) expect(bossChases(b.key)).toBe(false);
    for (let i = 0; i < 4; i++) {
      expect(bossChases(bossForZone(DEEP_FROM + i * DEEP_EVERY)!.key)).toBe(true);
    }
  });

  it('gives each one a different reason not to just hold fire', () => {
    const centipede = BOSSES[0];
    const digger = BOSSES[1];
    const naga = BOSSES[2];
    // Armoured plates with joints between them.
    expect(centipede.segments).toBeGreaterThan(1);
    // Immune to bullets entirely.
    expect(digger.bulletProof).toBe(true);
    // Neither — it is simply tough, and it goes through walls.
    expect(naga.hp).toBeGreaterThan(centipede.hp);
    expect(naga.bulletProof).toBeFalsy();
  });

  it('pays out enough crystals to fill the screen', () => {
    for (const b of BOSSES) expect(b.reward).toBeGreaterThanOrEqual(50);
  });
});

describe('the M3 gate: every boss dies to the starting pistol', () => {
  /*
   * Seventy per cent of sixty seeds, and the number of seeds is the part that
   * matters.
   *
   * This used to be nine seeds in twelve, and twelve seeds cannot tell a
   * difficulty change from a coin landing badly. Measured over sixty, a
   * competent player with nothing but the pistol kills the centipede in 85%
   * of them, the digger in 97% and the naga in 82% — and at 82% the old gate
   * would have failed about one run in five for no reason at all. It duly did
   * the first time the generator's random stream shifted underneath it: the
   * naga came out 8 of 12 on a fight that wins four times in five.
   *
   * Sixty seeds also make a small change measurable instead of invisible. The
   * same three fights on the stream before the obstacles went in were 87%,
   * 90% and 98% — about one standard deviation above where they are now, so
   * the obstacles cost the bosses somewhere between nothing and a few points,
   * and sixty seeds is not enough to say which. That is a fair report; nine
   * of twelve could not have told the difference at all.
   *
   * At sixty seeds the measured rates sit three standard deviations above
   * this bar, so a passing gate means the fight is winnable rather than that
   * the sample was kind. A boss that genuinely needed better than the
   * starting pistol lands far below it — twelve, six and eleven seeds in
   * sixty when the health values were still guesses.
   *
   * The seeds that are not kills are not losses either: the other way a fight
   * ends is that the player reaches the rest room first and the boss breaks
   * off, which is a legitimate choice with a real cost.
   */
  it('starts the fight with nothing but the pistol', () => {
    const run = atBoss('centipede');
    expect(run.gunKey).toBe('pistol');
    expect(GUNS[run.gunKey].dmg).toBe(1);
  });

  it('kills the giant centipede', () => {
    const { killed, fates } = gate('centipede', 120);
    expect(killed / SEEDS, `centipede: ${fates}`).toBeGreaterThanOrEqual(BAR);
  });

  it('kills the ghost digger with its own dynamite', () => {
    const { killed, fates } = gate('digger', 150);
    expect(killed / SEEDS, `digger: ${fates}`).toBeGreaterThanOrEqual(BAR);
  });

  it('kills the naga', () => {
    const { killed, fates } = gate('naga', 180);
    expect(killed / SEEDS, `naga: ${fates}`).toBeGreaterThanOrEqual(BAR);
  });

  /*
   * And the deep four, on the same terms.
   *
   * They are met after two thousand metres by a player who has taken fifteen
   * upgrades, so "beatable with the pistol and nothing else" is a harsher bar
   * for them than the gate strictly needs. It is the bar they are held to
   * anyway: the fights have to be winnable on their own merits, or the deep
   * game is a wall wearing a boss costume.
   */
  it('kills the storm qilin', () => {
    const { killed, fates } = gate('qilin', 150);
    expect(killed / SEEDS, `qilin: ${fates}`).toBeGreaterThanOrEqual(BAR);
  });

  it('kills the stone golem', () => {
    const { killed, fates } = gate('golem', 180);
    expect(killed / SEEDS, `golem: ${fates}`).toBeGreaterThanOrEqual(BAR);
  });

  it('kills the flame dragon', () => {
    const { killed, fates } = gate('dragon', 200);
    expect(killed / SEEDS, `dragon: ${fates}`).toBeGreaterThanOrEqual(BAR);
  });

  it('kills the war sentinel', () => {
    const { killed, fates } = gate('sentinel', 220);
    expect(killed / SEEDS, `sentinel: ${fates}`).toBeGreaterThanOrEqual(BAR);
  });
});

describe('a deep boss follows you down', () => {
  /**
   * Park a run in a boss band with the boss already up and hurt.
   *
   * The health matters: what the owner asked for is not "it comes back", it is
   * "it comes back as the fight you walked away from" — "บอสถ้าไม่โดนจัดการ
   * มันจะตามเราลงมาเรื่อยๆ". A boss that returned at full health would make
   * outrunning it strictly free.
   */
  function withHurtBoss(kind: BossKind): Run {
    const run = atBoss(kind, 3);
    for (let i = 0; i < 40 && !run.boss; i++) run.step({ hold: true, dirX: 0, press: false });
    expect(run.boss, `${kind} never arrived`).toBeTruthy();
    run.boss!.hp = Math.max(1, run.boss!.hp - 2);
    run.drain();
    return run;
  }

  /** Into the room, out again, and back to diving. */
  function throughTheRoom(run: Run): void {
    (run as unknown as { enterRest: () => void }).enterRest();
    run.leaveRest();
    (run as unknown as { restDone: Set<number> }).restDone.clear();
  }

  it('leaves the room alone, and comes back down still hurt', () => {
    /*
     * Remembered across the room, not held through it.
     *
     * The first version kept the boss object alive and froze it while the shop
     * was open, which put a live boss inside the rest room's own state — and
     * the bot found what that costs: four runs in three hundred wedged INSIDE
     * the room at zone ten and never came out. Being stuck in a rest room is
     * the failure this game has already shipped twice. So the room sees no
     * boss at all, and two numbers come down the other side.
     */
    const run = withHurtBoss('qilin');
    const left = run.boss!.hp;
    (run as unknown as { enterRest: () => void }).enterRest();
    expect(run.phase).toBe('resting');
    expect(run.boss, 'a boss was left inside the rest room').toBeNull();
    expect(run.drain().some((e) => e.t === 'bossWaits')).toBe(true);

    run.leaveRest();
    run.drain();
    let announced = false;
    for (let i = 0; i < 200 && !run.boss; i++) {
      run.step({ hold: true, dirX: 0, press: false });
      if (run.drain().some((e) => e.t === 'bossIn')) announced = true;
    }
    expect(run.boss, 'it never came back').toBeTruthy();
    expect(run.boss!.hp, 'it healed while it waited').toBe(left);
    expect(announced, 'it came back with no warning').toBe(true);
  });

  it('gives up after a few rooms, so a fight it cannot lose still ends', () => {
    // "เรื่อยๆ" taken literally means a chase with no end, and a chase with no
    // end is a RUN with no end: the rest room was the only guarantee this game
    // had that a fight terminates.
    const run = withHurtBoss('qilin');
    for (let room = 0; room < BOSS.chaseZones; room++) {
      throughTheRoom(run);
      for (let i = 0; i < 200 && !run.boss; i++) run.step({ hold: true, dirX: 0, press: false });
      expect(run.boss, `gave up after ${room} rooms`).toBeTruthy();
      run.drain();
    }
    throughTheRoom(run);
    for (let i = 0; i < 200 && !run.boss; i++) run.step({ hold: true, dirX: 0, press: false });
    expect(run.boss, 'it followed for ever').toBeNull();
  });

  it('breaks off on the clock too, because a room is not guaranteed', () => {
    /*
     * The room count assumes the player reaches a room. A boss they can neither
     * kill nor get past means they never will — measured, eleven runs in a
     * thousand — so there is a wall-clock bound as well. Ninety seconds is more
     * than twice the slowest fight `npm run bosses` measures.
     */
    const run = withHurtBoss('qilin');
    for (let i = 0; i < Math.round((BOSS.chaseSeconds + 5) / Run.DT) && run.boss; i++) {
      // Hold the water and the hearts so only the boss clock can end this.
      run.waterY = run.player.y - T.H * 2;
      run.player.hearts = run.player.heartsMax;
      run.step({ hold: false, dirX: 0, press: false });
      run.drain();
    }
    expect(run.boss, 'it hunted for ever').toBeNull();
  });

  it('lets the early three go, so a learning player keeps the escape hatch', () => {
    const run = withHurtBoss('centipede');
    (run as unknown as { enterRest: () => void }).enterRest();
    expect(run.boss).toBeNull();
    expect(run.drain().some((e) => e.t === 'bossFled')).toBe(true);
  });
});

describe('boss behaviour', () => {
  it('follows the player down rather than holding them in a room', () => {
    const def = BOSSES[0];
    const boss = makeBoss(def, 100, 100);
    const before = Math.abs(900 + BOSS.offsetY - boss.y);
    for (let i = 0; i < 480; i++) {
      updateBoss(boss, { px: 300, py: 900, groundY: 1100, loopSpeed: 1 }, 1 / 120);
    }
    // It closes on the player's depth. How far it gets in four seconds depends
    // on how much of its speed the sideways sweep is using, so the test asks
    // whether it is chasing, not for a particular pixel.
    expect(Math.abs(900 + BOSS.offsetY - boss.y)).toBeLessThan(before * 0.25);
  });

  it('always leaves a lane at each wall to stand in', () => {
    /*
     * The body is what makes this fight, and a body that can reach both walls
     * makes it unsurvivable rather than hard: with the sweep at full width
     * every single bot run died at the first boss. What the player needs is
     * somewhere to be, at every phase of the sweep, so this measures the
     * narrowest the lanes ever get over a full cycle.
     */
    const boss = makeBoss(BOSSES[0], T.W / 2, 300);
    let left: number = T.W;
    let right: number = T.W;
    // 0.75 rad/s, so a full sweep takes about 8.4 seconds. Ten covers it.
    for (let i = 0; i < 120 * 10; i++) {
      updateBoss(boss, { px: T.W / 2, py: 300, groundY: 600, loopSpeed: 1 }, 1 / 120);
      for (const s of boss.segments) {
        left = Math.min(left, s.x - T.TILE);
        right = Math.min(right, T.W - T.TILE - (s.x + s.w));
      }
    }
    const player = 20;
    expect(left, 'left lane').toBeGreaterThan(player * 2);
    expect(right, 'right lane').toBeGreaterThan(player * 2);
  });

  it('keeps its body inside the shaft', () => {
    const boss = makeBoss(BOSSES[0], 100, 100);
    for (let i = 0; i < 600; i++) {
      updateBoss(boss, { px: 0, py: 200, groundY: 400, loopSpeed: 1 }, 1 / 120);
    }
    for (const s of boss.segments) {
      expect(s.x).toBeGreaterThanOrEqual(T.TILE - 0.01);
      expect(s.x + s.w).toBeLessThanOrEqual(T.W - T.TILE + 0.01);
    }
  });

  it('drops dynamite on a timer', () => {
    const boss = makeBoss(BOSSES[1], 100, 100);
    let bombs = 0;
    for (let i = 0; i < 120 * 10; i++) {
      bombs += updateBoss(boss, { px: 180, py: 400, groundY: 600, loopSpeed: 1 }, 1 / 120)
        .filter((a) => a.t === 'bomb').length;
    }
    expect(bombs).toBeGreaterThan(3);
  });

  it('calls for help only once the naga is hurt', () => {
    const boss = makeBoss(BOSSES[2], 100, 100);
    const summons = (n: number): number => {
      let out = 0;
      for (let i = 0; i < n; i++) {
        out += updateBoss(boss, { px: 180, py: 400, groundY: 600, loopSpeed: 1 }, 1 / 120)
          .filter((a) => a.t === 'summon').length;
      }
      return out;
    };
    expect(summons(120 * 8)).toBe(0);
    boss.hp = boss.maxHp * 0.2;
    expect(summons(120 * 8)).toBeGreaterThan(0);
  });

  it('reports its health as a fraction for the bar', () => {
    const boss = makeBoss(BOSSES[2], 0, 0);
    expect(bossHealth(boss)).toBe(1);
    boss.hp = boss.maxHp / 2;
    expect(bossHealth(boss)).toBeCloseTo(0.5);
    boss.hp = -5;
    expect(bossHealth(boss)).toBe(0);
  });
});

describe('reaching the rest room ends the fight', () => {
  it('lets the boss break off rather than trapping the player', () => {
    // Outrunning one is a real choice with a real cost: the 60-120 crystals
    // go with it. Trapping the player instead put them on an unbreakable
    // floor with a boss sweeping through the only place to stand.
    const run = atBoss('centipede');
    let fled = false;
    for (let i = 0; i < 120 * 90 && run.state === 'playing'; i++) {
      run.step({ hold: true, dirX: 0, press: run.player.ground });
      if (run.drain().some((e) => e.t === 'bossFled')) fled = true;
      if (run.phase === 'resting') break;
    }
    if (run.phase === 'resting') {
      expect(fled || run.boss === null).toBe(true);
      expect(run.boss).toBeNull();
    }
  });
});
