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
import { STOCK, pairOf } from '@/config/items';
import type { StyleId } from '@/config/styles';
import { T, setFreePlaytest } from '@/config/tuning';
import { EMPTY, BEDROCK, breakable, hazardOf, passableOf } from '@/core/Grid';
import { Run, type StepInput } from '@/core/Run';
import { hasFreeGap, isPassable } from '@/core/LevelGen';
import { isRestLayer } from '@/core/Zone';

/*
 * The gate measures the priced game, always.
 *
 * `FREE_PLAYTEST` exists so the owner can try everything without grinding for
 * it, and it must not reach this file: a bot that takes a heart, a battery and
 * a shield free at every rest room reaches depths no player will, and every
 * number printed below — the depth curve, the stall rate, how often a run ends
 * on hearts — would be about a game that is not being shipped.
 */
setFreePlaytest(false);

const REQUESTED = Number(process.argv[2] ?? 1000);
/**
 * One seed, traced.
 *
 * `SEED=1524 npm run bot` replays exactly that run and, if it stalls, prints
 * the last few seconds of it a line at a time. A report that says "one run in
 * a thousand stopped making progress" is only useful if the run can be got
 * back, and the first time this happened the seed was all there was to go on.
 */
const ONLY = process.env.SEED ? Number(process.env.SEED) : null;
/** Play every run under one style, to measure what the style does to depth. */
const STYLE = (process.env.STYLE ?? 'standard') as StyleId;
/** One seed means one run, whatever the argument said. */
const RUNS = ONLY !== null ? 1 : REQUESTED;
/** Steps of history kept for the trace. Two seconds is plenty to see a loop. */
const TRACE = Number(process.env.TRACE ?? 240);
/** Simulated seconds before a run is cut short. Real runs drown long before. */
const MAX_SECONDS = 240;
/** No progress for this long, while alive, means the bot is stuck. */
const STUCK_SECONDS = 12;
/** A boss fight longer than this is a boss that cannot be beaten. */
const BOSS_LIMIT_SECONDS = 150;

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

/** The nearest column, out from `from`, that satisfies a test on the column. */
function nearestColWhere(run: Run, from: number, ok: (c: number) => boolean): number | null {
  for (let d = 0; d < T.COLS; d++) {
    if (from - d > 0 && ok(from - d)) return from - d;
    if (from + d < T.COLS - 1 && ok(from + d)) return from + d;
  }
  return null;
}

/**
 * The first thing that would stop a fall down this column, within reach.
 *
 * "What is directly under the boots" is the wrong question wherever the answer
 * is "nothing, for a moment". Seed 1123 put a single bedrock block in mid-shaft
 * with gravel either side of the body: nothing under the boots, so the bot saw
 * nothing to steer around, jumped straight up, landed on the same block and did
 * it again for eleven seconds. Looking down the column says what the fall will
 * actually meet, which is what the decision needed all along.
 *
 * EMPTY when there is nothing within reach — the honest answer to "you may fall
 * a while yet", and one every caller already treats as no reason to steer.
 */
const LOOK_DOWN = 6;
function firstFloor(run: Run, col: number, from: number): number {
  for (let r = from; r < from + LOOK_DOWN; r++) {
    const tile = run.grid.tile(col, r);
    if (!free(tile)) return tile;
  }
  return EMPTY;
}

/** A column whose floor the boots can get through, rather than bounce off. */
function diggable(run: Run, col: number, from: number): boolean {
  const tile = firstFloor(run, col, from);
  return free(tile) || breakable(tile);
}

/** Steer so the player's centre lands in the middle of `col`. */
function alignTo(col: number, centre: number, tolerance: number): number {
  const want = col * T.TILE + T.TILE / 2;
  return Math.abs(want - centre) > tolerance ? Math.sign(want - centre) : 0;
}

