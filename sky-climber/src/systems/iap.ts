import { PRODUCTS, productById, type Product } from '@/config/products';
import { loadSave, updateSave, type SaveData } from '@/systems/save';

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
export function grant(save: SaveData, product: Product): void {
  if (product.gems) save.gems += product.gems;
  if (product.coins) save.coins += product.coins;
  if (product.noAds) save.entitlements.noAds = true;
  for (const skin of product.skins ?? []) {
    if (!save.skins.owned.includes(skin)) save.skins.owned.push(skin);
  }
  if (product.id === 'sky.starter') save.entitlements.starterPack = true;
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

export { PRODUCTS };
