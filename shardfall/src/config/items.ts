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
  | 'crystalshot' | 'slowwater' | 'twinguns' | 'comborun'
  // The four that stack. See STACKING below.
  | 'overheart' | 'bigmag' | 'richvein' | 'deepdive';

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
  /**
   * Can be taken again, every time it is offered.
   *
   * The other sixteen are switches: taking `blastdirt` twice does nothing, so
   * `drawOffer` removes them from the pool once taken. Sixteen switches and one
   * card per zone means the pool is empty at zone 17 — which is exactly where
   * the owner found it: four screenshots, zones 17 to 20, every rest room
   * showing "เลือกแล้ว" with nothing under it. The one progression system in
   * the game quietly stopped at 1,920 m and he was at 2,400.
   *
   * More switches would only move the wall. These four are numbers instead, so
   * they can be offered forever and the deep game has something to build.
   */
  repeat?: boolean;
  /** How much of it one card gives. Read by `Run.applyUpgrade`. */
  step?: number;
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
 *
 * Every row must move a number the player can see it move. That is not a
 * presentation note: the shop had three rows whose effects were all invisible
 * from inside the rest room — the magazine, the shield count, and a heart
 * bought at full hearts that banks toward a bigger bar — and the owner pressed
 * them, saw nothing change, and reported the shop as unclickable. It was
 * selling; it just never said so. `Run.stockHave` is what each row reads.
 */
export type StockId = 'heart' | 'battery' | 'shield' | 'bomb';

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
  /*
   * The fourth thing, which this comment claimed existed for a long time
   * before it did.
   *
   * It sells a charge of the `pocketbomb` power rather than a new mechanic:
   * the bomb, the rule that spends it on landing and the blast are all
   * already in the game, so the stall is a way to BUY one instead of hoping
   * a pod drops one. Cheapest on the shelf because it is the only row that
   * buys a single moment rather than something the whole zone is played with.
   */
  { id: 'bomb', name: 'shop.bomb.name', desc: 'shop.bomb.desc', base: 20, perZone: 1.28 },
];

/*
 * The four that stack, and why these four.
 *
 * A repeatable upgrade has to be a number the run can absorb without breaking:
 * hearts stop at `T.HEARTS_MAX`, the magazine and the payout have no ceiling
 * but scale gently, and the water slows toward a floor it never crosses. A
 * repeatable switch would be a dead card; a repeatable rule would be a
 * different game every time you took it.
 *
 * They are also, deliberately, the four things a LONG run runs out of. That is
 * what makes them the right answer to "ห้องพักไม่มีบัฟให้เลือก" rather than just
 * a way to keep the list non-empty: at zone 20 the interesting question is
 * whether to take another heart or another 30% on every crystal, and that is a
 * question the game did not previously ask at all.
 */
const STACKING: Upgrade[] = [
  { id: 'overheart', name: 'up.overheart.name', desc: 'up.overheart.desc', repeat: true, step: 1 },
  { id: 'bigmag', name: 'up.bigmag.name', desc: 'up.bigmag.desc', repeat: true, step: 2 },
  { id: 'richvein', name: 'up.richvein.name', desc: 'up.richvein.desc', repeat: true, step: 0.3 },
  { id: 'deepdive', name: 'up.deepdive.name', desc: 'up.deepdive.desc', repeat: true, step: 0.1 },
];

UPGRADES.push(...STACKING);

/*
 * Every card, including the four above. This used to sit next to `UPGRADES`
 * and was built BEFORE the stacking four were pushed, so it quietly listed
 * sixteen cards in a game with twenty — the evolution table's own test was
 * the first thing to ask it for `deepdive` and be told no such card existed.
 */
export const UPGRADE_IDS = UPGRADES.map((u) => u.id);

/** The ones that can come round again, for `Run.drawOffer`. */
export const REPEATABLE: UpgradeId[] = STACKING.map((u) => u.id);

/**
 * Where a price stops compounding.
 *
 * `base * perZone^zone` is fine for eight zones and absurd for twenty: geometric
 * growth against an income that rises roughly with depth means the shop is
 * affordable early, tight in the middle, and impossible for good. Measured at
 * zone 20 a shield cost 33,467 crystals and the owner's screenshot showed him
 * holding 2,639 — he reported it as "ร้านค้าก็ซื้อของไม่ได้", which it was.
 *
 * So the curve compounds for eight zones, which is the stretch where getting
 * dearer means something, and then rises in a straight line. At zone 20 a heart
 * is 649 rather than 12,128; at zone 30 it is 913. Still climbing, still worth
 * spending crystals on, and never again out of reach of a run that earned them.
 */
