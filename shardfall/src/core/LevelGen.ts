import { T, PROTO } from '@/config/tuning';
import { BOX, DIRT, EMPTY, GEM, Grid, STONE } from './Grid';
import { clamp, ramp } from './math';
import type { Enemy } from './Enemy';
import type { Rng } from './Rng';

/**
 * Procedural rows, ported from the prototype.
 *
 * The shape of a level is four rows repeating: one floor, three open. That one
 * rule is what makes the game readable at speed — the player always knows the
 * next surface is one screen-quarter down, and everything else is decoration on
 * top of it.
 *
 * Every random draw below happens in the same order and with the same odds as
 * `genRow` in `docs/prototype/dig-down-v3.html`. The order matters as much as
 * the odds: a floor cell rolls for stone FIRST and only rolls for a crystal if
 * that fails, so crystals are 10% of the non-stone cells, not 10% of all of
 * them, and they thin out with depth exactly as the prototype thins them.
 */

export interface GenResult {
  row: Uint8Array;
  spawns: Enemy[];
}

/** Difficulty at a row, 0 at the surface and 1 from 200 m down. */
export function difficultyAt(row: number): number {
  const metres = (row * T.TILE) / T.PX_PER_M;
  return clamp(metres / PROTO.DIFF_OVER_M, 0, 1);
}

function enemyAt(kind: Enemy['kind'], x: number, y: number, vx: number): Enemy {
  const size = kind === 'bat' ? PROTO.batSize : PROTO.enemySize;
  return {
    kind,
    x,
    y,
    w: size.w,
    h: size.h,
    vx,
    vy: 0,
    hp: kind === 'spiky' ? 2 : 1,
    alive: true,
    ph: 0,
    by: y,
  };
}

export function genRow(r: number, rng: Rng): GenResult {
  const diff = difficultyAt(r);
  const row = new Uint8Array(T.COLS);
  row[0] = STONE;
  row[T.COLS - 1] = STONE;
  const spawns: Enemy[] = [];

  // The first rows are the shaft the player starts in, then one solid floor
  // under their feet. Without it the run begins mid-fall and the first jump —
  // the one that teaches the control — never happens.
  if (r < 3) return { row, spawns };
  if (r === 3) {
    for (let c = 1; c < T.COLS - 1; c++) row[c] = DIRT;
    return { row, spawns };
  }

  const phase = r % T.GEN.rowsPerLayer;

  if (phase === T.GEN.rowsPerLayer - 1) {
    // --- floor row ---
    const stone = ramp(PROTO.stoneChance, diff);
    for (let c = 1; c < T.COLS - 1; c++) {
      row[c] = rng.chance(stone) ? STONE : rng.chance(PROTO.gemChance) ? GEM : DIRT;
    }

    // Punch holes. This is what guarantees the floor is always passable, so
    // there is no such thing as a row the player cannot get through — the
    // property `npm run bot` exists to keep true.
    const gaps = rng.chance(PROTO.oneGapChance) ? 1 : 2;
    for (let g = 0; g < gaps; g++) {
      const width = rng.chance(ramp(PROTO.narrowGapChance, diff)) ? 2 : 3;
      const at = rng.int(1, T.COLS - 1 - width);
      for (let c = at; c < at + width; c++) row[c] = EMPTY;
    }

    if (rng.chance(PROTO.boxChance)) {
      const c = rng.int(1, T.COLS - 1);
      if (row[c] === DIRT) row[c] = BOX;
    }

    const chance = Math.min(ramp(PROTO.enemyChance, diff), PROTO.enemyChanceMax);
    if (rng.chance(chance)) {
      const c = rng.int(1, T.COLS - 1);
      if (row[c] !== EMPTY) {
        const spiky = rng.chance(ramp(PROTO.spikyChance, diff));
        const speed = ramp(PROTO.walkerSpeed, diff);
        spawns.push(
          enemyAt(spiky ? 'spiky' : 'walker', c * T.TILE + 2, r * T.TILE - T.TILE, rng.sign() * speed)
        );
      }
    }
  } else {
    // --- open row: a shelf on one wall, and bats to fall past ---
    if (rng.chance(PROTO.shelfChance)) {
      const left = rng.chance(0.5);
      const len = rng.int(T.GEN.veinLen[0], T.GEN.veinLen[1]);
      for (let i = 0; i < len; i++) {
        row[left ? 1 + i : T.COLS - 2 - i] = rng.chance(PROTO.shelfStoneChance) ? STONE : DIRT;
      }
    }
    if (phase === 1 && rng.chance(ramp(PROTO.batChance, diff))) {
      const bat = enemyAt(
        'bat',
        rng.range(T.TILE * 2, T.W - T.TILE * 3),
        r * T.TILE + 2,
        rng.sign() * ramp(PROTO.batSpeed, diff)
      );
      bat.ph = rng.range(0, Math.PI * 2);
      spawns.push(bat);
    }
  }

  return { row, spawns };
}

/** Generate down to `row`, collecting anything that spawns along the way. */
export function genTo(grid: Grid, row: number, rng: Rng, out: Enemy[]): void {
  while (grid.maxRow < row) {
    const r = grid.maxRow + 1;
    const { row: cells, spawns } = genRow(r, rng);
    grid.put(r, cells);
    for (const e of spawns) out.push(e);
  }
}
