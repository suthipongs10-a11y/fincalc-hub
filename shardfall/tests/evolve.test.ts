import { describe, expect, it } from 'vitest';
import { EVOLVE, T, ZONE } from '@/config/tuning';
import {
  EVOLUTIONS, REPEATABLE, UPGRADE_IDS, evolutionOf, pairOf, type UpgradeId,
} from '@/config/items';
import { DIRT, EMPTY } from '@/config/materials';
import { GUNS, GUN_KEYS } from '@/config/guns';
import { BOSSES } from '@/config/bosses';
import { makeBoss } from '@/core/Boss';
import { makeEnemy } from '@/core/Enemy';
import { Run, type StepInput } from '@/core/Run';

/**
 * Evolutions: two cards the run holds that do a third thing together.
 *
 * The deep game's measured problem (docs/RESEARCH.md section 6) is that the
 * twenty cards never read each other, so a run past zone 17 is "every switch
 * on" and then nothing. These hold the rule that fixes it — a pair is a
 * derived fact about the cards, made the same way whichever door the second
 * card came through, announced once — and then each of the six effects, as a
 * thing that measurably happens with the pair and measurably does not without.
 */

const idle: StepInput = { hold: false, dirX: 0, press: false };
const advance = (run: Run, s: number): void => {
  for (let i = 0; i < Math.round(s / Run.DT); i++) run.step(idle);
};

/** Grant a card exactly the way the rest room does, minus the offer check. */
function give(run: Run, id: UpgradeId): void {
  const inner = run as unknown as {
    stacks: Map<UpgradeId, number>;
    applyUpgrade: (id: UpgradeId) => void;
  };
  run.upgrades.add(id);
  inner.stacks.set(id, (inner.stacks.get(id) ?? 0) + 1);
  inner.applyUpgrade(id);
}

/** Drop the player just above the rest floor that opens `zone`. */
function atRest(zone: number, seed = 3): Run {
  const run = new Run(seed);
  const metres = zone * T.ZONE_M + 4;
  const row = Math.round((metres * T.PX_PER_M) / T.TILE);
  run.gen.to(run.grid, row + 30, run.enemies);
  run.enemies.length = 0;
  run.player.x = T.W / 2 - run.player.w / 2;
  run.player.y = row * T.TILE - run.player.h - 60;
  run.player.vy = 0;
  run.depth = metres;
  run.camY = run.player.y - T.H * 0.42;
  run.waterY = run.player.y - T.H * 0.6;
  run.drain();
  return run;
}

/** A run whose player is standing on a floor, with nothing else about. */
function grounded(seed = 5): Run {
  const run = new Run(seed);
  for (let i = 0; i < 600 && !run.player.ground; i++) run.step(idle);
  expect(run.player.ground, 'the player never found a floor').toBe(true);
  run.enemies.length = 0;
  run.drain();
  return run;
}

describe('the evolution table', () => {
  it('is made of real cards, each in at most one pair', () => {
    const seen = new Set<UpgradeId>();
    for (const evo of EVOLUTIONS) {
      const [a, b] = evo.pair;
      expect(a).not.toBe(b);
      for (const id of evo.pair) {
        expect(UPGRADE_IDS, `${evo.id} names a card that does not exist`).toContain(id);
        expect(seen.has(id), `${id} is in two pairs, so its hint cannot name one partner`).toBe(false);
        seen.add(id);
      }
      expect(pairOf(a)?.evo.id).toBe(evo.id);
      expect(pairOf(b)?.partner).toBe(a);
    }
    expect(evolutionOf(EVOLUTIONS[0].id)).toBe(EVOLUTIONS[0]);
  });

  /*
   * The rule the whole feature exists for. The switch pool is empty around
   * zone 17; a pair made only of switches can only ever be completed before
   * that, which is exactly not the deep game. At least one pair has to be
   * completable with a card the deep run can still draw.
   */
  it('has at least one pair a deep run can still complete', () => {
    const deep = EVOLUTIONS.filter((e) => e.pair.some((id) => REPEATABLE.includes(id)));
    expect(deep.length, 'every pair is switches only — evolutions end at zone 17').toBeGreaterThan(0);
  });
});

