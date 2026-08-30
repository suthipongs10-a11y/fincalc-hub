import { describe, expect, it } from 'vitest';
import { T, ENEMY } from '@/config/tuning';
import { DIRT, EMPTY, Grid } from '@/core/Grid';
import { BIOMES } from '@/config/biomes';
import { ENEMIES, ENEMY_KEYS, GROUND_ROLES, ROLE_SPEED, enemyDef, type Role } from '@/config/enemies';
import {
  bulletProof, defOf, makeEnemy, speedOf, splitInto, stompable, updateEnemy,
  type Enemy, type EnemyWorld,
} from '@/core/Enemy';

/**
 * A test per role, which the M3 gate asks for by name.
 *
 * Each role exists to teach one thing (see `config/enemies.ts`), so each test
 * here drives the behaviour that does the teaching — a walker that marches off
 * its own platform, a chaser that snaps to the player, a clinger that does not
 * hold its wall, are all the role failing at its job rather than a cosmetic
 * bug.
 */

function gridWith(solidRows: number[], from = 1, to = T.COLS - 2): Grid {
  const g = new Grid();
  for (let r = 0; r < 30; r++) {
    const cells = new Uint8Array(T.COLS).fill(EMPTY);
    if (solidRows.includes(r)) for (let c = from; c <= to; c++) cells[c] = DIRT;
    g.put(r, cells);
  }
  return g;
}

const world = (grid: Grid, px = 180, py = 300, time = 0): EnemyWorld => ({
  grid, px, py, time, loopSpeed: 1,
});

const run = (e: Enemy, w: EnemyWorld, seconds: number, dt = 1 / 120): void => {
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    updateEnemy(e, { ...w, time: w.time + i * dt }, dt);
  }
};

describe('the roster', () => {
  /*
   * Five roles in every biome, whatever the biome count is. The number moved
   * from thirty to sixty when the crystal depths went in; what must not move
   * is that each depth fields one of each role, because the roles are how a
   * player reads a creature they have never seen before.
   */
  it('fields five roles in every biome', () => {
    expect(ENEMY_KEYS.length).toBe(BIOMES.length * 5);
    for (const biome of BIOMES) {
      const roles = biome.enemies.map((k) => enemyDef(k).role).sort();
      expect(roles, biome.key).toEqual(['flier', 'spike', 'stomp', 'tank', 'wall']);
    }
  });

  it('gives every one its own name, colour and size', () => {
    const names = new Set(Object.values(ENEMIES).map((d) => d.name));
    expect(names.size).toBe(ENEMY_KEYS.length);
    for (const d of Object.values(ENEMIES)) {
      expect(d.w, d.key).toBeGreaterThan(8);
      expect(d.h, d.key).toBeGreaterThan(8);
      expect(d.hp, d.key).toBeGreaterThan(0);
    }
  });

  it('uses every special behaviour GDD asks for at least once', () => {
    const has = (flag: keyof (typeof ENEMIES)[string]): number =>
      Object.values(ENEMIES).filter((d) => d[flag]).length;
    expect(has('hops')).toBeGreaterThan(0);
    expect(has('chases')).toBeGreaterThan(0);
    expect(has('ghost')).toBeGreaterThan(0);
    expect(has('armored')).toBeGreaterThan(0);
    expect(has('splits')).toBeGreaterThan(0);
    expect(has('enrage')).toBeGreaterThan(0);
    expect(has('stationary')).toBeGreaterThan(0);
    expect(has('ambush')).toBeGreaterThan(0);
  });

  it('speeds every role up on later laps of the world', () => {
    const e = makeEnemy('worm', 0, 0, 1);
    expect(speedOf(e, 1.2)).toBeCloseTo(speedOf(e, 1) * 1.2);
  });
});

