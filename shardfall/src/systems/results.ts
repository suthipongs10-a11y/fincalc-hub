import { recordRun } from '@kit/core/missions';
import { addXp } from '@kit/core/pass';
import { getLeaderboard, type Race } from '@kit/core/leaderboard';
import { dayKey } from '@kit/core/time';
import { shouldShowInterstitial, showInterstitial } from '@kit/core/ads';
import type { Run } from '@/core/Run';
import { bankRun } from '@/config/meta';
import { loadSave, updateSave } from '@/systems/save';
import { DEFAULT_SKIN } from '@/config/skins';

/**
 * What happens to a run once it is over.
 *
 * One place, called once, from the one event that means a run ended. Spreading
 * this across the screens that happen to be open when it does is how a reward
 * ends up paid twice on one path and not at all on another — and there are
 * three ways out of a run here (drowned, out of hearts, and closing the tab
 * mid-fall), which is exactly the number of chances to get that wrong.
 *
 * Deliberately not in `src/core/`: CLAUDE.md section 1 keeps the simulation
 * free of everything but the simulation, and a `Run` that knew about missions
 * would be a `Run` that could not be stepped ten thousand times by the bot.
 */

/** Season-pass XP a run is worth. */
function xpFor(depth: number, crystals: number): number {
  // Depth is the score, so depth carries the weight; crystals contribute a
  // little so a careful run that stops to dig is not worth nothing.
  return Math.round(depth + crystals * 0.4);
}

export function finishRun(run: Run): void {
  const depth = Math.max(0, Math.floor(run.depth));
  const crystals = run.gems;

  bankRun(depth, crystals);
  // The Daily Dive is one attempt a day; this is the attempt.
  if (run.daily) {
    updateSave((s) => {
      s.dailyDay = dayKey();
      s.dailyDepth = depth;
    });
  }

  updateSave((save) => {
    recordRun(save, {
      depth,
      blocks: run.dug,
      crystals,
      combo: run.player.comboBest,
      bosses: run.bossesBeaten,
      mounts: run.mountsRidden,
      powers: run.powersTaken,
      runs: 1,
    });
    addXp(save, xpFor(depth, crystals));
  });

  /*
   * Every run ranks, labelled with its rules (the owner's call, STATUS #30 —
   * "รอบสไตล์อื่นขึ้นกระดานได้ก็ดี"), and a Daily Dive ranks on its own board
   * (#31): same seed for everyone, so those rows are comparable with each
   * other and with nothing else.
   */
  submitScore(depth, run.daily ? 'dive' : 'run', run.style);

  /*
   * The ad cadence is the kit's to decide — "every third finished run, never
   * for a new player's first two, never straight after a rewarded one, never
   * at all for somebody who paid to remove them". Asking is also what advances
   * the counter, so this call is not optional even on the web build where
   * showing one is a no-op.
   */
  if (shouldShowInterstitial()) void showInterstitial();
}

/**
 * Post the run to the ranking.
 *
 * Fire-and-forget, and it must stay that way: the offline provider resolves at
 * once but the online one will not, and a game-over screen that waits for the
 * network before it appears is a game-over screen that hangs on a train.
 */
export function submitScore(depth: number, race: Race = 'run', style = 'standard'): void {
  const save = loadSave();
  void getLeaderboard()
    .submit({
      playerId: save.profile.id,
      name: save.profile.name,
      country: save.profile.country,
      skin: save.skin,
      score: depth,
      day: dayKey(),
      race,
      style,
    })
    .catch(() => {
      /* a ranking that cannot be reached must not take the run down with it */
    });
}

/**
 * Put some clearly-labelled example rows on an empty board.
 *
 * A ranking screen with nothing on it reads as broken rather than as new, and
 * the first thing a player does with a new game is look at it. The rows say
 * "(ตัวอย่าง)" next to every name, because a board padded out with invented
 * players that does NOT say so is not a friendly placeholder, it is a lie —
 * and they are dropped the moment real scores outrank them, since the board
 * only ever shows the top twenty.
 *
 * Depths are what the bot actually reaches: a median run is around 550 m and a
 * good one passes 1,500, so a board topping out near 2,000 is a target rather
 * than a joke. Once the server lands (`setLeaderboard`) this stops being called
 * at all, because the board will not be empty.
 */
const DEMO: Array<[string, string, number]> = [
  ['ขุดทะลุโลก', 'TH', 1980],
  ['Mole King', 'US', 1740],
  ['น้องหมี', 'TH', 1520],
  ['Kenji', 'JP', 1385],
  ['ลุงขุด', 'TH', 1240],
  ['Minh', 'VN', 1105],
  ['Sara', 'DE', 960],
  ['ต้นกล้า', 'TH', 815],
  ['Budi', 'ID', 690],
  ['Ana', 'BR', 545],
];

export async function seedDemoBoard(): Promise<void> {
  const board = getLeaderboard();
  const rows = await board.top('allTime', 1).catch(() => []);
  if (rows.length > 0) return;
  const today = dayKey();
  await Promise.all(
    DEMO.map(([name, country, score], i) =>
      board
        .submit({
          playerId: `demo-${i}`,
          name,
          country,
          skin: DEFAULT_SKIN,
          score,
          day: today,
          demo: true,
        })
        .catch(() => {
          /* nothing to show is better than a boot that fails on a ranking */
        })
    )
  );
}
