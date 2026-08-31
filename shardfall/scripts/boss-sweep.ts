/**
 * How hard are the deep four, really?
 *
 * The M3 gate says every boss must die to the starting pistol, and the first
 * cut of the deep four failed it badly: the dragon killed the player in 54
 * seeds of 60 and the golem and sentinel mostly ran out the clock. Guessing new
 * numbers and re-running the suite is a slow way to find out; this sweeps them.
 *
 * The policy is deliberately the same one `tests/boss.test.ts` uses — a
 * competent player who jumps, empties the magazine on the way down, and lines
 * up under whatever the fight asks for — so a number that passes here passes
 * there.
 *
 * Run: npx vite-node scripts/boss-sweep.ts [key ...]
 */
import { T, BOSS, setFreePlaytest } from '@/config/tuning';
import { BOSSES, type BossKind } from '@/config/bosses';
import { Run, type StepInput } from '@/core/Run';

setFreePlaytest(false);

const SEEDS = 60;
const BAR = 0.7;

type Fate = 'killed' | 'outrun' | 'died' | 'timeout';

function atBoss(kind: BossKind, seed: number): Run {
  const def = BOSSES.find((b) => b.key === kind)!;
  const run = new Run(seed);
  const metres = (def.zone + 1) * T.ZONE_M - BOSS.bandM + 1;
  const row = Math.round((metres * T.PX_PER_M) / T.TILE);
  run.gen.to(run.grid, row + 40, run.enemies);
  run.enemies.length = 0;
  run.player.x = T.W / 2 - run.player.w / 2;
  run.player.y = row * T.TILE - run.player.h;
  run.player.vy = 0;
  run.depth = metres;
  run.camY = run.player.y - T.H * 0.42;
  run.waterY = run.player.y - T.H * 0.9;
  run.drain();
  return run;
}

function fight(run: Run, seconds: number): Fate {
  const steps = Math.round(seconds / Run.DT);
  let sawBoss = false;
  for (let i = 0; i < steps; i++) {
    const p = run.player;
    const boss = run.boss;
    if (boss) sawBoss = true;
    const centre = p.x + p.w / 2;
    const targetX = boss ? boss.x + boss.w / 2 : centre;
    const dirX = Math.abs(targetX - centre) > 2 ? Math.sign(targetX - centre) : 0;
    const input: StepInput = { hold: !p.ground, dirX, press: p.ground };
    run.step(input);
    run.drain();
    if (run.state !== 'playing') return 'died';
    if (sawBoss && !run.boss) return 'killed';
    if (run.phase === 'resting') return 'outrun';
  }
  return 'timeout';
}

function gate(kind: BossKind, seconds: number): Record<Fate, number> {
  const tally: Record<Fate, number> = { killed: 0, outrun: 0, died: 0, timeout: 0 };
  for (let seed = 1; seed <= SEEDS; seed++) tally[fight(atBoss(kind, seed), seconds)]++;
  return tally;
}

const SECONDS: Record<string, number> = {
  centipede: 120, digger: 150, naga: 180,
  qilin: 150, golem: 180, dragon: 200, sentinel: 220,
};

const want = process.argv.slice(2);
const keys = (want.length ? want : Object.keys(SECONDS)) as BossKind[];
console.log(`${SEEDS} seeds each, pistol only, bar ${(BAR * 100).toFixed(0)}%\n`);
for (const key of keys) {
  const def = BOSSES.find((b) => b.key === key);
  const t = gate(key, SECONDS[key] ?? 180);
  const rate = t.killed / SEEDS;
  const flag = rate >= BAR ? 'ok  ' : 'FAIL';
  console.log(
    `${flag} ${key.padEnd(10)} hp ${String(def?.hp ?? '?').padStart(2)}  ` +
    `killed ${String(t.killed).padStart(2)} (${(rate * 100).toFixed(0)}%)  ` +
    `died ${String(t.died).padStart(2)}  outrun ${String(t.outrun).padStart(2)}  ` +
    `timeout ${String(t.timeout).padStart(2)}`
  );
}