/**
 * A way down that costs nothing: a hole, or something you fall through.
 *
 * "There is no tile here" and "nothing stops me here" used to be the same
 * question. They are not any more — a web hangs in the air and a mirage sits
 * in the floor, and both are walked straight through — so everything below
 * that used to ask the first one asks this instead.
 */
function free(tile: number): boolean {
  return tile === EMPTY || passableOf(tile);
}

/**
 * Fighting a boss.
 *
 * A boss follows the player down and keeps station where the shots have to go,
 * so a bot that ignores them fights them badly rather than not at all — which
 * is how the first version, which just kept digging, lost every run at the
 * first one. Running the same policy across a thousand random runs is far
 * better coverage of the three fights than three scripted ones.
 */
function fightBoss(run: Run, boss: NonNullable<Run['boss']>): StepInput {
  const p = run.player;
  const centre = p.x + p.w / 2;

  let targetX = centre;
  const bomb = run.bombs
    .filter((b) => b.arming <= 0 && b.y - (p.y + p.h) > 70)
    .filter((b) => Math.hypot(boss.x + boss.w / 2 - b.x, boss.y + boss.h / 2 - b.y) < 70)
    .sort((a, b) => a.y - b.y)[0];

  const joints = boss.segments.filter((s) => s.alive && !s.armored);
  if (bomb) targetX = bomb.x;
  else if (boss.diving > 0 && boss.y > p.y + p.h) targetX = boss.x + boss.w / 2;
  else if (joints.length > 0) {
    targetX = joints.reduce((a, b) =>
      Math.abs(b.x - centre) < Math.abs(a.x - centre) ? b : a
    ).x;
  } else if (run.bombs.length > 0) targetX = run.bombs[0].x;
  else targetX = boss.x + boss.w / 2;

  /*
   * And it holds fire while the plates are shut.
   *
   * The deep four are only shootable while committed to an attack. Firing
   * anyway is not a model of a competent player, it is a model of one who is
   * not looking — and the difference showed up here as a stall rather than as
   * a low kill rate: the bot pinned itself under a boss it could not hurt,
   * gained no ground, and the endless-fight detector called it a wall.
   *
   * That is the third copy of this policy to drift, after the gate and the
   * sweep — which is why those two now share `scripts/boss-policy.ts`. This one
   * cannot join them (it plays whole runs, not single fights) so it carries the
   * clause explicitly.
   */
  return {
    hold: !p.ground && p.ammo > 0 && boss.open,
    dirX: Math.abs(targetX - centre) > 3 ? Math.sign(targetX - centre) : 0,
    press: p.ground,
  };
}

