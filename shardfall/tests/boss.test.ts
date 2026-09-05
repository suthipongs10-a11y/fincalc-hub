import { describe, expect, it } from 'vitest';
import { T, BOSS } from '@/config/tuning';
import { GUNS } from '@/config/guns';
import {
  BOSSES, DEEP_EVERY, DEEP_FROM, bossChases, bossForZone, bossHardAt, bossHpAt,
  type BossKind,
} from '@/config/bosses';
import { bossHealth, makeBoss, updateBoss } from '@/core/Boss';
import { Run, type StepInput } from '@/core/Run';
import { atBoss, fight, type Fate } from '../scripts/boss-policy';

/**
 * The M3 gate, in code: every boss dies to the starting pistol.
 *
 * "Should be beatable" is an opinion. Each fight below is actually fought,
 * with nothing but the gun the run starts with and a policy no better than a
 * competent player's, and the boss has to die. A boss that needs a lucky drop
 * is a wall for exactly the players least able to climb it, and that is not
 * something a play-through would reliably reveal.
 */

/**
 * Fight one boss on sixty seeds and report how each fight ended.
 *
 * Sixty, not one, because a single seed is a coin toss: the fight lasts as
 * long as the fall through the boss band, and where the terrain puts the
 * player when the boss arrives decides several of the hits.
 */
