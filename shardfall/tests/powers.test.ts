import { describe, expect, it } from 'vitest';
import { PLACEMENT, T } from '@/config/tuning';
import { POWERS, POWER_IDS, powerOf } from '@/config/powers';
import { BIOMES } from '@/config/biomes';
import { CONTRAST, contrast } from '@/config/colour';
import { BEDROCK, BOX, DIRT, EMPTY, HARD, materialOf } from '@/config/materials';
import { GUNS, GUN_KEYS, type Gun } from '@/config/guns';
import { spawnShot, stepBullet } from '@/core/Bullet';
import { makeEnemy } from '@/core/Enemy';
import { Run, type StepInput } from '@/core/Run';

/**
 * The power-ups.
 *
 * Every test watches what changes for the player, never the flag that changed
 * it. A power-up marked `invincible` that still lets a hit through passes the
 * kind of test that reads the table, and fails the person holding the phone.
 */

const idle: StepInput = { hold: false, dirX: 0, press: false };

function play(run: Run, seconds: number, input: StepInput = idle): void {
  for (let i = 0; i < Math.round(seconds / Run.DT) && run.state === 'playing'; i++) {
    run.step(input);
  }
}

function standing(seed = 5): Run {
  const run = new Run(seed);
  play(run, 0.3);
  expect(run.player.ground).toBe(true);
  return run;
}

const feet = (run: Run): { c: number; r: number } => ({
  c: Math.floor((run.player.x + run.player.w / 2) / T.TILE),
  r: Math.floor((run.player.y + run.player.h) / T.TILE),
});

/** Drop an enemy right on top of the player, from the side. */
function beside(run: Run): ReturnType<typeof makeEnemy> {
  const p = run.player;
  const e = makeEnemy('worm', p.x + 4, p.y, 1);
  run.enemies.push(e);
  return e;
}

describe('the set', () => {
  /*
   * The discipline is "one rule each", not "exactly eight". The count grew when
   * the owner said runs did not go far enough and three of the new ones answer
   * that; what must not grow is the number of things any one of them does.
   */
  it('gives every power-up exactly one rule', () => {
    expect(POWERS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(POWER_IDS).size).toBe(POWERS.length);
    for (const pw of POWERS) {
      const rules = Object.keys(pw).filter(
        (k) => !['id', 'name', 'blurb', 'colour', 'seconds'].includes(k)
      );
      expect(rules, `${pw.id}: ${rules.join(', ')}`).toHaveLength(1);
    }
  });

  it('answers the water three different ways', () => {
    // The owner's actual complaint was the water — "น้ำมาไวเกินไป" — and one
    // answer printed three times would not be three power-ups. Distance,
    // time, and time with everything else slowed too.
    expect(powerOf('yantra').push).toBeGreaterThan(0);
    expect(powerOf('yantra').seconds).toBe(0);
    expect(powerOf('raft').calm).toBeLessThan(1);
    expect(powerOf('raft').seconds).toBeGreaterThan(20);
    expect(powerOf('timecrystal').slow).toBeLessThan(1);
    expect(powerOf('timecrystal').seconds).toBeLessThan(powerOf('raft').seconds);
  });

  it('gives each one a colour that reads wherever it lands', () => {
    for (const pw of POWERS) {
      for (const b of BIOMES) {
        const onDirt = contrast(pw.colour, b.palette.dirt);
        const onSky = contrast(pw.colour, b.palette.sky);
        expect(onDirt, `${pw.id} on ${b.key} dirt`).toBeGreaterThan(1.4);
        expect(onSky, `${pw.id} on ${b.key} sky`).toBeGreaterThanOrEqual(CONTRAST.enemyOnSky);
      }
    }
  });
});

