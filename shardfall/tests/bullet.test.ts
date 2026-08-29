import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { GUNS, type Gun } from '@/config/guns';
import { DIRT, EMPTY, Grid, BEDROCK } from '@/core/Grid';
import { spawnShot, stepBullet, type Bullet, type BulletWorld } from '@/core/Bullet';
import { Rng } from '@/core/Rng';
import { makeEnemy, type Enemy } from '@/core/Enemy';

function world(grid: Grid, enemies: Enemy[] = []) {
  const broken: Array<[number, number]> = [];
  const sparks: Array<[number, number]> = [];
  const damaged: Enemy[] = [];
  const blasts: Array<[number, number]> = [];
  const w: BulletWorld = {
    grid,
    enemies,
    breakTile: (c, r) => {
      const t = grid.tile(c, r);
      if (t === EMPTY || t === BEDROCK) return false;
      grid.set(c, r, EMPTY);
      broken.push([c, r]);
      return true;
    },
    damage: (e, dmg) => {
      e.hp -= dmg;
      if (e.hp <= 0) e.alive = false;
      damaged.push(e);
    },
    spark: (x, y) => sparks.push([x, y]),
    blast: (x, y) => blasts.push([x, y]),
  };
  return { w, broken, sparks, damaged, blasts };
}

function gridWith(rowIndex: number, fill: number): Grid {
  const g = new Grid();
  for (let r = 0; r < 12; r++) {
    const row = new Uint8Array(T.COLS).fill(r === rowIndex ? fill : EMPTY);
    g.put(r, row);
  }
  return g;
}

const enemyAt = (x: number, y: number, hp = 1): Enemy => {
  const e = makeEnemy('worm', x, y, 1);
  e.hp = hp;
  e.w = 20;
  e.h = 20;
  return e;
};

describe('Bullet', () => {
  it('does not tunnel through a floor even when it outruns a tile per frame', () => {
    // 5000 px/s at 120 Hz is 41.7 px a frame — nearly two tiles. One position
    // test per frame would step straight over the floor; sub-stepping cannot.
    const grid = gridWith(5, DIRT);
    const { w, broken } = world(grid);
    const b: Bullet = {
      x: 100, y: 5 * T.TILE - 2, vx: 0, vy: 5000,
      dmg: 1, pierce: 0, life: 9, col: '#fff', dead: false, age: 0,
    };
    stepBullet(b, w, 1 / 120);
    expect(broken).toEqual([[Math.floor(100 / T.TILE), 5]]);
  });

  it('stops dead on stone and reports a spark instead of a break', () => {
    const grid = gridWith(5, BEDROCK);
    const { w, broken, sparks } = world(grid);
    const b: Bullet = {
      x: 100, y: 5 * T.TILE - 2, vx: 0, vy: 900,
      dmg: 1, pierce: 0, life: 9, col: '#fff', dead: false, age: 0,
    };
    stepBullet(b, w, 1 / 120);
    expect(b.dead).toBe(true);
    expect(broken).toEqual([]);
    expect(sparks.length).toBe(1);
  });

  it('spends one pierce charge per block and then stops', () => {
    const grid = new Grid();
    for (let r = 0; r < 12; r++) {
      // A solid column of dirt from row 5 down.
      grid.put(r, new Uint8Array(T.COLS).fill(r >= 5 ? DIRT : EMPTY));
    }
    const { w, broken } = world(grid);
    const b: Bullet = {
      x: 100, y: 5 * T.TILE - 2, vx: 0, vy: GUNS.laser.spd,
      dmg: 3, pierce: 2, life: 9, col: '#f0f', dead: false, age: 0,
    };
    for (let i = 0; i < 10 && !b.dead; i++) stepBullet(b, w, 1 / 120);
    expect(broken.length).toBe(3); // two pierced plus the one that stopped it
    expect(b.dead).toBe(true);
  });

  it('hits an enemy once, however many pierces it has left', () => {
    const grid = gridWith(11, EMPTY);
    const e = enemyAt(96, 100, 10);
    const { w, damaged } = world(grid, [e]);
    const b: Bullet = {
      x: 100, y: 96, vx: 0, vy: 200,
      dmg: 1, pierce: 5, life: 9, col: '#fff', dead: false, age: 0,
    };
    for (let i = 0; i < 12; i++) stepBullet(b, w, 1 / 120);
    expect(damaged.length).toBe(1);
  });

  it('expires when its life runs out', () => {
    const grid = gridWith(11, EMPTY);
    const { w } = world(grid);
    const b = spawnShot(GUNS.shotgun as Gun, 100, 100, new Rng(1))[0];
    let steps = 0;
    while (!b.dead && steps < 1000) {
      stepBullet(b, w, 1 / 120);
      steps++;
    }
    expect(b.dead).toBe(true);
    expect(steps / 120).toBeLessThan(GUNS.shotgun.life + 0.05);
  });
});

