/**
 * The things you pick up mid-fall that change the next few seconds.
 *
 * GDD section 4.2 asks for ten temporary power-ups and names most of these.
 * Four of its ten already exist as ordinary drops or shop stock — a heart, a
 * battery, a gun module, a shield — so what is left is the part that has a
 * clock on it, and that is what this file is.
 *
 * Same discipline as the creatures and the obstacles: **one rule each**, and a
 * rule you can name in four words. A power-up that did two things would be two
 * power-ups the player cannot tell apart while falling.
 *
 * Three of them answer the water, because the owner said the water was the
 * problem — "น้ำมาไวเกินไป". They answer it in three different ways on purpose:
 * the yantra buys distance at once, the raft buys time, and the time crystal
 * buys a moment with everything else slowed as well. A single "water is
 * slower" item would have been one answer printed three times.
 */

export type PowerId =
  | 'magnet'
  | 'timecrystal'
  | 'pocketbomb'
  | 'star'
  | 'giant'
  | 'wings'
  | 'yantra'
  | 'raft';

export interface Power {
  id: PowerId;
  /** i18n key for the name that flashes when it is taken. */
  name: string;
  /** i18n key for the one line that says what it does. */
  blurb: string;
  /** Bright, like everything else alive on screen. */
  colour: number;
  /**
   * Seconds it runs for. Zero means it happens once, the moment it is taken,
   * and there is nothing to count down — the yantra shoves the water back and
   * is gone.
   */
  seconds: number;

  // --- the one rule ---

  /** Multiplier on how far a crystal will come to you. */
  magnet?: number;
  /** Multiplier on how fast enemies move and the water climbs. */
  slow?: number;
  /** The next time you touch down, the floor goes off under you. */
  bomb?: boolean;
  /** Nothing can hurt you, and anything you touch dies. */
  invincible?: boolean;
  /** You break blocks by moving through them. */
  giant?: boolean;
  /** A fall is capped at this, in px/s, and costs no ammunition. */
  glide?: number;
  /** Screens of water shoved back down, at once. */
  push?: number;
  /** Multiplier on how fast the water climbs, for `seconds`. */
  calm?: number;
}

export const POWERS: Power[] = [
  {
    id: 'yantra',
    name: 'power.yantra',
    blurb: 'power.yantra.blurb',
    colour: 0xffe66d,
    // Instant, and that is the point: it is the one thing in the game that
    // undoes a mistake already made rather than helping with the next one.
    seconds: 0,
    push: 1.6,
  },
  {
    id: 'raft',
    name: 'power.raft',
    blurb: 'power.raft.blurb',
    colour: 0xb5e48c,
    // Long and gentle. The yantra is a reprieve; this is a quiet stretch where
    // you can afford to look at the screen.
    seconds: 25,
    calm: 0.4,
  },
  {
    id: 'timecrystal',
    name: 'power.timecrystal',
    blurb: 'power.timecrystal.blurb',
    colour: 0xa5f3ff,
    seconds: 5,
    slow: 0.35,
  },
  {
    id: 'magnet',
    name: 'power.magnet',
    blurb: 'power.magnet.blurb',
    colour: 0xff9f7a,
    seconds: 20,
    magnet: 4,
  },
  {
    id: 'wings',
    name: 'power.wings',
    blurb: 'power.wings.blurb',
    colour: 0xc8b6ff,
    // The magazine is the resource the whole control scheme runs on, so ten
    // seconds of not spending it is a real change rather than a small one.
    seconds: 10,
    glide: 105,
  },
  {
    id: 'pocketbomb',
    name: 'power.pocketbomb',
    blurb: 'power.pocketbomb.blurb',
    colour: 0xff9a8b,
    // Held until it is used, not until a clock runs out — you decide where it
    // goes off by deciding where to land.
    seconds: 0,
    bomb: true,
  },
  {
    id: 'star',
    name: 'power.star',
    blurb: 'power.star.blurb',
    colour: 0xffd23f,
    seconds: 8,
    invincible: true,
  },
  {
    id: 'giant',
    name: 'power.giant',
    blurb: 'power.giant.blurb',
    colour: 0x9ae66e,
    seconds: 15,
    giant: true,
  },
];

export const POWER_IDS = POWERS.map((p) => p.id);

const BY_ID = new Map<PowerId, Power>(POWERS.map((p) => [p.id, p]));

export function powerOf(id: PowerId): Power {
  const p = BY_ID.get(id);
  if (!p) throw new Error(`powers: no power-up called ${id}`);
  return p;
}
