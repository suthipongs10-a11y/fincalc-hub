/**
 * How hard are the deep four, really?
 *
 * The M3 gate says every boss must die to the starting pistol, and the first
 * cut of the deep four failed it badly: the dragon killed the player in 54
 * seeds of 60 and the golem and sentinel mostly ran out the clock. Guessing new
 * numbers and re-running the suite is a slow way to find out; this sweeps them.
 *
 * The policy is literally the one `tests/boss.test.ts` uses — both import
 * `boss-policy.ts` — so a number that passes here passes there. It used to be
 * a copy of it, and the copy drifted twice in one afternoon: see the note at
 * the top of that file for what a lying instrument costs.
 *
 * Run: npx vite-node scripts/boss-sweep.ts [key ...]
 */
import { setFreePlaytest } from '@/config/tuning';
import { BOSSES, type BossKind } from '@/config/bosses';
import { atBoss, fight, type Fate } from './boss-policy';

setFreePlaytest(false);

const SEEDS = 200;
const BAR = 0.7;

function gate(kind: BossKind, seconds: number): Record<Fate, number> {
  const tally: Record<Fate, number> = { killed: 0, outrun: 0, died: 0, timeout: 0 };
  for (let seed = 1; seed <= SEEDS; seed++) tally[fight(atBoss(kind, seed), seconds).fate]++;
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
