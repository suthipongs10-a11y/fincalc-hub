import { describe, expect, it } from 'vitest';
import { MOUNT, PROTO, RULES, T } from '@/config/tuning';
import { MOUNTS, MOUNT_IDS, mountOf, mountsAtM } from '@/config/mounts';
import { BIOMES } from '@/config/biomes';
import { CONTRAST, contrast } from '@/config/colour';
import { DIRT, HIDDEN } from '@/config/materials';
import { EMPTY } from '@/core/Grid';
import { makeEnemy } from '@/core/Enemy';
import { Run, type StepInput } from '@/core/Run';

/**
 * The creatures you ride.
 *
 * Every test below watches a rule from OUTSIDE — a tile that is gone, a
 * velocity that is larger, a heart that was not spent. None of them reads the
 * flag that caused it, because a flag that is set and never acted on passes
 * that kind of test and fails the player.
 */

const idle: StepInput = { hold: false, dirX: 0, press: false };

function play(run: Run, seconds: number, input: StepInput = idle): void {
  const steps = Math.round(seconds / Run.DT);
  for (let i = 0; i < steps && run.state === 'playing'; i++) run.step(input);
}

/** A run with the player standing still on the starting floor. */
function standing(seed = 7): Run {
  const run = new Run(seed);
  play(run, 0.3);
  expect(run.player.ground).toBe(true);
  return run;
}

const feetCell = (run: Run): { c: number; r: number } => ({
  c: Math.floor((run.player.x + run.player.w / 2) / T.TILE),
  r: Math.floor((run.player.y + run.player.h) / T.TILE),
});

describe('the cast', () => {
  it('is eight creatures, each with exactly one rule', () => {
    expect(MOUNTS).toHaveLength(8);
    expect(new Set(MOUNT_IDS).size).toBe(8);
    for (const m of MOUNTS) {
      // The whole design rests on this: a creature is one rule you can name,
      // not a stat line. Two rules on one creature and the player can no
      // longer tell which of them is the thing they are feeling.
      const rules = Object.keys(m).filter(
        (k) => !['id', 'name', 'blurb', 'colour', 'fromM'].includes(k)
      );
      expect(rules, `${m.id} has ${rules.length} rules: ${rules.join(', ')}`).toHaveLength(1);
    }
  });

  it('opens the cast up as the player goes down, and never closes it', () => {
    expect(mountsAtM(0).length).toBeGreaterThanOrEqual(2);
    expect(mountsAtM(600)).toHaveLength(8);
    let last = 0;
    for (let m = 0; m <= 700; m += 20) {
      const n = mountsAtM(m).length;
      expect(n, `${m} m`).toBeGreaterThanOrEqual(last);
      last = n;
    }
  });

  it('gives every creature a colour that reads in every biome it can be carried into', () => {
    // A creature is picked up in one zone and ridden into the next, so unlike
    // an enemy it has no home palette to be measured against — it has to clear
    // all six.
    for (const m of MOUNTS) {
      for (const b of BIOMES) {
        const onDirt = contrast(m.colour, b.palette.dirt);
        const onSky = contrast(m.colour, b.palette.sky);
        expect(onDirt, `${m.id} on ${b.key} dirt = ${onDirt.toFixed(2)}`).toBeGreaterThan(1.4);
        expect(onSky, `${m.id} on ${b.key} sky = ${onSky.toFixed(2)}`).toBeGreaterThanOrEqual(
          CONTRAST.enemyOnSky
        );
      }
    }
  });
});

describe('finding one', () => {
  it('comes out of a broken block once the depth has come round', () => {
    const run = standing();
    run.depth = MOUNT.firstM + 1;
    const { c, r } = feetCell(run);
    run.grid.set(c, r + 1, DIRT);
    run.breakTile(c, r + 1);
    const loose = run.items.filter((it) => it.kind === 'mount');
    expect(loose).toHaveLength(1);
    expect(MOUNT_IDS).toContain(loose[0].mount);
  });

  it('does not hand out a second one straight away', () => {
    const run = standing();
    run.depth = MOUNT.firstM + 1;
    const { c, r } = feetCell(run);
    for (const dr of [1, 2, 3]) {
      run.grid.set(c, r + dr, DIRT);
      run.breakTile(c, r + dr);
    }
    expect(run.items.filter((it) => it.kind === 'mount')).toHaveLength(1);
  });

  it('is picked up by touching it, and says so', () => {
    const run = standing();
    run.drain();
    run.items.push({
      x: run.player.x + run.player.w / 2,
      y: run.player.y + run.player.h / 2,
      vx: 0, vy: 0, kind: 'mount', mount: 'auger', got: false,
    });
    run.step(idle);
    expect(run.mount?.id).toBe('auger');
    expect(run.drain().some((e) => e.t === 'mount' && e.id === 'auger')).toBe(true);
  });
});

