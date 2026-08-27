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

let instance: Storage | null = null;

export function getStorage(): Storage {
  if (!instance) {
    instance = typeof globalThis.localStorage !== 'undefined' ? new WebStorage() : new MemoryStorage();
  }
  return instance;
}

/** Test seam. */
export function setStorage(s: Storage): void {
  instance = s;
}
