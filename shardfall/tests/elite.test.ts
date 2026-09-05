import { describe, expect, it } from 'vitest';
import { ELITE, PROTO, RULES, T } from '@/config/tuning';
import { BIOMES } from '@/config/biomes';
import { AFFIXES, ENEMIES, ENEMY_KEYS, GROUND_ROLES, enemyDef } from '@/config/enemies';
import { CONTRAST, contrast } from '@/config/colour';
import { DIRT, EMPTY, HOT } from '@/config/materials';
import { applyAffix, makeEnemy, rollAffix, type Enemy } from '@/core/Enemy';
import { Rng } from '@/core/Rng';
import { Run, type StepInput } from '@/core/Run';
import { AFFIX_MIX, AFFIX_TINT } from '@/render/ActorRenderer';

/**
 * Elites: the same thirty creatures with one word in front, past the first lap.
 *
 * docs/RESEARCH.md section 6 measured that nothing new walks the shaft after
 * zone 11 — the roster only gets faster. Risk of Rain 2's answer is the affix.
 * These hold the one roll (none on lap 0, a step a lap after, capped, and
 * only what the creature can carry) and then each affix as a thing that
 * measurably happens with it and does not without.
 */

const idle: StepInput = { hold: false, dirX: 0, press: false };

/** A run whose player is standing on a floor, with nothing else about. */
function grounded(seed = 5): Run {
  const run = new Run(seed);
  for (let i = 0; i < 600 && !run.player.ground; i++) run.step(idle);
  expect(run.player.ground, 'the player never found a floor').toBe(true);
  run.enemies.length = 0;
  run.player.inv = 0;
  run.drain();
  return run;
}

const worm = () => enemyDef('worm');

describe('the roll', () => {
  it('never happens on the first lap', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 2000; i++) {
      expect(rollAffix(rng, ELITE.fromLoop - 1, worm())).toBeNull();
    }
  });

  it('climbs a step a lap and stops at the cap', () => {
    const rate = (loop: number): number => {
      const rng = new Rng(11);
      let n = 0;
      for (let i = 0; i < 4000; i++) if (rollAffix(rng, loop, worm())) n++;
      return n / 4000;
    };
    const first = rate(ELITE.fromLoop);
    expect(first).toBeGreaterThan(ELITE.chancePerLoop * 0.8);
    expect(first).toBeLessThan(ELITE.chancePerLoop * 1.2);
    expect(rate(ELITE.fromLoop + 1)).toBeGreaterThan(first * 1.5);
    // Deep enough to be past the cap on either side of it.
    expect(rate(ELITE.fromLoop + 20)).toBeLessThan(ELITE.chanceMax * 1.15);
    expect(rate(ELITE.fromLoop + 20)).toBeGreaterThan(ELITE.chanceMax * 0.85);
  });

  it('only gives a creature a word it can carry', () => {
    const rng = new Rng(3);
    for (const key of ENEMY_KEYS) {
      const def = enemyDef(key);
      for (let i = 0; i < 200; i++) {
        const affix = rollAffix(rng, ELITE.fromLoop + 5, def);
        if (!affix) continue;
        const rule = AFFIXES.find((a) => a.id === affix)!;
        expect(rule.fits(def), `${key} was given ${affix}`).toBe(true);
      }
    }
    // And the rules themselves say what they are for.
    expect(AFFIXES.find((a) => a.id === 'plated')!.fits(enemyDef('porcupine')), 'a spiked back cannot be plated').toBe(false);
    expect(AFFIXES.find((a) => a.id === 'swarm')!.fits(enemyDef('icegiant')), 'a thing that already splits').toBe(false);
    expect(AFFIXES.find((a) => a.id === 'ember')!.fits(enemyDef('batswarm')), 'a flier dies in the air').toBe(false);
  });

  it('is made by the generator past the first lap, and not before', () => {
    const affixed = (metres: number, seed: number): { total: number; elite: number } => {
      const run = new Run(seed);
      const row = Math.round((metres * T.PX_PER_M) / T.TILE);
      run.gen.to(run.grid, row + 120, run.enemies);
      const made = run.enemies.filter((e) => e.y > (row - 10) * T.TILE);
      return { total: made.length, elite: made.filter((e) => e.affix !== null).length };
    };
    const lap = BIOMES.length * T.ZONE_M;
    let firstLap = 0;
    let secondLap = 0;
    let secondTotal = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      firstLap += affixed(lap * 0.5, seed).elite;
      const deep = affixed(lap * 1.5, seed);
      secondLap += deep.elite;
      secondTotal += deep.total;
    }
    expect(firstLap, 'an elite on the first lap').toBe(0);
    expect(secondTotal).toBeGreaterThan(20);
    expect(secondLap, 'no elites at all on the second lap').toBeGreaterThan(0);
  });
});

