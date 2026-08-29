/**
 * The six playable characters, from GDD §3.
 *
 * The gate the GDD sets is unusual and worth repeating: characters must not
 * differ in POWER, they must differ in how you read the game. `scripts/bot-play`
 * enforces it — every character has to clear stage 30 at within ±15% of the
 * others, so a character that is simply stronger fails the build rather than
 * shipping and quietly becoming the only one anybody picks.
 */

/** The passive rewrites one rule about how the game has to be read. */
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
   * The long reach cuts both ways, and how sharply has moved twice.
   *
   * At stun 1.3 the vendor was the WORST character (17 stages against 22-24),
   * because a bigger box also means a bystander enters it sooner and blocks for
   * longer. Softening it to 1.15 fixed that. Then the spawner stopped putting
   * bystanders in front of ghosts at all, the drawback largely went away with
   * them, and the vendor came out the BEST character at 24 against 17-20. This
   * is the value that pays for the biggest ordinary strike box in the game, so
   * it goes back up — most of the way, not all of it.
   */
  { key: 'panvendor', passive: 'longarm', ult: 'oil', col: 0xf4a261, accent: 0x264653, reach: 1.3, stun: 1.28, ultPerKill: 0.04, unlock: null },
  /*
   * The blessing is the only passive in the roster that is purely a cost —
   * more bystanders means fewer targets and more blocked lanes — and paying for
   * it in score and gauge does nothing for the thing it takes away, which is
   * survival. Through six rounds of measurement the shaman sat at the bottom
   * however far the blessing rate came down. So it gets what every other
   * character has: a stat. A spirit doctor is unflappable, and recovers from a
   * bad swing faster than anyone.
   */
  { key: 'shaman', passive: 'blessing', ult: 'bind', col: 0x8d6e63, accent: 0xffd54f, reach: 1.0, stun: 0.88, ultPerKill: 0.045, unlock: { kills: 1000 } },
  /*
   * Deflect is worth more than it looks: it removes the only threat in the game
   * with a deadline instead of a distance. Once the bot started making mistakes
   * — and so started paying for the ones it could not answer — the dancer came
   * out top of the roster, so the small reach bonus on top of it goes.
   */
  { key: 'likay', passive: 'deflect', ult: 'dance', col: 0xf06292, accent: 0xffd700, reach: 1.0, stun: 1.0, ultPerKill: 0.04, unlock: { combo: 100 } },
  { key: 'guard', passive: 'nightsight', ult: 'torch', col: 0x546e7a, accent: 0xfff59d, reach: 1.0, stun: 1.0, ultPerKill: 0.045, unlock: { buy: true } },
  /*
   * GDD §3 gives the kid two separate things: the longest reach, and the
   * ability to hit BEYOND the box for reduced damage. Building both into one
   * number gave it a 137px strike box, and a box that big is a liability rather
   * than a gift — a bystander inside it shields everything behind it for twice
   * as long as it would for anyone else, and the kid came out bottom of the
   * roster because of it. The box is merely long now; reaching past it is the
   * passive's job, which is what the GDD said in the first place.
   */
  { key: 'slingkid', passive: 'sniper', ult: 'chain', col: 0x81c784, accent: 0x6d4c41, reach: 1.15, stun: 0.9, ultPerKill: 0.035, unlock: { buy: true } },
];

const BY_KEY = new Map(CHARACTERS.map((c) => [c.key, c]));

export function character(key: string): Character {
  const c = BY_KEY.get(key);
  if (!c) throw new Error(`no character: ${key}`);
  return c;
}
