import { loadSave, updateSave, type KitSave } from '@kit/core/save';

/**
 * The minimum a product must declare for the kit to grant it.
 *
 * A game's own catalogue extends this with whatever else it sells — skins,
 * characters, level packs — and supplies `applyExtra` to grant those. The kit
 * deliberately knows nothing about them: the moment it did, it stopped
 * compiling outside the one game it was written in.
 */
export interface KitProduct {
  /** Store product id. Keep stable forever once published. */
  id: string;
  gems?: number;
  coins?: number;
  noAds?: boolean;
  /** Marks the one-off starter bundle, if the game sells one. */
  starterPack?: boolean;
  /** Non-consumable: buying it twice is refused rather than granted twice. */
  once?: boolean;
}

let catalogue: KitProduct[] = [];
let applyExtra: ((save: KitSave, product: KitProduct) => void) | undefined;

/** Register the game's catalogue at boot. */
export function configureIap<P extends KitProduct>(opts: {
  products: P[];
  /** Grant anything the kit cannot know about, e.g. a skin. */
  applyExtra?: (save: KitSave, product: P) => void;
}): void {
  catalogue = opts.products;
  applyExtra = opts.applyExtra as ((s: KitSave, p: KitProduct) => void) | undefined;
}

export function allProducts(): KitProduct[] {
  return catalogue;
}

export function productById(id: string): KitProduct | undefined {
  return catalogue.find((p) => p.id === id);
}

/**
 * In-app purchases, behind a provider so the store SDK never leaks into a
 * screen — the same shape as the leaderboard and ads wrappers.
 *
 * The web build uses `MockPurchases`, which grants immediately and marks the
 * receipt as a sandbox one. That keeps the whole shop playable and testable
 * without a store account, and makes it obvious in the save data which
 * purchases were not real money.
 */

export interface PurchaseResult {
  ok: boolean;
  /** Store product id. */
  id: string;
  /** False when granted by the mock provider rather than a real transaction. */
  real: boolean;
  /** Set when the purchase failed or was cancelled. */
  error?: 'cancelled' | 'unavailable' | 'already-owned';
}

export interface PurchaseProvider {
  /** Localised prices from the store, keyed by product id. Empty when offline. */
  prices(): Promise<Record<string, string>>;
  purchase(id: string): Promise<PurchaseResult>;
  /** Product ids the account already owns, for a fresh install. */
  restore(): Promise<string[]>;
  readonly real: boolean;
}

class MockPurchases implements PurchaseProvider {
  readonly real = false;

  async prices(): Promise<Record<string, string>> {
    return {};
  }

  async purchase(id: string): Promise<PurchaseResult> {
    const product = productById(id);
    if (!product) return { ok: false, id, real: false, error: 'unavailable' };
    if (product.once && loadSave().purchases.includes(id)) {
      return { ok: false, id, real: false, error: 'already-owned' };
    }
    return { ok: true, id, real: false };
  }

  async restore(): Promise<string[]> {
    return loadSave().purchases;
  }
}

let provider: PurchaseProvider = new MockPurchases();

export function getPurchases(): PurchaseProvider {
  return provider;
}

/** Swap in the Capacitor store plugin when the app ships (Phase 6). */
export function setPurchases(p: PurchaseProvider): void {
  provider = p;
}

/**
 * Apply what a product grants. Split out from the provider so a restore, a
 * fresh purchase and a server-side grant all converge on one place.
 */
export function grant(save: KitSave, product: KitProduct): void {
  if (product.gems) save.gems += product.gems;
  if (product.coins) save.coins += product.coins;
  if (product.noAds) save.entitlements.noAds = true;
  if (product.starterPack) save.entitlements.starterPack = true;
  applyExtra?.(save, product);
  if (!save.purchases.includes(product.id)) save.purchases.push(product.id);
}

/** Buy a product and apply it. Returns the result for the UI to report. */
export async function buy(id: string): Promise<PurchaseResult> {
  const product = productById(id);
  if (!product) return { ok: false, id, real: false, error: 'unavailable' };
  const res = await getPurchases().purchase(id);
  if (!res.ok) return res;
  updateSave((s) => grant(s, product));
  return res;
}

/** Re-apply everything the account owns. Safe to call repeatedly. */
export async function restoreAll(): Promise<number> {
  const ids = await getPurchases().restore();
  let applied = 0;
  updateSave((s) => {
    for (const id of ids) {
      const product = productById(id);
      if (!product) continue;
      grant(s, product);
      applied++;
    }
  });
  return applied;
}

export function owned(id: string): boolean {
  return loadSave().purchases.includes(id);
}