/** Seeds per boss. See the note on the gate below for why it is not twelve. */
const SEEDS = 200;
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
      updateBoss(boss, { px: 300, pvx: 0, pvy: 0, py: 900, groundY: 1100, loopSpeed: 1 }, 1 / 120);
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
      updateBoss(boss, { px: T.W / 2, pvx: 0, pvy: 0, py: 300, groundY: 600, loopSpeed: 1 }, 1 / 120);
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
      updateBoss(boss, { px: 0, pvx: 0, pvy: 0, py: 200, groundY: 400, loopSpeed: 1 }, 1 / 120);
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
      bombs += updateBoss(boss, { px: 180, pvx: 0, pvy: 0, py: 400, groundY: 600, loopSpeed: 1 }, 1 / 120)
        .filter((a) => a.t === 'bomb').length;
    }
    expect(bombs).toBeGreaterThan(3);
  });

  it('calls for help only once the naga is hurt', () => {
    const boss = makeBoss(BOSSES[2], 100, 100);
    const summons = (n: number): number => {
      let out = 0;
      for (let i = 0; i < n; i++) {
        out += updateBoss(boss, { px: 180, pvx: 0, pvy: 0, py: 400, groundY: 600, loopSpeed: 1 }, 1 / 120)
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

describe('the plates actually cycle', () => {
  /*
   * The whole deep-boss rebalance rests on "plated while winding up, open
   * while committed" — and for a long time that was true only for the first
   * second of a fight. The wind-up timer ran DURING the recovery, and with
   * recover (0.8 s) longer than the wind-up (0.75 s) the next commit re-armed
   * the window before it expired: measured across twenty fights each, all four
   * were open 100% of the time after their first attack and never closed
   * again. Every 200-seed window-length experiment came back identical to the
   * digit, which is what finally gave it away.
   *
   * A passive player, so the boss lives long enough to show its rhythm: the
   * plates must close again, and more than once.
   */
  const still: StepInput = { hold: false, dirX: 0, press: false };
  for (const kind of ['qilin', 'golem', 'dragon', 'sentinel'] as BossKind[]) {
    it(`${kind}: closes its plates again between attacks`, () => {
      const run = atBoss(kind, 4);
      // A dummy bolted in place and unhurtable, so the boss has something to
      // attack for fourteen seconds and the measurement is of its rhythm alone
      // — a golem's fissure would otherwise drop a standing player into the
      // rest room inside two seconds and end the fight before it showed one.
      const p = run.player;
      const x0 = p.x;
      const y0 = p.y;
      let committed = false;
      let openSecs = 0;
      let secs = 0;
      let closures = 0;
      let wasOpen = false;
      for (let i = 0; i < Math.round(14 / Run.DT); i++) {
        p.x = x0;
        p.y = y0;
        p.vy = 0;
        p.inv = 1;
        run.step(still);
        run.drain();
        const boss = run.boss;
        if (!boss) break;
        if (boss.acting > 0 || boss.openT > 0) committed = true;
        if (!committed) continue;
        secs += Run.DT;
        if (boss.open) openSecs += Run.DT;
        if (wasOpen && !boss.open) closures++;
        wasOpen = boss.open;
      }
      expect(secs, 'the boss never committed to an attack').toBeGreaterThan(5);
      expect(closures, 'the plates never closed again after the first attack').toBeGreaterThanOrEqual(3);
      const open = openSecs / secs;
      expect(open, `open ${(open * 100).toFixed(0)}% of the time: a window that never shuts is not a window`)
        .toBeLessThan(0.85);
      expect(open, 'and one that barely opens is a wall').toBeGreaterThan(0.25);
    });
  }
});

describe('the deep four are fights, not targets', () => {
  /*
   * The rules that turned these four from scenery into fights.
   *
   * Every one of them is here because the fight was measurably broken without
   * it, and the measurements are in the comments beside the code. What they
   * share is that none of them could have been caught by looking at the state:
   * the bosses had health, the attacks fired, the numbers all looked reasonable,
   * and the bot died once or twice in sixty seeds against the whole set.
   */
  const world = (px: number, py: number, pvx = 0, pvy = 0) => ({
    px, py, pvx, pvy, groundY: py + 200, loopSpeed: 1,
  });
  const deep = () => BOSSES.filter((b) => b.chases);

  /** Run one until it does the thing, and report what came out. */
  function until(
    boss: ReturnType<typeof makeBoss>,
    w: ReturnType<typeof world>,
    frames = 600
  ): { opened: boolean; platedFor: number; out: ReturnType<typeof updateBoss> } {
    let opened = false;
    let platedFor = 0;
    let out: ReturnType<typeof updateBoss> = [];
    for (let i = 0; i < frames; i++) {
      const acts = updateBoss(boss, w, 1 / 120);
      if (acts.length > 0) out = out.concat(acts);
      if (boss.open) opened = true;
      else if (!opened) platedFor++;
    }
    return { opened, platedFor, out };
  }

  it('plates up between attacks, and opens when it commits', () => {
    // The one rule the whole rebalance rests on. Without it a boss holding
    // station below a gun that only fires downward is a stationary target the
    // player is already aiming at: measured, all four died in 1.6 to 3.0
    // seconds and doubling their health moved the kill rate 98% to 98%.
    for (const def of deep()) {
      const boss = makeBoss(def, 100, 500);
      expect(boss.open, `${def.key} starts open`).toBe(true);
      const { opened, platedFor } = until(boss, world(120, 400));
      expect(platedFor, `${def.key} never plated up`).toBeGreaterThan(0);
      expect(opened, `${def.key} never opened, so it can never be killed`).toBe(true);
    }
  });

  it('opens every one of them, however its attack is shaped', () => {
    // The dragon is why this is a separate test. Its breath is instantaneous —
    // it never sets `acting` at all — so a window phrased as "open while
    // acting" left it plated for the entire fight, and it was killed in 0 seeds
    // of 60 with 57 of them ending in the boss giving up and wandering off.
    for (const def of deep()) {
      const boss = makeBoss(def, 100, 500);
      let open = 0;
      for (let i = 0; i < 600; i++) {
        updateBoss(boss, world(120, 400), 1 / 120);
        if (boss.open) open++;
      }
      expect(open, `${def.key} is never shootable`).toBeGreaterThan(20);
      expect(open, `${def.key} is always shootable, which is not a fight`).toBeLessThan(580);
    }
  });

  it('leaves the early three open the whole time', () => {
    // Their fights are measured and passing; plating is the deep four's rule.
    for (const def of BOSSES.filter((b) => !b.chases)) {
      const boss = makeBoss(def, 100, 500);
      for (let i = 0; i < 240; i++) {
        updateBoss(boss, world(120, 400), 1 / 120);
        expect(boss.open, `${def.key} plated up`).toBe(true);
      }
    }
  });

  it('breathes around the player, never straight up at them', () => {
    // The gun only fires down, so directly above the dragon is the one place a
    // player can fight it from — and the one place its fire must not go. With
    // an evenly spread fan it was killed in 37 of 60 seeds at EVERY health from
    // 6 to 14 and every fan size from 3 to 6: a fight health cannot change is a
    // fight with no way through it.
    const def = BOSSES.find((b) => b.key === 'dragon')!;
    const boss = makeBoss(def, 100, 500);
    const { out } = until(boss, world(130, 380));
    const fire = out.filter((a) => a.t === 'shot');
    expect(fire.length, 'the dragon never breathed').toBeGreaterThan(0);
    /*
     * Measured as a corridor in pixels, not as a multiple of the constant that
     * sets it: the first version of this assertion compared the fan against
     * `breathSpread * breathGap`, so setting the gap to zero moved the bar down
     * with it and the test passed on a fan with no hole at all. A test that
     * reads the value it is checking holds nothing.
     */
    const half = new Run(1).player.w / 2;
    const rise = BOSS.offsetY / BOSS.deep.fireSpeed;
    for (const f of fire) {
      if (f.t !== 'shot') continue;
      expect(Math.abs(f.vx) * rise, 'a fireball went up the corridor the player fights from')
        .toBeGreaterThan(half);
    }
  });

  it('shoots where the player is going, not where they were', () => {
    // Re-aiming every shot made the sentinel unbeatable (the bot died in 4.9
    // seconds at any health); freezing the aim made it harmless (it killed
    // nobody in 60 seeds at any health). It leads.
    const def = BOSSES.find((b) => b.key === 'sentinel')!;
    const still = makeBoss(def, 100, 500);
    const moving = makeBoss(def, 100, 500);
    // Same geometry, one player standing and one running to the right.
    const at = world(200, 380);
    const run = world(200, 380, 400, 0);
    for (let i = 0; i < 600; i++) {
      updateBoss(still, at, 1 / 120);
      updateBoss(moving, run, 1 / 120);
    }
    expect(moving.aim, 'the sentinel aims at where you already were')
      .not.toBeCloseTo(still.aim, 2);
  });

  it('splits the floor wider than the golem when the fist lands', () => {
    /*
     * The fist's threat is the hole, not the blow, and the hole has to be
     * bigger than the golem or it is a hole the golem had already made.
     *
     * Three versions of this attack did nothing and each failed differently.
     * A shockwave gated on `player.ground` could not fire, because the player
     * is on the floor for 0.4% of a boss fight. A shockwave that reached upward
     * instead reached them 61 times in 136 slams and cost zero hearts, because
     * a player being ground down by a golem's body is permanently inside their
     * invulnerability window. And the floor-breaking itself broke nothing,
     * twice over: the golem holds station on the PLAYER, so "down" landed the
     * fist in mid-air, and the blast it used was round and narrower than the
     * body that had already carved that ground away.
     *
     * So this watches the grid, on the far side of the golem's own footprint.
     */
    let slams = 0;
    let split = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const run = atBoss('golem', seed);
      for (let i = 0; i < Math.round(60 / Run.DT); i++) {
        const p = run.player;
        const boss = run.boss;
        const centre = p.x + p.w / 2;
        const tx = boss ? boss.x + boss.w / 2 : centre;
        const wide = boss ? Math.ceil(boss.w / 2 / T.TILE) + 1 : 3;
        run.step({
          hold: !p.ground && p.ammo > 0 && (!boss || boss.open),
          dirX: Math.abs(tx - centre) > 2 ? Math.sign(tx - centre) : 0,
          press: p.ground,
        });
        const crush = run.drain().find((e) => e.t === 'crush');
        if (crush && crush.t === 'crush') {
          slams++;
          const c = Math.floor(crush.x / T.TILE);
          const r = Math.floor(crush.y / T.TILE);
          // Clear ground out past where the body itself reaches, either side.
          const reach = Math.round(BOSS.deep.slamWidth / T.TILE);
          for (let dc = wide; dc <= reach; dc++) {
            if (!run.grid.solid(c + dc, r) || !run.grid.solid(c - dc, r)) { split++; break; }
          }
        }
        if (run.state !== 'playing') break;
      }
    }
    expect(slams, 'the golem never slammed').toBeGreaterThan(0);
    expect(split / slams, 'the fist lands and the floor is untouched beside it')
      .toBeGreaterThan(0.5);
  });

  it('never telegraphs faster than a player can read, however deep', () => {
    // `bossHardAt` divides the wind-up by a factor that grows for ever. Without
    // a floor the twentieth cycle attacks faster than anyone can react, which is
    // unfair rather than hard.
    const def = BOSSES.find((b) => b.key === 'qilin')!;
    for (const hard of [1, 4, 40, 4000]) {
      const boss = makeBoss(def, 100, 500, hard);
      expect(boss.actT, `wind-up collapsed at hard ${hard}`)
        .toBeGreaterThanOrEqual(BOSS.deep.windUpMin);
    }
  });

  it('makes a deeper turn of the cycle attack faster', () => {
    // The owner's complaint was that the shaft gets EASIER with depth because
    // the buffs pile up. Health was measured not to answer it; attack rate is.
    expect(bossHardAt(DEEP_FROM)).toBe(1);
    expect(bossHardAt(DEEP_FROM + DEEP_EVERY * 4)).toBeGreaterThan(1);
    expect(bossHardAt(DEEP_FROM + DEEP_EVERY * 8))
      .toBeGreaterThan(bossHardAt(DEEP_FROM + DEEP_EVERY * 4));
    // And a boss met before the cycle starts is untouched by it.
    expect(bossHardAt(1)).toBe(1);
  });
});