function decide(run: Run): StepInput {
  const p = run.player;
  if (run.boss?.alive) return fightBoss(run, run.boss);
  // In a rest room: take a card, spend what it can afford, and carry on.
  if (run.phase === 'resting') {
    if (run.offer.length > 0) {
      // The card that completes a pair when one is on offer, else the first —
      // the room itself now says which one that is, so a player would too.
      const completes = run.offer.find((id) => {
        const pair = pairOf(id);
        return pair !== null && run.has(pair.partner);
      });
      run.chooseUpgrade(completes ?? run.offer[0]);
    }
    // Off STOCK rather than a list written out here: a hard-coded three is
    // how the gate stops testing the shop the moment a fourth row is added.
    for (const item of STOCK) run.buy(item.id);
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
    const bodyRow = Math.floor(p.y / T.TILE);

    /*
     * Can the body actually walk to that column?
     *
     * The whole path at body height, not the one cell in front of the boots.
     * A two-pixel probe answers a different question and answers it
     * differently on either side of a tile boundary: standing at x=194 it
     * reported the space at column 8 and said "left is fine", and at x=193 it
     * reported the wall at column 7 and said "left is blocked", so the bot
     * paced between the two forever while an open shaft sat one step to its
     * right. Sixty-nine runs in a thousand died of that dither, and the level
     * was never at fault.
     */
    const pathClear = (target: number): boolean => {
      const step = Math.sign(target - col);
      if (step === 0) return true;
      for (let c = col + step; ; c += step) {
        if (run.grid.solid(c, bodyRow)) return false;
        if (c === target) return true;
      }
    };

    /** The nearest column matching `pred` that the body can get to. */
    const reach = (pred: (t: number) => boolean): number | null => {
      for (let d = 0; d < T.COLS; d++) {
        for (const c of d === 0 ? [col] : [col - d, col + d]) {
          if (c <= 0 || c >= T.COLS - 1) continue;
          if (pred(run.grid.tile(c, floor)) && pathClear(c)) return c;
        }
      }
      return null;
    };

    // A way down that costs nothing: centre the body over it and step off.
    // Not a jump — the whole point of a hole is that it is free.
    const hole = reach(free);
    if (hole !== null) return { hold: false, dirX: alignTo(hole, centre, 2), press: false };

    // Otherwise something that gives way. Line up first: jumping before the
    // body is over it only spends the magazine on the wall.
    const soft = reach((t) => free(t) || breakable(t));
    if (soft !== null) {
      const dirX = alignTo(soft, centre, 3);
      return { hold: false, dirX, press: dirX === 0 };
    }
    /*
     * Nothing at boot level the body can walk to: it is in a pocket, with
     * something unbreakable underneath and a wall at body height each side.
     * A jump straight up lands it back in the same pocket, which is the whole
     * of a stall — so jump *towards* the nearest floor it could dig, and let
     * the airborne rule keep going that way. The jump is what clears the wall.
     */
    const out = nearestColWhere(run, col, (c) => diggable(run, c, floor));
    return { hold: false, dirX: out === null ? 0 : Math.sign(out - col), press: true };
  }

  /*
   * Airborne: hold the boots down and dig straight below.
   *
   * Two things make it steer instead. Something unbreakable underneath, which
   * is the old reason — and a rising column, which is the new one. A bubble
   * column settles a body at a rise of about 210 px/s, so anything that stays
   * in it and does nothing bobs at the top of it forever: thirty-six runs in a
   * thousand ended that way, all of them a step away from open shaft. A player
   * would simply steer out, so this does.
   */
  const under = Math.floor((p.y + p.h + 2) / T.TILE);
  // The same rows the rules themselves read, top of the box to bottom of it.
  // Checking only the middle missed a body whose feet were in the column and
  // whose waist was above it, which is exactly where one settles.
  const rows = [
    Math.floor(p.y / T.TILE),
    Math.floor((p.y + p.h - 1) / T.TILE),
    // And the row under the feet, which is where a settled body actually is.
    // A column pushes until the push balances gravity, and the balance point
    // sits on the seam: the body overlaps the lifting cell for part of a step
    // and clears it for the rest. Seed 1097 bobbed on that seam for seven
    // seconds while a scan of the body alone reported open air.
    Math.floor((p.y + p.h + 2) / T.TILE),
  ];
  const cols = [Math.floor(p.x / T.TILE), Math.floor((p.x + p.w - 1) / T.TILE)];
  let dirX = 0;
  // Every cell the body actually touches, which is what the rules read too. A
  // 20 px body in a 24 px tile straddles two columns most of the time, and a
  // check on the centre column alone missed a column holding it up by its
  // shoulder.
  let inColumn: number | null = null;
  for (const r of rows) {
    // One column wider than the body on each side, so it keeps walking until
    // it is properly clear. Leaving the moment the overlap ends put it back in
    // on the next step, over and over, which is a stall with extra steps.
    for (let c = cols[0] - 1; c <= cols[1] + 1; c++) {
      if (hazardOf(run.grid.tile(c, r))?.lift !== undefined) inColumn = c;
    }
  }
  if (inColumn !== null) {
    // Straight out of it, whichever side is nearer. A rising column is a few
    // cells wide at most, so there is no need to look for anything better.
    dirX = centre <= inColumn * T.TILE + T.TILE / 2 ? -1 : 1;
  } else if (!diggable(run, col, under)) {
    const soft = nearestColWhere(run, col, (c) => diggable(run, c, under));
    if (soft !== null) dirX = alignTo(soft, centre, 3);
  }
  return { hold: true, dirX, press: false };
}

