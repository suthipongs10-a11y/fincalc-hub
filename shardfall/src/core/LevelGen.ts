import { T, HAZARD, PROTO, PLACEMENT, RULES } from '@/config/tuning';
import {
  BEDROCK, BIGROCK, BOX, BUBBLE, CRACKED, DIRT, EMPTY, GEM, GRAVEL, HIDDEN, HOT,
  MIRAGE, MUD, PACKED, REST, STALACTITE, TNT, WEB, hazardOf, passableOf,
} from '@/config/materials';
import { breakable } from '@/config/materials';
import { biomeAtRow, loopAtM, rockTable, type Biome } from '@/config/biomes';
import { isBossLayer, isRestLayer } from './Zone';
import type { Grid } from './Grid';
import { clamp, ramp } from './math';
import { applyAffix, makeEnemy, rollAffix, type Enemy } from './Enemy';
import { GROUND_ROLES, enemyDef } from '@/config/enemies';
import { Rng } from './Rng';

/**
 * Procedural levels, one layer at a time.
 *
 * A layer is four rows: one floor and three open. That single rule is what
 * makes the game readable at speed, and everything else here is decoration on
 * top of it.
 *
 * Generating a whole layer at once, rather than a row at a time as the
 * prototype does, is what makes the M2 blocks possible: a big rock is two rows
 * tall, a dirt cluster is four, and a crystal seam wants to be seen as one
 * thing. Row-at-a-time generation would need each of those to be remembered
 * across calls, which is the sort of state that quietly stops being
 * deterministic.
 *
 * The one invariant that must never break: every layer that is not a
 * deliberate cluster has a hole the player can fall through without firing a
 * shot. `npm run bot` checks it on tens of thousands of rows.
 */

export interface LayerResult {
  /** Exactly `T.GEN.rowsPerLayer` rows, top to bottom. */
  rows: Uint8Array[];
  spawns: Enemy[];
  /**
   * The floor columns punched open as the free way down, if any.
   *
   * Reported rather than merely made, because the promise this game rests on
   * is that every ordinary layer has a way through that costs no ammunition —
   * and everything that runs after `punchGaps` writes into the same row. A
   * decoration that quietly filled one of these would be invisible in a
   * screenshot and fatal in a run, so `tests/hazards.test.ts` walks the list
   * and checks each one is still open once the layer is finished.
   */
  gaps: number[];
  /**
   * Open-air spots where a buff should be left drifting, in pixels.
   *
   * Positions only, not items: an `Item` belongs to `Run`, and `Run` already
   * imports this file, so naming the type here would close a circle. Which
   * buff it turns out to be is `Run`'s roll from the same seeded stream, so a
   * seed still means one descent.
   */
  drifts: Array<{ x: number; y: number }>;
}

const PER_LAYER = T.GEN.rowsPerLayer;
/** Index of the floor row inside a layer. */
const FLOOR = PER_LAYER - 1;

/** Difficulty at a row, 0 at the surface and 1 from 200 m down. */
export function difficultyAt(row: number): number {
  const metres = (row * T.TILE) / T.PX_PER_M;
  return clamp(metres / PROTO.DIFF_OVER_M, 0, 1);
}

/**
 * How far past the old ceiling this row is, 0 to 1 over `DEEP_OVER_M`.
 *
 * `difficultyAt` saturates at 200 m and everything reading it has been at its
 * maximum ever since. This is the part of the curve that keeps going, and it
 * only ever ADDS: at depth 0 it is zero and every rule below is exactly what it
 * was, so the stretch a new player learns in is untouched.
 */
export function deepAt(row: number): number {
  const metres = (row * T.TILE) / T.PX_PER_M;
  return clamp((metres - PROTO.DIFF_OVER_M) / PROTO.DEEP_OVER_M, 0, 1);
}

/**
 * Pick one of the biome's five by role.
 *
 * Weighted rather than uniform: the stompable one is what a combo is built
 * from so it has to be common, the spiked one is the lesson so it appears
 * often enough to be learned, and the tank is an event.
 */
