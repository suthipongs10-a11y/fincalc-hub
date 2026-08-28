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
  };
  return { w, broken, sparks, damaged };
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
      dmg: 1, pierce: 0, life: 9, col: '#fff', dead: false,
    };
    stepBullet(b, w, 1 / 120);
    expect(broken).toEqual([[Math.floor(100 / T.TILE), 5]]);
  });

  it('stops dead on stone and reports a spark instead of a break', () => {
    const grid = gridWith(5, BEDROCK);
    const { w, broken, sparks } = world(grid);
    const b: Bullet = {
      x: 100, y: 5 * T.TILE - 2, vx: 0, vy: 900,
      dmg: 1, pierce: 0, life: 9, col: '#fff', dead: false,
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
      dmg: 3, pierce: 2, life: 9, col: '#f0f', dead: false,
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
      dmg: 1, pierce: 5, life: 9, col: '#fff', dead: false,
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
