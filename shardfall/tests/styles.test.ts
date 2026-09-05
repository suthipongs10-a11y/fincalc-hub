import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { GUNS } from '@/config/guns';
import { EMPTY } from '@/config/materials';
import { STYLES, nextStyle, styleOf, unlockedStyles } from '@/config/styles';
import { Run, type StepInput } from '@/core/Run';

/**
 * Styles: the rules a run is played under, GDD section 8.1.
 *
 * The standard style must be the game exactly as it was — that is the one
 * property every other test in this suite silently depends on — and each other
 * style must change the thing its card says it changes, measurably, and
 * nothing else that these tests can see.
 */

const idle: StepInput = { hold: false, dirX: 0, press: false };
const advance = (run: Run, s: number): void => {
  for (let i = 0; i < Math.round(s / Run.DT); i++) run.step(idle);
};

/** Drop the player just above the rest floor that opens `zone`. */
function atRest(run: Run, zone: number): Run {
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

describe('the style table', () => {
  it('opens in order, standard first and free', () => {
    expect(STYLES[0].id).toBe('standard');
    expect(STYLES[0].unlockM).toBe(0);
    for (let i = 1; i < STYLES.length; i++) {
      expect(STYLES[i].unlockM, `${STYLES[i].id} opens before ${STYLES[i - 1].id}`)
        .toBeGreaterThan(STYLES[i - 1].unlockM);
    }
    expect(STYLES.length, 'GDD section 8.1 says five').toBe(5);
  });

  it('unlocks by metres descended, one at a time', () => {
    expect(unlockedStyles(0)).toEqual(['standard']);
    expect(unlockedStyles(STYLES[1].unlockM - 1)).toEqual(['standard']);
    expect(unlockedStyles(STYLES[1].unlockM)).toContain(STYLES[1].id);
    expect(unlockedStyles(1e9)).toHaveLength(STYLES.length);
    expect(nextStyle(0)?.id).toBe(STYLES[1].id);
    expect(nextStyle(1e9)).toBeNull();
    expect(styleOf('glass').hearts).toBe(2);
  });
});

describe('standard', () => {
  it('is the game exactly as it was', () => {
    const plain = new Run(7);
    const styled = new Run(7, 'pistol', 'classic', 'standard');
    expect(styled.player.hearts).toBe(plain.player.hearts);
    expect(styled.player.ammoMax).toBe(plain.player.ammoMax);
    advance(plain, 3);
    advance(styled, 3);
    expect(styled.player.y).toBe(plain.player.y);
    expect(styled.gems).toBe(plain.gems);
    expect(styled.items.length).toBe(plain.items.length);
  });
});

describe('ironclad', () => {
  it('starts with five hearts and is offered no cards', () => {
    const run = atRest(new Run(3, 'pistol', 'classic', 'ironclad'), 1);
    expect(run.player.hearts).toBe(5);
    expect(run.player.heartsMax).toBe(5);
    advance(run, 1.5);
    expect(run.phase, 'the room still opens').toBe('resting');
    expect(run.offer, 'no cards, by rule').toEqual([]);
    // The shop still sells.
    run.gems = 9999;
    expect(run.buy('battery')).toBe(true);

    const plain = atRest(new Run(3), 1);
    advance(plain, 1.5);
    expect(plain.offer.length, 'the control run is offered its cards').toBeGreaterThan(0);
  });

  it('drifts no boons in endless either', () => {
    const boons = (style: 'standard' | 'ironclad'): number => {
      const run = new Run(4, 'pistol', 'endless', style);
      run.depth = T.ZONE_M * 3 + 1;
      (run as unknown as { endlessBoon: () => void }).endlessBoon();
      return run.items.filter((it) => it.kind === 'boon').length;
    };
    expect(boons('standard')).toBe(1);
    expect(boons('ironclad')).toBe(0);
  });
});

describe('floater', () => {
  /** Peak falling speed through an open column below the player. */
  const peakFall = (style: 'standard' | 'floater'): number => {
    const run = new Run(9, 'pistol', 'classic', style);
    const p = run.player;
    const r0 = Math.floor((p.y + p.h) / T.TILE);
    for (let r = r0; r < r0 + 14; r++) for (let c = 0; c < T.COLS; c++) run.grid.set(c, r, EMPTY);
    let peak = 0;
    for (let i = 0; i < Math.round(0.6 / Run.DT); i++) {
      run.step(idle);
      peak = Math.max(peak, p.vy);
    }
    return peak;
  };

  it('falls slower, and earns less', () => {
    const standard = peakFall('standard');
    const floater = peakFall('floater');
    expect(standard).toBeGreaterThan(T.FALL_MAX * 0.95);
    expect(floater).toBeLessThanOrEqual(T.FALL_MAX * (styleOf('floater').fall ?? 1) + 1);
    expect(floater).toBeLessThan(standard * 0.8);

    const run = new Run(9, 'pistol', 'classic', 'floater');
    (run as unknown as { addGems: (n: number) => void }).addGems(10);
    expect(run.gems).toBe(7);
  });
});

describe('gunsmith', () => {
  it('turns every non-crystal drop into a gun, drifts included', () => {
    const run = new Run(5, 'pistol', 'classic', 'gunsmith');
    run.items.length = 0;
    const inner = run as unknown as {
      dropFrom: (x: number, y: number, table: Record<string, number>) => void;
      takeDrifts: () => void;
      drifts: Array<{ x: number; y: number }>;
    };
    inner.dropFrom(100, 100, { power: 1 });
    inner.dropFrom(100, 100, { heart: 1 });
    inner.dropFrom(100, 100, { ammo: 1 });
    inner.dropFrom(100, 100, { gem: 1 });
    expect(run.items.map((it) => it.kind)).toEqual(['gun', 'gun', 'gun', 'gem']);
    for (const it of run.items.filter((x) => x.kind === 'gun')) {
      expect(it.gun, 'a gun drop is named the moment it leaves the block').toBeTruthy();
    }
    inner.drifts.push({ x: 120, y: 300 });
    inner.takeDrifts();
    const drifted = run.items[run.items.length - 1];
    expect(drifted.kind).toBe('gun');
    expect(drifted.drift).toBe(true);
    expect(drifted.gun).toBeTruthy();

    // And the control: a standard run's power drop is a power.
    const plain = new Run(5);
    plain.items.length = 0;
    (plain as unknown as { dropFrom: (x: number, y: number, t: Record<string, number>) => void })
      .dropFrom(100, 100, { power: 1 });
    expect(plain.items[0].kind).toBe('power');
  });
});

describe('glass', () => {
  it('has twelve rounds and two hearts', () => {
    const run = new Run(2, 'pistol', 'classic', 'glass');
    expect(run.player.hearts).toBe(2);
    expect(run.player.heartsMax).toBe(2);
    expect(run.player.ammoMax).toBe(GUNS.pistol.ammo + (styleOf('glass').ammoBonus ?? 0));
    expect(run.player.ammoMax).toBe(12);
    expect(run.player.ammo).toBe(12);
  });
});
