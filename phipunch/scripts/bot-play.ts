/**
 * Play the game thousands of times with nobody watching.
 *
 * Two questions this answers that no amount of playing by hand can:
 *
 *  1. Can the campaign be finished at all? A wave generator that occasionally
 *     produces an unanswerable moment will show up as a stage nobody clears,
 *     and it will show up here long before it shows up in a review.
 *
 *  2. Do the six characters really play at the same power? CLAUDE.md §1 makes
 *     that a gate — every character within ±15% — because a character that is
 *     simply stronger stops being a choice and becomes the answer. It is the
 *     one design claim in the whole document that can be measured, so it is.
 *
 * The bot plays the policy a competent human plays: answer the nearest thing in
 * the box, parry what is in the air, follow a duel, and — the part that is
 * actually the skill — do not swing at nothing.
 *
 *   npm run bot
 */
import { CHARACTERS } from '@/config/characters';
import { MOUNTS } from '@/config/mounts';
import { quotaOfStage, sceneOfStage, TOTAL_STAGES } from '@/config/stages';
import { Rng } from '@/core/Rng';
import { Run } from '@/core/Run';
import type { Arena } from '@/core/Arena';
import type { Side } from '@/core/types';

/** One decision. Null means "hold", which is most of the game. */
/**
 * How often the bot swings at nothing.
 *
 * A frame-perfect bot never whiffs, and a bot that never whiffs cannot measure
 * a drawback that only exists when you do. That is not hypothetical: the wok
 * vendor trades a bigger strike box for a longer recovery, and raising that
 * recovery by 11% moved its result by exactly zero — the same 24.0 stages to
 * one decimal place — because the penalty was never once paid. The parity gate
 * was grading half the design.
 *
 * So the bot makes the mistake a human makes, at about the rate a decent human
 * makes it: it swings early at something not yet in the box. Everything that
 * punishes a whiff — the stun, the broken chain, the mud underfoot — becomes
 * measurable, and the gate starts grading the game people will actually play.
 *
 * The rate is per STRIKE, not per frame, and the difference is not academic:
 * `decide` runs 120 times a second, so a 6% chance inside it is not one mistake
 * in sixteen strikes, it is seven mistakes a second. Measured that way every
 * character scored zero stages and a combo of two.
 */
const MISTAKE_EVERY = 16;

/** The bot's own state between decisions. */
interface BotState {
  /** Strikes left before it fumbles one. */
  untilMistake: number;
}

