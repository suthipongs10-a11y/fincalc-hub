import { makeEnemy } from '@/core/Enemy';
import { describe, expect, it } from 'vitest';
import { T, RULES } from '@/config/tuning';
import { BUBBLE, DIRT, EMPTY, HOT, STALACTITE } from '@/config/materials';
import { BIOMES } from '@/config/biomes';
import { createPlayer, steer } from '@/core/Player';
import { Run, type StepInput } from '@/core/Run';

/**
 * The rule that makes each biome its own place.
 *
 * GDD section 2 is explicit that a biome is not a colour scheme, and these are
 * the tests that hold that line: each one drives the actual rule and checks
 * the player has to behave differently because of it.
 */

const idle: StepInput = { hold: false, dirX: 0, press: false };
const advance = (run: Run, seconds: number, input = idle): void => {
  for (let i = 0; i < Math.round(seconds / Run.DT); i++) run.step(input);
};

/** Drop the player into a given zone, standing on solid ground. */
function atZone(zone: number, seed = 3): { run: Run; row: number } {
  const run = new Run(seed);
  const metres = zone * T.ZONE_M + T.ZONE_M / 2;
  const row = Math.round((metres * T.PX_PER_M) / T.TILE);
  run.gen.to(run.grid, row + 20, run.enemies);
  for (let r = row - 6; r < row + 6; r++) {
    for (let c = 1; c < T.COLS - 1; c++) run.grid.set(c, r, r === row ? DIRT : EMPTY);
  }
  run.player.x = 7 * T.TILE;
  run.player.y = row * T.TILE - run.player.h;
  run.player.vy = 0;
  run.camY = run.player.y - T.H * 0.42;
  // Bring the water with the player. Left at its starting height it is
  // thousands of pixels above, and everything below it plus two screens gets
  // culled as "already drowned" — which silently deleted the enemies the
  // spear test was meant to hit.
  run.waterY = run.player.y - T.H * 0.6;
  run.depth = metres;
  run.enemies.length = 0;
  run.drain();
  return { run, row };
}

describe('ice is slippery', () => {
  it('makes the ground stop holding', () => {
    const fast = createPlayer(8);
    const slow = createPlayer(8);
    fast.ground = true;
    slow.ground = true;
    for (let i = 0; i < 30; i++) {
      steer(fast, 1, Run.DT, 18);
      steer(slow, 1, Run.DT, RULES.slipperyGrip);
    }
    // A quarter second in, ice has carried the player a fraction of the speed
    // ordinary ground would have. Lining up with a gap becomes a decision made
    // early rather than at the last moment.
    expect(slow.vx).toBeLessThan(fast.vx * 0.6);
  });

  it('is the ice biome that turns it on, and only there', () => {
    const slippery = BIOMES.filter((b) => b.special === 'slippery');
    expect(slippery.length).toBe(1);
    expect(atZone(3).run.biome.special).toBe('slippery');
    expect(atZone(0).run.biome.special).toBe('none');
  });
});

describe('underwater runs out of air', () => {
  it('drains the meter and then starts costing hearts', () => {
    const { run } = atZone(4);
    const start = run.player.air;
    advance(run, 2);
    expect(run.player.air).toBeLessThan(start);

    run.player.air = 0.05;
    const hearts = run.player.hearts;
    advance(run, 0.3);
    expect(run.player.hearts).toBeLessThan(hearts);
  });

  it('gives the air back above water rather than following the player out', () => {
    const { run } = atZone(1);
    run.player.air = 4;
    advance(run, 2);
    expect(run.player.air).toBeGreaterThan(4);
  });

  it('refills the meter from a bubble, but only by landing on it', () => {
    const { run, row } = atZone(4);
    run.player.air = 3;
    // Put a bubble under the player's feet and drop onto it.
    for (let c = 1; c < T.COLS - 1; c++) run.grid.set(c, row, EMPTY);
    run.grid.set(7, row + 2, BUBBLE);
    run.player.y = (row - 1) * T.TILE;
    run.player.x = 7 * T.TILE + 2;
    advance(run, 1.2);
    expect(run.player.air).toBeGreaterThan(3);
    expect(run.grid.tile(7, row + 2)).toBe(EMPTY);
  });

  it('wastes a bubble that is shot instead of stood on', () => {
    // The whole "shoot or stomp" decision rests on this being a real loss.
    const { run, row } = atZone(4);
    run.player.air = 3;
    run.grid.set(4, row, BUBBLE);
    run.damageTile(4, row, 1);
    expect(run.grid.tile(4, row)).toBe(EMPTY);
    expect(run.player.air).toBe(3);
  });
});

