import { T } from '@/config/tuning';
import { BEDROCK, EMPTY, hpOf, passableOf } from '@/config/materials';

export * from '@/config/materials';

/**
 * The tile map — the game's only truth about the world.
 *
 * ARCH.md section 2: the grid is the game and 3D is only how it is drawn.
 * Nothing outside this file may hold a second opinion about where a block is.
 *
 * Rows are sparse because the world is endless downwards, and each row carries
 * a second array of accumulated damage. Damage lives here rather than in the
 * tile id because a block that takes three shots would otherwise need three ids
 * — and every one of them would have to be handled everywhere a tile id is
 * read, which is how a material system turns into a maze.
 */

export class Grid {
  private rows = new Map<number, Uint8Array>();
  private hurt = new Map<number, Uint8Array>();
  /** Deepest row generated so far. */
  maxRow = -1;

  /**
   * The tile at a cell. Off to either side is BEDROCK, which is how the two
   * wall columns stay solid without being stored. A row that does not exist
   * reads as EMPTY — falling into ungenerated space is not a collision.
   */
  tile(c: number, r: number): number {
    if (c <= 0 || c >= T.COLS - 1) return BEDROCK;
    const row = this.rows.get(r);
    return row ? row[c] : EMPTY;
  }

  /**
   * True for anything that stops a body.
   *
   * Not simply "there is a tile here": some obstacles are things you fall
   * THROUGH — a web, a mud pot, a column of bubbles, and the one block in the
   * game that is only pretending to be a floor. Passability is a property of
   * the material, so bullets, items, enemies, falling rock and the player all
   * agree about it without any of them being taught the exception.
   */
  solid(c: number, r: number): boolean {
    const tile = this.tile(c, r);
    return tile !== EMPTY && !passableOf(tile);
  }

  /** A tile is present here, whether or not it stops anything. */
  filled(c: number, r: number): boolean {
    return this.tile(c, r) !== EMPTY;
  }

  set(c: number, r: number, v: number): void {
    const row = this.rows.get(r);
    if (!row) return;
    row[c] = v;
    const dmg = this.hurt.get(r);
    if (dmg) dmg[c] = 0;
  }

  /** Shots already landed on a cell. */
  damage(c: number, r: number): number {
    return this.hurt.get(r)?.[c] ?? 0;
  }

  /**
   * Land `dmg` on a cell.
   *
   * 'broke' means it is gone and the caller decides what replaces it — a ?
   * block leaves a used one behind, most things leave a hole. 'damaged' is a
   * block that took the hit and held, which is the whole point of hp: the
   * player hears the difference and knows to keep firing.
   */
  hit(c: number, r: number, dmg: number): 'broke' | 'damaged' | 'blocked' {
    const t = this.tile(c, r);
    if (t === EMPTY) return 'blocked';
    const hp = hpOf(t);
    if (!Number.isFinite(hp)) return 'blocked';
    if (c <= 0 || c >= T.COLS - 1) return 'blocked';

    let dmgRow = this.hurt.get(r);
    if (!dmgRow) {
      if (!this.rows.has(r)) return 'blocked';
      dmgRow = new Uint8Array(T.COLS);
      this.hurt.set(r, dmgRow);
    }
    dmgRow[c] = Math.min(255, dmgRow[c] + dmg);
    return dmgRow[c] >= hp ? 'broke' : 'damaged';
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
    for (const r of this.rows.keys()) {
      if (r < minRow) {
        this.rows.delete(r);
        this.hurt.delete(r);
      }
    }
  }

  /** Live row count — the number the debug overlay reports. */
  get size(): number {
    return this.rows.size;
  }

  /** Read-only view for the renderer. */
  row(r: number): Uint8Array | undefined {
    return this.rows.get(r);
  }
}
