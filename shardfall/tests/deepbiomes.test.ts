import { describe, expect, it } from 'vitest';
import { RULES, T } from '@/config/tuning';
import { BIOMES, lapRule } from '@/config/biomes';
import { DIRT, EMPTY, GEM } from '@/config/materials';
import { Run, type StepInput } from '@/core/Run';

/**
 * The six crystal depths, and the one rule each of them adds.
 *
 * The owner asked for these by colour — "คริสตัลสีเขียว ชมพู ม่วง ส้ม ทอง ฟ้า"
 * — and the risk with six new worlds at once is that a `special` string gets
 * written into the table and nothing anywhere reads it. That failure is
 * invisible: the biome still has its own palette, its own creatures and its own
 * name, and only the thing that made it a place is missing. So every rule below
 * is checked by doing it, not by reading the table.
 */

const idle: StepInput = { hold: false, dirX: 0, press: false };

/** A run parked in a named biome, well clear of the walls. */
function inBiome(key: string, seed = 4): Run {
  const b = BIOMES.find((x) => x.key === key);
  expect(b, `no biome called ${key}`).toBeDefined();
  const run = new Run(seed, 'pistol', 'endless');
  const metres = b!.index * T.ZONE_M + 40;
  const row = Math.round((metres * T.PX_PER_M) / T.TILE);
  run.gen.to(run.grid, row + 30, run.enemies);
  run.enemies.length = 0;
  run.player.x = T.W / 2 - run.player.w / 2;
  run.player.y = row * T.TILE - run.player.h - 60;
  run.player.vy = 0;
  run.depth = metres;
  run.camY = run.player.y - T.H * 0.42;
  run.waterY = run.player.y - T.H * 4;
  run.drain();
  expect(run.biome.key, 'parked in the wrong biome').toBe(key);
  return run;
}

describe('the crystal depths exist and are reachable', () => {
  it('doubles the first pass rather than looping sooner', () => {
    expect(BIOMES).toHaveLength(12);
    expect(BIOMES.length * T.ZONE_M).toBe(1440);
  });

  it('gives each of the six its own rule, and no two the same', () => {
    const deep = BIOMES.slice(6).map((b) => b.special);
    expect(new Set(deep).size).toBe(6);
    // And none of them reuses a rule from the first six.
    const shallow = new Set(BIOMES.slice(0, 6).map((b) => b.special));
    expect(deep.filter((r) => shallow.has(r))).toEqual([]);
  });
});

describe('green: the soil closes behind you', () => {
  it('puts a broken block back after a while', () => {
    const run = inBiome('biome.sporebloom');
    const c = 5;
    const r = Math.floor(run.player.y / T.TILE) + 6;
    run.grid.set(c, r, DIRT);
    expect(run.damageTile(c, r, 255)).toBe('broke');
    expect(run.grid.tile(c, r)).toBe(EMPTY);
    for (let i = 0; i < Math.round((RULES.regrowAfter + 1) / Run.DT); i++) run.step(idle);
    expect(run.grid.tile(c, r)).toBe(DIRT);
  });

  it('does not do it anywhere else', () => {
    const run = inBiome('biome.farm');
    const c = 5;
    const r = Math.floor(run.player.y / T.TILE) + 6;
    run.grid.set(c, r, DIRT);
    run.damageTile(c, r, 255);
    for (let i = 0; i < Math.round((RULES.regrowAfter + 1) / Run.DT); i++) run.step(idle);
    expect(run.grid.tile(c, r)).toBe(EMPTY);
  });

  /*
   * A block growing back inside the player would be a death nobody could see
   * coming, and this depth is meant to make you keep moving, not to kill you
   * for standing in the wrong pixel.
   */
  it('never closes on the player', () => {
    const run = inBiome('biome.sporebloom');
    const c = Math.floor((run.player.x + run.player.w / 2) / T.TILE);
    const r = Math.floor((run.player.y + run.player.h / 2) / T.TILE);
    run.grid.set(c, r, DIRT);
    run.damageTile(c, r, 255);
    for (let i = 0; i < Math.round((RULES.regrowAfter + 3) / Run.DT); i++) {
      run.step(idle);
      const inside = run.grid.tile(c, r) !== EMPTY
        && run.player.y < (r + 1) * T.TILE
        && run.player.y + run.player.h > r * T.TILE;
      expect(inside, 'soil closed on the player').toBe(false);
    }
  });
});

