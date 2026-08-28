/**
 * Play the game a thousand times without a screen.
 *
 * The M1 gate asks for exactly one thing from this: proof that no layer can be
 * generated that the player cannot get down through. A sealed floor would not
 * crash, it would not look wrong in a screenshot, and it would end a run that
 * the player had every right to survive — the kind of bug that only shows up
 * in a review after launch. So it is checked here, on every row of every run.
 *
 * This is only possible because `src/core/` imports neither three.js nor the
 * DOM (ARCH.md section 1). Nothing below touches a renderer.
 *
 *   npm run bot            # 1,000 runs
 *   npm run bot -- 50      # fewer, while iterating
 */
import { T } from '@/config/tuning';
import { EMPTY, BEDROCK, breakable } from '@/core/Grid';
import { Run, type StepInput } from '@/core/Run';
import { hasFreeGap, isPassable } from '@/core/LevelGen';
import { isRestLayer } from '@/core/Zone';

const RUNS = Number(process.argv[2] ?? 1000);
/** Simulated seconds before a run is cut short. Real runs drown long before. */
const MAX_SECONDS = 90;
/** No progress for this long, while alive, means the bot is stuck. */
const STUCK_SECONDS = 12;

const FLOOR_PHASE = T.GEN.rowsPerLayer - 1;

/**
 * A player good enough to test the level, not good enough to be a demo.
 *
 * The descent is deliberately the obvious one: find the way down through the
 * floor you are standing on, line up with it, and take it — walking into a gap
 * when there is one, jumping and digging when there is not. A cleverer bot
 * that could route around a sealed layer would hide the very failure this
 * script exists to find.
 *
 * Lining up is not a detail. A bullet leaves a hole one tile wide and the
 * player is 20 px across in a 24 px tile, so being off centre by three pixels
 * means landing on the lip of your own hole instead of falling through it —
 * which is exactly how the first version of this bot spent every run bouncing
 * on the same ledge.
 */

/** Nearest column in `row`, searching outward from `from`, whose tile matches. */
function nearestCol(run: Run, row: number, from: number, ok: (t: number) => boolean): number | null {
  for (let d = 0; d < T.COLS; d++) {
    if (from - d > 0 && ok(run.grid.tile(from - d, row))) return from - d;
    if (from + d < T.COLS - 1 && ok(run.grid.tile(from + d, row))) return from + d;
  }
  return null;
}

/** Steer so the player's centre lands in the middle of `col`. */
function alignTo(col: number, centre: number, tolerance: number): number {
  const want = col * T.TILE + T.TILE / 2;
  return Math.abs(want - centre) > tolerance ? Math.sign(want - centre) : 0;
}

/**
 * Is there a wall in the way of walking that direction?
 *
 * Without this the bot shoves against a shelf forever. It used to get away
 * with it: a collision bug let the boots fire while standing, so it dug out of
 * anything it walked into. With that fixed, walking has to be checked — which
 * is what a person does when the way is blocked, too.
 */
function blocked(run: Run, dirX: number): boolean {
  if (dirX === 0) return false;
  const p = run.player;
  const bodyRow = Math.floor(p.y / T.TILE);
  const ahead = dirX > 0
    ? Math.floor((p.x + p.w + 2) / T.TILE)
    : Math.floor((p.x - 2) / T.TILE);
  return run.grid.tile(ahead, bodyRow) !== EMPTY;
}

function decide(run: Run): StepInput {
  const p = run.player;
  // In a rest room: take a card, spend what it can afford, and carry on.
  if (run.phase === 'resting') {
    if (run.offer.length > 0) run.chooseUpgrade(run.offer[0]);
    for (const id of ['heart', 'battery', 'shield'] as const) run.buy(id);
    run.leaveRest();
    return { hold: false, dirX: 0, press: false };
  }
  const centre = p.x + p.w / 2;
  const col = Math.floor(centre / T.TILE);

  // Do not land on a spiked one: it is the only thing in the game that
  // punishes the default move.
  for (const e of run.enemies) {
    if (e.kind !== 'spiky') continue;
    if (Math.abs(e.x + e.w / 2 - centre) < 26 && e.y > p.y && e.y - p.y < 70) {
      return { hold: !p.ground, dirX: centre < e.x + e.w / 2 ? -1 : 1, press: false };
    }
  }

  if (p.ground) {
    const floor = Math.floor((p.y + p.h + 2) / T.TILE);
    const hole = nearestCol(run, floor, col, (t) => t === EMPTY);
    if (hole !== null) {
      // Walk into it. Two pixels of tolerance is what fits a 20 px body in a
      // 24 px tile; anything looser and the player stands on the edge.
      const dirX = alignTo(hole, centre, 2);
      if (!blocked(run, dirX)) return { hold: false, dirX, press: false };
      // Walled off from the hole: dig down where it stands instead.
    }
    const soft = nearestCol(run, floor, col, (t) => t === EMPTY || breakable(t));
    if (soft !== null) {
      const dirX = alignTo(soft, centre, 3);
      // Only jump once lined up — jumping first just wastes the magazine.
      if (!blocked(run, dirX)) return { hold: false, dirX, press: dirX === 0 };
    }
    return { hold: false, dirX: 0, press: true };
  }

  // Airborne: hold the boots down to dig straight below, and drift sideways
  // only when what is underneath cannot be broken at all.
  const under = Math.floor((p.y + p.h + 2) / T.TILE);
  let dirX = 0;
  if (!breakable(run.grid.tile(col, under)) && run.grid.tile(col, under) !== EMPTY) {
    const soft = nearestCol(run, under, col, (t) => t === EMPTY || breakable(t));
    if (soft !== null) dirX = alignTo(soft, centre, 3);
  }
  return { hold: true, dirX, press: false };
}

