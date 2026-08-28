/**
 * Mounts — the animals you ride.
 *
 * This system is not in the GDD; the owner asked for it after reading it
 * ("ตัวละครเลือกขี่สัตว์ได้หลายชนิด"). It is also the direct answer to the one
 * thing every OFDP review says: that a two-button brawler runs out of new
 * things to show you. A skin would not fix that. A rule change does.
 *
 * So the rule here is: **a mount may not be a stat line.** Each one alters
 * something about how a wave has to be read — reach, recovery, what a whiff
 * costs, what happens on the beat you did not press. Riding a different animal
 * against the same wave should require different play, not the same play with
 * bigger numbers.
 *
 * A mount is a window, not a state: it charges from kills and drains while you
 * are on it (see `MOUNT` in tuning.ts), so the fight keeps switching between
 * two rulesets instead of settling into one.
 */

/**
 * The rule a mount rewrites. `Arena` switches on this, and every value here has
 * exactly one place that reads it — if a mount ever needs two, it wants to be
 * two mounts.
 */
export type MountRule =
  | 'armour' // soak the next hit, then regrow the plate over time
  | 'reach' // strike further out, on both sides
  | 'recover' // whiffing barely costs you
  | 'double' // every third strike counts twice
  | 'combo' // combo climbs at double rate, but you are more fragile
  | 'parry' // the parry window doubles, and thrown things come back harder
  | 'charge' // clears the lead ghost in a lane on its own, on a timer
  | 'trample'; // obstacles stop mattering, at the cost of speed

export interface Mount {
  key: string;
  rule: MountRule;
  /** Body and trim colours; the renderer builds the animal from these. */
  col: number;
  accent: number;
  /** Logical size of the animal under the rider. */
  w: number;
  h: number;
  /** Reach multiplier applied to T.RANGE while mounted. */
  reach: number;
  /** Whiff-stun multiplier while mounted. */
  stun: number;
  /** How fast the gauge drains, as a multiple of MOUNT.drainPerSec. */
  drain: number;
  /** Free to ride, or unlocked by play. `null` means available from the start. */
  unlock: { kills: number } | { combo: number } | null;
}

export const MOUNTS: readonly Mount[] = [
  /*
   * The buffalo is the one everybody gets first, and it is deliberately the
   * most forgiving thing in the game: it eats a hit. A new player who cannot
   * yet read a wave still gets to feel what riding is for.
   */
  { key: 'buffalo', rule: 'armour', col: 0x4b5563, accent: 0xd6d3d1, w: 56, h: 40, reach: 1.0, stun: 1.35, drain: 0.85, unlock: null },

  /*
   * The elephant is the opposite trade and the clearest one: you can hit things
   * half a screen away, and you cannot take a whiff back quickly. It turns a
   * crowded lane from a problem into a target.
   */
  { key: 'elephant', rule: 'reach', col: 0x9ca3af, accent: 0xfcd34d, w: 68, h: 52, reach: 1.5, stun: 1.35, drain: 1.15, unlock: null },

  /*
   * The horse forgives mistakes instead of preventing them — the mount for the
   * player who has started swinging early and wants to keep doing it.
   */
  { key: 'horse', rule: 'recover', col: 0x92400e, accent: 0x1f2937, w: 58, h: 46, reach: 1.0, stun: 0.55, drain: 1.0, unlock: { kills: 300 } },

  /*
   * The tiger reads as pure aggression and plays like it: every third strike
   * lands twice, so the tough ghosts stop being a rhythm break if you can keep
   * count while everything else is happening.
   */
  { key: 'tiger', rule: 'double', col: 0xf59e0b, accent: 0x1c1917, w: 56, h: 40, reach: 1.0, stun: 1.0, drain: 1.15, unlock: { kills: 800 } },

  /*
   * The fighting cock is the glass cannon: the combo — and so the music, and so
   * the score — climbs twice as fast, and the reach is short enough that you
   * have to let things get close to do it.
   */
  { key: 'rooster', rule: 'combo', col: 0xdc2626, accent: 0xfacc15, w: 34, h: 38, reach: 0.85, stun: 1.0, drain: 1.3, unlock: { combo: 60 } },

  /*
   * The naga is the answer to the throwers: the parry window doubles, which
   * turns the scene-5 riverbank from the hardest stretch in the game into the
   * showiest one.
   */
  { key: 'nagamount', rule: 'parry', col: 0x10b981, accent: 0xfbbf24, w: 64, h: 42, reach: 1.1, stun: 1.0, drain: 1.15, unlock: { kills: 1500 } },

  /*
   * The boar plays itself, a little: it keeps charging the lead ghost in
   * whichever lane is fuller. It is the rest the pacing research says a fast
   * game needs, without stopping the fight to give it to you.
   */
  { key: 'boar', rule: 'charge', col: 0x57534e, accent: 0xe7e5e4, w: 52, h: 36, reach: 1.0, stun: 1.0, drain: 1.25, unlock: { combo: 120 } },

  /*
   * The turtle exists because the obstacles do. Ride it and the lane furniture
   * stops mattering entirely — at the price of being the slowest thing to
   * recover in the game.
   */
  { key: 'turtle', rule: 'trample', col: 0x15803d, accent: 0xa3a3a3, w: 50, h: 32, reach: 0.95, stun: 1.35, drain: 0.8, unlock: { kills: 2500 } },
];

const BY_KEY = new Map(MOUNTS.map((m) => [m.key, m]));

export function mount(key: string): Mount {
  const m = BY_KEY.get(key);
  if (!m) throw new Error(`no mount: ${key}`);
  return m;
}

/** Mounts available given lifetime stats. Always at least the two free ones. */
export function unlockedMounts(stats: { kills: number; bestCombo: number }): readonly Mount[] {
  return MOUNTS.filter((m) => {
    if (!m.unlock) return true;
    if ('kills' in m.unlock) return stats.kills >= m.unlock.kills;
    return stats.bestCombo >= m.unlock.combo;
  });
}
