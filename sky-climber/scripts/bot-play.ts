/**
 * Headless bot player — reachability + balance harness.
 *
 * The bot only uses inputs a human has: pick a direction, hold to charge,
 * release. If the bot cannot find ANY (direction, charge) pair that lands on
 * the next platform, that platform is unreachable and the run is flagged —
 * which is exactly the M1 gate from CLAUDE.md §6.
 *
 *   npm run bot -- --runs 1000 --seed 1
 */
import { T } from '../src/config/tuning';
import { FIXED_DT, World } from '../src/sim/world';
import { launch } from '../src/sim/physics';
import { traceJump } from '../src/sim/aim';
import type { Input, Platform } from '../src/sim/types';

interface Plan {
  dir: -1 | 1;
  holdFor: number;
  held: number;
}

/** Search the charge/direction space for a jump that lands on `target`. */
function solve(world: World, target: Platform): Plan | null {
  const p = world.player;
  let best: Plan | null = null;
  let bestErr = Infinity;

  for (const dir of [1, -1] as const) {
    for (let charge = 0; charge <= 1.0001; charge += 0.02) {
      const { vx, vy } = launch(charge);
      const trace = traceJump(
        p.x, p.y, vx * dir, vy, p.w / 2, p.h / 2,
        world.platforms, 300, FIXED_DT
      );
      if (trace.landedOn !== target.id) continue;
      // Prefer landing near the middle of the target: most margin for error.
      const landX = trace.points[trace.landedAt].x;
      const err = Math.abs(landX - (target.x + target.w / 2));
      if (err < bestErr) {
        bestErr = err;
        best = { dir, holdFor: charge * T.CHARGE_TIME, held: 0 };
      }
    }
  }
  return best;
}

interface RunResult {
  metres: number;
  seconds: number;
  cause: string;
  stuck: number;
  coins: number;
  stomps: number;
}

function playRun(seed: number, maxSeconds = 180): RunResult {
  const world = new World({
    mode: 'infinity',
    seed,
    hearts: 3,
    diffOffsetM: 0,
    lavaMult: 1,
  });
  let plan: Plan | null = null;
  let stuck = 0;
  let t = 0;

  while (world.state === 'playing' && t < maxSeconds) {
    const p = world.player;
    if (p.onGround && !plan) {
      const target = nextTarget(world);
      // A crumbled platform reforms in a couple of seconds. Jumping past it
      // would mean clearing two gaps at once, which nothing guarantees - so
      // wait for it, exactly as a player would.
      if (target?.gone) {
        world.step(FIXED_DT, { dir: 0, held: false });
        world.drainEvents();
        t += FIXED_DT;
        continue;
      }
      if (target) {
        plan = solve(world, target);
        if (!plan) {
          stuck++;
          // Fall back to a full-charge hop so the run can continue and we still
          // record how often the generator produced something unsolvable.
          plan = { dir: p.x < T.W / 2 ? 1 : -1, holdFor: T.CHARGE_TIME, held: 0 };
        }
      } else {
        plan = { dir: 1, holdFor: T.CHARGE_TIME, held: 0 };
      }
    }

    let input: Input = { dir: 0, held: false };
    if (plan) {
      const done = plan.held >= plan.holdFor;
      input = { dir: plan.dir, held: !done };
      plan.held += FIXED_DT;
      if (done) plan = null;
    }

    world.step(FIXED_DT, input);
    world.drainEvents();
    t += FIXED_DT;
    if (!world.player.onGround && plan === null) {
      // airborne: keep holding nothing, wait for landing
    }
  }

  return {
    metres: world.maxMetres,
    seconds: world.seconds,
    cause: world.state === 'playing' ? 'timeout' : (world.cause ?? 'cleared'),
    stuck,
    coins: world.coins,
    stomps: world.stomps,
  };
}

function nextTarget(world: World): Platform | null {
  const p = world.player;
  let best: Platform | null = null;
  for (const pl of world.platforms) {
    if (pl.y <= p.y + 12) continue;
    if (!best || pl.y < best.y) best = pl as Platform;
  }
  return best;
}

function main(): void {
  const args = process.argv.slice(2);
  const num = (flag: string, def: number) => {
    const i = args.indexOf(flag);
    return i >= 0 ? Number(args[i + 1]) : def;
  };
  const runs = num('--runs', 200);
  const seed0 = num('--seed', 1);

  const results: RunResult[] = [];
  for (let i = 0; i < runs; i++) results.push(playRun(seed0 + i));

  const metres = results.map((r) => r.metres).sort((a, b) => a - b);
  const totalStuck = results.reduce((s, r) => s + r.stuck, 0);
  const runsWithStuck = results.filter((r) => r.stuck > 0).length;
  const pct = (q: number) => metres[Math.floor((metres.length - 1) * q)].toFixed(1);
  const causes = results.reduce<Record<string, number>>((m, r) => {
    m[r.cause] = (m[r.cause] ?? 0) + 1;
    return m;
  }, {});

  console.log(`\n=== bot-play: ${runs} runs (seeds ${seed0}..${seed0 + runs - 1}) ===`);
  console.log(`unreachable platforms : ${totalStuck} (in ${runsWithStuck} runs)`);
  console.log(`metres  p10/p50/p90    : ${pct(0.1)} / ${pct(0.5)} / ${pct(0.9)}`);
  console.log(`metres  min/max        : ${metres[0].toFixed(1)} / ${metres[metres.length - 1].toFixed(1)}`);
  console.log(`avg seconds            : ${(results.reduce((s, r) => s + r.seconds, 0) / runs).toFixed(1)}`);
  console.log(`avg coins / stomps     : ${(results.reduce((s, r) => s + r.coins, 0) / runs).toFixed(1)} / ${(results.reduce((s, r) => s + r.stomps, 0) / runs).toFixed(1)}`);
  console.log(`end causes             : ${JSON.stringify(causes)}`);

  if (totalStuck > 0) {
    console.error(`\nFAIL: generator produced ${totalStuck} unreachable platform(s).`);
    process.exit(1);
  }
  console.log('\nOK: every generated platform was reachable by a legal jump.\n');
}

main();
