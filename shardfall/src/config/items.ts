/**
 * What a run can pick up along the way.
 *
 * GDD section 4.3 sets one rule for the sixteen upgrades and it is the only
 * one that matters: each must CHANGE HOW THE RUN PLAYS, not add a percentage.
 * "+8% damage" is a number the player never feels; "dirt you shoot explodes in
 * a three-by-three" changes what digging is. Every entry below is checked
 * against that rule by a test, which can at least catch the lazy ones — an
 * upgrade whose only effect is a multiplier has to say so.
 *
 * Upgrades last one run. That is what makes each descent different, and it is
 * why none of them can be bought with money (CLAUDE.md section 1).
 */

export type UpgradeId =
  | 'blastdirt' | 'stompblast' | 'casings' | 'crystalammo'
  | 'drone' | 'jumpblast' | 'rockproof' | 'collector'
  | 'regular' | 'bloodmoney' | 'spikearmor' | 'oreeye'
  | 'crystalshot' | 'slowwater' | 'twinguns' | 'comborun';

export interface Upgrade {
  id: UpgradeId;
  /** i18n keys for the card. */
  name: string;
  desc: string;
  /**
   * What it costs the player. Every upgrade that is strictly good makes the
   * choice between three cards trivial, so several of these take something
   * away — GDD's own examples do the same.
   */
  tradeoff?: string;
}

export const UPGRADES: Upgrade[] = [
  { id: 'blastdirt', name: 'up.blastdirt.name', desc: 'up.blastdirt.desc' },
  { id: 'stompblast', name: 'up.stompblast.name', desc: 'up.stompblast.desc' },
  { id: 'casings', name: 'up.casings.name', desc: 'up.casings.desc' },
  { id: 'crystalammo', name: 'up.crystalammo.name', desc: 'up.crystalammo.desc' },
  { id: 'drone', name: 'up.drone.name', desc: 'up.drone.desc' },
  { id: 'jumpblast', name: 'up.jumpblast.name', desc: 'up.jumpblast.desc' },
  { id: 'rockproof', name: 'up.rockproof.name', desc: 'up.rockproof.desc' },
  {
    id: 'collector', name: 'up.collector.name', desc: 'up.collector.desc',
    tradeoff: 'up.collector.cost',
  },
  // Not "rest rooms more often": see ZONE.restDiscount for why that one
  // cannot exist. This buys what it would have bought.
  { id: 'regular', name: 'up.regular.name', desc: 'up.regular.desc' },
  { id: 'bloodmoney', name: 'up.bloodmoney.name', desc: 'up.bloodmoney.desc' },
  { id: 'spikearmor', name: 'up.spikearmor.name', desc: 'up.spikearmor.desc' },
  { id: 'oreeye', name: 'up.oreeye.name', desc: 'up.oreeye.desc' },
  { id: 'crystalshot', name: 'up.crystalshot.name', desc: 'up.crystalshot.desc' },
  { id: 'slowwater', name: 'up.slowwater.name', desc: 'up.slowwater.desc' },
  { id: 'twinguns', name: 'up.twinguns.name', desc: 'up.twinguns.desc' },
  { id: 'comborun', name: 'up.comborun.name', desc: 'up.comborun.desc' },
];

export const UPGRADE_IDS = UPGRADES.map((u) => u.id);

export function upgradeOf(id: UpgradeId): Upgrade {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u) throw new Error(`unknown upgrade: ${id}`);
  return u;
}

/**
 * The rest-room shop.
 *
 * Four things, all consumable, all about surviving the next zone rather than
 * about power. Prices climb per zone so crystals never stop being worth
 * picking up — GDD section 4.3.
 */
export type StockId = 'heart' | 'battery' | 'shield';

export interface StockItem {
  id: StockId;
  name: string;
  desc: string;
  /** Price in the first zone. */
  base: number;
  /** Multiplied by this for each zone deeper. */
  perZone: number;
}

export const STOCK: StockItem[] = [
  { id: 'heart', name: 'shop.heart.name', desc: 'shop.heart.desc', base: 30, perZone: 1.35 },
  { id: 'battery', name: 'shop.battery.name', desc: 'shop.battery.desc', base: 25, perZone: 1.3 },
  { id: 'shield', name: 'shop.shield.name', desc: 'shop.shield.desc', base: 40, perZone: 1.4 },
];

/** What one costs in a given zone, after any discount the run has earned. */
export function priceOf(item: StockItem, zone: number, discount = 0): number {
  const raw = item.base * Math.pow(item.perZone, Math.max(0, zone));
  return Math.max(1, Math.round(raw * (1 - discount)));
}

/**
 * What a gun off the rack costs, before any discount the run has earned.
 *
 * Dearer than the random swap it replaces (20) because it is a different
 * offer: that one sold you a gun, this one sells you *the* gun. Picking the
 * auger because the floor below is one narrow gap, or the grenade because a
 * boss is next, is a decision — and a decision priced like a lottery ticket is
 * a decision nobody weighs.
 *
 * It also has to answer "where do I get the new guns", which pods alone
 * answered badly: a gun that turns up in 11% of ? boxes is a gun most players
 * never meet.
 */
export const GUN_RACK = { base: 45, perZone: 1.3 };

export function gunPriceOf(zone: number, discount = 0): number {
  const raw = GUN_RACK.base * Math.pow(GUN_RACK.perZone, Math.max(0, zone));
  return Math.max(1, Math.round(raw * (1 - discount)));
}

/** How many cards a rest room offers. GDD: one of three, like Downwell. */
export const UPGRADE_CHOICES = 3;
