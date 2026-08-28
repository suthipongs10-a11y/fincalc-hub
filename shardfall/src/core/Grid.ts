import { T } from '@/config/tuning';

/**
 * The tile map — the game's only truth about the world.
 *
 * ARCH.md section 2: the grid is the game and 3D is only how it is drawn.
 * Nothing outside this file may hold a second opinion about where a block is;
 * the renderer converts (col, row) into a position one way and never back.
 *
 * Rows are stored sparsely because the world is endless downwards: only the
 * band around the player exists at any moment, and rows the water has passed
 * are dropped entirely.
 */

export const EMPTY = 0;
/** Breakable. */
export const DIRT = 1;
/** Unbreakable — this is what makes a wall a wall. */
export const STONE = 2;
/** Dirt holding a crystal. Breaks like dirt and drops one. */
export const GEM = 3;
/** The ? box. Breaks into a random pickup. */
export const BOX = 4;

export type Tile = 0 | 1 | 2 | 3 | 4;

export class Grid {
  private rows = new Map<number, Uint8Array>();
  /** Deepest row generated so far. */
  maxRow = -1;

  /**
   * The tile at a cell. Off to either side is STONE, which is how the two wall
   * columns stay solid without being stored, and how the player is kept in.
   * A row that does not exist reads as EMPTY — falling into ungenerated space
   * is not a collision.
   */
  tile(c: number, r: number): number {
    if (c <= 0 || c >= T.COLS - 1) return STONE;
    const row = this.rows.get(r);
    return row ? row[c] : EMPTY;
  }

  /** True for anything that stops a body. */
  solid(c: number, r: number): boolean {
    return this.tile(c, r) !== EMPTY;
  }

  set(c: number, r: number, v: number): void {
    const row = this.rows.get(r);
    if (row) row[c] = v;
  }

  has(r: number): boolean {
    return this.rows.has(r);
  }

  put(r: number, row: Uint8Array): void {
    this.rows.set(r, row);
    if (r > this.maxRow) this.maxRow = r;
  }

  /** Forget every row above `minRow`. The water has already taken them. */
  prune(minRow: number): void {
    for (const r of this.rows.keys()) if (r < minRow) this.rows.delete(r);
  }

  /** Live row count — the number the debug overlay reports as pool usage. */
  get size(): number {
    return this.rows.size;
  }

  /** Read-only view for the renderer. */
  row(r: number): Uint8Array | undefined {
    return this.rows.get(r);
  }
}