describe('rose: shots ring off the crystal', () => {
  /*
   * Read the moment a shot appears, not later: a bounce is SPENT on impact, so
   * a bullet checked after forty steps has usually used them up and reads zero.
   * The first version of this test did exactly that and called it a bug.
   */
  function firstShot(key: string): { bounce: number | undefined } {
    const run = inBiome(key);
    run.player.ground = false;
    run.player.ammo = 9;
    for (let i = 0; i < 40; i++) {
      run.step({ hold: true, dirX: 0, press: false });
      if (run.bullets.length > 0) return { bounce: run.bullets[0].bounce };
    }
    throw new Error(`nothing was fired in ${key}`);
  }

  it('gives an ordinary gun bounces it does not otherwise have', () => {
    // "Some" rather than "all of them": a shot is stepped in the same tick it
    // is fired, so one bounce is often already spent by the time anything can
    // look at it. That it bounces AT ALL is the claim; the pistol never does.
    expect(firstShot('biome.rose').bounce).toBeGreaterThan(0);
    expect(RULES.ringBounces).toBeGreaterThan(0);
  });

  it('leaves the same gun alone in any other depth', () => {
    expect(firstShot('biome.farm').bounce).toBeUndefined();
  });
});

/*
 * Measured as the speed a fall PICKS UP, not the distance covered.
 *
 * The player is dropped 60 px above a floor, so after a few steps every biome
 * has landed and every biome reports the same 12 px — which is what the first
 * version of these two tests measured, and it made a working rule look broken.
 */
/**
 * How much one step of gravity adds, with nothing else in the way.
 *
 * The shaft is cleared first, and that is not tidiness. Without it this asked
 * "is amber's vertical pull the same as farmland's" and answered with whatever
 * the generator happened to put under the player: a change to an unrelated
 * placement rule shifted the seeded stream, parked the fixture on a harmful
 * tile, and the test reported -300 — which is `PROTO.hurtLift`, not gravity at
 * all. It would have read as a physics regression in a change that never
 * touched physics.
 *
 * This is the second time in this file. `driftInCleanShaft` already clears the
 * rock for the same reason, and for the same reason it had to: a measurement
 * taken in a room full of other things measures the room.
 */
function pullAfterOneStep(key: string): number {
  const run = inBiome(key);
  const top = Math.floor(run.player.y / T.TILE) - 2;
  for (let r = top; r < top + 20; r++) {
    for (let c = 1; c < T.COLS - 1; c++) run.grid.set(c, r, EMPTY);
  }
  run.player.ground = false;
  run.player.vy = 0;
  run.step(idle);
  return run.player.vy;
}

describe('every lap changes the whole shaft', () => {
  /*
   * The owner, at 2,400 m: "ลึกๆลงไปมันค่อนข้างจะเหมือนเดิม ไม่มีอะไรแปลกใหม่".
   * He was right and the code said so — the only thing a lap of the world used
   * to change was `loopSpeed`, twenty per cent on enemy movement. Faster is not
   * different.
   */
  it('lays a condition over the world from the second lap on', () => {
    expect(lapRule(0), 'the first pass is the plain world').toBeNull();
    const laps = [1, 2, 3, 4].map((l) => lapRule(l));
    expect(laps.every(Boolean), 'a lap with nothing on it').toBe(true);
    expect(new Set(laps).size, 'two laps running under the same rule').toBe(4);
  });

  it('never lays down a rule that could seal the shaft', () => {
    /*
     * `regrowing` puts soil back, and every layer is required to keep a free
     * way down. `gusty` is the rule that already walled the game at 1,081 m
     * once — a thousand bot runs, not one past it — and the fix was to stop it
     * touching vertical speed, not to trust it everywhere at once.
     *
     * Neither belongs in a condition that applies to all twelve biomes at the
     * same time, and this is the test that stops one being added there later.
     */
    for (let lap = 1; lap <= 12; lap++) {
      expect(['regrowing', 'gusty'], `lap ${lap}`).not.toContain(lapRule(lap));
    }
  });

  it('actually applies it, rather than only writing it down', () => {
    // The failure this guards against is the one that makes a rule invisible:
    // a table with the right value in it and nothing anywhere reading it.
    const plain = new Run(4, 'pistol', 'endless');
    plain.depth = T.ZONE_M * 2;
    expect(plain.ruleOn('rich')).toBe(false);

    const deep = new Run(4, 'pistol', 'endless');
    // Far enough down to be on a lap, and in a biome that does not own the
    // rule itself — so a true answer can only have come from the lap.
    deep.depth = T.ZONE_M * (BIOMES.length + 1) + 10;
    const rule = lapRule(deep.loop);
    expect(rule, 'no condition this deep').toBeTruthy();
    expect(deep.biome.special, 'picked a biome that already owns it').not.toBe(rule);
    expect(deep.ruleOn(rule!), 'the lap condition is written down and not read').toBe(true);
  });
});