function pickGround(biome: Biome, rng: Rng, diff: number, deep = 0): string {
  const ground = biome.enemies.filter((k) => GROUND_ROLES.includes(enemyDef(k).role));
  const spiky = ground.filter((k) => enemyDef(k).role === 'spike');
  const tank = ground.filter((k) => enemyDef(k).role === 'tank');
  const stomp = ground.filter((k) => enemyDef(k).role === 'stomp');
  // `deep` shifts the MIX, not just the count: a bigger crowd of the one you
  // can stomp is a bigger combo, which is the opposite of harder.
  if (tank.length && rng.chance(0.12 + diff * 0.1 + deep * PROTO.deepTank)) return rng.pick(tank);
  if (spiky.length && rng.chance(ramp(PROTO.spikyChance, diff) + deep * PROTO.deepSpiky)) {
    return rng.pick(spiky);
  }
  return rng.pick(stomp.length ? stomp : ground);
}

/**
 * Pick a rock grade from the biome's own mix.
 *
 * The weights are the biome's, not a depth ramp: the farmland has no bedrock
 * at all so a beginner never meets a wall they cannot break, and the lava
 * chimney has a quarter of it so late ground has real teeth. That is what
 * "biomes differ in their blocks" means in practice.
 */
function rockGrade(rng: Rng, biome: Biome): number {
  const table = rockTable(biome);
  const total = table.reduce((n, [, w]) => n + w, 0);
  let roll = rng.float() * total;
  for (const [id, w] of table) {
    roll -= w;
    if (roll < 0) return id;
  }
  return table[0][0];
}

/**
 * Tiles this may not paint over.
 *
 * `decorateFloor` lays a crystal seam, then a ? block, then a cracked tile, and
 * each call used to be free to overwrite the last. Measured, that cost 43% of
 * the ? blocks the design asks for — `qEvery: 2` promises one every other layer
 * and the level was delivering one every 3.5 — and it was not a rounding error,
 * it was the cracked tile landing on the box. Nothing here notices, because a
 * ? block that never existed leaves no trace.
 *
 * Independent of the seam density, incidentally: the count sat at 113 whether
 * `veinChance` was 0.34 or 0.6, which is how this was separated from the
 * crystal change that first made a test notice it.
 */
const SPECIAL = new Set([BOX, CRACKED, GEM, TNT, HIDDEN]);

export class LevelGen {
  /** Layer index at which the next big cluster starts. */
  private nextCluster: number;
  /**
   * The floor of the layer above.
   *
   * Stalactites hang from a ceiling, and the ceiling of a layer is the floor
   * of the one before it. Generating layers in order is what makes that
   * knowable without reading back out of the grid.
   */
  private ceiling: Uint8Array | null = null;

  /**
   * `rests: false` builds a shaft with no rest rooms in it.
   *
   * The generator has to know, not just `Run`: a rest layer is a solid slab of
   * unbreakable REST across the shaft, so leaving it in and merely declining to
   * open the shop would wall the run off every 120 m. Endless has no seam.
   */
  /**
   * The affix roll's own stream, a function of the same seed.
   *
   * Rolling off the level stream moved every spawn after the first roll —
   * measured on the golem gate: 46 kills in 60 seeds became 39 with the roll
   * consuming the stream and NOTHING assigned. A third stream keeps every
   * layout bit-identical to what it was, and keeps the Daily Dive's promise
   * (Rng.ts): the level, elites included, is a function of the seed alone.
   */
  private readonly eliteRng: Rng;

  constructor(private readonly rng: Rng, private readonly rests = true) {
    this.nextCluster = rng.int(T.GEN.bigClusterEvery[0], T.GEN.bigClusterEvery[1] + 1);
    this.eliteRng = new Rng((rng.seed ^ 0x51f15e) >>> 0);
  }

