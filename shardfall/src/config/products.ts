/**
 * The cash shop catalogue.
 *
 * Store ids are the contract with App Store Connect and Play Console: they are
 * declared here once, never derived, and never changed after a build ships.
 * Prices are display fallbacks only — the real one always comes from the store
 * at runtime, because it is localised and can change without an app update.
 *
 * What is NOT in here is the point of it. CLAUDE.md section 1: money buys
 * crystals, and crystals buy a look or a continue. Nothing on this list makes
 * the digger faster, tougher, or better armed, and nothing unlocks a gun that
 * out-damages a gun you find in the shaft. The balance of this game is measured
 * by a bot against a stall rate and a depth curve; a purchase that moved either
 * would make every one of those measurements a statement about a wallet.
 */

export type ProductKind = 'crystals' | 'entitlement' | 'bundle';

export interface Product {
  /** Store product id. Keep stable forever once published. */
  id: string;
  kind: ProductKind;
  /** i18n keys. */
  name: string;
  blurb: string;
  /** Fallback display price; the store's localised price wins when available. */
  price: string;
  /** Crystals granted. The kit calls its soft currency `coins`. */
  coins?: number;
  /** Skin ids granted. */
  skins?: string[];
  /** Removes interstitials permanently. */
  noAds?: boolean;
  /** Can only be bought once. */
  once?: boolean;
  /** Marks the one-off starter bundle so the kit sets that entitlement. */
  starterPack?: boolean;
  /** Extra crystals over the straight-line rate, as a percentage, for a badge. */
  bonus?: number;
  /** The one tier the shop recommends. */
  featured?: boolean;
}

/**
 * Crystal packs price at roughly 4 baht per 100 crystals at the small end and
 * improve with size, which is the shape every store on the platform uses. A
 * skin costs 400-1000, so the smallest pack is about one skin: the first thing
 * a paying player buys should finish something rather than start a second
 * purchase.
 */
export const PRODUCTS: Product[] = [
  {
    id: 'shardfall.noads',
    kind: 'entitlement',
    name: 'iap.noAds',
    blurb: 'iap.noAds.blurb',
    price: '฿99',
    noAds: true,
    once: true,
    featured: true,
  },
  {
    id: 'shardfall.starter',
    kind: 'bundle',
    name: 'iap.starter',
    blurb: 'iap.starter.blurb',
    price: '฿69',
    coins: 1200,
    skins: ['gold'],
    starterPack: true,
    once: true,
    bonus: 60,
  },
  {
    id: 'shardfall.crystals1',
    kind: 'crystals',
    name: 'iap.crystals1',
    blurb: 'iap.crystals1.blurb',
    price: '฿19',
    coins: 500,
  },
  {
    id: 'shardfall.crystals2',
    kind: 'crystals',
    name: 'iap.crystals2',
    blurb: 'iap.crystals2.blurb',
    price: '฿59',
    coins: 1800,
    bonus: 20,
  },
  {
    id: 'shardfall.crystals3',
    kind: 'crystals',
    name: 'iap.crystals3',
    blurb: 'iap.crystals3.blurb',
    price: '฿199',
    coins: 7000,
    bonus: 40,
  },
];

export function productById(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}