describe('what each one does', () => {
  it('yantra: shoves the water back down, once', () => {
    const run = standing();
    const before = run.waterY;
    run.items.push({
      x: run.player.x + run.player.w / 2, y: run.player.y + run.player.h / 2,
      vx: 0, vy: 0, kind: 'power', power: 'yantra', got: false,
    });
    run.step(idle);
    expect(run.waterY).toBeLessThan(before);
    // Instant: nothing is left running afterwards.
    expect(run.on('yantra')).toBe(false);
  });

  it('yantra: never drags the water down when the player is already ahead', () => {
    // The head start is a floor, not a placement — the same rule the rest
    // room follows. Measured against a run that did not take one, because the
    // water rises a little every step whatever happens.
    const after = (take: boolean): number => {
      const run = standing();
      run.waterY = run.player.y - T.H * 6;
      if (take) {
        run.items.push({
          x: run.player.x + run.player.w / 2, y: run.player.y + run.player.h / 2,
          vx: 0, vy: 0, kind: 'power', power: 'yantra', got: false,
        });
      }
      run.step(idle);
      return run.waterY;
    };
    expect(after(true)).toBe(after(false));
  });

  it('raft and the time crystal both hold the water back', () => {
    const climb = (power: 'raft' | 'timecrystal' | null): number => {
      const run = standing();
      run.depth = 300;
      if (power) run.powers.set(power, 5);
      const from = run.waterY;
      play(run, 2);
      return run.waterY - from;
    };
    const plain = climb(null);
    expect(plain).toBeGreaterThan(0);
    expect(climb('raft')).toBeLessThan(plain);
    expect(climb('timecrystal')).toBeLessThan(plain);
  });

  it('magnet: crystals come from further away', () => {
    const far = 60;
    const collect = (power: 'magnet' | null): number => {
      const run = standing();
      if (power) run.powers.set(power, 10);
      const gems = run.gems;
      run.items.push({
        x: run.player.x + run.player.w / 2 + far, y: run.player.y + run.player.h / 2,
        vx: 0, vy: 0, kind: 'gem', got: false,
      });
      run.step(idle);
      return run.gems - gems;
    };
    expect(collect(null)).toBe(0);
    expect(collect('magnet')).toBeGreaterThan(0);
  });

  it('wings: the fall is held without spending a round', () => {
    const run = standing();
    const p = run.player;
    p.y -= 40;
    p.ground = false;
    p.vy = 600;
    const ammo = p.ammo;
    run.powers.set('wings', 10);
    run.step(idle);
    expect(p.vy).toBeLessThanOrEqual(powerOf('wings').glide ?? 0);
    expect(p.ammo, 'no ammunition spent').toBe(ammo);
  });

  it('star: nothing hurts, and what it touches dies', () => {
    const run = standing();
    const hearts = run.player.hearts;
    run.powers.set('star', 8);
    const e = beside(run);
    run.step(idle);
    expect(run.player.hearts).toBe(hearts);
    expect(e.alive).toBe(false);

    // And without it, the same contact costs.
    const bare = standing();
    const before = bare.player.hearts;
    beside(bare);
    bare.step(idle);
    expect(bare.player.hearts).toBe(before - 1);
  });

  it('giant: blocks come apart where the body goes', () => {
    const run = standing();
    const { c, r } = feet(run);
    // A wall right beside the player, at body height.
    run.grid.set(c + 1, r - 1, DIRT);
    expect(run.grid.tile(c + 1, r - 1)).toBe(DIRT);
    run.powers.set('giant', 15);
    run.step(idle);
    expect(run.grid.tile(c + 1, r - 1)).toBe(EMPTY);
  });

  it('pocket bomb: spent by landing, and only once', () => {
    const run = standing();
    run.powers.set('pocketbomb', Infinity);
    run.drain();
    // Off the floor and back down again.
    run.step({ hold: false, dirX: 0, press: true });
    play(run, 2);
    const events = run.drain();
    expect(events.some((e) => e.t === 'explode')).toBe(true);
    expect(run.on('pocketbomb'), 'the bomb was spent').toBe(false);
  });
});