  /** Fill the grid down to at least `row`, collecting whatever spawns. */
  to(grid: Grid, row: number, out: Enemy[], drifts?: Array<{ x: number; y: number }>): void {
    while (grid.maxRow < row) {
      const layer = Math.floor((grid.maxRow + 1) / PER_LAYER);
      const built = this.layer(layer);
      const { rows, spawns } = built;
      for (let i = 0; i < rows.length; i++) grid.put(layer * PER_LAYER + i, rows[i]);
      for (const e of spawns) out.push(e);
      if (drifts) for (const d of built.drifts) drifts.push(d);
    }
  }

  layer(L: number): LayerResult {
    const rng = this.rng;
    const rows = Array.from({ length: PER_LAYER }, () => {
      const row = new Uint8Array(T.COLS);
      row[0] = BEDROCK;
      row[T.COLS - 1] = BEDROCK;
      return row;
    });
    const spawns: Enemy[] = [];
    const gaps: number[] = [];
    const drifts: LayerResult['drifts'] = [];

    // Layer 0 is the shaft the run starts in, with one solid floor under the
    // player's feet. Without it the run begins mid-fall and the first jump —
    // the one that teaches the control — never happens.
    if (L === 0) {
      for (let c = 1; c < T.COLS - 1; c++) rows[FLOOR][c] = DIRT;
      this.ceiling = rows[FLOOR];
      return { rows, spawns, gaps, drifts };
    }

    const floorRow = L * PER_LAYER + FLOOR;
    const diff = difficultyAt(floorRow);
    const biome = biomeAtRow(floorRow);

    // A boss arena: floor to stand on, a wide way down, and nothing else. A
    // fight against something that follows you needs room to fall through.
    if (isBossLayer(L)) {
      this.fillFloor(rows[FLOOR], biome);
      const width = 5;
      const at = rng.int(1, T.COLS - 1 - width);
      for (let c = at; c < at + width; c++) {
        rows[FLOOR][c] = EMPTY;
        gaps.push(c);
      }
      this.ceiling = rows[FLOOR];
      return { rows, spawns, gaps, drifts };
    }

    // The seam between two biomes. Nothing else goes in it — a rest room with
    // an enemy in it is not a rest room.
    if (this.rests && isRestLayer(L)) {
      for (let c = 1; c < T.COLS - 1; c++) rows[FLOOR][c] = REST;
      this.ceiling = rows[FLOOR];
      return { rows, spawns, gaps, drifts };
    }

    if (L >= this.nextCluster) {
      this.nextCluster = L + rng.int(T.GEN.bigClusterEvery[0], T.GEN.bigClusterEvery[1] + 1);
      const out = this.cluster(rows, biome);
      this.ceiling = out[FLOOR];
      // A cluster has no free way down on purpose — it is the one place the
      // player must spend ammunition — so it reports none.
      return { rows: out, spawns, gaps, drifts };
    }

    this.fillFloor(rows[FLOOR], biome);
    this.punchGaps(rows[FLOOR], diff, gaps);
    this.decorateFloor(rows[FLOOR], L, diff);
    this.bigRock(rows, diff);
    this.openRows(rows, L, diff, spawns, floorRow, biome);
    this.wallEnemy(spawns, floorRow, diff, biome);
    this.biomeRule(rows, biome);
    this.hazard(rows, biome, diff);
    this.floorEnemy(rows[FLOOR], floorRow, diff, spawns, biome);
    this.driftingBuff(L, floorRow, drifts);

    this.ceiling = rows[FLOOR];
    return { rows, spawns, gaps, drifts };
  }

  /**
   * A buff left hanging in the open, sliding wall to wall.
   *
   * The owner asked for buffs "ลอยอยู่ด้านล่างไป มา ให้ผู้เล่นเก็บเอาเอง", and
   * the reason it is worth having beside the ones inside blocks is that it is
   * a different decision. A buff in a block is a question about ammunition; a
   * buff crossing the shaft below you is a question about timing and about
   * whether you are willing to stop falling to line it up.
   *
   * It goes in the open rows, never the floor row, so it is always something
   * you fall past rather than something you land on.
   */
  private driftingBuff(L: number, floorRow: number, out: LayerResult['drifts']): void {
    if (L % PLACEMENT.driftEvery !== 0) return;
    const rng = this.rng;
    const i = rng.int(0, FLOOR);
    out.push({
      x: rng.range(T.TILE * 2, T.W - T.TILE * 2),
      y: (floorRow - FLOOR + i) * T.TILE + T.TILE / 2,
    });
  }

