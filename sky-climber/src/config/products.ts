/**
 * Cash shop catalogue — RESEARCH.md §2.4.
 *
 * Store ids are the contract with App Store Connect and Play Console, so they
 * are declared here once and never derived. Prices are display strings only:
 * the real price always comes from the store at runtime, because it is
 * localised and can change without an app update.
 */

export type ProductKind = 'gems' | 'entitlement' | 'bundle';

export interface Product {
  /** Store product id. Keep stable forever once published. */
  id: string;
  kind: ProductKind;
  nameKey: string;
  descKey: string;
  /** Fallback display price; the store's localised price wins when available. */
  price: string;
  /** Gems granted on purchase. */
  gems?: number;
  /** Coins granted on purchase. */
  coins?: number;
  /** Skin ids granted on purchase. */
  skins?: string[];
  /** Removes interstitials permanently. */
  noAds?: boolean;
  /** Can only be bought once. */
  once?: boolean;
  /** Marks the one-off starter bundle, so the kit sets that entitlement. */
  starterPack?: boolean;
  /** Percentage flagged as a deal, for the badge. */
  bonus?: number;
  /** Highlighted as the recommended tier. */
  featured?: boolean;
}

export const PRODUCTS: Product[] = [
  {
    id: 'sky.noads',
    kind: 'entitlement',
    nameKey: 'iap.noAds',
    descKey: 'iap.noAdsDesc',
    price: '฿99',
    noAds: true,
    once: true,
    featured: true,
  },
  {
    id: 'sky.starter',
    kind: 'bundle',
    nameKey: 'iap.starter',
    descKey: 'iap.starterDesc',
    price: '฿69',
    gems: 120,
    coins: 800,
    skins: ['climber'],
    starterPack: true,
    once: true,
    bonus: 60,
  },
  { id: 'sky.gems.100', kind: 'gems', nameKey: 'iap.gems100', descKey: 'iap.gemsDesc', price: '฿35', gems: 100 },
  { id: 'sky.gems.320', kind: 'gems', nameKey: 'iap.gems320', descKey: 'iap.gemsDesc', price: '฿99', gems: 320, bonus: 7 },
  { id: 'sky.gems.900', kind: 'gems', nameKey: 'iap.gems900', descKey: 'iap.gemsDesc', price: '฿249', gems: 900, bonus: 20, featured: true },
  { id: 'sky.gems.2000', kind: 'gems', nameKey: 'iap.gems2000', descKey: 'iap.gemsDesc', price: '฿499', gems: 2000, bonus: 33 },
  {
    id: 'sky.pass',
    kind: 'entitlement',
    nameKey: 'iap.pass',
    descKey: 'iap.passDesc',
    price: '฿129',
    once: false,
  },
];

export function productById(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}

/** Gem price of a premium skin, used by the shop's skin tab. */
export const SKIN_GEM_PRICE = 180;
