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
  aura: { id: 'aura', nameKey: 'item.aura', color: 0x64dfdf, weight: 18 },
  scope: { id: 'scope', nameKey: 'item.scope', color: 0xb388ff, weight: 14 },
  slow: { id: 'slow', nameKey: 'item.slow', color: 0x8ecae6, weight: 12 },
  rocket: { id: 'rocket', nameKey: 'item.rocket', color: 0xff6b35, weight: 12 },
  // The flight kit carries the top half of the game, so it is common on
  // purpose — a toy you meet twice a run teaches nothing.
  wings: { id: 'wings', nameKey: 'item.wings', color: 0xa8e6ff, weight: 22 },
  balloon: { id: 'balloon', nameKey: 'item.balloon', color: 0xff8fab, weight: 20 },
};

/**
 * What a `?` box drops, by player state — GDD §4.2.
 * Returns a weighted table; the caller rolls it with the run's seeded RNG so
 * daily-challenge runs stay identical for everyone.
 */
export function boxTable(
  level: number,
  maxLevel: number,
  power: 'none' | 'chili' | 'feather',
  hearts: number,
  maxHearts: number
): Array<{ item: ItemKind; weight: number }> {
  // Below halfway the box almost always grows you: falling behind on size is
  // what makes a run spiral, so the box is the way back up.
  if (level <= Math.ceil(maxLevel / 2)) {
    return [
      { item: 'mushroom', weight: 50 },
      { item: 'aura', weight: 16 },
      { item: 'rocket', weight: 8 },
      // Behind on size usually means behind on height too, and wings are the
      // fastest way back into the run.
      { item: 'wings', weight: 16 },
      { item: 'balloon', weight: 10 },
    ];
  }
  if (power === 'none') {
    return [
      { item: 'chili', weight: 26 },
      { item: 'feather', weight: 26 },
      { item: 'magnet', weight: 14 },
      { item: 'aura', weight: 14 },
      { item: 'scope', weight: 12 },
      { item: 'mushroom', weight: 8 },
      { item: 'wings', weight: 18 },
      { item: 'balloon', weight: 14 },
    ];
  }
  if (hearts < maxHearts) {
    return [
      { item: 'heart', weight: 24 },
      { item: 'orb', weight: 14 },
      { item: 'aura', weight: 14 },
      { item: 'scope', weight: 12 },
      { item: 'slow', weight: 10 },
      { item: 'magnet', weight: 10 },
      { item: 'fruit', weight: 16 },
    ];
  }
  return [
    { item: 'orb', weight: 16 },
    { item: 'aura', weight: 16 },
    { item: 'scope', weight: 14 },
    { item: 'slow', weight: 12 },
    { item: 'rocket', weight: 10 },
    { item: 'magnet', weight: 12 },
    { item: 'fruit', weight: 20 },
  ];
}

/** Coins granted when a `fruit` entry is rolled out of a `?` box (not a plain pickup). */
export const BOX_FRUIT_COINS = 10;
/** Coins granted when a redundant mushroom/heart is collected at max state. */
export const REDUNDANT_MUSHROOM_COINS = 10;
export const REDUNDANT_HEART_COINS = 25;