describe('one at a time', () => {
  it('drops the one you are riding when you take another', () => {
    const run = standing();
    run.mount = mountOf('auger');
    run.drain();
    run.items.push({
      x: run.player.x + run.player.w / 2,
      y: run.player.y + run.player.h / 2,
      vx: 0, vy: 0, kind: 'mount', mount: 'jack', got: false,
    });
    run.step(idle);

    expect(run.mount?.id).toBe('jack');
    const events = run.drain();
    expect(events.some((e) => e.t === 'dismount' && e.id === 'auger' && !e.hit)).toBe(true);
    // The old one is still in the world, and briefly out of reach — otherwise
    // it would be swallowed again on the same frame it was let go.
    const dropped = run.items.find((it) => it.kind === 'mount' && it.mount === 'auger');
    expect(dropped).toBeDefined();
    expect(dropped?.wait).toBeGreaterThan(0);
  });

  it('spends the creature on a hit instead of a heart, and throws it clear', () => {
    const run = standing();
    const hearts = run.player.hearts;
    run.mount = mountOf('auger');
    run.drain();
    // Rock, landing on the player. Without a creature this costs a heart.
    run.chunks.push({
      x: run.player.x + run.player.w / 2,
      y: run.player.y + run.player.h / 2,
      vy: 0, w: 12, h: 12, dead: false, pierces: false,
    });
    run.step(idle);

    expect(run.player.hearts).toBe(hearts);
    expect(run.mount).toBeNull();
    expect(run.drain().some((e) => e.t === 'dismount' && e.hit)).toBe(true);
    expect(run.items.some((it) => it.kind === 'mount' && it.mount === 'auger')).toBe(true);
  });

  it('costs a heart once there is nothing left to throw', () => {
    const run = standing();
    const hearts = run.player.hearts;
    run.chunks.push({
      x: run.player.x + run.player.w / 2,
      y: run.player.y + run.player.h / 2,
      vy: 0, w: 12, h: 12, dead: false, pierces: false,
    });
    run.step(idle);
    expect(run.player.hearts).toBe(hearts - 1);
  });
});