describe('making an evolution', () => {
  it('is a fact about the cards: neither, one, both', () => {
    for (const evo of EVOLUTIONS) {
      const run = new Run(1);
      expect(run.evolved(evo.id)).toBe(false);
      run.upgrades.add(evo.pair[0]);
      expect(run.evolved(evo.id), `${evo.id} with one half`).toBe(false);
      run.upgrades.add(evo.pair[1]);
      expect(run.evolved(evo.id), `${evo.id} with both`).toBe(true);
    }
  });

  it('is announced once through the rest room, and not again for a repeat card', () => {
    const run = atRest(1);
    advance(run, 1.5);
    expect(run.phase).toBe('resting');
    run.offer = ['slowwater'];
    expect(run.chooseUpgrade('slowwater')).toBe(true);
    expect(run.drain().filter((e) => e.t === 'evolve')).toHaveLength(0);

    run.offer = ['deepdive'];
    expect(run.chooseUpgrade('deepdive')).toBe(true);
    const made = run.drain().filter((e) => e.t === 'evolve');
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ id: 'tidebreak', a: 'slowwater', b: 'deepdive' });
    expect(run.evolved('tidebreak')).toBe(true);

    // deepdive stacks. Taking it again is not a second evolution.
    run.offer = ['deepdive'];
    expect(run.chooseUpgrade('deepdive')).toBe(true);
    expect(run.drain().filter((e) => e.t === 'evolve')).toHaveLength(0);
    expect(run.evolutions.size).toBe(1);
  });

  it('is announced the same way when the second half is an endless boon', () => {
    const run = new Run(2);
    run.upgrades.add('blastdirt');
    run.drain();
    (run as unknown as { collect: (it: unknown) => void }).collect({
      x: run.player.x, y: run.player.y, vx: 0, vy: 0, kind: 'boon', boon: 'crystalshot', got: false,
    });
    const made = run.drain().filter((e) => e.t === 'evolve');
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ id: 'crystalblast' });
  });
});

