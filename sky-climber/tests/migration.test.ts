import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryStorage, setStorage } from '@kit/core/storage';
import { clearSaveCache, loadSave, SAVE_KEY } from '@/systems/save';
import { LocalLeaderboard } from '@kit/core/leaderboard';
import { adsWatched, shouldShowInterstitial } from '@kit/core/ads';
import { runMigrations } from '@/systems/migrate';

/**
 * Upgrading an existing player, not a fresh install.
 *
 * The arcade-kit extraction moved fields between the game's save and the kit's,
 * and renamed the leaderboard's score column. Every unit test in this suite
 * starts from `defaultSave()`, so none of them can see what happens to somebody
 * who was already playing — which is the owner, on their phone, right now.
 *
 * These fixtures are the shape the game actually wrote before the split.
 */

/** A save written by the pre-kit build: ad counters in `stats` and `flags`. */
const OLD_SAVE = {
  version: 2,
  profile: { id: 'abc123', name: 'ปุย', country: 'TH', inviteCode: 'K7M2QX', invitedBy: null },
  coins: 640,
  gems: 12,
  rewards: {
    lastClaim: '20260826', streak: 4, cycleDay: 4, weeklyClaimedAt: 0,
    monthKey: '202608', monthDays: ['20260823', '20260824', '20260825', '20260826'],
    monthlyClaimed: false,
  },
  missions: { day: '', daily: [], week: '', weekly: null },
  pass: { season: '', xp: 900, claimedFree: [1], claimedPremium: [] },
  entitlements: { noAds: false, starterPack: false, seasonPremium: '' },
  purchases: [],
  friends: ['AB12CD'],
  settings: { sfx: true, bgm: false, haptics: true, lang: 'th' },
  inventory: { hearts: 2 },
  best: { infinity: 1840, daily: { date: '20260826', m: 720 } },
  stages: { '3': { stars: 2, bestM: 210, bestSeconds: 44 } },
  skins: { owned: ['puy', 'gecko'], equipped: 'gecko' },
  stats: {
    runs: 61, totalM: 39000, stomps: 210, deathsByLava: 22, deathsByEnemy: 30,
    adsWatched: 7, invitesSent: 1, sharesSent: 3,
  },
  // No `render3d`: this save predates the 3D renderer entirely.
  flags: { tutorialDone: true, interstitialCounter: 2, runsFinished: 61 },
};

/** Rows the local board wrote when the score column was still called `metres`. */
const OLD_BOARD = [
  { playerId: 'abc123', name: 'ปุย', country: 'TH', skin: 'gecko', metres: 1840, day: '20260826' },
  { playerId: 'demo-1', name: 'Lena', country: 'DE', skin: 'squirrel', metres: 341, day: '20260826', demo: true },
];

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  setStorage(storage);
  clearSaveCache();
});

describe('upgrading a save written before the kit split', () => {
  beforeEach(() => {
    storage.set(SAVE_KEY, JSON.stringify(OLD_SAVE));
  });

  it('keeps everything the player had', () => {
    const s = loadSave();
    expect(s.coins).toBe(640);
    expect(s.gems).toBe(12);
    expect(s.best.infinity).toBe(1840);
    expect(s.inventory.hearts).toBe(2);
    expect(s.skins.owned).toEqual(['puy', 'gecko']);
    expect(s.skins.equipped).toBe('gecko');
    expect(s.stages['3'].stars).toBe(2);
    expect(s.friends).toEqual(['AB12CD']);
    expect(s.settings.bgm).toBe(false);
    expect(s.profile.id).toBe('abc123');
    // The login streak is the easiest thing to silently reset, and the most
    // annoying to lose: four days in is four days of the escalating table.
    expect(s.rewards.streak).toBe(4);
    expect(s.rewards.monthDays).toHaveLength(4);
    expect(s.pass.xp).toBe(900);
  });

  it('carries the ad counters into the block the kit now owns', () => {
    // These moved from `stats`/`flags` to `save.ads`. Dropping them would take
    // back progress towards the ad-unlocked skins and hand a returning player
    // an interstitial on their very next run.
    const s = loadSave();
    expect(s.ads.watched).toBe(7);
    expect(s.ads.runsFinished).toBe(61);
    expect(s.ads.interstitialCounter).toBe(2);
    expect(adsWatched()).toBe(7);
  });

  it('moves a player who never chose a graphics mode onto the new default', () => {
    // The merge is shallow, so a `flags` block without the key does not inherit
    // the default — it has to be filled in, or every existing player silently
    // stays on the old renderer after it stops being the default.
    expect(loadSave().flags.render3d).toBe(true);
  });

  it('does not show an interstitial early to a returning player', () => {
    // Counter was at 2 of 3, so the next finished run is the one that shows it,
    // exactly as it would have before the split.
    expect(shouldShowInterstitial()).toBe(true);
    expect(shouldShowInterstitial()).toBe(false);
  });
});

describe('reading a leaderboard written before the score rename', () => {
  it('still ranks old rows instead of showing NaN', async () => {
    storage.set('skyclimber.leaderboard.v1', JSON.stringify(OLD_BOARD));
    runMigrations(); // BootScene runs this before the provider is constructed
    const lb = new LocalLeaderboard();
    const rows = await lb.top('allTime');
    expect(rows.map((r) => r.score)).toEqual([1840, 341]);
    expect(rows.every((r) => Number.isFinite(r.score))).toBe(true);
  });

  it('still finds the player rank from old rows', async () => {
    storage.set('skyclimber.leaderboard.v1', JSON.stringify(OLD_BOARD));
    runMigrations();
    const lb = new LocalLeaderboard();
    expect(await lb.rankOf('abc123', 'allTime')).toBe(1);
  });

  it('is safe to run twice, and drops rows it cannot rank either way', async () => {
    storage.set(
      'skyclimber.leaderboard.v1',
      JSON.stringify([...OLD_BOARD, { playerId: 'junk', name: '?', country: 'TH', skin: 'puy', day: '20260826' }])
    );
    runMigrations();
    runMigrations();
    const rows = await new LocalLeaderboard().top('allTime');
    expect(rows.map((r) => r.score)).toEqual([1840, 341]);
  });

});

describe('the graphics-mode choice', () => {
  const withFlags = (flags: Record<string, unknown>) => {
    storage.set(SAVE_KEY, JSON.stringify({ ...OLD_SAVE, flags }));
    clearSaveCache();
    return loadSave();
  };

  it('keeps a player who turned 3D off on 2.5D', () => {
    // A default must never overrule someone who already answered the question.
    expect(withFlags({ tutorialDone: true, render3d: false }).flags.render3d).toBe(false);
  });

  it('keeps a player who turned 3D on', () => {
    expect(withFlags({ tutorialDone: true, render3d: true }).flags.render3d).toBe(true);
  });

  it('defaults a value that is not a boolean at all', () => {
    expect(withFlags({ tutorialDone: true, render3d: 'yes' }).flags.render3d).toBe(true);
  });

  it('survives a save with no flags block', () => {
    const s = withFlags(undefined as unknown as Record<string, unknown>);
    expect(s.flags.render3d).toBe(true);
    expect(s.flags.tutorialDone).toBe(false);
  });
});