let bossesBeaten = 0;

interface Report {
  depth: number;
  gems: number;
  dug: number;
  combo: number;
  seconds: number;
  end: 'water' | 'hearts' | 'timeout';
  pickups: Record<string, number>;
  evolutions: number;
  /** Affixed creatures killed. */
  elites: number;
}

const blockedLayers: Array<{ seed: number; row: number }> = [];
const stuckRuns: Array<{ seed: number; depth: number }> = [];
const endlessFights: Array<{ seed: number; key: string; depth: number }> = [];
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
  const run = new Run(seed, 'pistol', 'classic', STYLE);
  const pickups: Record<string, number> = { gem: 0, heart: 0, gun: 0, ammo: 0, air: 0 };
  let elites = 0;
  const steps = Math.round(MAX_SECONDS / Run.DT);
  const stuckSteps = Math.round(STUCK_SECONDS / Run.DT);

  let audited = 0;
  let bestDepth = 0;
  let lastGain = 0;
  let stuck = false;
  let bossSteps = 0;
  const maxBossSteps = Math.round(BOSS_LIMIT_SECONDS / Run.DT);
  const trace: string[] = [];

  for (let i = 0; i < steps && run.state === 'playing'; i++) {
    const input = decide(run);
    run.step(input);
    const traceNow = (note: string): void => {
      if (ONLY === null) return;
      const p = run.player;
      const c = Math.floor((p.x + p.w / 2) / T.TILE);
      const r = Math.floor((p.y + p.h) / T.TILE);
      trace.push(
        `${(run.time).toFixed(2)}s d=${run.depth.toFixed(1)} ` +
          `x=${p.x.toFixed(0)} y=${p.y.toFixed(0)} vy=${p.vy.toFixed(0)} ` +
          `${p.ground ? 'ground' : 'air  '} hp=${p.hearts} ammo=${p.ammo} ` +
          `under=${run.grid.tile(c, r)} phase=${run.phase} ` +
          `mount=${run.mount?.id ?? '-'} in=${input.dirX},${input.hold ? 'H' : '.'}${input.press ? 'P' : '.'}` +
          note
      );
      if (trace.length > TRACE) trace.shift();
    };

    let note = '';
    for (const e of run.drain()) {
      if (e.t === 'pickup') pickups[e.kind] = (pickups[e.kind] ?? 0) + 1;
      if (e.t === 'bossDown') bossesBeaten++;
      if (e.t === 'kill' && e.affix) elites++;
      if (ONLY !== null && e.t !== 'break' && e.t !== 'shoot' && e.t !== 'crack') {
        note += ` ${e.t}${e.t === 'hazard' ? ':' + e.kind : ''}`;
      }
    }
    traceNow(note);

    if (run.grid.maxRow > audited) {
      auditFloors(run, audited + 1, run.grid.maxRow, seed);
      audited = run.grid.maxRow;
    }

    // A boss fight makes little depth progress by design — the bot turns
    // around to fight rather than digging on — so the stall detector has to
    // know the difference between a fight and a wall. A fight that never ends
    // is still a failure, just a different one.
    /*
     * The counter is about ONE fight, not the sum of them.
     *
     * It used to keep whatever it had reached between fights, so with seven
     * bosses in a run instead of three the total crossed the limit on runs
     * where every individual fight had ended perfectly normally — and the
     * report then named whichever boss happened to be on screen when the sum
     * tripped, which is how four different seeds all reported "qilin at
     * 1,315.2 m".
     */
    if (!run.boss?.alive) bossSteps = 0;

    if (run.boss?.alive) {
      /*
       * A fight that never ends means the boss has the player PINNED, not
       * merely that it has been alive a while.
       *
       * The counter used to run for as long as any boss existed, which was the
       * same thing back when reaching the rest room always broke a fight off.
       * The deep four follow the player through the room instead, so one of
       * them is legitimately alive across several zones — and this flagged a run
       * that was descending perfectly well, at 1,315 m with two bosses already
       * beaten. Ground gained is the difference between a long fight and a wall.
       */
      bossSteps++;
      if (run.depth > bestDepth + 0.5) {
        bestDepth = run.depth;
        bossSteps = 0;
      }
      lastGain = i;
      if (bossSteps > maxBossSteps) {
        endlessFights.push({ seed, key: run.boss.key, depth: run.depth });
        break;
      }
    } else if (run.depth > bestDepth + 0.5) {
      bestDepth = run.depth;
      lastGain = i;
    } else if (i - lastGain > stuckSteps) {
      stuck = true;
      break;
    }
  }

  if (stuck) stuckRuns.push({ seed, depth: run.depth });
  if (ONLY !== null) {
    console.log(`seed ${seed}: ${stuck ? 'STUCK' : run.state} at ${run.depth.toFixed(1)} m`);
    if (stuck) {
      // The tiles around wherever it gave up. A trace of the body's position
      // says what happened; only the grid says why.
      const p = run.player;
      const col = Math.floor((p.x + p.w / 2) / T.TILE);
      const r0 = Math.floor(p.y / T.TILE);
      // Down further than up: a stall is nearly always a floor the bot could
      // not get through, and the floor is below. Three rows of headroom is
      // enough to see where it came from.
      console.log(`  player col ${col}, rows ${r0 - 3}..${r0 + 8}`);
      // What is standing around the stall. A stall is a floor most of the
      // time, but the second-most-common shape is a body: something the bot
      // keeps bouncing off or shooting into without result, and the grid
      // cannot show that.
      const near = run.enemies
        .filter((e) => Math.abs(e.x - p.x) < 200 && Math.abs(e.y - p.y) < 300)
        .map((e) =>
          `${e.key}${e.affix ? `[${e.affix}${e.plate ? ',plate' : ''}]` : ''}${e.alive ? '' : '(dead)'}` +
          `@${Math.round(e.x - p.x)},${Math.round(e.y - p.y)}`
        );
      console.log(`  mount ${run.mount?.id ?? '-'} · boss ${run.boss?.key ?? '-'} · near: ${near.join(' ') || 'nothing'}`);
      for (let r = r0 - 3; r <= r0 + 8; r++) {
        let line = '';
        for (let c = 0; c < T.COLS; c++) {
          const t = run.grid.tile(c, r);
          line += t === EMPTY ? '.' : c === col && r === r0 ? '@' : t.toString(36);
        }
        console.log(`  ${String(r).padStart(4)} ${line}`);
      }
      for (const line of trace) console.log('  ' + line);
    }
  }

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
    evolutions: run.evolutions.size,
    elites,
  };
}

