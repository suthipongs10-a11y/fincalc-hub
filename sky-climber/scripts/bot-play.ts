/**
 * Headless bot harness — reachability gate + balance measurement.
 *
 * Two policies, on purpose (see `src/sim/bot.ts`):
 *
 *   --skill naive  (default) the nearest-platform-above bot. It does NOT dodge,
 *                  so if the generator emits an unreachable platform the bot
 *                  walks straight into it and the M1 gate from CLAUDE.md §6
 *                  fires. A clever bot would route around the bug and hide it.
 *   --skill expert the scored-search bot that also plays the demo. Use it to
 *                  measure the ceiling: what the game looks like played well.
 *
 *   npm run bot -- --runs 1000
 *   npm run bot -- --runs 200 --skill expert
 */
import { FIXED_DT, World } from '../src/sim/world';
import { Bot, EXPERT, NAIVE } from '../src/sim/bot';

interface RunResult {
  metres: number;
  seconds: number;
  cause: string;
  stuck: number;
  coins: number;
  stomps: number;
  maxCombo: number;
  perfects: number;
}

function playRun(seed: number, expert: boolean, maxSeconds = 600): RunResult {
  const world = new World({
    mode: 'infinity',
    seed,
    hearts: 3,
    diffOffsetM: 0,
    lavaMult: 1,
  });
  const bot = new Bot(expert ? EXPERT : NAIVE);
  let t = 0;

  while (world.state === 'playing' && t < maxSeconds) {
    world.step(FIXED_DT, bot.step(world));
    world.drainEvents();
    t += FIXED_DT;
  }

  return {
    metres: world.maxMetres,
    seconds: world.seconds,
    cause: world.state === 'playing' ? 'timeout' : (world.cause ?? 'cleared'),
    stuck: bot.stuck,
    coins: world.coins,
    stomps: world.stomps,
    maxCombo: world.maxCombo,
    perfects: world.perfects,
  };
}

function main(): void {
  const args = process.argv.slice(2);
  const num = (flag: string, def: number) => {
    const i = args.indexOf(flag);
    return i >= 0 ? Number(args[i + 1]) : def;
  };
  const runs = num('--runs', 200);
  const seed0 = num('--seed', 1);
  const si = args.indexOf('--skill');
  const expert = si >= 0 && args[si + 1] === 'expert';

  const results: RunResult[] = [];
  for (let i = 0; i < runs; i++) results.push(playRun(seed0 + i, expert));

  const metres = results.map((r) => r.metres).sort((a, b) => a - b);
  const totalStuck = results.reduce((s, r) => s + r.stuck, 0);
  const runsWithStuck = results.filter((r) => r.stuck > 0).length;
  const pct = (q: number) => metres[Math.floor((metres.length - 1) * q)].toFixed(1);
  const avg = (f: (r: RunResult) => number) =>
    (results.reduce((s, r) => s + f(r), 0) / runs).toFixed(1);
  const causes = results.reduce<Record<string, number>>((m, r) => {
    m[r.cause] = (m[r.cause] ?? 0) + 1;
    return m;
  }, {});

  const label = expert ? 'expert' : 'naive';
  console.log(`\n=== bot-play (${label}): ${runs} runs (seeds ${seed0}..${seed0 + runs - 1}) ===`);
  console.log(`unreachable platforms : ${totalStuck} (in ${runsWithStuck} runs)`);
  console.log(`metres  p10/p50/p90    : ${pct(0.1)} / ${pct(0.5)} / ${pct(0.9)}`);
  console.log(`metres  min/max        : ${metres[0].toFixed(1)} / ${metres[metres.length - 1].toFixed(1)}`);
  console.log(`avg seconds            : ${avg((r) => r.seconds)}`);
  console.log(`avg coins / stomps     : ${avg((r) => r.coins)} / ${avg((r) => r.stomps)}`);
  console.log(`avg combo / perfects   : ${avg((r) => r.maxCombo)} / ${avg((r) => r.perfects)}`);
  console.log(`end causes             : ${JSON.stringify(causes)}`);

  if (!expert && totalStuck > 0) {
    console.error(`\nFAIL: generator produced ${totalStuck} unreachable platform(s).`);
    process.exit(1);
  }
  if (!expert) console.log('\nOK: every generated platform was reachable by a legal jump.\n');
  else console.log('');
}

main();