describe('spawnShot', () => {
  it('fans a multi-pellet gun symmetrically', () => {
    const pellets = spawnShot(GUNS.shotgun as Gun, 100, 200, new Rng(1));
    expect(pellets.length).toBe(GUNS.shotgun.n);
    const vxs = pellets.map((p) => p.vx);
    expect(vxs[0]).toBe(-GUNS.shotgun.spread);
    expect(vxs[vxs.length - 1]).toBe(GUNS.shotgun.spread);
    expect(vxs[(vxs.length - 1) / 2]).toBe(0);
  });

  it('jitters a single-pellet gun inside its spread', () => {
    const rng = new Rng(4);
    for (let i = 0; i < 200; i++) {
      const [b] = spawnShot(GUNS.smg as Gun, 100, 200, rng);
      expect(Math.abs(b.vx)).toBeLessThanOrEqual(GUNS.smg.spread);
    }
  });

  it('fires the pistol dead straight', () => {
    const [b] = spawnShot(GUNS.pistol as Gun, 100, 200, new Rng(9));
    expect(b.vx).toBe(0);
    expect(b.vy).toBe(GUNS.pistol.spd);
  });
});

/**
 * The two shots the owner asked for by name.
 *
 * "ลูกปืนกระจาย หมุน เลเซอร์ ระเบิด" — the spread and the laser already
 * existed; these are the other two. Both are worth testing for the same
 * reason: each is one field on the gun table away from doing nothing at all,
 * and a gun that silently behaves like the pistol looks fine in a screenshot.
 */
describe('the auger, which corkscrews', () => {
  it('crosses the shaft instead of falling in a line', () => {
    const grid = gridWith(11, DIRT);
    const { w } = world(grid);
    const [b] = spawnShot(GUNS.auger as Gun, 100, 0, new Rng(1));
    let min = b.x;
    let max = b.x;
    for (let i = 0; i < 90 && !b.dead; i++) {
      stepBullet(b, w, 1 / 120);
      min = Math.min(min, b.x);
      max = Math.max(max, b.x);
    }
    // A weave worth having is wider than the bullet and wider than a tile.
    expect(max - min).toBeGreaterThan(T.TILE);
  });

  /*
   * Its identity, stated as the shape of the hole a full magazine leaves.
   *
   * "Wider than a pistol" is not enough to justify the gun: the shotgun is
   * already wider, and two guns answering the same question are one gun with
   * two names. What the auger alone does is cut a shaft that is wide AND deep
   * — the shotgun bites a shallow bowl, the laser bores a needle — and that is
   * the difference you feel, because you fall down what you dug.
   */
  function magazine(gun: Gun): { wide: number; deep: number } {
    const grid = new Grid();
    for (let r = 0; r < 60; r++) {
      grid.put(r, new Uint8Array(T.COLS).fill(r >= 3 ? DIRT : EMPTY));
    }
    const { w, broken } = world(grid);
    for (let s = 0; s < gun.ammo; s++) {
      for (const b of spawnShot(gun, 100, 60, new Rng(s + 1))) {
        for (let i = 0; i < 900 && !b.dead; i++) stepBullet(b, w, 1 / 120);
      }
    }
    return {
      wide: new Set(broken.map(([c]) => c)).size,
      deep: new Set(broken.map(([, r]) => r)).size,
    };
  }

  it('cuts a shaft that is both wider and deeper than any other gun manages', () => {
    const auger = magazine(GUNS.auger as Gun);
    const shotgun = magazine(GUNS.shotgun as Gun);
    const laser = magazine(GUNS.laser as Gun);
    const pistol = magazine(GUNS.pistol as Gun);

    expect(auger.wide).toBeGreaterThan(pistol.wide);
    // Wide like the shotgun, but nothing like as shallow.
    expect(auger.wide).toBeGreaterThanOrEqual(shotgun.wide);
    expect(auger.deep).toBeGreaterThan(shotgun.deep);
    // Deep like the laser, but nothing like as narrow.
    expect(auger.wide).toBeGreaterThan(laser.wide);
  });

  /*
   * The sideways twin of the bug this file opens by describing.
   *
   * Sub-stepping counted `vy` alone, which was right while every shot went
   * essentially straight down and silently wrong for anything that crosses a
   * tile sideways within a frame. Today's auger is not fast enough to reach
   * that — 1100 px/s is 9 px a frame against a 24 px tile — so this fires a
   * deliberately extreme shot instead of the tuned one: the guard exists so a
   * future retune of `weave` cannot bring the tunnelling back, and a test tied
   * to today's number would not guard that at all.
   */
  it('cannot cross a wall it never touched, however fast it weaves', () => {
    const grid = new Grid();
    for (let r = 0; r < 20; r++) {
      const row = new Uint8Array(T.COLS).fill(EMPTY);
      // Bedrock, not dirt: a shot that reaches a breakable pillar destroys it
      // and stops either way, so a breakable one cannot tell the two apart.
      row[6] = BEDROCK; // a full-height pillar, x 144..168
      grid.put(r, row);
    }
    const { w } = world(grid);
    const b: Bullet = {
      x: 100, y: 0, vx: 0, vy: 40, dmg: 1, pierce: 0, life: 5,
      col: '#fff', dead: false, age: 0,
      // Three tiles a frame sideways, which no gun fires and one might. The
      // rate has to be high too: the swing starts at zero, so a slow one is
      // still crawling by the time it reaches the wall and proves nothing.
      weave: 20000, weaveRate: 60,
    };
    for (let i = 0; i < 200 && !b.dead; i++) stepBullet(b, w, 1 / 120);
    // Stopped at the pillar (x ~146), not sailing along behind it (x ~486).
    expect(b.x, 'it went straight through the pillar').toBeLessThan(7 * T.TILE);
  });

  /*
   * The whole descent has to be reproducible from a seed (CLAUDE.md section 1),
   * so the corkscrew is recomputed from the shot's age rather than integrated.
   * Two shots fired the same way must weave identically.
   */
  it('weaves the same way every time', () => {
    const path = (): number[] => {
      const grid = gridWith(11, EMPTY);
      const { w } = world(grid);
      const [b] = spawnShot(GUNS.auger as Gun, 100, 0, new Rng(7));
      const xs: number[] = [];
      for (let i = 0; i < 60 && !b.dead; i++) {
        stepBullet(b, w, 1 / 120);
        xs.push(Math.round(b.x * 100));
      }
      return xs;
    };
    expect(path()).toEqual(path());
  });
});

