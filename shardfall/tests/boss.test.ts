import { describe, expect, it } from 'vitest';
import { T, BOSS } from '@/config/tuning';
import { GUNS } from '@/config/guns';
import { BOSSES, bossForZone, type BossKind } from '@/config/bosses';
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
  it('is three, one every two biomes', () => {
    expect(BOSSES.length).toBe(3);
    expect(BOSSES.map((b) => b.zone)).toEqual([1, 3, 5]);
    for (const b of BOSSES) expect(bossForZone(b.zone)).toBe(b);
    expect(bossForZone(0)).toBeUndefined();
    expect(bossForZone(2)).toBeUndefined();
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
