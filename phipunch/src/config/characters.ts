/**
 * The six playable characters, from GDD §3.
 *
 * The gate the GDD sets is unusual and worth repeating: characters must not
 * differ in POWER, they must differ in how you read the game. `scripts/bot-play`
 * enforces it — every character has to clear stage 30 at within ±15% of the
 * others, so a character that is simply stronger fails the build rather than
 * shipping and quietly becoming the only one anybody picks.
 */

/** The passive rewrites one rule, in the same spirit as a mount. */
export type Passive =
  | 'balanced' // nothing changes; the ult gauge fills faster
  | 'longarm' // more reach, a worse whiff
  | 'blessing' // some ordinary ghosts turn friendly — harder, and worth more
  | 'deflect' // thrown things are parried for you
  | 'nightsight' // flying ghosts die in one hit
  | 'sniper'; // you can hit outside the box, for half damage

/** The hold-to-fire ultimate. */
export type Ultimate =
  | 'sweep' // both lanes at once, double reach
  | 'oil' // sets one lane burning for a few seconds
  | 'bind' // freezes the whole screen; free hits
  | 'dance' // everything stops, then falls together
  | 'torch' // clears the chosen lane outright
  | 'chain'; // a chain of firecrackers across the screen

export interface Character {
  key: string;
  passive: Passive;
  ult: Ultimate;
  /** Body/trim colours. */
  col: number;
  accent: number;
  /** Reach multiplier from the passive. */
  reach: number;
  /** Whiff-stun multiplier from the passive. */
  stun: number;
  /** How much of the ult gauge one kill is worth. */
  ultPerKill: number;
  unlock: { kills: number } | { combo: number } | { buy: true } | null;
}

export const CHARACTERS: readonly Character[] = [
  { key: 'boxer', passive: 'balanced', ult: 'sweep', col: 0xd7a374, accent: 0xe53935, reach: 1.0, stun: 1.0, ultPerKill: 0.05, unlock: null },
  /*
   * The long reach cuts both ways in a way the GDD did not anticipate: a bigger
   * strike box also means a bystander enters it sooner and blocks for longer,
   * so the wok vendor eats more unanswerable lanes than anyone. Measured at
   * stun 1.3 it came out 17 stages against 22-24 for the rest; 1.15 brings it
   * inside the parity gate without taking away the trade that defines it.
   */
  { key: 'panvendor', passive: 'longarm', ult: 'oil', col: 0xf4a261, accent: 0x264653, reach: 1.3, stun: 1.15, ultPerKill: 0.045, unlock: null },
  { key: 'shaman', passive: 'blessing', ult: 'bind', col: 0x8d6e63, accent: 0xffd54f, reach: 1.0, stun: 1.0, ultPerKill: 0.04, unlock: { kills: 1000 } },
  { key: 'likay', passive: 'deflect', ult: 'dance', col: 0xf06292, accent: 0xffd700, reach: 1.05, stun: 1.0, ultPerKill: 0.04, unlock: { combo: 100 } },
  { key: 'guard', passive: 'nightsight', ult: 'torch', col: 0x546e7a, accent: 0xfff59d, reach: 1.0, stun: 1.0, ultPerKill: 0.045, unlock: { buy: true } },
  { key: 'slingkid', passive: 'sniper', ult: 'chain', col: 0x81c784, accent: 0x6d4c41, reach: 1.9, stun: 0.9, ultPerKill: 0.035, unlock: { buy: true } },
];

const BY_KEY = new Map(CHARACTERS.map((c) => [c.key, c]));

export function character(key: string): Character {
  const c = BY_KEY.get(key);
  if (!c) throw new Error(`no character: ${key}`);
  return c;
}