const PRICE_CAP_ZONE = 8;
/** How much each zone past the cap adds, as a fraction of the capped price. */
const PRICE_CREEP = 0.08;

/** The zone multiplier both the stalls and the gun rack are priced by. */
function zoneMultiplier(perZone: number, zone: number): number {
  const z = Math.max(0, zone);
  const capped = Math.pow(perZone, Math.min(z, PRICE_CAP_ZONE));
  return z <= PRICE_CAP_ZONE ? capped : capped * (1 + (z - PRICE_CAP_ZONE) * PRICE_CREEP);
}

/** What one costs in a given zone, after any discount the run has earned. */
export function priceOf(item: StockItem, zone: number, discount = 0): number {
  const raw = item.base * zoneMultiplier(item.perZone, zone);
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
  const raw = GUN_RACK.base * zoneMultiplier(GUN_RACK.perZone, zone);
  return Math.max(1, Math.round(raw * (1 - discount)));
}

/*
 * Evolutions: what two cards do together that neither does alone.
 *
 * The deep game's problem, measured in docs/RESEARCH.md section 6: the switch
 * pool runs dry around zone 17, and from there a run is "every switch on" and
 * nothing more — the twenty cards had no pair anywhere in Run.ts that read
 * each other. Vampire Survivors' answer is the evolution: hold the two right
 * things and a third thing exists. It gives a rest room a goal past the point
 * where it has run out of new cards, and it costs no new system — a pair is a
 * derived fact about the cards already held, not a card of its own.
 *
 * Two rules keep it honest. Each evolution must CHANGE HOW THE RUN PLAYS
 * (GDD section 4.3), same as the cards it comes from — "casings +50%" was on
 * the list and came off it. And at least one pair must be completable with a
 * stacking card, or evolutions would only ever happen BEFORE zone 17, which
 * is exactly not the deep game: `tidebreak` is that pair.
 */
export type EvolutionId =
  | 'crystalblast' | 'twindrone' | 'spikeblast' | 'blastchain' | 'bounty' | 'tidebreak';

export interface Evolution {
  id: EvolutionId;
  /** The two cards that make it. Order does not matter. */
  pair: [UpgradeId, UpgradeId];
  name: string;
  desc: string;
}

export const EVOLUTIONS: Evolution[] = [
  // Dirt shots blow a five-by-five instead of three while the run is carrying
  // crystals: the same threshold crystalshot already charges the gun at.
  { id: 'crystalblast', pair: ['blastdirt', 'crystalshot'], name: 'evo.crystalblast.name', desc: 'evo.crystalblast.desc' },
  // The drone fires the second gun's pattern instead of a single round.
  { id: 'twindrone', pair: ['drone', 'twinguns'], name: 'evo.twindrone.name', desc: 'evo.twindrone.desc' },
  // A spike-armour kill goes off like a stomp: walking into things is an attack.
  { id: 'spikeblast', pair: ['spikearmor', 'stompblast'], name: 'evo.spikeblast.name', desc: 'evo.spikeblast.desc' },
  // A blast-jump re-arms the one landing that does not break the chain.
  { id: 'blastchain', pair: ['jumpblast', 'comborun'], name: 'evo.blastchain.name', desc: 'evo.blastchain.desc' },
  // Every corpse leaves a crystal behind to go and pick up.
  { id: 'bounty', pair: ['bloodmoney', 'collector'], name: 'evo.bounty.name', desc: 'evo.bounty.desc' },
  // A boss kill shoves the water back up the shaft.
  { id: 'tidebreak', pair: ['slowwater', 'deepdive'], name: 'evo.tidebreak.name', desc: 'evo.tidebreak.desc' },
];

export function evolutionOf(id: EvolutionId): Evolution {
  const e = EVOLUTIONS.find((x) => x.id === id);
  if (!e) throw new Error(`unknown evolution: ${id}`);
  return e;
}

/** The evolution this card belongs to, if any, and the card it pairs with. */
export function pairOf(id: UpgradeId): { evo: Evolution; partner: UpgradeId } | null {
  for (const evo of EVOLUTIONS) {
    if (evo.pair[0] === id) return { evo, partner: evo.pair[1] };
    if (evo.pair[1] === id) return { evo, partner: evo.pair[0] };
  }
  return null;
}

/** How many cards a rest room offers. GDD: one of three, like Downwell. */
export const UPGRADE_CHOICES = 3;