  /**
   * A wall of soil filling the whole layer, five columns wide.
   *
   * GDD section 3.3 calls for these and names the reason: in Downwell the
   * caverns you have to dig through are the best part. It is the one place the
   * free way down is deliberately absent, so it is also the one place the
   * player has to spend ammunition to make progress.
   */
  private cluster(rows: Uint8Array[], biome: Biome): Uint8Array[] {
    const rng = this.rng;
    const width = PLACEMENT.cluster.width;
    const from = rng.int(1, T.COLS - 1 - width);
    for (const row of rows) {
      for (let c = 1; c < T.COLS - 1; c++) {
        row[c] =
          c >= from && c < from + width
            ? rng.chance(PLACEMENT.clusterPacked) ? PACKED : DIRT
            : EMPTY;
      }
    }

    // No gap is punched in a cluster layer. That is the whole point: this is
    // the one place the player has to spend ammunition to keep going, and a
    // hole beside the wall would turn it into scenery to walk around. Nothing
    // in it is bedrock, so it always yields to enough shooting.
    const floor = rows[FLOOR];
    for (let c = 1; c < T.COLS - 1; c++) {
      if (floor[c] !== EMPTY) continue;
      floor[c] = rng.chance(biome.rockiness)
        ? rockGrade(rng, biome)
        : rng.chance(PLACEMENT.clusterPacked)
          ? PACKED
          : DIRT;
    }
    return rows;
  }

  private fillFloor(row: Uint8Array, biome: Biome): void {
    const rng = this.rng;
    for (let c = 1; c < T.COLS - 1; c++) {
      row[c] = rng.chance(biome.rockiness)
        ? rockGrade(rng, biome)
        : rng.chance(biome.packed)
          ? PACKED
          : DIRT;
    }
  }

  /** The holes that guarantee a layer is passable without firing a shot. */
  private punchGaps(row: Uint8Array, diff: number, out: number[]): void {
    const rng = this.rng;
    const holes = rng.chance(PROTO.oneGapChance) ? 1 : 2;
    for (let g = 0; g < holes; g++) {
      const width = rng.chance(ramp(PROTO.narrowGapChance, diff)) ? 2 : 3;
      const at = rng.int(1, T.COLS - 1 - width);
      for (let c = at; c < at + width; c++) {
        row[c] = EMPTY;
        if (!out.includes(c)) out.push(c);
      }
    }
  }

  /** Seams, boxes, traps and explosives — everything that is not plain ground. */
  private decorateFloor(row: Uint8Array, L: number, diff: number): void {
    const rng = this.rng;

    // A crystal seam. Laid as a run, not scattered: a line of them is
    // something the player can see and decide to chase.
    if (rng.chance(PLACEMENT.veinChance)) {
      const len = rng.int(T.GEN.veinLen[0], T.GEN.veinLen[1] + 1);
      const at = rng.int(1, Math.max(2, T.COLS - 1 - len));
      for (let c = at; c < at + len && c < T.COLS - 1; c++) {
        if (row[c] !== EMPTY) row[c] = GEM;
      }
    }

    if (L % T.GEN.qEvery === 0) this.placeOn(row, BOX);
    if (rng.chance(ramp(PLACEMENT.crackedChance, diff))) this.placeOn(row, CRACKED);

    /*
     * Dynamite, everywhere, and more of it the deeper you are.
     *
     * It used to exist in exactly one biome — the mine, which owns the
     * `blasting` rule — so the measured TNT count past 400 m was 0.00 a layer.
     * The owner asked for more bombs down there and there were none to have
     * more of. The mine keeps its own denser roll on top of this one; what is
     * new is that a barrel can turn up at 3,000 m at all.
     */
    const deep = deepAt(L * PER_LAYER + FLOOR);
    if (deep > 0 && rng.chance(ramp(PROTO.deepTnt, deep))) this.placeOn(row, TNT);
  }

