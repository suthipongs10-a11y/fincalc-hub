/**
 * The gunboots.
 *
 * These four are the prototype's, value for value — CLAUDE.md section 5 names
 * `GUNS` in the prototype as their source, and the M1 gate is that the port
 * feels like the prototype, which a re-tuned gun would fail on its own. The
 * other eight from GDD section 6 arrive in M4; adding them now would be doing
 * M4's work early, which section 7 forbids.
 *
 * `rate` is shots per second, `ammo` the magazine, `spd` muzzle speed in px/s,
 * `n` pellets per shot, `spread` sideways velocity spread in px/s, `life`
 * seconds before the shot expires — short for the shotgun, which is what makes
 * it a close-range gun rather than a wide rifle.
 */

export interface Gun {
  /** i18n key for the display name. */
  key: string;
  rate: number;
  ammo: number;
  spd: number;
  n: number;
  spread: number;
  dmg: number;
  pierce: number;
  col: string;
  life: number;
}

export const GUNS = {
  pistol: {
    key: 'gun.pistol',
    rate: 9, ammo: 8, spd: 900, n: 1, spread: 0, dmg: 1, pierce: 0,
    col: '#fff59d', life: 9,
  },
  shotgun: {
    key: 'gun.shotgun',
    rate: 3.5, ammo: 5, spd: 760, n: 5, spread: 110, dmg: 1, pierce: 0,
    col: '#ffab40', life: 0.28,
  },
  smg: {
    key: 'gun.smg',
    rate: 18, ammo: 18, spd: 1000, n: 1, spread: 25, dmg: 1, pierce: 0,
    col: '#80d8ff', life: 9,
  },
  laser: {
    key: 'gun.laser',
    rate: 1.6, ammo: 3, spd: 2400, n: 1, spread: 0, dmg: 3, pierce: 5,
    col: '#ff4081', life: 9,
  },
} as const satisfies Record<string, Gun>;

export type GunKey = keyof typeof GUNS;
export const GUN_KEYS = Object.keys(GUNS) as GunKey[];