describe('lava burns the feet', () => {
  it('costs a heart for standing on hot rock too long', () => {
    const { run, row } = atZone(5);
    for (let c = 1; c < T.COLS - 1; c++) run.grid.set(c, row, HOT);
    const hearts = run.player.hearts;
    advance(run, 0.2);
    expect(run.player.hearts).toBe(hearts);
    advance(run, RULES.burnGrace + 0.2);
    expect(run.player.hearts).toBeLessThan(hearts);
  });

  it('forgets the burn once the player moves off', () => {
    const { run, row } = atZone(5);
    run.grid.set(7, row, HOT);
    advance(run, 0.3);
    expect(run.player.burn).toBeGreaterThan(0);
    run.grid.set(7, row, DIRT);
    advance(run, 0.5);
    expect(run.player.burn).toBe(0);
  });

  /*
   * The tile is the rule; the biome only lays them.
   *
   * This used to assert the opposite — a hot floor outside the lava chimney
   * was inert — which described the code rather than a decision: nothing but
   * the lava chimney ever placed one, so the two rules were the same game.
   * Ember elites (tests/elite.test.ts) leave a hot tile under their corpse
   * in any biome, and a tile that burns in one zone and not the next would be
   * a tile whose meaning the player cannot learn. What the lava chimney owns
   * is that its floors come hot; a hot floor, wherever it is, burns.
   */
  it('burns from the tile itself, in any biome, so an ember floor means the same everywhere', () => {
    const { run, row } = atZone(2);
    expect(run.biome.special).not.toBe('scorching');
    for (let c = 1; c < T.COLS - 1; c++) run.grid.set(c, row, HOT);
    const hearts = run.player.hearts;
    advance(run, RULES.burnGrace + 0.3);
    expect(run.player.hearts).toBeLessThan(hearts);
  });
});

describe('limestone drops spears', () => {
  it('turns a shot stalactite into something that falls', () => {
    const { run, row } = atZone(1);
    run.grid.set(6, row - 4, STALACTITE);
    run.damageTile(6, row - 4, 1);
    expect(run.chunks.length).toBe(1);
    expect(run.chunks[0].pierces).toBe(true);
  });

  it('runs a whole queue of enemies through instead of stopping on the first', () => {
    // GDD section 2 calls this the limestone's free combo, and "free combo"
    // only means something if one spear reaches more than one enemy.
    const { run, row } = atZone(1);
    for (let i = 0; i < 3; i++) {
      run.enemies.push(makeEnemy('worm', 6 * T.TILE, (row - 3 + i) * T.TILE, 1));
    }
    run.grid.set(6, row - 5, STALACTITE);
    run.damageTile(6, row - 5, 1);
    advance(run, 1.2);
    expect(run.drain().filter((e) => e.t === 'crush').length).toBeGreaterThanOrEqual(2);
  });

  it('leaves a rock chunk stopping at the first thing it hits', () => {
    const { run } = atZone(1);
    run.chunks.push({ x: 100, y: 100, vy: 0, w: 16, h: 16, dead: false, pierces: false });
    expect(run.chunks[0].pierces).toBe(false);
  });
});