describe('the grenade, which goes off where it lands', () => {
  it('sets off a blast on the floor it hits', () => {
    const grid = gridWith(5, DIRT);
    const { w, blasts } = world(grid);
    const [b] = spawnShot(GUNS.grenade as Gun, 100, 0, new Rng(1));
    for (let i = 0; i < 200 && !b.dead; i++) stepBullet(b, w, 1 / 120);
    expect(blasts).toHaveLength(1);
    // Where it landed, not where it was fired.
    expect(blasts[0][1]).toBeGreaterThan(5 * T.TILE - T.TILE);
  });

  it('goes off on a floor it cannot break, which is where it matters most', () => {
    const grid = gridWith(5, BEDROCK);
    const { w, blasts } = world(grid);
    const [b] = spawnShot(GUNS.grenade as Gun, 100, 0, new Rng(1));
    for (let i = 0; i < 200 && !b.dead; i++) stepBullet(b, w, 1 / 120);
    expect(blasts).toHaveLength(1);
  });

  it('goes off on an enemy it hits', () => {
    const grid = gridWith(11, EMPTY);
    const enemy = enemyAt(92, 60, 9);
    const { w, blasts } = world(grid, [enemy]);
    const [b] = spawnShot(GUNS.grenade as Gun, 100, 0, new Rng(1));
    for (let i = 0; i < 200 && !b.dead; i++) stepBullet(b, w, 1 / 120);
    expect(blasts).toHaveLength(1);
  });

  it('goes off at the end of its fuse rather than fizzling in open air', () => {
    const grid = gridWith(11, EMPTY);
    const { w, blasts } = world(grid);
    const [b] = spawnShot(GUNS.grenade as Gun, 100, 0, new Rng(1));
    // No floor within reach: run past the fuse length.
    for (let i = 0; i < 900 && !b.dead; i++) stepBullet(b, w, 1 / 120);
    expect(b.dead).toBe(true);
    expect(blasts).toHaveLength(1);
  });

  it('is the only gun that blasts at all', () => {
    for (const key of ['pistol', 'shotgun', 'smg', 'laser', 'hammer', 'bouncer', 'auger'] as const) {
      const grid = gridWith(5, DIRT);
      const { w, blasts } = world(grid);
      for (const b of spawnShot(GUNS[key] as Gun, 100, 0, new Rng(1))) {
        for (let i = 0; i < 200 && !b.dead; i++) stepBullet(b, w, 1 / 120);
      }
      expect(blasts, key).toHaveLength(0);
    }
  });
});
