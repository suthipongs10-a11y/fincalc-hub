/**
 * Key/value storage behind an interface.
 *
 * On the web this is localStorage; under Capacitor it becomes the Preferences
 * plugin. Nothing above this file knows which, so adding the native path later
 * is one new class and one line in `getStorage()`.
 */
export interface Storage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

class WebStorage implements Storage {
  get(key: string): string | null {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      // Private mode and blocked site-data both throw here; a missing save is
      // recoverable, a crash on boot is not.
      return null;
    }
  }
  set(key: string, value: string): void {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* quota or blocked storage: the run still plays, it just will not persist */
    }
  }
  remove(key: string): void {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

/** In-memory fallback so tests and SSR-ish contexts never touch a real store. */
export class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  set(key: string, value: string): void {
    this.map.set(key, value);
  }
  remove(key: string): void {
    this.map.delete(key);
  }
}

/**
 * Capacitor Preferences, mirrored into memory.
 *
 * The plugin's API is async but every caller here is synchronous, so the store
 * is read once at startup into a cache and writes are fired off in the
 * background. That keeps `loadSave()` synchronous - which is what lets the boot
 * path stay simple - while still persisting to native storage.
 */
class CapacitorStorage implements Storage {
  private cache = new Map<string, string>();

  constructor(private plugin: PreferencesPlugin) {}

  static async tryCreate(): Promise<CapacitorStorage | null> {
    const cap = (globalThis as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
      .Capacitor;
    if (!cap?.isNativePlatform?.()) return null;
    try {
      // The specifier is widened to `string` on purpose: the package is only
      // installed for native builds, so neither the type checker nor the web
      // bundler may try to resolve it.
      const spec: string = '@capacitor/preferences';
      const mod = (await import(/* @vite-ignore */ spec)) as { Preferences: PreferencesPlugin };
      const store = new CapacitorStorage(mod.Preferences);
      await store.hydrate();
      return store;
    } catch {
      return null;
    }
  }

  private async hydrate(): Promise<void> {
    const { keys } = await this.plugin.keys();
    for (const key of keys) {
      const { value } = await this.plugin.get({ key });
      if (value !== null && value !== undefined) this.cache.set(key, value);
    }
  }

  get(key: string): string | null {
    return this.cache.get(key) ?? null;
  }
  set(key: string, value: string): void {
    this.cache.set(key, value);
    void this.plugin.set({ key, value }).catch(() => {});
  }
  remove(key: string): void {
    this.cache.delete(key);
    void this.plugin.remove({ key }).catch(() => {});
  }
}

interface PreferencesPlugin {
  get(o: { key: string }): Promise<{ value: string | null }>;
  set(o: { key: string; value: string }): Promise<void>;
  remove(o: { key: string }): Promise<void>;
  keys(): Promise<{ keys: string[] }>;
}

let instance: Storage | null = null;

export function getStorage(): Storage {
  if (!instance) {
    instance = typeof globalThis.localStorage !== 'undefined' ? new WebStorage() : new MemoryStorage();
  }
  return instance;
}

/** Test seam, and how the native adapter installs itself at boot. */
export function setStorage(s: Storage): void {
  instance = s;
}

/**
 * Upgrade to native storage when running under Capacitor. Call once at boot,
 * before the first save read. A no-op on the web.
 */
export async function initNativeStorage(): Promise<boolean> {
  const native = await CapacitorStorage.tryCreate();
  if (!native) return false;
  instance = native;
  return true;
}