describe('role 1 — stompable', () => {
  it('can be landed on, which is what makes a combo possible', () => {
    expect(stompable(makeEnemy('worm', 0, 0, 1))).toBe(true);
  });

  it('turns at the edge of its ledge instead of walking off', () => {
    const g = gridWith([10], 3, 7);
    const e = makeEnemy('worm', 3 * T.TILE, 10 * T.TILE - 16, 1);
    run(e, world(g), 6);
    expect(e.x).toBeGreaterThanOrEqual(3 * T.TILE - 1);
    expect(e.x + e.w).toBeLessThanOrEqual(8 * T.TILE + 1);
  });

  it('hops when it is a hopper, and not when it is not', () => {
    const g = gridWith([10]);
    const hop = makeEnemy('grasshopper', 100, 10 * T.TILE - 18, 1);
    const walk = makeEnemy('worm', 200, 10 * T.TILE - 16, 1);
    let hopHigh = 0;
    let walkHigh = 0;
    for (let i = 0; i < 720; i++) {
      updateEnemy(hop, world(g), 1 / 120);
      updateEnemy(walk, world(g), 1 / 120);
      hopHigh = Math.max(hopHigh, 10 * T.TILE - 18 - hop.y);
      walkHigh = Math.max(walkHigh, 10 * T.TILE - 16 - walk.y);
    }
    expect(hopHigh).toBeGreaterThan(T.TILE);
    expect(walkHigh).toBeLessThan(1);
  });
});

describe('role 2 — spiked', () => {
  it('cannot be landed on, which is the reason the gun exists', () => {
    expect(stompable(makeEnemy('porcupine', 0, 0, 1))).toBe(false);
    for (const key of ENEMY_KEYS) {
      const d = enemyDef(key);
      if (d.role === 'spike') expect(stompable(makeEnemy(key, 0, 0, 1)), key).toBe(false);
    }
  });

  it('stays exactly where it is put when it is a trap', () => {
    const g = gridWith([10]);
    const trap = makeEnemy('spiketrap', 100, 200, 1);
    run(trap, world(g), 3);
    expect(trap.x).toBe(100);
    expect(trap.y).toBe(200);
  });
});

describe('role 3 — flier', () => {
  it('patrols the air and bobs rather than falling', () => {
    const g = gridWith([]);
    const e = makeEnemy('batswarm', 100, 200, 1);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < 600; i++) {
      updateEnemy(e, world(g, 180, 300, i / 120), 1 / 120);
      lo = Math.min(lo, e.y);
      hi = Math.max(hi, e.y);
    }
    expect(hi - lo).toBeCloseTo(ENEMY.flierBob.amp * 2, 0);
    expect(e.y).toBeGreaterThan(150);
  });

  it('stays inside the two walls', () => {
    const g = gridWith([]);
    const e = makeEnemy('batswarm', T.TILE * 2, 200, 1);
    run(e, world(g), 20);
    expect(e.x).toBeGreaterThanOrEqual(T.TILE);
    expect(e.x + e.w).toBeLessThanOrEqual(T.W - T.TILE);
  });

  it('closes on the player when it is a chaser', () => {
    const g = gridWith([]);
    const e = makeEnemy('piranha', 60, 500, 1);
    const w = world(g, 300, 300);
    const before = Math.hypot(300 - e.x, 300 - e.y);
    run(e, w, 1.5);
    expect(Math.hypot(300 - e.x, 300 - e.y)).toBeLessThan(before * 0.5);
  });

  it('accelerates toward the player instead of snapping to them', () => {
    // A chaser you can sidestep is tense; one that tracks perfectly is damage.
    const g = gridWith([]);
    const e = makeEnemy('piranha', 60, 300, 1);
    updateEnemy(e, world(g, 300, 300), 1 / 120);
    expect(Math.abs(e.vx)).toBeLessThan(speedOf(e) * ENEMY.chaseMax);
  });
});