interface Report {
  depth: number;
  gems: number;
  dug: number;
  combo: number;
  seconds: number;
  end: 'water' | 'hearts' | 'timeout';
  pickups: Record<string, number>;
}

const blockedLayers: Array<{ seed: number; row: number }> = [];
const stuckRuns: Array<{ seed: number; depth: number }> = [];
let rowsChecked = 0;
let freeGapRows = 0;

/**
 * A floor with no way through is the failure this whole script is about.
 *
 * Two properties, not one. Passable means the player can get through at all —
 * if that ever fails the run is unwinnable and the generator is broken. A free
 * gap means they can get through without spending ammunition; GDD section 3.3
 * allows dirt clusters to be the deliberate exception, so that one is counted
 * and reported rather than enforced.
 */
function auditFloors(run: Run, fromRow: number, toRow: number, seed: number): void {
  for (let r = fromRow; r <= toRow; r++) {
    if (r < 4 || r % T.GEN.rowsPerLayer !== FLOOR_PHASE) continue;
    const row = run.grid.row(r);
    if (!row) continue;
    // Rest rooms are sealed by design; the player opens them by choosing to.
    if (isRestLayer(Math.floor(r / T.GEN.rowsPerLayer))) continue;
    rowsChecked++;
    if (hasFreeGap(row)) freeGapRows++;
    if (!isPassable(row)) blockedLayers.push({ seed, row: r });
  }
}

function playOne(seed: number): Report {
  const run = new Run(seed);
  const pickups: Record<string, number> = { gem: 0, heart: 0, gun: 0, ammo: 0, air: 0 };
  const steps = Math.round(MAX_SECONDS / Run.DT);
  const stuckSteps = Math.round(STUCK_SECONDS / Run.DT);

  let audited = 0;
  let bestDepth = 0;
  let lastGain = 0;
  let stuck = false;

  for (let i = 0; i < steps && run.state === 'playing'; i++) {
    run.step(decide(run));

    for (const e of run.drain()) if (e.t === 'pickup') pickups[e.kind] = (pickups[e.kind] ?? 0) + 1;

    if (run.grid.maxRow > audited) {
      auditFloors(run, audited + 1, run.grid.maxRow, seed);
      audited = run.grid.maxRow;
    }

    if (run.depth > bestDepth + 0.5) {
      bestDepth = run.depth;
      lastGain = i;
    } else if (i - lastGain > stuckSteps) {
      stuck = true;
      break;
    }
  }

  if (stuck) stuckRuns.push({ seed, depth: run.depth });

  const end: Report['end'] =
    run.state === 'playing' ? 'timeout' : run.player.hearts <= 0 ? 'hearts' : 'water';

  return {
    depth: run.depth,
    gems: run.gems,
    dug: run.dug,
    combo: run.player.comboBest,
    seconds: run.time,
    end,
    pickups,
  };
}

// ------------------------------------------------------------------- run ---

const started = Date.now();
const reports: Report[] = [];
for (let i = 0; i < RUNS; i++) reports.push(playOne(1000 + i));
const elapsed = (Date.now() - started) / 1000;

const nums = (pick: (r: Report) => number): number[] => reports.map(pick).sort((a, b) => a - b);
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const pct = (xs: number[], p: number): number => xs[Math.min(xs.length - 1, Math.floor(xs.length * p))];
const f = (n: number, d = 1): string => n.toFixed(d);

const depths = nums((r) => r.depth);
const ends = reports.reduce<Record<string, number>>((acc, r) => {
  acc[r.end] = (acc[r.end] ?? 0) + 1;
  return acc;
}, {});
const totalPickups = reports.reduce<Record<string, number>>((acc, r) => {
  for (const [k, v] of Object.entries(r.pickups)) acc[k] = (acc[k] ?? 0) + v;
  return acc;
}, {});

console.log(`\nbot-play — ${RUNS} runs in ${f(elapsed)}s\n`);
console.log(`depth      mean ${f(mean(depths))} m · median ${f(pct(depths, 0.5))} · ` +
  `p90 ${f(pct(depths, 0.9))} · max ${f(depths[depths.length - 1])}`);
console.log(`run length mean ${f(mean(nums((r) => r.seconds)))} s`);
console.log(`per run    ${f(mean(nums((r) => r.gems)))} crystals · ` +
  `${f(mean(nums((r) => r.dug)))} blocks dug · best combo ${f(mean(nums((r) => r.combo)))}`);
console.log(`ended by   ${Object.entries(ends).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
console.log(`drops/run  ${Object.entries(totalPickups)
  .map(([k, v]) => `${k} ${f(v / RUNS, 2)}`)
  .join(' · ')}`);

console.log(`\nreachability — ${rowsChecked.toLocaleString()} floor rows audited · ` +
  `${((freeGapRows / rowsChecked) * 100).toFixed(1)}% had a free gap ` +
  `(the rest are dirt clusters, which must be dug)`);
if (blockedLayers.length) {
  console.error(`FAIL: ${blockedLayers.length} sealed layer(s)`);
  for (const b of blockedLayers.slice(0, 5)) console.error(`  seed ${b.seed} row ${b.row}`);
}
if (stuckRuns.length) {
  console.error(`FAIL: ${stuckRuns.length} run(s) stopped making progress`);
  for (const s of stuckRuns.slice(0, 5)) console.error(`  seed ${s.seed} at ${f(s.depth)} m`);
}
if (blockedLayers.length || stuckRuns.length) process.exit(1);
console.log('OK — every layer had a way down, and no run got stuck\n');