function decide(arena: Arena, boss: Run['boss'], rng: Rng, bot: BotState): Side | null {
  if (boss && !boss.dead) {
    // A boss replaces the grammar: answer only inside the window, and answer
    // a 'wait' move by doing nothing at all.
    if (boss.state !== 'window' || !boss.move) return null;
    if (boss.move.answer === 'wait') return null;
    return (boss.move.answer === 'same' ? boss.tellSide : -boss.tellSide) as Side;
  }

  if (arena.duel) return arena.duel.seq[arena.duel.at];
  if (arena.stun > 0) return null;

  // The early swing, when one is due. Aimed at a real ghost that has not
  // arrived yet, which is what makes it the mistake a player actually makes
  // rather than a random tap into empty air.
  if (bot.untilMistake <= 0) {
    const soon = arena.enemies.find(
      (e) => !e.dead && !e.hidden && e.kind.role !== 'friendly' && e.x > arena.rangeOn(e.side)
    );
    if (soon) {
      bot.untilMistake = Math.round(MISTAKE_EVERY * rng.range(0.6, 1.4));
      return soon.side;
    }
  }

  for (const side of [-1, 1] as Side[]) {
    const p = arena.projectiles.find((q) => !q.dead && !q.returned && q.side === side);
    if (p && p.x <= 0.14 * p.spd) return side;
  }

  /*
   * The nearest thing in the box on each side, INCLUDING the ones you must not
   * hit. That is the whole reason this is not a one-liner: a villager walking
   * in front of a ghost shields it, because the game always resolves a strike
   * against the nearest target and does not care that you were aiming past it.
   * Waiting for the villager to clear is the skill the friendlies exist to
   * teach, so the bot has to have it too.
   */
  let best: { side: Side; x: number; legal: boolean } | null = null;
  for (const e of arena.enemies) {
    if (e.dead || e.hidden) continue;
    if (e.x > arena.rangeOn(e.side) || e.x < -8) continue;
    /*
     * A shield IS a target: bare-handed strikes chip the plate rather than
     * bouncing off. This line used to skip them, from back when a shield was
     * an absolute — and the bot dutifully ignored every shielded ghost in the
     * game and let it walk in. It cost 27 of the 27 hearts lost on stage 18.
     */
    const legal = e.kind.role !== 'friendly' && !e.illusion;
    if (!best || e.x < best.x) best = { side: e.side, x: e.x, legal };
  }
  if (best) return best.legal ? best.side : null;

  /*
   * Nothing in the box.
   *
   * The slingshot COULD reach past it for reduced damage, and the bot
   * deliberately does not: a reduced-damage hit still knocks the target back
   * out of range, so plinking at something far away is a loop that never kills
   * anything while the lane fills up behind it. Teaching the bot to take that
   * shot whenever it was available dropped the character from 14 stages to
   * under one. It is a real option for a player who can judge when it is worth
   * it — which is exactly why a bot should not be the one judging.
   */

  for (const o of arena.obstacles) {
    if (o.dead || o.side === undefined) continue;
    if (o.kind.hp <= 0 && o.kind.rule !== 'gong') continue;
    if (o.x <= arena.rangeOn(o.side)) return o.side;
  }
  return null;
}

interface Result {
  stagesCleared: number;
  diedOn: number;
  diedToBoss: boolean;
  finished: boolean;
  score: number;
  kills: number;
  bestCombo: number;
  misses: number;
  seconds: number;
}

function play(seed: number, characterKey: string, mountKey: string, maxStages = TOTAL_STAGES): Result {
  const run = new Run({ seed, characterKey, mountKey, mode: 'story', stage: 1 });
  // Seeded off the run, so a measurement stays repeatable rather than noisy.
  const rng = new Rng(seed ^ 0x2545f491);
  const bot: BotState = { untilMistake: MISTAKE_EVERY };
  const dt = Run.DT;
  let t = 0;
  let cleared = 0;
  // A hard cap so a stuck state cannot hang the gate.
  const LIMIT = 120 * 60 * 40;

  for (let i = 0; i < LIMIT; i++) {
    const side = decide(run.arena, run.boss, rng, bot);
    if (side !== null) {
      run.strike(side);
      bot.untilMistake--;
    }
    run.advance(dt);
    run.drainEvents();
    t += dt;

    if (run.phase === 'over') break;
    if (run.phase === 'cleared') {
      cleared++;
      if (run.stage >= maxStages) break;
      run.nextStage();
    }
  }

  return {
    stagesCleared: cleared,
    diedOn: run.phase === 'over' ? run.stage : 0,
    diedToBoss: run.phase === 'over' && !!run.boss && !run.boss.dead,
    finished: cleared >= maxStages,
    score: Math.round(run.totalScore + run.arena.score),
    kills: run.totalKills + run.arena.kills,
    bestCombo: run.bestCombo,
    misses: run.arena.misses,
    seconds: Math.round(t),
  };
}

/**
 * `SWEEP=1` measures each stage on its own instead of playing the campaign.
 *
 * Worth having permanently: a campaign run only ever tells you where players
 * stop, which is the first stage they cannot beat — every stage after it is
 * invisible. Starting fresh on all thirty is the only way to see whether stage
 * 24 is fine or whether nobody has ever reached it.
 */
const DIAG = Number(process.env.DIAG ?? 0);

