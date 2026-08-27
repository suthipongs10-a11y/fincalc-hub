import { bangkokDayKey } from '@/sim/rng';
import type { MissionsBlock } from '@/systems/missions';
import { getStorage } from '@/systems/storage';

export const SAVE_KEY = 'skyclimber.save.v2';
export const SAVE_VERSION = 2;

export interface StageRecord {
  stars: number;
  bestM: number;
  bestSeconds: number;
}

export interface SaveData {
  version: number;
  profile: {
    id: string;
    name: string;
    /** ISO 3166-1 alpha-2, uppercase. Drives the flag shown on the ranking. */
    country: string;
    inviteCode: string;
    invitedBy: string | null;
  };
  coins: number;
  /** Premium currency. Only ever granted by a purchase or a season reward. */
  gems: number;
  /** Consumables bought outside a run. Hearts top a run up to the 3-heart cap. */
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
    adsWatched: number;
    invitesSent: number;
    sharesSent: number;
  };
  rewards: {
    /** Bangkok day key of the last daily claim. */
    lastClaim: string;
    /** Consecutive days claimed, including today. */
    streak: number;
    /** Position in the 7-day daily reward table, 1-based. */
    cycleDay: number;
    /** Streak length at which the weekly chest was last taken. */
    weeklyClaimedAt: number;
    /** Calendar month key (YYYYMM) the monthly progress belongs to. */
    monthKey: string;
    /** Distinct day keys logged in this month. */
    monthDays: string[];
    monthlyClaimed: boolean;
  };
  missions: MissionsBlock;
  /** Season pass progress for the running season only. */
  pass: {
    season: string;
    xp: number;
    claimedFree: number[];
    claimedPremium: number[];
  };
  /** Purchases that outlive a run. `noAds` suppresses interstitials for good. */
  entitlements: { noAds: boolean; starterPack: boolean; seasonPremium: string };
  /** Product ids already owned, so a restore can be reconciled. */
  purchases: string[];
  /** Invite codes of friends, for the friends-only ranking board. */
  friends: string[];
  settings: {
    sfx: boolean;
    bgm: boolean;
    haptics: boolean;
    lang: 'th' | 'en';
  };
  flags: {
    tutorialDone: boolean;
    interstitialCounter: number;
    runsFinished: number;
  };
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

export function defaultSave(): SaveData {
  const id = randomId();
  return {
    version: SAVE_VERSION,
    profile: { id, name: '', country: 'TH', inviteCode: inviteCodeFrom(id), invitedBy: null },
    coins: 0,
    gems: 0,
    inventory: { hearts: 0 },
    best: { infinity: 0, daily: { date: '', m: 0 } },
    stages: {},
    skins: { owned: ['puy'], equipped: 'puy' },
    stats: {
      runs: 0, totalM: 0, stomps: 0, deathsByLava: 0, deathsByEnemy: 0,
      adsWatched: 0, invitesSent: 0, sharesSent: 0,
    },
    rewards: {
      lastClaim: '', streak: 0, cycleDay: 0, weeklyClaimedAt: 0,
      monthKey: bangkokDayKey().slice(0, 6), monthDays: [], monthlyClaimed: false,
    },
    missions: { day: '', daily: [], week: '', weekly: null },
    pass: { season: '', xp: 0, claimedFree: [], claimedPremium: [] },
    entitlements: { noAds: false, starterPack: false, seasonPremium: '' },
    purchases: [],
    friends: [],
    settings: { sfx: true, bgm: true, haptics: true, lang: 'th' },
    flags: { tutorialDone: false, interstitialCounter: 0, runsFinished: 0 },
  };
}

/**
 * Merge a loaded object onto the defaults. Anything missing, renamed or
 * corrupted falls back to a default rather than crashing the boot — a player
 * with a broken save must still get a playable game.
 */
function migrate(raw: unknown): SaveData {
  const base = defaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveData>;
  const merged: SaveData = {
    ...base,
    ...r,
    version: SAVE_VERSION,
    profile: { ...base.profile, ...(r.profile ?? {}) },
    inventory: { ...base.inventory, ...(r.inventory ?? {}) },
    best: {
      infinity: Number(r.best?.infinity) || 0,
      daily: { date: r.best?.daily?.date ?? '', m: Number(r.best?.daily?.m) || 0 },
    },
    stages: typeof r.stages === 'object' && r.stages ? r.stages : {},
    skins: { ...base.skins, ...(r.skins ?? {}) },
    stats: { ...base.stats, ...(r.stats ?? {}) },
    rewards: { ...base.rewards, ...(r.rewards ?? {}) },
    missions: { ...base.missions, ...(r.missions ?? {}) },
    pass: { ...base.pass, ...(r.pass ?? {}) },
    entitlements: { ...base.entitlements, ...(r.entitlements ?? {}) },
    purchases: Array.isArray(r.purchases) ? r.purchases : [],
    friends: Array.isArray(r.friends) ? r.friends : [],
    settings: { ...base.settings, ...(r.settings ?? {}) },
    flags: { ...base.flags, ...(r.flags ?? {}) },
  };
  if (!merged.profile.id) merged.profile.id = base.profile.id;
  if (!merged.profile.inviteCode) merged.profile.inviteCode = inviteCodeFrom(merged.profile.id);
  if (!merged.skins.owned.includes(merged.skins.equipped)) merged.skins.equipped = 'puy';
  return merged;
}

let cache: SaveData | null = null;

export function loadSave(): SaveData {
  if (cache) return cache;
  // Every failure mode here - unreadable store, bad JSON, a save from a future
  // version - has to end with a playable game, never a crash on boot.
  try {
    const raw = getStorage().get(SAVE_KEY);
    cache = raw ? migrate(JSON.parse(raw)) : defaultSave();
  } catch {
    cache = defaultSave();
  }
  return cache;
}

export function writeSave(data: SaveData = loadSave()): void {
  cache = data;
  try {
    getStorage().set(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* progress is kept in memory for this session; the run still finishes */
  }
}

/** Apply a change and persist it in one call. */
export function updateSave(fn: (s: SaveData) => void): SaveData {
  const s = loadSave();
  fn(s);
  writeSave(s);
  return s;
}

export function resetSave(): SaveData {
  try {
    getStorage().remove(SAVE_KEY);
  } catch {
    /* ignore: the defaults below are what matters */
  }
  cache = defaultSave();
  writeSave(cache);
  return cache;
}

/** Test seam: drop the in-process cache. */
export function clearSaveCache(): void {
  cache = null;
}
