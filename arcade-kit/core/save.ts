import { dayKey, monthKey } from '@kit/core/time';
import { getStorage } from '@kit/core/storage';

/**
 * The save store.
 *
 * The kit owns the fields every game of this shape needs — a profile, two
 * currencies, login-reward progress, missions, a season pass, entitlements,
 * friends, settings — plus the persistence and migration machinery, which is
 * the part that is genuinely hard to get right and genuinely identical
 * everywhere.
 *
 * A game declares its OWN fields and they merge in at the top level rather than
 * being nested under a `game` key. That is deliberate: nesting would read
 * better in the type but would rename every call site in the game that already
 * works, for no behavioural gain. TypeScript catches a collision between a kit
 * field and a game field at compile time, which is the only real risk.
 */

export interface Profile {
  id: string;
  name: string;
  /** ISO 3166-1 alpha-2, uppercase. Drives the flag shown on the ranking. */
  country: string;
  inviteCode: string;
  invitedBy: string | null;
}

export interface RewardsBlock {
  /** Day key of the last daily claim. */
  lastClaim: string;
  /** Consecutive days claimed, including today. */
  streak: number;
  /** Position in the daily reward table, 1-based. */
  cycleDay: number;
  /** Streak length at which the weekly chest was last taken. */
  weeklyClaimedAt: number;
  /** Month key the monthly progress belongs to. */
  monthKey: string;
  /** Distinct day keys logged in this month. */
  monthDays: string[];
  monthlyClaimed: boolean;
}

export interface MissionRecord {
  id: string;
  progress: number;
  claimed: boolean;
}

export interface MissionsBlock {
  /** Day key the daily set was rolled for. */
  day: string;
  daily: MissionRecord[];
  /** Week key the weekly mission was rolled for. */
  week: string;
  weekly: MissionRecord | null;
}

export interface PassBlock {
  season: string;
  xp: number;
  claimedFree: number[];
  claimedPremium: number[];
}

/** Fields the kit owns. A game must not declare any of these itself. */
export interface KitSave {
  version: number;
  profile: Profile;
  coins: number;
  /** Premium currency. Only ever granted by a purchase or a season reward. */
  gems: number;
  rewards: RewardsBlock;
  missions: MissionsBlock;
  pass: PassBlock;
  /** Purchases that outlive a run. */
  entitlements: { noAds: boolean; starterPack: boolean; seasonPremium: string };
  /** Product ids already owned, so a restore can be reconciled. */
  purchases: string[];
  /** Invite codes of friends, for the friends-only ranking board. */
  friends: string[];
  /**
   * Ad pacing state. Kit-owned because the cadence rules that read it are:
   * a game that kept its own counter would have to re-implement "never two in
   * a row" and "not during a new player's first runs" to match.
   */
  ads: { watched: number; runsFinished: number; interstitialCounter: number };
  settings: { sfx: boolean; bgm: boolean; haptics: boolean; lang: string };
}

function randomId(): string {
  const bytes = new Uint8Array(8);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Short, human-typeable invite code derived from the player id. */
export function inviteCodeFrom(id: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I/O/0/1
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[h % alphabet.length];
    h = Math.floor(h / alphabet.length) + 7919 * (i + 1);
  }
  return out;
}

function kitDefaults(lang: string): KitSave {
  const id = randomId();
  return {
    version: 0,
    profile: { id, name: '', country: 'TH', inviteCode: inviteCodeFrom(id), invitedBy: null },
    coins: 0,
    gems: 0,
    rewards: {
      lastClaim: '', streak: 0, cycleDay: 0, weeklyClaimedAt: 0,
      monthKey: monthKey(), monthDays: [], monthlyClaimed: false,
    },
    missions: { day: '', daily: [], week: '', weekly: null },
    pass: { season: '', xp: 0, claimedFree: [], claimedPremium: [] },
    entitlements: { noAds: false, starterPack: false, seasonPremium: '' },
    purchases: [],
    friends: [],
    ads: { watched: 0, runsFinished: 0, interstitialCounter: 0 },
    settings: { sfx: true, bgm: true, haptics: true, lang },
  };
}

export interface SaveStoreOptions<G extends object> {
  /** Storage key. Must be unique per game, or two games share one save. */
  key: string;
  version: number;
  /** Default values for the game's own fields. */
  gameDefaults: () => G;
  /**
   * Repair the game's own fields after a merge.
   *
   * The kit repairs everything it owns; anything a game needs checked — an
   * equipped skin it no longer owns, a stage table that arrived as an array —
   * belongs here. Called with an already-merged object.
   */
  repair?: (save: KitSave & G) => void;
  /** Default UI language. */
  lang?: string;
}

