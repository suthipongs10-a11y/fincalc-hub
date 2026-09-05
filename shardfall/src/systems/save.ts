import { createSaveStore, useSaveStore, type KitSave } from '@kit/core/save';
import { DEFAULT_STYLE, isStyleId, styleOf } from '@/config/styles';
import { DEFAULT_SKIN, skinById, SKINS } from '@/config/skins';

/**
 * What Shardfall remembers between runs.
 *
 * The arcade kit owns the hard parts — the profile, currencies, login streak,
 * missions, season pass, entitlements, purchases, ad pacing, settings — and
 * every one of those is identical in any game of this shape. What is left here
 * is the short list of things that are about *digging*, and that list is short
 * on purpose: CLAUDE.md section 1 rules out permanent upgrades bought with
 * money, and a save with no progression numbers in it cannot grow one by
 * accident.
 *
 * `coins` is the kit's soft currency and it is the crystal you dig up. There is
 * deliberately no second premium currency: section 1 names crystals as the
 * thing money buys, and inventing a second token would be a system the GDD
 * never asked for — the rule for an uncovered choice is to take the one with
 * fewer systems and write the question down, which is question 22 in STATUS.md.
 */

export interface ShardfallSave {
  /** Deepest run ever, in metres. The number the whole game is about. */
  bestDepth: number;
  /** Runs finished, all time. */
  runs: number;
  /** Metres descended across every run. */
  totalDepth: number;
  /** Crystals dug across every run, before anything was spent. */
  totalCrystals: number;
  /** Skin ids owned. The free one is always in here. */
  skins: string[];
  /** The one being worn. */
  skin: string;
  /**
   * Continues taken, all time. A statistic, not a balance — what you may spend
   * is `freeContinues` and crystals.
   */
  continues: number;
  /**
   * Continues in hand, granted by the login streak and the season pass.
   *
   * Held separately from crystals so a gift is a gift: paying the crystal price
   * out of a granted token would mean the day-7 reward silently became "some
   * crystals", which is what days 1-6 already are.
   */
  freeContinues: number;
  /** The rules the next run is played under. GDD section 8.1. */
  style: string;
  /** The day of the last Daily Dive played, and how deep it went. One a day. */
  dailyDay: string;
  dailyDepth: number;
}

export type Save = KitSave & ShardfallSave;

export const SAVE_VERSION = 1;

export const store = createSaveStore<ShardfallSave>({
  key: 'shardfall.save',
  version: SAVE_VERSION,
  gameDefaults: () => ({
    bestDepth: 0,
    runs: 0,
    totalDepth: 0,
    totalCrystals: 0,
    skins: [DEFAULT_SKIN],
    skin: DEFAULT_SKIN,
    continues: 0,
    freeContinues: 0,
    style: DEFAULT_STYLE,
    dailyDay: '',
    dailyDepth: 0,
  }),
  /*
   * Repair, not validation. A save that arrives wrong must end with a playable
   * game rather than a crash on boot: a skin removed in a later build, a list
   * that came back as something other than an array, a negative best depth
   * from a save edited by hand.
   */
  repair: (save) => {
    if (!Array.isArray(save.skins)) save.skins = [DEFAULT_SKIN];
    save.skins = save.skins.filter((id) => SKINS.some((s) => s.id === id));
    if (!save.skins.includes(DEFAULT_SKIN)) save.skins.push(DEFAULT_SKIN);
    if (!save.skins.includes(save.skin)) save.skin = DEFAULT_SKIN;
    const numbers = [
      'bestDepth', 'runs', 'totalDepth', 'totalCrystals', 'continues', 'freeContinues', 'dailyDepth',
    ] as const;
    for (const key of numbers) {
      const value = save[key];
      save[key] = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
    }
    // A style that does not exist, or one this save has not earned yet.
    if (!isStyleId(save.style) || styleOf(save.style).unlockM > save.totalDepth) save.style = DEFAULT_STYLE;
    if (typeof save.dailyDay !== 'string') save.dailyDay = '';
  },
});

// The kit's own helpers (`loadSave`, `updateSave`) read whichever store was
// registered, so registering here is what makes them mean this game's save.
useSaveStore(store);

export const loadSave = (): Save => store.load();
export const updateSave = (fn: (s: Save) => void): Save => store.update(fn);

/** The three colours the equipped skin paints the digger with. */
export function equippedSkin() {
  return skinById(loadSave().skin);
}