  /**
   * One obstacle in the layer, of the two this biome grows.
   *
   * The shape follows the family rather than the tile: something that hurts or
   * lifts is a vent and rises off the floor; something that holds you is strung
   * across the air; something that lies about the ground is laid IN the ground.
   *
   * The invariant the whole game rests on is respected without a special case:
   * a floor patch only ever replaces a cell that was already solid, so the free
   * way down that `punchGaps` guaranteed is still exactly where it was. A vent
   * and a web live in the open rows and cannot touch the floor at all.
   */
  private hazard(rows: Uint8Array[], biome: Biome, diff: number): void {
    const rng = this.rng;
    if (!rng.chance(ramp(HAZARD.chance, diff))) return;
    const tile = rng.pick(biome.hazards);
    const rule = hazardOf(tile);
    if (!rule) return;

    // Laid in the ground: mud you sink into, and stone that is not there.
    if (tile === MUD || tile === MIRAGE) {
      const width = rng.int(HAZARD.patch[0], HAZARD.patch[1] + 1);
      const at = rng.int(1, Math.max(2, T.COLS - 1 - width));
      for (let c = at; c < at + width && c < T.COLS - 1; c++) {
        // Only over ground that was already there. A patch in the gap would
        // take away the one thing every layer promises.
        if (rows[FLOOR][c] !== EMPTY) rows[FLOOR][c] = tile;
      }
      return;
    }

    // Strung across the air, where a fall goes.
    if (tile === WEB) {
      const width = rng.int(HAZARD.web[0], HAZARD.web[1] + 1);
      const row = rows[rng.int(0, FLOOR)];
      const at = rng.int(1, Math.max(2, T.COLS - 1 - width));
      for (let c = at; c < at + width && c < T.COLS - 1; c++) {
        if (row[c] === EMPTY) row[c] = tile;
      }
      return;
    }

    // A vent, standing on the floor and reaching up into the fall. Solid ones
    // (a thicket, ice spikes) are only one cell tall and grow out of the floor
    // itself; passable ones (steam, embers, bubbles) rise through the air.
    const solid = !passableOf(tile);
    const from = rng.int(2, T.COLS - 2);
    if (solid) {
      const width = rng.int(1, 3);
      for (let c = from; c < from + width && c < T.COLS - 1; c++) {
        if (rows[FLOOR][c] !== EMPTY) rows[FLOOR][c] = tile;
      }
      return;
    }
    const height = rng.int(HAZARD.vent[0], HAZARD.vent[1] + 1);
    for (let i = 0; i < height && FLOOR - 1 - i >= 0; i++) {
      const row = rows[FLOOR - 1 - i];
      if (row[from] === EMPTY) row[from] = tile;
    }
  }

  /**
   * The one block that belongs to this biome and nowhere else.
   *
   * This is where "each biome differs in three ways at once" stops being a
   * claim in a design document: the ceiling grows spears in the limestone, the
   * mine is full of dynamite, the water has air in it, and the lava floor is
   * hot. The rule and the block are the same thing.
   */
  private biomeRule(rows: Uint8Array[], biome: Biome): void {
    const rng = this.rng;
    switch (biome.special) {
      case 'stalactite': {
        if (!rng.chance(RULES.stalactiteChance)) return;
        // Hang it from a solid cell of the layer above, so it reads as growing
        // down off the ceiling rather than floating.
        const ceiling = this.ceiling;
        for (let tries = 0; tries < 10; tries++) {
          const c = rng.int(2, T.COLS - 2);
          const held = !ceiling || ceiling[c] !== EMPTY;
          if (held && rows[0][c] === EMPTY) {
            rows[0][c] = STALACTITE;
            return;
          }
        }
        return;
      }
      case 'blasting':
        if (rng.chance(RULES.blastingTntChance)) this.placeOn(rows[FLOOR], TNT);
        return;
      case 'drowning': {
        if (!rng.chance(RULES.bubbleChance)) return;
        // In open air, where the player has to choose to land on it.
        const row = rows[rng.int(0, FLOOR)];
        for (let tries = 0; tries < 8; tries++) {
          const c = rng.int(2, T.COLS - 2);
          if (row[c] === EMPTY) {
            row[c] = BUBBLE;
            return;
          }
        }
        return;
      }
      case 'scorching':
        if (rng.chance(RULES.hotChance)) this.placeOn(rows[FLOOR], HOT);
        return;
      default:
        return;
    }
  }