describe('the eight rules, each seen from outside', () => {
  it('mole: the soil under your feet gives way, and rock still holds you', () => {
    const run = standing();
    const { c, r } = feetCell(run);
    run.grid.set(c, r, DIRT);
    run.mount = mountOf('auger');
    run.step(idle);
    expect(run.grid.tile(c, r)).toBe(EMPTY);

    // The same floor, without the mole, is still there a second later.
    const control = standing();
    const cell = feetCell(control);
    control.grid.set(cell.c, cell.r, DIRT);
    play(control, 1);
    expect(control.grid.tile(cell.c, cell.r)).toBe(DIRT);
  });

  it('frog: every launch off the floor is bigger', () => {
    const jumpVy = (mount: 'jack' | null): number => {
      const run = standing();
      if (mount) run.mount = mountOf(mount);
      run.step({ hold: false, dirX: 0, press: true });
      return run.player.vy;
    };
    const plain = jumpVy(null);
    const frog = jumpVy('jack');
    expect(frog).toBeLessThan(plain);
    expect(frog / plain).toBeCloseTo(mountOf('jack').bounce ?? 1, 1);
  });

  it('firefly: a hidden block nearby gives itself away, once, without opening', () => {
    const run = standing();
    const { c, r } = feetCell(run);
    const hc = c + 1;
    const hr = r + 2;
    run.grid.set(hc, hr, HIDDEN);
    run.mount = mountOf('scanner');
    run.drain();

    run.step(idle);
    const first = run.drain().filter((e) => e.t === 'reveal');
    expect(first.length).toBeGreaterThan(0);
    // Pointed at, not opened: the prize is still behind a round.
    expect(run.grid.tile(hc, hr)).toBe(HIDDEN);

    run.step(idle);
    expect(run.drain().some((e) => e.t === 'reveal')).toBe(false);
  });

  it('pangolin: falling rock bounces off', () => {
    const run = standing();
    const hearts = run.player.hearts;
    run.mount = mountOf('bulwark');
    run.chunks.push({
      x: run.player.x + run.player.w / 2,
      y: run.player.y + run.player.h / 2,
      vy: 0, w: 12, h: 12, dead: false, pierces: false,
    });
    run.step(idle);
    // Neither the heart nor the creature: armour is not a spare life.
    expect(run.player.hearts).toBe(hearts);
    expect(run.mount?.id).toBe('bulwark');
  });

  it('pangolin: a spiked back bounces you off, and stays alive', () => {
    // The spike role is "looks stompable and is not", and it is the reason the
    // gun exists (GDD section 5). Armour removes the damage and nothing else:
    // a creature that turned a porcupine into a stomp would delete one of the
    // five jobs the whole bestiary is built from.
    const drop = (mount: 'bulwark' | null) => {
      const run = standing();
      const p = run.player;
      p.y -= 60;
      p.ground = false;
      p.vy = 300;
      if (mount) run.mount = mountOf(mount);
      // The shaft has its own enemies in it already, so hold on to this one
      // rather than counting the list.
      const spike = makeEnemy('porcupine', p.x - 1, p.y + p.h - 4, 1);
      run.enemies.push(spike);
      const hearts = p.hearts;
      run.step(idle);
      return {
        lost: hearts - p.hearts,
        vy: p.vy,
        alive: spike.alive,
        combo: p.combo,
        vx: p.vx,
        riding: run.mount?.id ?? null,
      };
    };

    const bare = drop(null);
    expect(bare.lost).toBe(1);

    const scaled = drop('bulwark');
    expect(scaled.lost).toBe(0);
    /*
     * And still being ridden — this is the assertion that makes the test
     * mean anything.
     *
     * Every hit throws the creature clear instead of costing a heart, so
     * "no heart lost" is ALSO what a pangolin taking an ordinary spike hit
     * looks like. Deleting the armour branch passed the first three checks
     * for exactly that reason; only the creature still being under your feet
     * separates "bounced off" from "that one cost me the pangolin".
     */
    expect(scaled.riding).toBe('bulwark');
    // And sideways, not straight up. Straight up is a trampoline: the body
    // comes down on the same spiked back and does it again forever, which is
    // how twenty-three runs in six hundred ended on one stationary porcupine.
    expect(Math.abs(scaled.vx), 'glanced off to one side').toBeGreaterThan(50);
    // Bounced, not stomped: it is still there and it paid no combo.
    expect(scaled.vy).toBeLessThan(0);
    expect(scaled.alive).toBe(true);
    expect(scaled.combo).toBe(0);
  });

  it('ant: breaking a block hands back a round', () => {
    const run = standing();
    const { c, r } = feetCell(run);
    run.player.ammo = 1;
    run.mount = mountOf('loader');
    run.grid.set(c, r + 2, DIRT);
    run.breakTile(c, r + 2);
    expect(run.player.ammo).toBe(2);

    // And never past the magazine.
    run.player.ammo = run.player.ammoMax;
    run.grid.set(c, r + 3, DIRT);
    run.breakTile(c, r + 3);
    expect(run.player.ammo).toBe(run.player.ammoMax);
  });

  it('beetle: crystals come from further than an arm away', () => {
    const far = PROTO.pickupRadius * 2;
    const collect = (mount: 'magrig' | null): number => {
      const run = standing();
      if (mount) run.mount = mountOf(mount);
      const gems = run.gems;
      run.items.push({
        x: run.player.x + run.player.w / 2 + far,
        y: run.player.y + run.player.h / 2,
        vx: 0, vy: 0, kind: 'gem', got: false,
      });
      run.step(idle);
      return run.gems - gems;
    };
    expect(collect(null)).toBe(0);
    expect(collect('magrig')).toBeGreaterThan(0);
  });

  it('eel: the air meter does not run down under water', () => {
    const air = (mount: 'divepod' | null): number => {
      const run = standing();
      // Deep enough to be in the drowning biome, which is the only place the
      // meter means anything.
      run.depth = 4 * T.ZONE_M + 10;
      expect(run.biome.special).toBe('drowning');
      run.player.air = RULES.air.max;
      if (mount) run.mount = mountOf(mount);
      play(run, 2);
      return run.player.air;
    };
    expect(air(null)).toBeLessThan(RULES.air.max);
    expect(air('divepod')).toBe(RULES.air.max);
  });

  it('otter: the water climbs more slowly', () => {
    const climb = (mount: 'dredger' | null): number => {
      const run = standing();
      run.depth = 200;
      if (mount) run.mount = mountOf(mount);
      const from = run.waterY;
      play(run, 2);
      return run.waterY - from;
    };
    const plain = climb(null);
    const otter = climb('dredger');
    expect(plain).toBeGreaterThan(0);
    expect(otter).toBeGreaterThan(0);
    expect(otter).toBeLessThan(plain);
  });
});