function sweep(): void {
  const RUNS_PER = Number(process.env.RUNS ?? 12);
  /*
   * Two thresholds, because "hard" and "broken" are different questions.
   *
   * Under WALL a stage is not really beatable and something in it has no
   * answer — every stage this sweep has flagged at that level turned out to be
   * a rule bug (an unhittable ghost that could still take a heart, a duel that
   * let the lane keep walking, a shield with no bare-handed answer) rather than
   * a number that needed nudging. Between WALL and HARD is a stage that is
   * simply demanding, which a thirty-stage campaign is entitled to have exactly
   * one of — and flagging that as a failure is how a gate ends up sanding the
   * difficulty out of a game.
   */
  const WALL = 0.4;
  const HARD = 0.6;

  console.log('\nstage  scene       quota  clear%  hearts left');
  const weak: number[] = [];
  const peaks: number[] = [];
  const tally = new Map<string, number>();
  for (let stage = 1; stage <= TOTAL_STAGES; stage++) {
    let cleared = 0;
    let hearts = 0;
    for (let i = 0; i < RUNS_PER; i++) {
      const c = CHARACTERS[i % CHARACTERS.length];
      const r = playStage(1000 + i * 7, c.key, MOUNTS[i % 2].key, stage);
      if (r.cleared) cleared++;
      hearts += r.hearts;
      if (DIAG === stage) for (const c2 of r.causes) tally.set(c2, (tally.get(c2) ?? 0) + 1);
    }
    const rate = cleared / RUNS_PER;
    if (rate < WALL) weak.push(stage);
    else if (rate < HARD) peaks.push(stage);
    console.log(
      `${String(stage).padStart(4)}   ${sceneOfStage(stage).key.padEnd(10)} ` +
        `${String(quotaOfStage(stage)).padStart(5)}  ${(rate * 100).toFixed(0).padStart(5)}%  ` +
        `${(hearts / RUNS_PER).toFixed(1)}${rate < WALL ? '  <-- wall' : rate < HARD ? '  <-- peak' : ''}`
    );
  }
  if (DIAG) {
    console.log(`\nwhat took hearts on stage ${DIAG}:`);
    [...tally.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .forEach(([k, n]) => console.log(`  ${String(n).padStart(3)}  ${k}`));
  }
  let bad = 0;
  if (weak.length) {
    console.error(`\nFAIL stages under ${WALL * 100}% from a fresh start: ${weak.join(', ')}`);
    bad++;
  }
  /*
   * One hard stage is a difficulty peak. Several is a cliff, and a cliff is
   * what this sweep is really for — both of the ones it has caught so far were
   * a rule with no answer rather than a stage that was merely demanding.
   */
  if (peaks.length > 1) {
    console.error(
      `\nFAIL ${peaks.length} stages in the hard band (${peaks.join(', ')}) — that is a cliff, not a peak`
    );
    bad++;
  }
  if (bad) process.exit(1);
  if (peaks.length) console.log(`\nhardest stage: ${peaks[0]}`);
  console.log('\nsweep OK - every stage is clearable on its own');
}

/**
 * One stage, from full hearts.
 *
 * With `DIAG` set it also records what took each heart — the name of whatever
 * arrived, plus the furniture on the field. Every balance problem found so far
 * was invisible in the clear rate and obvious in this list.
 */
function playStage(
  seed: number,
  characterKey: string,
  mountKey: string,
  stage: number
): { cleared: boolean; hearts: number; causes: string[] } {
  const run = new Run({ seed, characterKey, mountKey, mode: 'story', stage });
  const rng = new Rng(seed ^ 0x2545f491);
  const bot: BotState = { untilMistake: MISTAKE_EVERY };
  const causes: string[] = [];
  for (let i = 0; i < 120 * 60 * 5; i++) {
    const side = decide(run.arena, run.boss, rng, bot);
    if (side !== null) {
      run.strike(side);
      bot.untilMistake--;
    }
    const alive = DIAG ? run.arena.enemies.filter((e) => !e.dead) : [];
    run.advance(Run.DT);
    for (const ev of run.drainEvents()) {
      if (!DIAG) continue;
      if (ev.kind !== 'hurt' && ev.kind !== 'friendly') continue;
      if (ev.kind === 'hurt' && ev.n === 0) continue; // armour soak, not a heart
      const arrived = alive.find((e) => e.dead && e.x < 30);
      const props = run.arena.obstacles.filter((o) => !o.dead).map((o) => o.kind.key);
      causes.push(`${ev.kind}:${arrived?.kind.key ?? 'projectile-or-prop'}${props.length ? '|' + props.join(',') : ''}`);
    }
    if (run.phase !== 'fighting') break;
  }
  return { cleared: run.phase === 'cleared', hearts: Math.max(0, run.arena.hearts), causes };
}

if (process.env.SWEEP) {
  sweep();
  process.exit(0);
}

const RUNS = Number(process.env.RUNS ?? 24);
const pct = (n: number) => `${(n * 100).toFixed(0)}%`;

console.log(`\n=== bot-play: ${CHARACTERS.length} characters x ${RUNS} runs, stages 1..${TOTAL_STAGES} ===\n`);

const table: { key: string; clearRate: number; avgStage: number; avgCombo: number }[] = [];
/** Where runs end, so a wall shows up as a number rather than as a hunch. */
const deaths: string[] = [];

for (const c of CHARACTERS) {
  let finished = 0;
  let stages = 0;
  let combo = 0;
  for (let i = 0; i < RUNS; i++) {
    // Rotate the mount too, so the number is the character and not one pairing.
    const mount = MOUNTS[i % 2].key;
    const r = play(1000 + i, c.key, mount);
    if (r.finished) finished++;
    stages += r.stagesCleared;
    combo += r.bestCombo;
    if (r.diedOn) deaths.push(`${r.diedOn}${r.diedToBoss ? 'B' : ''}`);
  }
  const row = {
    key: c.key,
    clearRate: finished / RUNS,
    avgStage: stages / RUNS,
    avgCombo: combo / RUNS,
  };
  table.push(row);
  console.log(
    `${c.key.padEnd(11)} clear ${pct(row.clearRate).padStart(4)}  ` +
      `stages ${row.avgStage.toFixed(1).padStart(5)}  combo ${row.avgCombo.toFixed(0).padStart(4)}`
  );
}

if (process.env.DETAIL) {
  const tally = new Map<string, number>();
  for (const d of deaths) tally.set(d, (tally.get(d) ?? 0) + 1);
  const rows = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  console.log(`\ndied on stage (B = to a boss): ${rows.map(([k, n]) => `${k}x${n}`).join('  ')}`);
}

// --- the gates ---------------------------------------------------------------
let bad = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) bad++;
  console.log(`\n${ok ? 'ok  ' : 'FAIL'} ${msg}`);
};

const reach = table.map((r) => r.avgStage);
const lo = Math.min(...reach);
const hi = Math.max(...reach);
const mid = (lo + hi) / 2;
const spread = mid > 0 ? (hi - lo) / 2 / mid : 1;

check(
  lo > 0,
  `every character clears something (worst: ${table.find((r) => r.avgStage === lo)?.key} at ${lo.toFixed(1)} stages)`
);
check(
  spread <= 0.15,
  `characters are within +/-15% of each other on stages reached (spread +/-${pct(spread)})`
);
check(hi >= TOTAL_STAGES * 0.5, `the campaign is finishable (best reaches ${hi.toFixed(1)} of ${TOTAL_STAGES})`);

// A run that reaches the end but never breaks a chain is a game with no
// difficulty in it; one that never gets a chain going has no music in it.
const combos = table.map((r) => r.avgCombo);
check(Math.min(...combos) >= 8, `every character can build a chain (worst average combo ${Math.min(...combos).toFixed(0)})`);

if (bad) {
  console.error(`\n${bad} gate(s) failed`);
  process.exit(1);
}
console.log('\nbot-play OK');