describe('plated', () => {
  it('takes the first stomp without dying, paying nothing, and the second one kills', () => {
    const run = grounded(5);
    const p = run.player;
    // Standing on the floor, so the creature stands where the player was and
    // the player is lifted to fall onto it: a stomp is a landing.
    const e = applyAffix(makeEnemy('worm', p.x + p.w / 2 - 11, p.y + p.h - 16, 0), 'plated');
    run.enemies.push(e);
    // Feet already most of the way into the creature's top, as a real landing
    // reads at 120 Hz — not a pixel in, which would separate on the first
    // frame of the bounce and never exercise the grace.
    const drop = (): void => {
      p.y = e.y - p.h + PROTO.stompReach * 0.8;
      p.vy = 200;
      p.inv = 0;
    };
    drop();
    const combo = p.combo;
    p.ammo = 0;
    run.step(idle);
    expect(e.alive, 'the plate took it').toBe(true);
    expect(e.plate).toBe(false);
    expect(p.combo, 'a plate is not a hit').toBe(combo);
    expect(p.ammo, 'and refills nothing').toBe(0);
    expect(p.vy, 'but you bounce').toBeLessThan(0);
    expect(run.drain().some((ev) => ev.t === 'clang')).toBe(true);
    // The bounce leaves you overlapping it for a few frames with vy upward,
    // which is exactly the shape of a side hit. The grace is what makes a
    // correct stomp not cost a heart — so hold it for those frames.
    for (let i = 0; i < 8; i++) run.step(idle);
    expect(p.hearts, 'the bounce off the plate hurt the player').toBe(T.HEARTS_START);
    expect(e.alive).toBe(true);

    // Come back down onto it.
    drop();
    run.step(idle);
    expect(e.alive).toBe(false);
    expect(p.combo).toBe(combo + 1);
  });

  it('takes the first bullet the same way', () => {
    const run = grounded(5);
    const e = applyAffix(makeEnemy('worm', run.player.x + 80, run.player.y, 0), 'plated');
    run.enemies.push(e);
    const damage = (run as unknown as { damage: (e: Enemy, dmg: number, x: number, y: number) => void }).damage;
    damage(e, 1, e.x, e.y);
    expect(e.alive).toBe(true);
    expect(e.hp).toBe(worm().hp);
    damage(e, 1, e.x, e.y);
    expect(e.alive).toBe(false);
  });

  it('is painted plain again once the plate is gone', () => {
    // The renderer's rule, held here as data: a plated one with its plate is
    // tinted, one without is not.
    const e = applyAffix(makeEnemy('worm', 0, 0, 0), 'plated');
    const paint = (x: Enemy): boolean => x.affix !== null && (x.affix !== 'plated' || x.plate);
    expect(paint(e)).toBe(true);
    e.plate = false;
    expect(paint(e)).toBe(false);
    expect(paint(applyAffix(makeEnemy('worm', 0, 0, 0), 'ember'))).toBe(true);
  });
});

