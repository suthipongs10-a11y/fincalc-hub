import { makeEnemy } from '@/core/Enemy';
import { describe, expect, it } from 'vitest';
import { T, PLACEMENT } from '@/config/tuning';
import { BIGROCK, BOX, BOX_USED, CRACKED, DIRT, EMPTY, HARD, HIDDEN, TNT } from '@/config/materials';
import { Run, type StepInput } from '@/core/Run';

const idle: StepInput = { hold: false, dirX: 0, press: false };

/** A run with a hand-built patch of world, so a block can be tested alone. */
function staged(seed = 1): Run {
  const run = new Run(seed);
  // Clear a working area well below the player and away from the walls.
  for (let r = 12; r < 24; r++) {
    for (let c = 1; c < T.COLS - 1; c++) run.grid.set(c, r, EMPTY);
  }
  run.drain();
  return run;
}

const advance = (run: Run, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds / Run.DT); i++) run.step(idle);
};

describe('blocks with hp', () => {
  it('cracks before it breaks, and says so both times', () => {
    const run = staged();
    run.grid.set(6, 14, HARD);
    expect(run.damageTile(6, 14, 1)).toBe('damaged');
    expect(run.damageTile(6, 14, 1)).toBe('damaged');
    const events = run.drain().filter((e) => e.t === 'crack');
    expect(events.length).toBe(2);
    expect(events[0].t === 'crack' && events[0].left).toBe(2);
    expect(run.damageTile(6, 14, 1)).toBe('broke');
    expect(run.grid.tile(6, 14)).toBe(EMPTY);
  });

  it('never lets anything through bedrock', () => {
    const run = staged();
    for (let i = 0; i < 50; i++) expect(run.damageTile(0, 14, 255)).toBe('blocked');
  });

  /*
   * What the break ADDED, not what the world happens to hold. The shaft also
   * leaves buffs drifting in the open now, so a total was really asking "is
   * this the only item in the game", which was never the claim.
   */
  it('turns a ? block into a spent one rather than a hole', () => {
    const run = staged();
    run.grid.set(6, 14, BOX);
    const before = run.items.length;
    expect(run.damageTile(6, 14, 1)).toBe('broke');
    expect(run.grid.tile(6, 14)).toBe(BOX_USED);
    expect(run.items.length - before).toBe(1);
  });

  it('reveals a hidden block when something finds it', () => {
    const run = staged();
    run.grid.set(6, 14, HIDDEN);
    const before = run.items.length;
    run.damageTile(6, 14, 1);
    const events = run.drain();
    expect(events.some((e) => e.t === 'reveal')).toBe(true);
    expect(run.items.length - before).toBe(1);
  });
});

describe('dynamite', () => {
  it('lights a fuse instead of breaking, then clears its neighbourhood', () => {
    const run = staged();
    run.grid.set(6, 14, TNT);
    for (let r = 13; r <= 15; r++) for (let c = 5; c <= 7; c++) {
      if (!(c === 6 && r === 14)) run.grid.set(c, r, DIRT);
    }
    expect(run.damageTile(6, 14, 1)).toBe('damaged');
    expect(run.grid.tile(6, 14)).toBe(TNT);
    expect(run.drain().some((e) => e.t === 'fuse')).toBe(true);

    advance(run, 0.5);
    const events = run.drain();
    expect(events.some((e) => e.t === 'explode')).toBe(true);
    for (let r = 13; r <= 15; r++) for (let c = 5; c <= 7; c++) {
      expect(run.grid.tile(c, r), `${c},${r}`).toBe(EMPTY);
    }
  });

  it('sets off its neighbours on a shorter fuse, so a chain reads as a chain', () => {
    const run = staged();
    // Adjacent, because the blast is 3x3: a stick two cells away is out of
    // reach, which is what makes where you place a shot matter.
    run.grid.set(5, 14, TNT);
    run.grid.set(6, 14, TNT);
    run.damageTile(5, 14, 1);
    advance(run, 0.5);
    // The second stick was lit by the blast, not by the shot.
    expect(run.grid.tile(5, 14)).toBe(EMPTY);
    advance(run, 0.5);
    expect(run.grid.tile(6, 14)).toBe(EMPTY);
    expect(run.drain().filter((e) => e.t === 'explode').length).toBeGreaterThanOrEqual(1);
  });

  it('does not light the same stick twice', () => {
    const run = staged();
    run.grid.set(6, 14, TNT);
    run.damageTile(6, 14, 1);
    run.damageTile(6, 14, 1);
    run.damageTile(6, 14, 1);
    expect(run.fuses.length).toBe(1);
  });
});

describe('big rocks and cracked ground', () => {
  it('drops a falling chunk when a boulder gives way', () => {
    const run = staged();
    run.grid.set(6, 14, BIGROCK);
    run.damageTile(6, 14, 255);
    expect(run.chunks.length).toBe(1);
    expect(run.drain().some((e) => e.t === 'chunk')).toBe(true);
  });

  it('lets a falling chunk crush what is under it', () => {
    const run = staged();
    // Give the victim a floor to stand on, or it falls at the same rate as the
    // chunk and the two never meet — which is a property of gravity, not of
    // the feature being tested.
    for (let c = 1; c < T.COLS - 1; c++) run.grid.set(c, 19, DIRT);
    run.enemies.length = 0;
    run.enemies.push(makeEnemy('worm', 6 * T.TILE, 19 * T.TILE - 20, 1));
    run.grid.set(6, 14, BIGROCK);
    run.damageTile(6, 14, 255);
    advance(run, 1.5);
    expect(run.drain().some((e) => e.t === 'crush')).toBe(true);
  });

  it('does more than a pistol shot, so a boulder is worth breaking', () => {
    expect(PLACEMENT.chunkDamage).toBeGreaterThan(1);
  });

  it('gives way the moment the player stands on it', () => {
    const run = new Run(4);
    // Turn the floor the run starts on into cracked ground.
    for (let c = 1; c < T.COLS - 1; c++) run.grid.set(c, 3, CRACKED);
    run.drain();
    const startY = run.player.y;
    advance(run, 0.4);
    const broke = run.drain().filter((e) => e.t === 'break');
    expect(broke.length).toBeGreaterThan(0);
    // The floor it was standing on is gone and it went through — where it
    // ended up depends on what is below, which is not what this is testing.
    expect(run.grid.tile(7, 3)).toBe(EMPTY);
    expect(run.player.y).toBeGreaterThan(startY);
  });
});

describe('drops', () => {
  it('bounces out sideways rather than rising straight up', () => {
    const run = staged(7);
    let sideways = 0;
    for (let i = 0; i < 30; i++) {
      run.grid.set(6, 14, BOX);
      run.damageTile(6, 14, 1);
      run.grid.set(6, 14, EMPTY);
    }
    for (const it of run.items) if (Math.abs(it.vx) > 5) sideways++;
    expect(sideways).toBeGreaterThan(run.items.length * 0.7);
  });
});
