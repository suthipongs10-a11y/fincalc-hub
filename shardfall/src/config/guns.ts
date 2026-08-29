/**
 * The gunboots.
 *
 * The first four are the prototype's, value for value — CLAUDE.md section 5
 * names `GUNS` in the prototype as their source, and the M1 gate is that the
 * port feels like the prototype, which a re-tuned gun would fail on its own.
 * The last two complete GDD section 6's free six.
 *
 * The owner asked for this to work the way Contra's weapons do — "ระบบกระสุน
 * ปืนแบบเกม Contra มีลูกกระสุนหลายรูปแบบ" — and the important half of that is
 * not the number of guns, it is that a weapon pickup is a **specific weapon
 * you can see coming**. A pod that hands you a random gun is a lottery; a pod
 * with a letter on it is a decision about whether to go and get it. So each
 * one drops as itself, with its own colour and its own letter, and swaps the
 * moment you touch it.
 *
 * `rate` is shots per second, `ammo` the magazine, `spd` muzzle speed in px/s,
 * `n` pellets per shot, `spread` sideways velocity spread in px/s, `life`
 * seconds before the shot expires — short for the shotgun, which is what makes
 * it a close-range gun rather than a wide rifle.
 */

export interface Gun {
  /** i18n key for the display name. */
  key: string;
  /**
   * The letter stamped on the pod, Contra's own shorthand.
   *
   * One character, so it reads at 18 px from across the shaft. Thai has no
   * comfortable one-letter abbreviations for these, so the letters stay Latin
   * in both languages — they are a symbol on a crate, not prose.
   */
  mark: string;
  rate: number;
  ammo: number;
  spd: number;
  n: number;
  spread: number;
  dmg: number;
  pierce: number;
  col: string;
  life: number;
  /** Shots ride the floor this many times before they stop. */
  bounce?: number;
}

export const GUNS = {
  pistol: {
    key: 'gun.pistol', mark: 'P',
    rate: 9, ammo: 8, spd: 900, n: 1, spread: 0, dmg: 1, pierce: 0,
    col: '#fff59d', life: 9,
  },
  shotgun: {
    key: 'gun.shotgun', mark: 'S',
    rate: 3.5, ammo: 5, spd: 760, n: 5, spread: 110, dmg: 1, pierce: 0,
    col: '#ffab40', life: 0.28,
  },
  smg: {
    key: 'gun.smg', mark: 'M',
    rate: 18, ammo: 18, spd: 1000, n: 1, spread: 25, dmg: 1, pierce: 0,
    col: '#80d8ff', life: 9,
  },
  laser: {
    key: 'gun.laser', mark: 'L',
    rate: 1.6, ammo: 3, spd: 2400, n: 1, spread: 0, dmg: 3, pierce: 5,
    col: '#ff4081', life: 9,
  },
  /**
   * The hammer. Slow, short, and it goes through the hard grades in one.
   *
   * GDD section 6 asks for a gun that can smash hard stone, and damage is how
   * that is said in a system where every block has hit points: five gets
   * through every breakable grade in the game at a stroke. Bedrock still does
   * not yield — it is the wall of the shaft, and a gun that could open it
   * would let the player leave the level.
   */
  hammer: {
    key: 'gun.hammer', mark: 'H',
    rate: 2.2, ammo: 4, spd: 620, n: 1, spread: 0, dmg: 5, pierce: 0,
    col: '#ffd23f', life: 0.22,
  },
  /**
   * The bouncer. Shots ride the floor instead of ending on it.
   *
   * The one gun that reaches something the boots are not pointed at, which is
   * the whole answer to "I want to shoot sideways" without a second button
   * (pillar 2).
   */
  bouncer: {
    key: 'gun.bouncer', mark: 'B',
    rate: 4, ammo: 6, spd: 780, n: 1, spread: 140, dmg: 1, pierce: 0,
    col: '#7fffd4', life: 2.2, bounce: 3,
  },
} as const satisfies Record<string, Gun>;

export type GunKey = keyof typeof GUNS;
export const GUN_KEYS = Object.keys(GUNS) as GunKey[];