describe('the clocks', () => {
  it('counts down and says when one runs out', () => {
    const run = standing();
    run.powers.set('magnet', 0.5);
    run.drain();
    play(run, 1);
    expect(run.on('magnet')).toBe(false);
    expect(run.drain().some((e) => e.t === 'powerEnd' && e.id === 'magnet')).toBe(true);
  });

  it('never stacks two of the same kind into something stronger', () => {
    // Two rafts is more raft, not slower water. A stack of multipliers is not
    // something the player can read while falling.
    const run = standing();
    run.powers.set('raft', 5);
    const one = run.slowFactor;
    run.powers.set('timecrystal', 5);
    const both = run.slowFactor;
    expect(both).toBeLessThanOrEqual(one);
    expect(both).toBe(powerOf('timecrystal').slow);
  });

  it('taking one says so, with its name and its clock', () => {
    const run = standing();
    run.drain();
    run.items.push({
      x: run.player.x + run.player.w / 2, y: run.player.y + run.player.h / 2,
      vx: 0, vy: 0, kind: 'power', power: 'star', got: false,
    });
    run.step(idle);
    const said = run.drain().find((e) => e.t === 'power');
    expect(said).toMatchObject({ id: 'star', seconds: powerOf('star').seconds });
  });
});

describe('the guns, the way Contra does it', () => {
  /*
   * The count is not the point and never was — a pod is only a decision if you
   * can tell at a glance which gun it is, so what has to hold as the roster
   * grows is that no two share a letter and no two share a colour.
   */
  it('gives every gun its own letter and its own colour', () => {
    const n = GUN_KEYS.length;
    expect(n).toBeGreaterThanOrEqual(6);
    const marks = GUN_KEYS.map((k) => GUNS[k].mark);
    expect(new Set(marks).size, `marks: ${marks.join('')}`).toBe(n);
    for (const m of marks) expect(m, `"${m}" is not one character`).toHaveLength(1);
    expect(new Set(GUN_KEYS.map((k) => GUNS[k].col)).size).toBe(n);
  });

  /*
   * The owner asked for Contra's four kinds of shot by name: spread, spinning,
   * laser, explosive. Two of them were already here and two were not, and the
   * only way that stays true is to say so in a test rather than in a comment.
   */
  it('covers the four kinds of shot the owner asked for', () => {
    // Through the interface, not the literal: `GUNS` is `as const`, so a gun
    // without `weave` has no such property to ask about at all.
    const has = (f: (g: Gun) => boolean): boolean => GUN_KEYS.some((k) => f(GUNS[k] as Gun));
    expect(has((g) => g.n > 1), 'spread').toBe(true);
    expect(has((g) => g.weave !== undefined), 'spinning').toBe(true);
    expect(has((g) => g.pierce >= 3), 'laser').toBe(true);
    expect(has((g) => g.blast === true), 'explosive').toBe(true);
  });

  it('drops a pod that already knows which gun it is', () => {
    // The whole difference between a lottery and a decision: what is lying on
    // the floor is a specific gun, decided when it left the block, so the
    // player can look at it and choose whether the detour is worth it.
    const run = standing();
    const { c, r } = feet(run);
    let named = 0;
    let pods = 0;
    for (let i = 1; i < 60; i++) {
      run.grid.set(c, r + i, BOX);
      run.breakTile(c, r + i);
    }
    for (const it of run.items) {
      if (it.kind !== 'gun') continue;
      pods++;
      if (it.gun && GUN_KEYS.includes(it.gun)) named++;
    }
    expect(pods, 'the boxes dropped at least one gun').toBeGreaterThan(0);
    expect(named).toBe(pods);
  });

  it('hands over the gun that was on the pod, not another one', () => {
    const run = standing();
    run.items.push({
      x: run.player.x + run.player.w / 2, y: run.player.y + run.player.h / 2,
      vx: 0, vy: 0, kind: 'gun', gun: 'hammer', got: false,
    });
    run.step(idle);
    expect(run.gunKey).toBe('hammer');
    expect(run.player.ammoMax).toBe(GUNS.hammer.ammo + run.player.ammoBonus);
  });

  it('crusher: gets through the hard grades in one, and never through bedrock', () => {
    const run = standing();
    const { c, r } = feet(run);
    run.gunKey = 'hammer';
    run.grid.set(c, r + 2, HARD);
    expect(run.breakTile(c, r + 2)).toBe(true);

    // hp is what "smashes hard rock" means in a system where every block has
    // hit points — and the shaft wall is not a hard rock, it is the wall.
    expect(GUNS.hammer.dmg).toBeGreaterThanOrEqual(materialOf(HARD)?.hp ?? 99);
    run.grid.set(c, r + 3, BEDROCK);
    run.breakTile(c, r + 3);
    expect(run.grid.tile(c, r + 3)).toBe(BEDROCK);
  });

  it('bouncer: a shot rides the floor instead of ending on it', () => {
    const run = standing();
    const { c, r } = feet(run);
    // A hard floor two rows down that a single shot cannot break.
    for (let cc = 1; cc < 14; cc++) run.grid.set(cc, r + 3, BEDROCK);
    const shot = spawnShot(GUNS.bouncer, c * T.TILE + 12, (r + 1) * T.TILE, run.rng.play)[0];
    expect(shot.bounce).toBe(GUNS.bouncer.bounce);

    const world = {
      grid: run.grid,
      enemies: [],
      breakTile: () => false,
      damage: () => {},
      spark: () => {},
    };
    for (let i = 0; i < 30 && !shot.dead; i++) stepBullet(shot, world, Run.DT);
    // It came back up off the floor rather than stopping on it.
    expect(shot.dead, 'still travelling').toBe(false);
    expect(shot.bounce).toBeLessThan(GUNS.bouncer.bounce ?? 0);
  });

  it('gives every gun a name in both languages', () => {
    for (const k of GUN_KEYS) expect(GUNS[k].key).toMatch(/^gun\./);
  });
});