export interface SaveStore<S> {
  load(): S;
  write(data?: S): void;
  /** Apply a change and persist it in one call. */
  update(fn: (s: S) => void): S;
  /** Drop the in-memory copy. Tests and "delete my data" both need this. */
  clearCache(): void;
  /** Wipe stored data and start again from defaults. */
  reset(): S;
  defaults(): S;
  readonly key: string;
}

/**
 * Build a save store for one game.
 *
 * Every failure mode here — unreadable storage, bad JSON, a save written by a
 * newer version, a field that changed shape — has to end with a playable game
 * rather than a crash on boot. That is the whole reason this is shared code and
 * not something each game writes again.
 */
export function createSaveStore<G extends object>(opts: SaveStoreOptions<G>): SaveStore<KitSave & G> {
  type S = KitSave & G;

  const defaults = (): S => ({
    ...kitDefaults(opts.lang ?? 'th'),
    ...opts.gameDefaults(),
    version: opts.version,
  }) as S;

  function migrate(raw: unknown): S {
    const base = defaults();
    if (!raw || typeof raw !== 'object') return base;
    const r = raw as Partial<S>;
    // Shallow merge, then re-merge every nested block the kit owns so a save
    // missing a field added later gets the default rather than `undefined`.
    const merged = {
      ...base,
      ...r,
      version: opts.version,
      profile: { ...base.profile, ...(r.profile ?? {}) },
      rewards: { ...base.rewards, ...(r.rewards ?? {}) },
      missions: { ...base.missions, ...(r.missions ?? {}) },
      pass: { ...base.pass, ...(r.pass ?? {}) },
      entitlements: { ...base.entitlements, ...(r.entitlements ?? {}) },
      purchases: Array.isArray(r.purchases) ? r.purchases : [],
      friends: Array.isArray(r.friends) ? r.friends : [],
      ads: { ...base.ads, ...(r.ads ?? {}) },
      settings: { ...base.settings, ...(r.settings ?? {}) },
    } as S;

    if (!merged.profile.id) merged.profile.id = base.profile.id;
    if (!merged.profile.inviteCode) merged.profile.inviteCode = inviteCodeFrom(merged.profile.id);
    // A month that has rolled over starts empty rather than carrying stale days.
    if (merged.rewards.monthKey !== monthKey()) {
      merged.rewards.monthKey = monthKey();
      merged.rewards.monthDays = [];
      merged.rewards.monthlyClaimed = false;
    }
    opts.repair?.(merged);
    return merged;
  }

  let cache: S | null = null;

  const store: SaveStore<S> = {
    key: opts.key,
    defaults,
    load(): S {
      if (cache) return cache;
      try {
        const raw = getStorage().get(opts.key);
        cache = raw ? migrate(JSON.parse(raw)) : defaults();
      } catch {
        cache = defaults();
      }
      return cache;
    },
    write(data: S = store.load()): void {
      cache = data;
      try {
        getStorage().set(opts.key, JSON.stringify(data));
      } catch {
        /* progress is kept in memory for this session; the run still finishes */
      }
    },
    update(fn: (s: S) => void): S {
      const s = store.load();
      fn(s);
      store.write(s);
      return s;
    },
    clearCache(): void {
      cache = null;
    },
    reset(): S {
      try {
        getStorage().remove(opts.key);
      } catch {
        /* ignore: overwriting with defaults below is what actually matters */
      }
      cache = defaults();
      store.write(cache);
      return cache;
    },
  };
  return store;
}

/** Today's key, re-exported so a game never imports two different day helpers. */
export { dayKey, monthKey };

/**
 * The store the kit's own systems read.
 *
 * Rewards, missions, the pass and IAP all need the save, but the kit cannot
 * know the game's save type — so the game registers its store once at boot and
 * the kit reaches it through here. Kit code is typed against `KitSave` only,
 * which is exactly the set of fields the kit is allowed to touch.
 *
 * Registering is not optional: a kit system called before `useSaveStore` has
 * no store to read, and silently inventing one would hand the player a fresh
 * profile and wipe their progress. It throws instead.
 */
let active: SaveStore<KitSave> | null = null;

export function useSaveStore<G extends object>(store: SaveStore<KitSave & G>): void {
  active = store as unknown as SaveStore<KitSave>;
}

function requireStore(): SaveStore<KitSave> {
  if (!active) {
    throw new Error(
      'arcade-kit: no save store registered. Call useSaveStore(createSaveStore({...})) at boot.'
    );
  }
  return active;
}

/** The current save, as the kit sees it. */
export function loadSave(): KitSave {
  return requireStore().load();
}

/** Apply a change to the kit-owned fields and persist it. */
export function updateSave(fn: (s: KitSave) => void): KitSave {
  return requireStore().update(fn);
}

export function writeSave(data?: KitSave): void {
  requireStore().write(data);
}

/** Drop the in-memory copy. Tests and "delete my data" both need this. */
export function clearSaveCache(): void {
  active?.clearCache();
}
