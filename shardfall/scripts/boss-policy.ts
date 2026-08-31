/**
 * The one model of a competent player, shared by the gate and the sweep.
 *
 * It lived in `tests/boss.test.ts` and was copied into `scripts/boss-sweep.ts`,
 * and the copy drifted twice in one afternoon — the sweep was not ammo-aware,
 * so it reported easier fights the moment plating gave the trigger somewhere to
 * waste itself, and it counted `run.boss === null` as a kill, which also counts
 * a boss that gave up and left. On the same seeds with the same numbers it
 * reported the dragon at 78% while the gate reported 3%.
 *
 * A measurement script whose answer differs from the gate is worse than no
 * script, because it is trusted. So there is one policy, in one file, and both
 * of them import it.
 */
import { T, BOSS } from '@/config/tuning';
import { BOSSES, type BossKind } from '@/config/bosses';
import { Run, type StepInput } from '@/core/Run';

export type Fate = 'killed' | 'outrun' | 'died' | 'timeout';

/** Drop the player into a zone's boss band with ground under them. */
export function atBoss(kind: BossKind, seed = 5): Run {
  const def = BOSSES.find((b) => b.key === kind);
  if (!def) throw new Error(kind);
  const run = new Run(seed);
  // Just inside the band, so the boss arrives on the first step.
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

/**
 * A competent player with the starting pistol and nothing else.
 *
 * Jump, empty the magazine on the way down, land, repeat — aiming at whatever
 * the fight actually asks for: a live joint, a bomb, or the boss itself.
 */
export function fight(run: Run, seconds: number): { won: boolean; shots: number; fate: Fate } {
  const steps = Math.round(seconds / Run.DT);
  let shots = 0;
  /** The joint being worked on. A person picks one and stays with it. */
  let locked: number | null = null;

  for (let i = 0; i < steps; i++) {
    const p = run.player;
    const boss = run.boss;
    const centre = p.x + p.w / 2;

    // What to line up under.
    let targetX = centre;
    // The ghost digger is immune to bullets; its own dynamite is the way in.
    // Only take the shot from far enough above: the blast reaches 36 px, and
    // detonating one under your own feet costs a heart, not a phase.
    // Take the shot when the digger is down among its own bombs, and never
    // from close enough that the blast reaches you too.
    const safeBomb = run.bombs
      .filter((b) => b.arming <= 0 && b.y - (p.y + p.h) > 70)
      .filter((b) => !boss || Math.hypot(boss.x + boss.w / 2 - b.x, boss.y + boss.h / 2 - b.y) < BOSS.blastReach)
      .sort((a, b) => a.y - b.y)[0];
    if (safeBomb) {
      targetX = safeBomb.x;
    } else if (boss && boss.diving > 0 && boss.y > p.y + p.h) {
      // It is down here and open. Shoot it.
      targetX = boss.x + boss.w / 2;
    } else if (boss && run.bombs.length > 0) {
      // Otherwise wait near its dynamite, ready to set it off when it comes.
      targetX = run.bombs[0].x;
    } else if (boss) {
      const joints = boss.segments
        .map((s, idx) => ({ s, idx }))
        .filter(({ s }) => s.alive && !s.armored);
      if (joints.length > 0) {
        // Stay on one joint until it is gone. Re-picking the nearest every
        // frame makes the player oscillate between two moving targets and hit
        // neither, which is what the first version of this did.
        if (locked === null || !joints.some(({ idx }) => idx === locked)) {
          locked = joints.reduce((a, b) =>
            Math.abs(b.s.x - centre) < Math.abs(a.s.x - centre) ? b : a
          ).idx;
        }
        const j = boss.segments[locked];
        targetX = j.x + j.w / 2;
      } else {
        targetX = boss.x + boss.w / 2;
      }
    }

    /*
     * And it holds fire while the plates are shut.
     *
     * The deep four are only shootable while committed to an attack, and a
     * player learns that in one fight: shots ring off with a clang instead of
     * a hit. Firing anyway is not "a competent player with the starting
     * pistol", it is a player who has not looked at the screen — and it
     * mattered enormously, because the boots fire the same ammunition the
     * player hovers on. Measured, a policy that emptied its magazine into
     * armour could not kill the dragon at all: 2 seeds in 60, with 45 of them
     * ending in the boss simply giving up and leaving.
     *
     * This is the same rule the policy already follows for the centipede,
     * whose plates it refuses to shoot in favour of a live joint. Falling
     * fast while it waits is not a cost either — it is the right play.
     */
    const dirX = Math.abs(targetX - centre) > 2 ? Math.sign(targetX - centre) : 0;
    const input: StepInput = {
      hold: !p.ground && p.ammo > 0 && (!boss || boss.open),
      dirX,
      // Jump the moment it lands: on the ground the boots cannot fire at all.
      press: p.ground,
    };
    const before = p.ammo;
    run.step(input);
    if (run.player.ammo < before) shots++;
    for (const e of run.drain()) {
      // Killed, not merely escaped: reaching the rest room also clears the
      // boss, and counting that as a win would let this pass without a fight.
      if (e.t === 'bossDown') return { won: true, shots, fate: 'killed' };
      if (e.t === 'bossFled') return { won: false, shots, fate: 'outrun' };
    }
    if (run.state === 'over') return { won: false, shots, fate: 'died' };
  }
  return { won: false, shots, fate: 'timeout' };
}

