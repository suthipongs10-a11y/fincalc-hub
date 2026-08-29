import { beforeEach, describe, expect, it } from 'vitest';
import { claimDaily, getStatus } from '@kit/core/rewards';
import { claimMission, ensureCurrent, recordRun } from '@kit/core/missions';
import { addXp, claimTier, tierFromXp } from '@kit/core/pass';
import { grant } from '@kit/core/iap';
import { KIT } from '@kit/core/config';
import { configureMeta, DAILY_POOL, DAILY_TABLE, WEEKLY_POOL, passTable } from '@/config/meta';
import thRaw from '@/i18n/th.json';
import enRaw from '@/i18n/en.json';
import { PRODUCTS } from '@/config/products';
import { BUYABLE_SKINS, DEFAULT_SKIN, SKINS } from '@/config/skins';
import { store, type Save } from '@/systems/save';

/**
 * The meta layer, checked where this game meets the kit.
 *
 * The kit has its own tests for streaks and XP curves; what is untested until
 * here is the join — that Shardfall's tables are the shape the kit expects,
 * that a reward kind only this game understands actually lands somewhere, and
 * that nothing on the shop list can be bought into an advantage. That last one
 * is not a style rule: CLAUDE.md section 1 forbids selling power, and a test is
 * the only thing that keeps a later "small" product from crossing it.
 */

configureMeta();

const th = thRaw as Record<string, string>;
const en = enRaw as Record<string, string>;

function fresh(): Save {
  store.clearCache();
  return store.reset();
}

beforeEach(() => {
  fresh();
});

describe('what money can buy', () => {
  it('sells nothing that changes a number in the game', () => {
    // Crystals, an outfit, and the absence of ads. Anything else on a product
    // is a new field somebody added, and it needs this rule applied to it.
    const allowed = new Set([
      'id', 'kind', 'name', 'blurb', 'price', 'coins', 'skins',
      'noAds', 'once', 'starterPack', 'bonus', 'featured',
    ]);
    const extra = PRODUCTS.flatMap((p) => Object.keys(p).filter((k) => !allowed.has(k)));
    expect(extra).toEqual([]);
  });

  it('sells only outfits that exist', () => {
    const ids = new Set(SKINS.map((s) => s.id));
    const missing = PRODUCTS.flatMap((p) => (p.skins ?? []).filter((id) => !ids.has(id)));
    expect(missing).toEqual([]);
  });

  it('gives better crystal rates to bigger packs', () => {
    const packs = PRODUCTS.filter((p) => p.kind === 'crystals');
    const rate = (p: (typeof packs)[number]): number =>
      (p.coins ?? 0) / Number(p.price.replace(/[^0-9.]/g, ''));
    const rates = packs.map(rate);
    expect([...rates].sort((a, b) => a - b)).toEqual(rates);
  });

  it('prices the smallest pack at about one outfit', () => {
    const smallest = PRODUCTS.filter((p) => p.kind === 'crystals')[0];
    const cheapest = Math.min(...BUYABLE_SKINS.map((s) => s.price));
    expect(smallest.coins).toBeGreaterThanOrEqual(cheapest);
  });

  it('hands over the crystals and the outfit when a bundle is bought', () => {
    const bundle = PRODUCTS.find((p) => p.starterPack)!;
    const save = store.update((s) => grant(s, bundle));
    expect(save.coins).toBe(bundle.coins);
    expect(save.skins).toContain('gold');
    expect(save.entitlements.starterPack).toBe(true);
    expect(save.purchases).toContain(bundle.id);
  });
});

describe('outfits', () => {
  it('starts with exactly the free one on', () => {
    const save = store.load();
    expect(save.skins).toEqual([DEFAULT_SKIN]);
    expect(save.skin).toBe(DEFAULT_SKIN);
  });

  it('gives every outfit its own three colours', () => {
    const seen = SKINS.map((s) => `${s.base}/${s.accent}/${s.accent2}`);
    expect(new Set(seen).size).toBe(SKINS.length);
  });

  /*
   * A save can arrive from an older build, an edited file, or a version where a
   * skin still existed. Any of those must end with a playable game.
   */
  it('puts the free outfit back on when the worn one is gone', () => {
    store.write({ ...store.load(), skin: 'no-such-skin', skins: ['no-such-skin'] });
    store.clearCache();
    const save = store.load();
    expect(save.skin).toBe(DEFAULT_SKIN);
    expect(save.skins).toEqual([DEFAULT_SKIN]);
  });

  it('drops nonsense numbers rather than showing them', () => {
    store.write({ ...store.load(), bestDepth: Number.NaN, runs: -12 });
    store.clearCache();
    const save = store.load();
    expect(save.bestDepth).toBe(0);
    expect(save.runs).toBe(0);
  });
});