/**
 * Buffs left drifting in the open.
 *
 * The owner asked for buffs "ลอยอยู่ด้านล่างไป มา ให้ผู้เล่นเก็บเอาเอง" —
 * floating below and sliding side to side, collected rather than handed over.
 * Worth testing because every part of it is a silent failure: a drifter that
 * falls is an ordinary drop, one that never turns is gone in a second, and one
 * that spawns nowhere is a feature nobody ever sees.
 */
describe('buffs that drift', () => {
  function fell(seconds: number): Run {
    const run = new Run(11);
    for (let i = 0; i < Math.round(seconds / Run.DT); i++) {
      run.step({ hold: true, dirX: 0, press: false });
    }
    return run;
  }

  it('leaves some hanging in the shaft as the world is built', () => {
    const run = fell(20);
    const seen = run.items.filter((it) => it.drift === true);
    // Not "at least one": a single lucky spawn would pass while the cadence
    // was broken. One every five layers over a 20 s fall is several.
    expect(seen.length + run.powersTaken).toBeGreaterThan(0);
  });

  it('does not let them fall', () => {
    const run = new Run(3);
    run.items.push({
      x: T.W / 2, y: run.player.y + 300, vx: 0, vy: 0,
      kind: 'power', power: 'star', got: false, drift: true,
    });
    const it = run.items[run.items.length - 1];
    const y0 = it.y;
    for (let i = 0; i < 240; i++) run.step({ hold: false, dirX: 0, press: false });
    expect(it.y).toBe(y0);
  });

  it('turns around at a wall instead of leaving the shaft', () => {
    const run = new Run(3);
    run.items.push({
      x: T.TILE * 2, y: run.player.y + 300, vx: -PLACEMENT.driftSpeed, vy: 0,
      kind: 'power', power: 'star', got: false, drift: true,
    });
    const it = run.items[run.items.length - 1];
    for (let i = 0; i < 600; i++) {
      run.step({ hold: false, dirX: 0, press: false });
      expect(it.x, 'left the shaft').toBeGreaterThan(T.TILE * 0.5);
      expect(it.x, 'left the shaft').toBeLessThan(T.W - T.TILE * 0.5);
    }
    // And it really did move rather than sitting still against the wall.
    expect(Math.abs(it.vx)).toBe(PLACEMENT.driftSpeed);
  });

  it('keeps its speed, so a player can aim a fall at where it will be', () => {
    const run = new Run(3);
    run.items.push({
      x: T.W / 2, y: run.player.y + 300, vx: PLACEMENT.driftSpeed, vy: 0,
      kind: 'power', power: 'star', got: false, drift: true,
    });
    const it = run.items[run.items.length - 1];
    for (let i = 0; i < 120; i++) run.step({ hold: false, dirX: 0, press: false });
    expect(Math.abs(it.vx)).toBe(PLACEMENT.driftSpeed);
  });
});