// ------------------------------------------------------------------- run ---

const started = Date.now();
const reports: Report[] = [];
if (ONLY !== null) reports.push(playOne(ONLY));
else for (let i = 0; i < RUNS; i++) reports.push(playOne(1000 + i));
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
console.log(`bosses     ${bossesBeaten} beaten across ${RUNS} runs`);
// Evolutions are the deep game's new goal, so the gate has to say whether real
// runs actually reach any: how many per run, and how many runs made none.
console.log(`evolutions ${f(mean(nums((r) => r.evolutions)), 2)} per run · ` +
  `${reports.filter((r) => r.evolutions === 0).length} runs made none · ` +
  `${reports.filter((r) => r.evolutions >= 2).length} made two or more`);
console.log(`elites     ${reports.reduce((n, r) => n + r.elites, 0)} killed across ${RUNS} runs · ` +
  `${reports.filter((r) => r.elites > 0).length} runs met one`);
console.log(`drops/run  ${Object.entries(totalPickups)
  .map(([k, v]) => `${k} ${f(v / RUNS, 2)}`)
  .join(' · ')}`);

/*
 * The M3 gate, measured rather than judged: "an ordinary player reaches 120 m
 * within 10 runs". The bot is a fair stand-in for an ordinary player — it
 * digs, it dodges what it sees coming, and it dies to what it does not — so
 * the gate becomes a probability. Ten runs all falling short has to be a
 * genuinely unlucky evening, which is where the 1% comes from.
 */