describe('rewards', () => {
  it('pays day one on the first login and refuses a second claim', () => {
    const before = store.load().coins;
    store.update((s) => void claimDaily(s));
    expect(store.load().coins).toBe(before + (DAILY_TABLE[0].amount ?? 0));
    store.update((s) => void claimDaily(s));
    expect(store.load().coins).toBe(before + (DAILY_TABLE[0].amount ?? 0));
    expect(getStatus(store.load()).canClaimDaily).toBe(false);
  });

  it('finishes the week with a continue rather than more crystals', () => {
    const last = DAILY_TABLE[DAILY_TABLE.length - 1];
    expect(last.kind).toBe('continue');
    // And the kit hands that kind straight back to us, or it pays out nothing.
    const save = store.update((s) => {
      s.rewards.cycleDay = DAILY_TABLE.length - 1;
      s.rewards.streak = DAILY_TABLE.length - 1;
      s.rewards.lastClaim = '20260828';
      claimDaily(s, '20260829');
    });
    expect(save.freeContinues).toBe(1);
  });
});

describe('missions', () => {
  it('rolls three dailies and one weekly', () => {
    const block = store.update((s) => void ensureCurrent(s)).missions;
    expect(block.daily).toHaveLength(3);
    expect(block.weekly).not.toBeNull();
  });

  it('names every mission it can roll, in both languages', () => {
    // `t()` answers a missing name with the id, so an unnamed mission does not
    // crash — it just shows "w_blocks5000" to the player. The i18n test keeps
    // the two files in step with each other; only this one keeps them in step
    // with the pools.
    const missing: string[] = [];
    for (const [lang, table] of [['th', th], ['en', en]] as const) {
      for (const def of [...DAILY_POOL, ...WEEKLY_POOL]) {
        if (!(`mission.${def.id}` in table)) missing.push(`${lang}: ${def.id}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('names every outfit and every product, in both languages', () => {
    const missing: string[] = [];
    for (const [lang, table] of [['th', th], ['en', en]] as const) {
      for (const key of [
        ...SKINS.flatMap((s) => [s.name, s.blurb]),
        ...PRODUCTS.flatMap((p) => [p.name, p.blurb]),
      ]) {
        if (!(key in table)) missing.push(`${lang}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('pays a finished mission once', () => {
    const block = store.update((s) => void ensureCurrent(s)).missions;
    const id = block.daily[0].id;
    store.update((s) => recordRun(s, { depth: 99999, blocks: 99999, crystals: 99999, combo: 99, bosses: 99, mounts: 99, powers: 99, runs: 99 }));
    const paid = store.update((s) => void claimMission(s, id)).coins;
    const again = store.update((s) => void claimMission(s, id)).coins;
    expect(again).toBe(paid);
  });

  it('counts a single-run metric as a peak, not a total', () => {
    const save = store.update((s) => {
      ensureCurrent(s);
      s.missions.daily = [{ id: 'reach400', progress: 0, claimed: false }];
      recordRun(s, { depth: 300 });
      recordRun(s, { depth: 250 });
    });
    // Two runs of 300 and 250 is not a 550 m run.
    expect(save.missions.daily[0].progress).toBe(300);
  });
});

describe('the season pass', () => {
  it('has a free reward on every tier', () => {
    expect(passTable().filter((row) => row.free === null)).toEqual([]);
  });

  it('only pays outfits that exist', () => {
    const ids = new Set(SKINS.map((s) => s.id));
    const bad = passTable()
      .flatMap((row) => [row.free, row.premium])
      .filter((r) => r?.kind === 'skin' && (!r.id || !ids.has(r.id)));
    expect(bad).toEqual([]);
  });

  it('refuses a tier that has not been reached', () => {
    expect(store.update((s) => claimTier(s, 5, 'free')).pass.claimedFree).toEqual([]);
  });

  it('pays a reached tier once', () => {
    const save = store.update((s) => {
      addXp(s, 100000);
      claimTier(s, 1, 'free');
      claimTier(s, 1, 'free');
    });
    expect(save.pass.claimedFree).toEqual([1]);
    expect(tierFromXp(save.pass.xp)).toBeGreaterThan(1);
  });

  it('will not pay the premium track to a player who has not got it', () => {
    const save = store.update((s) => {
      addXp(s, 100000);
      claimTier(s, 1, 'premium');
    });
    expect(save.pass.claimedPremium).toEqual([]);
  });
});

describe('a continue', () => {
  it('costs about one good run', () => {
    // Cheap enough to take, dear enough that taking two in a row is a choice.
    expect(KIT.coinsPerRevive).toBeGreaterThan(100);
    expect(KIT.coinsPerRevive).toBeLessThan(Math.min(...BUYABLE_SKINS.map((s) => s.price)));
  });
});
