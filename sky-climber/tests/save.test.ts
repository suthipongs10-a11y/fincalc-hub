import { beforeEach, describe, expect, it } from 'vitest';
import {
  SAVE_KEY,
  clearSaveCache,
  defaultSave,
  inviteCodeFrom,
  loadSave,
  resetSave,
  updateSave,
  writeSave,
} from '@/systems/save';
import { MemoryStorage, setStorage } from '@/systems/storage';

let store: MemoryStorage;

beforeEach(() => {
  store = new MemoryStorage();
  setStorage(store);
  clearSaveCache();
});

describe('save round-trip', () => {
  it('persists and reloads', () => {
    updateSave((s) => {
      s.coins = 123;
      s.best.infinity = 456;
    });
    clearSaveCache();
    const loaded = loadSave();
    expect(loaded.coins).toBe(123);
    expect(loaded.best.infinity).toBe(456);
  });

  it('falls back to defaults when the stored value is corrupt', () => {
    store.set(SAVE_KEY, '{not json');
    expect(loadSave().coins).toBe(0);
  });

  it('fills in fields missing from an older save instead of crashing', () => {
    store.set(SAVE_KEY, JSON.stringify({ version: 1, coins: 50 }));
    const s = loadSave();
    expect(s.coins).toBe(50);
    expect(s.settings.lang).toBe('th');
    expect(s.skins.owned).toContain('puy');
    expect(s.profile.id).toBeTruthy();
    expect(s.inventory.hearts).toBe(0);
  });

  it('repairs an equipped skin the player does not own', () => {
    store.set(SAVE_KEY, JSON.stringify({ skins: { owned: ['puy'], equipped: 'astro' } }));
    expect(loadSave().skins.equipped).toBe('puy');
  });

  it('survives a storage backend that throws', () => {
    setStorage({
      get() {
        throw new Error('blocked');
      },
      set() {
        throw new Error('blocked');
      },
      remove() {
        throw new Error('blocked');
      },
    });
    clearSaveCache();
    // A blocked store must not stop the game from booting.
    expect(() => loadSave()).not.toThrow();
    expect(loadSave().coins).toBe(0);
    expect(() => updateSave((s) => { s.coins = 5; })).not.toThrow();
  });
});

describe('reset', () => {
  it('clears progress but still yields a usable save', () => {
    setStorage(store);
    clearSaveCache();
    updateSave((s) => {
      s.coins = 999;
    });
    const fresh = resetSave();
    expect(fresh.coins).toBe(0);
    expect(fresh.profile.inviteCode).toHaveLength(6);
  });
});

describe('invite codes', () => {
  it('is stable for an id and uses an unambiguous alphabet', () => {
    const a = inviteCodeFrom('abc123');
    expect(inviteCodeFrom('abc123')).toBe(a);
    expect(a).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  });

  it('differs between players', () => {
    const codes = new Set(Array.from({ length: 50 }, () => defaultSave().profile.inviteCode));
    expect(codes.size).toBeGreaterThan(40);
  });
});

describe('writeSave', () => {
  it('writes the exact object it was handed', () => {
    const s = defaultSave();
    s.coins = 7;
    writeSave(s);
    clearSaveCache();
    expect(loadSave().coins).toBe(7);
  });
});