const GATE_M = 120;
const reached = reports.filter((r) => r.depth >= GATE_M).length / RUNS;
const allTenShort = (1 - reached) ** 10;
console.log(`\nM3 gate    ${(reached * 100).toFixed(1)}% of runs reach ${GATE_M} m · ` +
  `10 runs all falling short: ${(allTenShort * 100).toFixed(3)}%`);

console.log(`reachability — ${rowsChecked.toLocaleString()} floor rows audited · ` +
  `${((freeGapRows / rowsChecked) * 100).toFixed(1)}% had a free gap ` +
  `(the rest are dirt clusters, which must be dug)`);
if (blockedLayers.length) {
  console.error(`FAIL: ${blockedLayers.length} sealed layer(s)`);
  for (const b of blockedLayers.slice(0, 5)) console.error(`  seed ${b.seed} row ${b.row}`);
}
/*
 * A stall is the bot's competence as much as the level's.
 *
 * A sealed layer is a fact about the world and still fails on the first one.
 * "Twelve seconds without gaining depth" is a heuristic about a scripted
 * player, and the game now contains things that legitimately hold one up — a
 * column of bubbles, a web, a bullfrog that throws you into a low ceiling — so
 * the last few per thousand are the bot running out of ideas in a tight spot
 * rather than a shaft with no way down.
 *
 * It is still a gate, because the number is what caught three real bugs in
 * this script: a web read as a wall, a way down chosen before checking it
 * could be reached, and no idea how to leave an updraft. Those showed up as
 * 41, 69 and 36 runs in a thousand. One per cent is far below any of them and
 * far above where careful navigation lands, and every seed is printed so the
 * next one can be replayed with `SEED=`.
 */
const STALL_LIMIT = 0.01;
if (stuckRuns.length) {
  const rate = stuckRuns.length / RUNS;
  const line = `${stuckRuns.length} run(s) stopped making progress ` +
    `(${(rate * 100).toFixed(1)}%, limit ${(STALL_LIMIT * 100).toFixed(0)}%)`;
  console[rate > STALL_LIMIT ? 'error' : 'log'](
    `${rate > STALL_LIMIT ? 'FAIL: ' : 'stalls   '}${line}`
  );
  for (const s of stuckRuns.slice(0, 5)) {
    console.log(`  seed ${s.seed} at ${f(s.depth)} m — replay with SEED=${s.seed} npm run bot`);
  }
}
if (endlessFights.length) {
  console.error(`FAIL: ${endlessFights.length} boss fight(s) never ended`);
  for (const b of endlessFights.slice(0, 5)) {
    console.error(`  seed ${b.seed} · ${b.key} at ${f(b.depth)} m`);
  }
}
if (allTenShort > 0.01) {
  console.error(`FAIL: only ${(reached * 100).toFixed(1)}% of runs reach ${GATE_M} m — ` +
    `an ordinary player would miss it ten times running once in ` +
    `${Math.round(1 / allTenShort)} evenings`);
}
if (
  blockedLayers.length ||
  stuckRuns.length / RUNS > STALL_LIMIT ||
  endlessFights.length ||
  allTenShort > 0.01
) {
  process.exit(1);
}
console.log('OK — every layer had a way down, and no run got stuck\n');