  /** Put `tile` on a random cell of the row that is not one of the gaps. */
  private placeOn(row: Uint8Array, tile: number): boolean {
    /*
     * Every column that will take it, then one of them — rather than eight
     * random guesses and a shrug.
     *
     * Eight guesses is fine on farmland soil and poor on a deep floor that is
     * mostly bedrock and gaps, which is exactly where it mattered: `qEvery: 2`
     * promises a ? block every other layer and the level was delivering 113 of
     * 200. Not overwriting another decoration got it to 117; looking at the
     * whole row instead of guessing gets it to what the number says.
     *
     * Still one `int` draw, so the seeded stream costs the same.
     */
    const open: number[] = [];
    for (let c = 1; c < T.COLS - 1; c++) {
      if (row[c] !== EMPTY && row[c] !== BEDROCK && !SPECIAL.has(row[c])) open.push(c);
    }
    if (open.length === 0) return false;
    row[open[this.rng.int(0, open.length)]] = tile;
    return true;
  }

  /** A two-by-two boulder standing on the floor. Four shots, or go around. */
  private bigRock(rows: Uint8Array[], diff: number): void {
    if (!this.rng.chance(ramp(PLACEMENT.bigRockChance, diff))) return;
    const at = this.rng.int(1, T.COLS - 2);
    for (const r of [FLOOR - 1, FLOOR]) {
      for (const c of [at, at + 1]) {
        if (c > 0 && c < T.COLS - 1 && rows[r][c] !== EMPTY) rows[r][c] = BIGROCK;
      }
    }
  }

  /** Shelves to land on, bats to fall past, and the occasional hidden block. */
  private openRows(
    rows: Uint8Array[], L: number, diff: number, spawns: Enemy[], floorRow: number,
    biome: Biome
  ): void {
    const rng = this.rng;
    for (let i = 0; i < FLOOR; i++) {
      const row = rows[i];
      if (rng.chance(PROTO.shelfChance)) {
        const left = rng.chance(0.5);
        const len = rng.int(T.GEN.veinLen[0], T.GEN.veinLen[1]);
        for (let k = 0; k < len; k++) {
          const c = left ? 1 + k : T.COLS - 2 - k;
          row[c] = rng.chance(PROTO.shelfStoneChance) ? GRAVEL : DIRT;
        }
      }
      if (i === 1 && rng.chance(ramp(PROTO.batChance, diff))) {
        const flier = biome.enemies.find((k) => enemyDef(k).role === 'flier');
        if (flier) {
          spawns.push(
            this.elite(makeEnemy(
              flier,
              rng.range(T.TILE * 2, T.W - T.TILE * 3),
              (floorRow - FLOOR + i) * T.TILE + 2,
              rng.sign(),
              rng.range(0, Math.PI * 2)
            ), floorRow)
          );
        }
      }
    }

    // A hidden block hangs in open air. It is invisible, so it can only be
    // found by shooting into a space that looks empty — which is the point.
    if (L % T.GEN.hiddenEvery === 0) {
      const row = rows[rng.int(0, FLOOR)];
      for (let tries = 0; tries < 8; tries++) {
        const c = rng.int(2, T.COLS - 2);
        if (row[c] === EMPTY) {
          row[c] = HIDDEN;
          break;
        }
      }
    }
  }

