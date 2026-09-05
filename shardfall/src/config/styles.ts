/**
 * Styles: five ways to play the same shaft.
 *
 * GDD section 8.1, and Downwell's own replay engine: a style changes the RULES
 * of a run, not its numbers — start tougher but never improve, fall slower but
 * earn less, find nothing but guns. Unlocked by metres descended across every
 * run, which is the one number the save already keeps that says "you have
 * played a lot", and the reason to play a lot once the standard rules are
 * familiar.
 *
 * Each field is a rule `Run` reads in one place; a style is a row of them. No
 * style adds a system — the fall cap is the wings' cap, the drop change is one
 * word in `dropFrom`, the missing cards are an empty offer.
 */
export type StyleId = 'standard' | 'ironclad' | 'floater' | 'gunsmith' | 'glass';

export interface Style {
  id: StyleId;
  /** i18n keys. */
  name: string;
  desc: string;
  /** Metres descended across all runs before it can be picked. 0 is always. */
  unlockM: number;
  /** Start with this many hearts instead of `T.HEARTS_START`. */
  hearts?: number;
  /** Extra rounds in every magazine, for the whole run. */
  ammoBonus?: number;
  /** No upgrade cards: the rest room offers none and endless drifts none. */
  noUpgrades?: boolean;
  /** A cap on falling speed, as a fraction of `T.FALL_MAX`. */
  fall?: number;
  /** Every crystal earned is multiplied by this. */
  gems?: number;
  /** Everything a block drops that is not a crystal is a gun. */
  gunsOnly?: boolean;
}

export const STYLES: Style[] = [
  { id: 'standard', name: 'style.standard.name', desc: 'style.standard.desc', unlockM: 0 },
  // Tougher and static: five hearts, and the run you start with is the run
  // you finish with. The shop still sells.
  { id: 'ironclad', name: 'style.ironclad.name', desc: 'style.ironclad.desc', unlockM: 3000, hearts: 5, noUpgrades: true },
  // More time to read the shaft, paid for in crystals.
  { id: 'floater', name: 'style.floater.name', desc: 'style.floater.desc', unlockM: 6000, fall: 0.7, gems: 0.7 },
  // Drowning in guns and healed by nothing: a block drops a gun or a crystal.
  { id: 'gunsmith', name: 'style.gunsmith.name', desc: 'style.gunsmith.desc', unlockM: 10000, gunsOnly: true },
  // Twelve rounds and two hearts.
  { id: 'glass', name: 'style.glass.name', desc: 'style.glass.desc', unlockM: 15000, hearts: 2, ammoBonus: 4 },
];

export const DEFAULT_STYLE: StyleId = 'standard';

export function styleOf(id: StyleId): Style {
  const s = STYLES.find((x) => x.id === id);
  if (!s) throw new Error(`unknown style: ${id}`);
  return s;
}

export function isStyleId(id: unknown): id is StyleId {
  return typeof id === 'string' && STYLES.some((s) => s.id === id);
}

/** Which styles this many metres have opened. */
export function unlockedStyles(totalDepthM: number): StyleId[] {
  return STYLES.filter((s) => s.unlockM <= totalDepthM).map((s) => s.id);
}

/** The next style still locked at this depth, if any. */
export function nextStyle(totalDepthM: number): Style | null {
  return STYLES.find((s) => s.unlockM > totalDepthM) ?? null;
}