describe('role 4 — wall clinger', () => {
  it('holds its wall instead of drifting into the middle', () => {
    const g = gridWith([]);
    const left = makeEnemy('centipede', T.TILE, 300, -1);
    const right = makeEnemy('centipede', T.W - T.TILE - 14, 300, 1);
    run(left, world(g), 4);
    run(right, world(g), 4);
    expect(left.x).toBe(T.TILE);
    expect(right.x + right.w).toBe(T.W - T.TILE);
  });

  it('patrols up and down a bounded stretch of it', () => {
    const g = gridWith([]);
    const e = makeEnemy('centipede', T.TILE, 300, -1);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < 1200; i++) {
      updateEnemy(e, world(g), 1 / 120);
      lo = Math.min(lo, e.y);
      hi = Math.max(hi, e.y);
    }
    expect(hi - lo).toBeGreaterThan(T.TILE);
    expect(hi - lo).toBeLessThanOrEqual(ENEMY.wallSpan * 2 + 2);
  });
});

describe('role 5 — tank', () => {
  it('takes more than one magazine of anything', () => {
    for (const biome of BIOMES) {
      const tank = biome.enemies.map(enemyDef).find((d) => d.role === 'tank');
      expect(tank, biome.key).toBeDefined();
      expect(tank?.hp, tank?.key).toBeGreaterThanOrEqual(3);
    }
  });

  it('moves slower than the thing it shares a floor with', () => {
    for (const biome of BIOMES) {
      const defs = biome.enemies.map(enemyDef);
      const tank = defs.find((d) => d.role === 'tank');
      const stomp = defs.find((d) => d.role === 'stomp');
      if (!tank || !stomp || tank.key === 'ghostcart') continue;
      expect(ROLE_SPEED.tank * tank.speed, tank.key)
        .toBeLessThan(ROLE_SPEED.stomp * stomp.speed);
    }
  });

  it('shrugs bullets off entirely when it is armoured', () => {
    expect(bulletProof(makeEnemy('giantturtle', 0, 0, 1))).toBe(true);
    expect(bulletProof(makeEnemy('worm', 0, 0, 1))).toBe(false);
    // Armoured but stompable: there has to be a way in.
    expect(stompable(makeEnemy('giantturtle', 0, 0, 1))).toBe(true);
  });

  it('breaks into two smaller ones, which do not break again forever', () => {
    const parent = makeEnemy('icegiant', 100, 200, 1);
    const kids = splitInto(parent);
    expect(kids.length).toBe(2);
    for (const k of kids) {
      expect(k.w).toBeLessThan(parent.w);
      expect(k.splits).toBe(parent.splits - 1);
    }
    const grandkids = kids.flatMap(splitInto);
    expect(grandkids.flatMap(splitInto)).toEqual([]);
  });
});

describe('shot and survived', () => {
  it('stops being stompable once it is angry', () => {
    const e = makeEnemy('snowowl', 0, 0, 1);
    expect(stompable(e)).toBe(true);
    e.angry = true;
    expect(stompable(e)).toBe(false);
  });

  it('comes after the player once it is angry', () => {
    const g = gridWith([]);
    const e = makeEnemy('snowowl', 60, 500, 1);
    e.angry = true;
    const before = Math.hypot(300 - e.x, 300 - e.y);
    run(e, world(g, 300, 300), 1.5);
    expect(Math.hypot(300 - e.x, 300 - e.y)).toBeLessThan(before);
  });
});

describe('an ambusher waits', () => {
  it('hangs until the player is under it, then drops', () => {
    const g = gridWith([20]);
    const e = makeEnemy('dripsnail', 150, 200, 1);
    const hanging = world(g, 40, 400);
    run(e, hanging, 1);
    expect(e.y).toBe(200);
    run(e, world(g, 160, 400), 1);
    expect(e.y).toBeGreaterThan(200);
  });
});

describe('every role is reachable from the tables', () => {
  it('names a ground role set the generator can rely on', () => {
    const roles: Role[] = ['stomp', 'spike', 'flier', 'wall', 'tank'];
    for (const r of roles) expect(ROLE_SPEED[r]).toBeGreaterThanOrEqual(0);
    expect(GROUND_ROLES).toEqual(['stomp', 'spike', 'tank']);
  });

  it('resolves a definition for every enemy the game can make', () => {
    for (const key of ENEMY_KEYS) expect(defOf(makeEnemy(key, 0, 0, 1)).key).toBe(key);
  });
});