  private floorEnemy(
    row: Uint8Array, floorRow: number, diff: number, spawns: Enemy[], biome: Biome
  ): void {
    /*
     * The original roll, then extra ones the deeper it gets.
     *
     * Extra WHOLE rolls rather than a bigger chance, because the old chance is
     * already capped at `enemyChanceMax` — raising it could at best take a
     * layer from 0.8 enemies to 1.0, and the measurement that started this was
     * 0.9 a layer holding flat across three kilometres. A second and third roll
     * is what actually puts more in the room.
     */
    const deep = deepAt(floorRow);
    const rolls = 1 + Math.floor(deep * PROTO.deepEnemies);
    const spare = deep * PROTO.deepEnemies - Math.floor(deep * PROTO.deepEnemies);
    const total = rolls + (this.rng.chance(spare) ? 1 : 0);
    for (let n = 0; n < total; n++) this.oneFloorEnemy(row, floorRow, diff, spawns, biome);
  }

  private oneFloorEnemy(
    row: Uint8Array, floorRow: number, diff: number, spawns: Enemy[], biome: Biome
  ): void {
    const rng = this.rng;
    const chance = Math.min(ramp(PROTO.enemyChance, diff), PROTO.enemyChanceMax);
    if (!rng.chance(chance)) return;
    const c = rng.int(1, T.COLS - 1);
    if (row[c] === EMPTY) return;

    const key = pickGround(biome, rng, diff, deepAt(floorRow));
    const def = enemyDef(key);
    // An ambusher hangs from the ceiling instead of standing on the floor —
    // it is only a surprise if it is above you.
    const y = def.ambush
      ? (floorRow - FLOOR) * T.TILE + 2
      : floorRow * T.TILE - def.h;
    spawns.push(this.elite(makeEnemy(key, c * T.TILE + 2, y, rng.sign(), rng.range(0, 6.28)), floorRow));
  }

  /**
   * Something on the wall.
   *
   * The wall roles exist to make the easiest route cost something: hugging an
   * edge and dropping past the middle of the level is the obvious strategy,
   * and without these it would also be the best one.
   */
  private wallEnemy(spawns: Enemy[], floorRow: number, diff: number, biome: Biome): void {
    const rng = this.rng;
    if (!rng.chance(0.18 + diff * 0.22)) return;
    const key = biome.enemies.find((k) => enemyDef(k).role === 'wall');
    if (!key) return;
    const def = enemyDef(key);
    const side = rng.sign();
    const x = side < 0 ? T.TILE : T.W - T.TILE - def.w;
    spawns.push(this.elite(makeEnemy(key, x, (floorRow - 2) * T.TILE, side, rng.range(0, 6.28)), floorRow));
  }

  /**
   * Past the first lap, a spawn may carry an affix. One roll, in the one place
   * every creature the generator makes passes through — and no roll at all on
   * the first lap, so a seed's first descent generates exactly as it did.
   */
  private elite(e: Enemy, floorRow: number): Enemy {
    const loop = loopAtM((floorRow * T.TILE) / T.PX_PER_M);
    return applyAffix(e, rollAffix(this.eliteRng, loop, enemyDef(e.key)));
  }
}

/** Is there a way down through this floor row without firing a shot? */
export function hasFreeGap(row: Uint8Array): boolean {
  // A way down that costs no ammunition, which is what "free" means here —
  // so a tile you simply fall through counts. A mud pot or a mirage laid in
  // the floor is a hole as far as the player is concerned, and treating it as
  // a wall would understate how open the level is.
  for (let c = 1; c < T.COLS - 1; c++) {
    if (row[c] === EMPTY || passableOf(row[c])) return true;
  }
  return false;
}

/** Is there any way down at all — a gap, or something that can be broken? */
export function isPassable(row: Uint8Array): boolean {
  for (let c = 1; c < T.COLS - 1; c++) {
    if (row[c] === EMPTY || breakable(row[c])) return true;
  }
  return false;
}
