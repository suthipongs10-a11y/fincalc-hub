import {
  createSaveStore,
  inviteCodeFrom,
  useSaveStore,
  type KitSave,
} from '@kit/core/save';

/**
 * Sky Climber's save.
 *
 * The kit owns the profile, currencies, login rewards, missions, pass,
 * entitlements, friends and settings — plus all the persistence and migration
 * machinery. This file declares only what is Sky Climber's: how high you got,
 * which stages you starred, which squirrel you are wearing.
 *
 * Game fields sit at the TOP level alongside the kit's rather than nested under
 * a `game` key, so `save.skins` keeps working everywhere it already did. A name
 * clash with a kit field is a compile error, which is the only real hazard.
 */

export const SAVE_KEY = 'skyclimber.save.v2';
export const SAVE_VERSION = 2;

export interface StageRecord {
  stars: number;
  bestM: number;
  bestSeconds: number;
}

/** The fields that belong to this game and no other. */
export interface SkyClimberSave {
  /** Consumables bought outside a run. Hearts top a run up to the heart cap. */
  inventory: { hearts: number };
  best: {
    infinity: number;
    daily: { date: string; m: number };
  };
  stages: Record<string, StageRecord>;
  skins: { owned: string[]; equipped: string };
  stats: {
    runs: number;
    totalM: number;
    stomps: number;
    deathsByLava: number;
    deathsByEnemy: number;
    invitesSent: number;
    sharesSent: number;
  };
  flags: {
    tutorialDone: boolean;
    /** Draw the run with the 3D renderer instead of the 2.5D one. */
    render3d: boolean;
  };
}

export type SaveData = KitSave & SkyClimberSave;

const DEFAULT_SKIN = 'puy';

/**
 * The 3D renderer is what a new player gets.
 *
 * 2.5D stays shipped and one tap away in Settings, so this is a default and
 * not a removal.
 */
const DEFAULT_RENDER_3D = true;

export const saveStore = createSaveStore<SkyClimberSave>({
  key: SAVE_KEY,
  version: SAVE_VERSION,
  gameDefaults: () => ({
    inventory: { hearts: 0 },
    best: { infinity: 0, daily: { date: '', m: 0 } },
    stages: {},
    skins: { owned: [DEFAULT_SKIN], equipped: DEFAULT_SKIN },
    stats: {
      runs: 0, totalM: 0, stomps: 0, deathsByLava: 0, deathsByEnemy: 0,
      invitesSent: 0, sharesSent: 0,
    },
    flags: { tutorialDone: false, render3d: DEFAULT_RENDER_3D },
  }),
  repair: (s) => {
    // The kit repairs what it owns; these are this game's own invariants.
    s.inventory = { hearts: Number(s.inventory?.hearts) || 0 };
    s.best = {
      infinity: Number(s.best?.infinity) || 0,
      daily: { date: s.best?.daily?.date ?? '', m: Number(s.best?.daily?.m) || 0 },
    };
    if (typeof s.stages !== 'object' || !s.stages || Array.isArray(s.stages)) s.stages = {};
    if (!Array.isArray(s.skins?.owned) || s.skins.owned.length === 0) {
      s.skins = { owned: [DEFAULT_SKIN], equipped: DEFAULT_SKIN };
    }
    // A skin can be equipped and then removed from the catalogue; never leave
    // the player wearing something the shop no longer knows how to draw.
    if (!s.skins.owned.includes(s.skins.equipped)) s.skins.equipped = DEFAULT_SKIN;

    // Graphics mode: honour a stored choice, default anything else.
    //
    // The merge is shallow, so a save written before this flag existed arrives
    // with `flags` present and `render3d` absent — it does NOT inherit the
    // default. Coercing with `=== true` used to be right when the default was
    // off and would now quietly hold every existing player on 2.5D. Only an
    // actual boolean counts as a choice.
    if (typeof s.flags !== 'object' || !s.flags) {
      s.flags = { tutorialDone: false, render3d: DEFAULT_RENDER_3D };
    } else if (typeof s.flags.render3d !== 'boolean') {
      s.flags.render3d = DEFAULT_RENDER_3D;
    }

    carryLegacyAdCounters(s);
  },
});

/**
 * Ad counters used to live in this game's `stats` and `flags`; the kit owns
 * them now, because the cadence rules that read them do.
 *
 * A player mid-way to an ad-unlocked skin, or two runs into the three-run
 * interstitial cycle, must not have that reset by installing an update — so
 * the old values are carried across once and then removed, which makes this
 * safe to run on every load.
 */
function carryLegacyAdCounters(s: SaveData): void {
  const legacy = s as unknown as {
    stats?: { adsWatched?: number };
    flags?: { interstitialCounter?: number; runsFinished?: number };
  };
  const take = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) ? value : null;

  const watched = take(legacy.stats?.adsWatched);
  if (watched !== null) {
    s.ads.watched = Math.max(s.ads.watched, watched);
    delete legacy.stats?.adsWatched;
  }
  const runs = take(legacy.flags?.runsFinished);
  if (runs !== null) {
    s.ads.runsFinished = Math.max(s.ads.runsFinished, runs);
    delete legacy.flags?.runsFinished;
  }
  const counter = take(legacy.flags?.interstitialCounter);
  if (counter !== null) {
    s.ads.interstitialCounter = Math.max(s.ads.interstitialCounter, counter);
    delete legacy.flags?.interstitialCounter;
  }
}

// The kit's own systems — rewards, missions, pass, IAP — read through this.
useSaveStore(saveStore);

export const loadSave = (): SaveData => saveStore.load();
/** "Delete my data" in Settings. Returns the fresh save so callers can redraw. */
export const resetSave = (): SaveData => saveStore.reset();
export const writeSave = (data?: SaveData): void => saveStore.write(data);
export const updateSave = (fn: (s: SaveData) => void): SaveData => saveStore.update(fn);
export const clearSaveCache = (): void => saveStore.clearCache();
export const defaultSave = (): SaveData => saveStore.defaults();

export { inviteCodeFrom };
