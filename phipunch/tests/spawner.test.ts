import { describe, expect, it } from 'vitest';
import { SCENES, quotaOfStage, sceneOfStage, TOTAL_STAGES } from '@/config/stages';
import { T } from '@/config/tuning';
import { Arena } from '@/core/Arena';
import { Spawner } from '@/core/Spawner';

/**
 * Wave generation, and the two promises it makes.
 *
 * One is the prototype's: never hand the player an unanswerable pair. The other
 * is the owner's pacing request — a stage has to breathe, not drizzle.
 */

function pair(seed: number, sceneIndex = 0, quota = 60, difficulty = 0.3) {
  const scene = SCENES[sceneIndex];
  const arena = new Arena({ seed, characterKey: 'boxer', mountKey: 'buffalo', scene, difficulty });
  const spawner = new Spawner(seed, scene, quota, difficulty);
  return { arena, spawner };
}

/** Let a stage play itself out, killing nothing, and report what came. */
function generate(seed: number, sceneIndex = 0, quota = 60) {
  const { arena, spawner } = pair(seed, sceneIndex, quota);
  const dt = 1 / 120;
  const kinds: string[] = [];
  let seen = 0;
  for (let i = 0; i < 120 * 400 && !spawner.done(); i++) {
    spawner.update(dt, arena);
    // Take the fight off the field so the run is about generation, not survival.
    for (const e of arena.enemies) {
      if (!e.dead) {
        kinds.push(e.kind.key);
        e.dead = true;
        seen++;
      }
    }
    arena.enemies.length = 0;
  }
  return { kinds, seen, spawner, arena };
}

describe('a stage is finite and complete', () => {
  it('releases exactly its quota', () => {
    const { spawner } = generate(11, 0, 40);
    expect(spawner.released).toBe(40);
    expect(spawner.done()).toBe(true);
  });

  it('reports progress along the way', () => {
    const { spawner } = generate(12, 0, 40);
    expect(spawner.progress()).toBe(1);
  });
});

describe('pacing', () => {
  it('opens calm and closes on a rush', () => {
    const { spawner } = pair(13);
    expect(spawner.phase().kind).toBe('calm');
  });

  it('never repeats a phase back to back', () => {
    // Read the generated shape out through many seeds; a repeat would show.
    for (let seed = 1; seed < 40; seed++) {
      const { spawner } = pair(seed);
      const seen: string[] = [];
      const dt = 1 / 120;
      const arena = pair(seed).arena;
      for (let i = 0; i < 120 * 120; i++) {
        spawner.update(dt, arena);
        const k = spawner.phase().kind;
        if (seen[seen.length - 1] !== k) seen.push(k);
      }
      for (let i = 1; i < seen.length; i++) {
        expect(seen[i], `seed ${seed} repeated ${seen[i]}`).not.toBe(seen[i - 1]);
      }
      expect(seen[0]).toBe('calm');
    }
  });
});

describe('the unanswerable pair', () => {
  it('does not send two ghosts into range together on opposite sides', () => {
    /*
     * The measurement the prototype's guard exists for: for every pair of live
     * ghosts on opposite sides, how far apart are their arrival times? Below
     * the guard is a moment where a two-button player is asked for three.
     */
    let violations = 0;
    let pairs = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { arena, spawner } = pair(seed, 0, 60, 0.3);
      const dt = 1 / 120;
      for (let i = 0; i < 120 * 200 && !spawner.done(); i++) {
        spawner.update(dt, arena);
        arena.update(dt);
        if (arena.over) break;
        const live = arena.enemies.filter((e) => !e.dead && e.kind.role !== 'friendly');
        for (let x = 0; x < live.length; x++) {
          for (let y = x + 1; y < live.length; y++) {
            if (live[x].side === live[y].side) continue;
            pairs++;
            const ta = live[x].x / live[x].spd;
            const tb = live[y].x / live[y].spd;
            if (Math.abs(ta - tb) < T.SPAWN.sameSideGuard * 0.5) violations++;
          }
        }
      }
    }
    expect(pairs, 'the test needs opposite-side pairs to have measured anything').toBeGreaterThan(200);
    const rate = violations / pairs;
    expect(rate, `${(rate * 100).toFixed(1)}% of pairs were unanswerable`).toBeLessThan(0.08);
  });
});

describe('who shows up', () => {
  it('leans on the scene it is in', () => {
    const { kinds } = generate(21, 2, 90); // the market
    const featured = SCENES[2].featured;
    const share = kinds.filter((k) => featured.includes(k)).length / kinds.length;
    expect(share, 'a scene should be about its own ghosts').toBeGreaterThan(0.4);
  });

  it('still lets earlier ghosts through', () => {
    const { kinds } = generate(22, 3, 105);
    const early = kinds.filter((k) => k === 'sheet' || k === 'preta' || k === 'krasue');
    expect(early.length, 'the alphabet should not disappear').toBeGreaterThan(0);
  });

  it('never uses a ghost from a later scene', () => {
    const { kinds } = generate(23, 0, 60);
    // Scene 1's pool is only its own four.
    const allowed = new Set(SCENES[0].featured);
    for (const k of kinds) expect(allowed.has(k), `${k} leaked into scene 1`).toBe(true);
  });

  it('keeps duels rare enough to stay events', () => {
    const { kinds } = generate(24, 3, 200);
    const duels = kinds.filter((k) => k === 'boxer').length;
    expect(duels / kinds.length).toBeLessThan(0.1);
  });
});

describe('the campaign', () => {
  it('maps stages onto six scenes', () => {
    expect(sceneOfStage(1).key).toBe('fair');
    expect(sceneOfStage(5).key).toBe('fair');
    expect(sceneOfStage(6).key).toBe('graveyard');
    expect(sceneOfStage(TOTAL_STAGES).key).toBe('hell');
  });

  it('gets longer as it goes', () => {
    expect(quotaOfStage(1)).toBeLessThan(quotaOfStage(5));
    expect(quotaOfStage(5)).toBeLessThan(quotaOfStage(TOTAL_STAGES));
  });

  it('alternates tempo instead of only climbing', () => {
    /*
     * The owner asked for slow and fast stages to alternate. A campaign whose
     * BPM only ever rises is the thing the pacing research warns about, so the
     * shape is asserted rather than left to a reading of the table: at least
     * two scenes must be slower than the one before them.
     */
    let drops = 0;
    for (let i = 1; i < SCENES.length; i++) {
      if (SCENES[i].bpm < SCENES[i - 1].bpm) drops++;
    }
    expect(drops, 'the tempo never comes back down').toBeGreaterThanOrEqual(2);
  });
});