describe('amethyst: barely any gravity', () => {
  it('picks up speed far more slowly than anywhere else', () => {
    expect(pullAfterOneStep('biome.amethyst')).toBeLessThan(
      pullAfterOneStep('biome.farm') * 0.6
    );
  });
});

describe('amber: a crosswind, not an updraft', () => {
  /*
   * Measured in an EMPTIED shaft, and that is the whole point of the setup.
   *
   * The obvious version compared how far a dive wandered in amber against one
   * in the farmland and passed with the wind deleted: two biomes have different
   * floors, so the bodies bounce differently and the number moves for reasons
   * that have nothing to do with wind. Clearing the rock leaves exactly one
   * thing that can push the player sideways.
   */
  function driftInCleanShaft(key: string): number {
    const run = inBiome(key);
    const top = Math.floor(run.player.y / T.TILE) - 2;
    for (let r = top; r < top + 40; r++) {
      for (let c = 1; c < T.COLS - 1; c++) run.grid.set(c, r, EMPTY);
    }
    run.player.vx = 0;
    run.player.ground = false;
    const x0 = run.player.x;
    let worst = 0;
    for (let i = 0; i < 200; i++) {
      run.step(idle);
      worst = Math.max(worst, Math.abs(run.player.x - x0));
    }
    return worst;
  }

  it('blows a falling body off line, where nothing else can', () => {
    expect(driftInCleanShaft('biome.farm')).toBe(0);
    expect(driftInCleanShaft('biome.amber')).toBeGreaterThan(4);
  });

  it('never touches how fast you fall', () => {
    expect(pullAfterOneStep('biome.amber')).toBe(pullAfterOneStep('biome.farm'));
  });

  /*
   * The test that was missing, and the reason this rule is a crosswind at all.
   *
   * As an updraft it read perfectly in every unit test — the push existed, it
   * was the right size, it stopped on the ground. The bot answered in one gate:
   * a thousand runs, not one past 1081 m, which is exactly where this biome
   * starts. Every one of those tests asked whether the push existed. None asked
   * whether the shaft could still be descended.
   */
  it('can still be descended, which is the whole point of a shaft', () => {
    const run = inBiome('biome.amber');
    const start = run.depth;
    for (let i = 0; i < Math.round(20 / Run.DT) && run.state === 'playing'; i++) {
      // Jump off the floor, then hold the boots: holding alone digs nothing
      // while grounded, which is how a player descends and how the bot does.
      run.step({ hold: true, dirX: 0, press: run.player.ground });
    }
    expect(run.depth - start, 'the amber depth is a wall').toBeGreaterThan(40);
  });
});

describe('gold: the same seams, worth more', () => {
  /*
   * Through the public path — break a crystal and pick the drop up — rather
   * than by poking the counter, because the multiplier lives between those two
   * and a test that skipped them would not cross it.
   */
  it('pays a multiple for the same crystal', () => {
    const paid = (key: string): number => {
      const run = inBiome(key);
      const c = Math.floor((run.player.x + run.player.w / 2) / T.TILE);
      const r = Math.floor(run.player.y / T.TILE) + 3;
      run.grid.set(c, r, GEM);
      run.damageTile(c, r, 255);
      const before = run.gems;
      // Drop it on the player so the pickup radius takes it this step.
      for (const it of run.items) {
        it.x = run.player.x + run.player.w / 2;
        it.y = run.player.y + run.player.h / 2;
      }
      run.step(idle);
      return run.gems - before;
    };
    const gold = paid('biome.gold');
    const farm = paid('biome.farm');
    expect(farm).toBeGreaterThan(0);
    expect(gold).toBe(farm * RULES.richPay);
  });
});

describe('clear crystal: brittle', () => {
  it('cracks the blocks beside the one that broke', () => {
    const cleared = (key: string): number => {
      const run = inBiome(key);
      const r = Math.floor(run.player.y / T.TILE) + 8;
      for (let c = 2; c < 8; c++) for (let d = -1; d <= 1; d++) run.grid.set(c, r + d, DIRT);
      run.damageTile(5, r, 255);
      let gone = 0;
      for (let c = 2; c < 8; c++) {
        for (let d = -1; d <= 1; d++) if (run.grid.tile(c, r + d) === EMPTY) gone++;
      }
      return gone;
    };
    expect(cleared('biome.clear')).toBeGreaterThan(cleared('biome.farm'));
  });
});
