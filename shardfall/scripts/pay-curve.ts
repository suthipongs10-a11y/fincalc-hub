/**
 * What does the shaft actually pay, and when?
 *
 * The owner, playing: "ช่วงแรกๆคะแนนไม่ขึ้น" — nothing happens to the score for
 * the first stretch. Before changing a number, find out which of the two things
 * it is: the crystals really do not arrive, or they arrive with nothing on
 * screen to say so. Those want opposite fixes, and only one of them is a
 * balance change.
 *
 * Run: npx vite-node scripts/pay-curve.ts
 */
import { Run } from '@/core/Run';
import { setFreePlaytest } from '@/config/tuning';
import { GEM } from '@/config/materials';
import { T } from '@/config/tuning';

setFreePlaytest(false);

const RUNS = 60;
const BANDS = [25, 50, 75, 100, 150, 200, 300];

/**
 * The dumbest bot that still plays the game: hold the screen, which is "shoot
 * down" and is the whole verb. It digs a straight shaft and takes whatever the
 * shaft hands it — which is exactly the question being asked, since the owner's
 * complaint is about what the first stretch pays a player who is just falling.
 */
function play(seed: number): {
  gems: number[];
  scoreFloats: number;
  sources: Record<string, number>;
  depth: number;
} {
  const run = new Run(seed);
  const gems: number[] = BANDS.map(() => 0);
  let scoreFloats = 0;
  const sources: Record<string, number> = {};
  let last = 0;

  for (let step = 0; step < 60 * 120 && run.state === 'playing'; step++) {
    run.step({ hold: true, dirX: 0, press: false });
    for (const e of run.drain()) {
      if (e.t === 'score') scoreFloats++;
      if (e.t === 'break' && e.tile === GEM) sources.brokeSeam = (sources.brokeSeam ?? 0) + 1;
      if (e.t === 'pickup') sources[`pickup:${e.kind}`] = (sources[`pickup:${e.kind}`] ?? 0) + 1;
      if (e.t === 'stomp') sources.stomp = (sources.stomp ?? 0) + 1;
      if (e.t === 'kill') sources.kill = (sources.kill ?? 0) + 1;
    }
    if (run.gems !== last) {
      const band = BANDS.findIndex((m) => run.depth <= m);
      if (band >= 0) gems[band] += run.gems - last;
      last = run.gems;
    }
  }
  // How many crystal cells the shaft actually PUT in front of this run: every
  // one within reach of the column it dug, whether or not it broke them. This
  // is the difference between "the game does not give you any" and "you walked
  // past them" — and only one of those is fixed by a number in tuning.ts.
  let offered = 0;
  const rows = Math.ceil((run.camY + T.H) / T.TILE);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < T.COLS; c++) if (run.grid.tile(c, r) === GEM) offered++;
  }
  sources.seamsInWorld = offered;
  return { gems, scoreFloats, sources, depth: run.depth };
}

const total = BANDS.map(() => 0);
let floats = 0;
let runs = 0;
let depth = 0;
const sources: Record<string, number> = {};
for (let s = 0; s < RUNS; s++) {
  const r = play(1000 + s);
  r.gems.forEach((g, i) => (total[i] += g));
  floats += r.scoreFloats;
  depth += r.depth;
  for (const [k, v] of Object.entries(r.sources)) sources[k] = (sources[k] ?? 0) + v;
  runs++;
}

console.log(`${runs} runs, priced (FREE_PLAYTEST off) · average depth reached ${(depth / runs).toFixed(0)} m\n`);
console.log('crystals earned per run, by depth band:');
let from = 0;
BANDS.forEach((m, i) => {
  const per = total[i] / runs;
  console.log(`  ${String(from).padStart(3)}–${String(m).padStart(3)} m   ${per.toFixed(2).padStart(6)}  ${'#'.repeat(Math.round(per * 2))}`);
  from = m;
});
console.log(`\nscore floats shown per run: ${(floats / runs).toFixed(2)}`);
console.log('events per run:', Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, +(v / runs).toFixed(2)])));