describe('what each evolution does', () => {
  it('crystalblast: dirt blows five-by-five while carrying crystals, three-by-three otherwise', () => {
    const blast = (evolved: boolean, gems: number): number => {
      const run = atRest(1, 9);
      give(run, 'blastdirt');
      if (evolved) give(run, 'crystalshot');
      run.gems = gems;
      // A seven-by-seven field of dirt well below the player, and one shot
      // into the middle of it.
      const r0 = Math.floor((run.player.y + run.player.h) / T.TILE) + 6;
      for (let r = r0; r < r0 + 7; r++) for (let c = 4; c < 11; c++) run.grid.set(c, r, DIRT);
      run.drain();
      run.damageTile(7, r0 + 3, 255);
      let cleared = 0;
      for (let r = r0; r < r0 + 7; r++) for (let c = 4; c < 11; c++) if (run.grid.tile(c, r) === EMPTY) cleared++;
      return cleared;
    };
    expect(blast(false, 100), 'plain blastdirt is three-by-three').toBe(9);
    expect(blast(true, 0), 'evolved but broke: still three-by-three').toBe(9);
    expect(blast(true, ZONE.crystalShotPer), 'evolved and carrying: five-by-five')
      .toBe((EVOLVE.crystalBlastRadius * 2 + 1) ** 2);
  });

  it('twindrone: the drone fires the second gun\'s pattern sideways', () => {
    const wide = GUN_KEYS.find((k) => GUNS[k].n > 1)!;
    const fire = (evolved: boolean): Run['bullets'] => {
      const run = grounded(5);
      give(run, 'drone');
      if (evolved) give(run, 'twinguns');
      run.gunKeyB = wide;
      // Something to the right at the drone's height, so it has a side to pick.
      run.enemies.push(makeEnemy('worm', run.player.x + 60, run.player.y, 1));
      const before = run.bullets.length;
      (run as unknown as { droneT: number }).droneT = 0;
      (run as unknown as { stepUpgrades: (dt: number) => void }).stepUpgrades(0.01);
      return run.bullets.slice(before);
    };
    const plain = fire(false);
    expect(plain).toHaveLength(1);
    const twin = fire(true);
    expect(twin, 'the whole pattern, not one round').toHaveLength(GUNS[wide].n);
    for (const b of twin) {
      expect(b.vx, 'every round goes toward the enemy side').toBeGreaterThan(0);
      expect(b.col).toBe(GUNS[wide].col);
    }
    // Turned on its side: the pattern's spread is now vertical.
    expect(new Set(twin.map((b) => Math.round(b.vy))).size).toBeGreaterThan(1);
  });

  it('spikeblast: a spike-armour kill goes off like a stomp', () => {
    const brush = (evolved: boolean): { first: boolean; second: boolean } => {
      const run = grounded(5);
      give(run, 'spikearmor');
      if (evolved) give(run, 'stompblast');
      const p = run.player;
      p.inv = 0;
      // One small thing pressed against the player's side — not from above,
      // so it is a brush and not a stomp — and a second one next to it, inside
      // stomp-blast reach but not touching the player.
      const first = makeEnemy('worm', p.x, p.y, 0);
      const second = makeEnemy('worm', p.x + p.w + 8, p.y, 0);
      run.enemies.push(first, second);
      run.step(idle);
      return { first: first.alive, second: second.alive };
    };
    const plain = brush(false);
    expect(plain.first, 'spike armour kills what brushes it').toBe(false);
    expect(plain.second, 'and nothing else').toBe(true);
    const evolved = brush(true);
    expect(evolved.first).toBe(false);
    expect(evolved.second, 'the kill went off and took the neighbour').toBe(false);
  });

  it('blastchain: a blast-jump re-arms the combo save', () => {
    const jump = (evolved: boolean): number => {
      const run = grounded(5);
      give(run, 'jumpblast');
      if (evolved) give(run, 'comborun');
      run.comboSaves = 0;
      run.step({ hold: false, dirX: 0, press: true });
      expect(run.player.vy, 'the tap was a jump').toBeLessThan(0);
      return run.comboSaves;
    };
    expect(jump(false)).toBe(0);
    expect(jump(true)).toBe(1);
  });

  it('bounty: every kill leaves a crystal behind', () => {
    const kill = (evolved: boolean): Run['items'] => {
      const run = grounded(5);
      give(run, 'bloodmoney');
      if (evolved) give(run, 'collector');
      const e = makeEnemy('worm', run.player.x + 80, run.player.y, 0);
      run.enemies.push(e);
      const before = run.items.length;
      (run as unknown as { kill: (victim: typeof e) => void }).kill(e);
      return run.items.slice(before);
    };
    expect(kill(false)).toHaveLength(0);
    const left = kill(true);
    expect(left).toHaveLength(EVOLVE.bountyGems);
    expect(left.every((it) => it.kind === 'gem')).toBe(true);
  });

  it('tidebreak: a boss kill shoves the water back, and never forward', () => {
    const down = (evolved: boolean): { before: number; after: number; player: number } => {
      const run = grounded(5);
      give(run, 'slowwater');
      if (evolved) give(run, 'deepdive');
      const p = run.player;
      run.boss = makeBoss(BOSSES[0], p.x, p.y + 200);
      run.waterY = p.y - 40;
      const before = run.waterY;
      (run as unknown as { bossDown: () => void }).bossDown();
      return { before, after: run.waterY, player: p.y };
    };
    const plain = down(false);
    expect(plain.after).toBe(plain.before);
    const evolved = down(true);
    expect(evolved.after).toBeLessThanOrEqual(evolved.player - T.H * EVOLVE.tideBreak);

    // Already far ahead: the water is not pulled DOWN to the mark.
    const run = grounded(5);
    give(run, 'slowwater');
    give(run, 'deepdive');
    run.boss = makeBoss(BOSSES[0], run.player.x, run.player.y + 200);
    run.waterY = run.player.y - T.H * 2;
    (run as unknown as { bossDown: () => void }).bossDown();
    expect(run.waterY).toBe(run.player.y - T.H * 2);
  });
});
