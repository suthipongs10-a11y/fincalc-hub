import type { ItemKind } from '@/sim/types';

export interface ItemDef {
  id: ItemKind;
  nameKey: string;
  color: number;
  /** Weight used when a `?` box or platform drop rolls an item. */
  weight: number;
}

/** Item table — GDD §4. */
export const ITEMS: Record<ItemKind, ItemDef> = {
  mushroom: { id: 'mushroom', nameKey: 'item.mushroom', color: 0xe94f37, weight: 30 },
  chili: { id: 'chili', nameKey: 'item.chili', color: 0xff5714, weight: 20 },
  feather: { id: 'feather', nameKey: 'item.feather', color: 0x4ecdc4, weight: 20 },
  orb: { id: 'orb', nameKey: 'item.orb', color: 0xffd60a, weight: 10 },
  heart: { id: 'heart', nameKey: 'item.heart', color: 0xff4d6d, weight: 10 },
  fruit: { id: 'fruit', nameKey: 'item.fruit', color: 0xffb703, weight: 0 },
  magnet: { id: 'magnet', nameKey: 'item.magnet', color: 0xef476f, weight: 15 },
};

/**
 * What a `?` box drops, by player state — GDD §4.2.
 * Returns a weighted table; the caller rolls it with the run's seeded RNG so
 * daily-challenge runs stay identical for everyone.
 */
export function boxTable(
  size: 'small' | 'big',
  power: 'none' | 'chili' | 'feather',
  hearts: number,
  maxHearts: number
): Array<{ item: ItemKind; weight: number }> {
  if (size === 'small') return [{ item: 'mushroom', weight: 100 }];
  if (power === 'none') {
    return [
      { item: 'chili', weight: 40 },
      { item: 'feather', weight: 40 },
      { item: 'magnet', weight: 20 },
    ];
  }
  if (hearts < maxHearts) {
    return [
      { item: 'heart', weight: 35 },
      { item: 'orb', weight: 20 },
      { item: 'magnet', weight: 15 },
      { item: 'fruit', weight: 30 },
    ];
  }
  return [
    { item: 'orb', weight: 25 },
    { item: 'magnet', weight: 20 },
    { item: 'fruit', weight: 55 },
  ];
}

/** Coins granted when a `fruit` entry is rolled out of a `?` box (not a plain pickup). */
export const BOX_FRUIT_COINS = 10;
/** Coins granted when a redundant mushroom/heart is collected at max state. */
export const REDUNDANT_MUSHROOM_COINS = 10;
export const REDUNDANT_HEART_COINS = 25;