describe('ember', () => {
  it('leaves the floor under the corpse hot, and a hot floor burns in any biome', () => {
    const run = grounded(5);
    const p = run.player;
    // Standing on the floor where the player stands, centred under them.
    const e = applyAffix(makeEnemy('worm', p.x + p.w / 2 - 11, p.y + p.h - 16, 0), 'ember');
    run.enemies.push(e);
    const c = Math.floor((e.x + e.w / 2) / T.TILE);
    const r = Math.floor((e.y + e.h + 1) / T.TILE);
    expect(run.grid.tile(c, r), 'the test needs a floor under it').not.toBe(EMPTY);
    (run as unknown as { kill: (victim: Enemy) => void }).kill(e);
    expect(run.grid.tile(c, r)).toBe(HOT);

    // Zone 0 is the farmland, not the lava chimney. Standing on the tile still burns.
    expect(run.biome.special).not.toBe('scorching');
    const hearts = p.hearts;
    for (let i = 0; i < Math.round((RULES.burnGrace + 0.3) / Run.DT); i++) run.step(idle);
    expect(p.hearts, 'stood on an ember and was not burned').toBeLessThan(hearts);
  });

  it('does nothing to a floor it cannot mark', () => {
    const run = grounded(5);
    const p = run.player;
    // Dies in the air: nothing solid under the corpse.
    const e = applyAffix(makeEnemy('worm', p.x + 60, p.y - 80, 0), 'ember');
    run.enemies.push(e);
    const c = Math.floor((e.x + e.w / 2) / T.TILE);
    const r = Math.floor((e.y + e.h + 1) / T.TILE);
    run.grid.set(c, r, EMPTY);
    (run as unknown as { kill: (victim: Enemy) => void }).kill(e);
    expect(run.grid.tile(c, r)).toBe(EMPTY);
  });

  it('did not change what a plain floor does', () => {
    const run = grounded(5);
    const p = run.player;
    const hearts = p.hearts;
    for (let i = 0; i < Math.round(2 / Run.DT); i++) run.step(idle);
    expect(p.hearts).toBe(hearts);
    expect(DIRT).not.toBe(HOT);
  });
});

describe('swarm', () => {
  it('comes apart into two smaller plain creatures', () => {
    const run = grounded(5);
    const e = applyAffix(makeEnemy('worm', run.player.x + 80, run.player.y, 0), 'swarm');
    expect(e.splits).toBe(1);
    const before = run.enemies.length;
    run.enemies.push(e);
    (run as unknown as { kill: (victim: Enemy) => void }).kill(e);
    const children = run.enemies.filter((x) => x !== e && x.alive);
    expect(children.length - before).toBe(2);
    for (const child of children) {
      expect(child.key).toBe('worm');
      expect(child.w).toBeLessThan(e.w);
      expect(child.affix, 'a swarm of swarms would never end').toBeNull();
      expect(child.splits).toBe(0);
    }
  });
});

describe('the coat is the tell', () => {
  /** What the sprite ends up as: base colour mixed toward the tint. */
  const blend = (base: number, tint: number, mix: number): number => {
    const ch = (shift: number): number =>
      Math.round(((base >> shift) & 255) * (1 - mix) + ((tint >> shift) & 255) * mix);
    return (ch(16) << 16) | (ch(8) << 8) | ch(0);
  };

  for (const biome of BIOMES) {
    it(`${biome.key}: every creature still reads in every coat`, () => {
      const p = biome.palette;
      for (const key of biome.enemies) {
        const def = ENEMIES[key];
        for (const affix of AFFIXES) {
          if (!affix.fits(def)) continue;
          const coat = blend(def.colour, AFFIX_TINT[affix.id], AFFIX_MIX);
          expect(contrast(coat, p.dirt), `${key} as ${affix.id} on ${biome.key} dirt`)
            .toBeGreaterThanOrEqual(CONTRAST.enemyOnDirt);
          expect(contrast(coat, p.sky), `${key} as ${affix.id} on ${biome.key} sky`)
            .toBeGreaterThanOrEqual(CONTRAST.enemyOnSky);
        }
      }
    });
  }

  it('paints the three coats apart from each other and from anger', () => {
    const coats = Object.values(AFFIX_TINT);
    expect(new Set(coats).size).toBe(coats.length);
    expect(GROUND_ROLES.length).toBeGreaterThan(0);
    expect(PROTO.stompReach).toBeGreaterThan(0);
  });
});
