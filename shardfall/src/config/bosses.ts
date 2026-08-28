/**
 * Three bosses, one every two biomes.
 *
 * GDD section 5 describes them as fights you have while still falling — the
 * boss is above or below you depending on its phase, and the descent never
 * stops. That is the shape worth protecting: a boss that halts the game turns
 * a falling game into a shooting gallery for a minute.
 *
 * The gate CLAUDE.md sets for M3 is the useful constraint: every one of these
 * must die to the starting pistol. Not "should be possible" — there is a test
 * that actually fights each of them with nothing else, across a dozen seeds,
 * and requires it to die in most of them. A boss that needs a lucky drop is a
 * wall for exactly the players least able to climb it.
 *
 * "Most" rather than "all" is the honest bar, because there is a second way a
 * fight ends: reaching the rest room breaks it off, and a player who spends
 * the fall digging can outrun a boss they were two hits from killing. That is
 * a choice with a cost — the reward goes with it — not a failure to balance.
 */

export type BossKind = 'centipede' | 'digger' | 'naga';

export interface BossDef {
  key: BossKind;
  name: string;
  /** Fought at the end of this zone. Every second biome, per GDD. */
  zone: number;
  /** Total health. Segments split it between them. */
  hp: number;
  /** Segments, for the one that has them. */
  segments?: number;
  /** Crystals that burst out when it dies — the clip-worthy moment. */
  reward: number;
  colour: number;
  /** Bullets do nothing; it has to be killed another way. */
  bulletProof?: boolean;
}

export const BOSSES: BossDef[] = [
  {
    // Its body is made of blocks and only the joints between them give. The
    // armoured segments are what stop a player holding fire and winning.
    key: 'centipede',
    name: 'boss.centipede',
    zone: 1,
    // Sized against measurement, not instinct. The fight lasts exactly as long
    // as the fall through the boss band, and with the boots digging the floor
    // away that is under three seconds — a competent player lands five or six
    // hits in it. At twelve health across seven segments the fight was lost
    // every single time. At six it went to the boss in one seed of five; at
    // four a competent player wins 54 of 60 seeds and the other six reach the
    // rest room and outrun it, which is the other way this fight can end.
    hp: 4,
    segments: 5,
    reward: 60,
    colour: 0xf5b45c,
  },
  {
    // Immune to bullets. It drops dynamite and it dives, and the only way in
    // is to set off its own bomb while it is down here with you.
    key: 'digger',
    name: 'boss.digger',
    zone: 3,
    // Only open while it dives, so its health is counted in dives, not shots.
    hp: 3,
    reward: 80,
    // Pale rather than grey: it is fought in the ice biome, and the first
    // grey was a measured 1.68 against the ice — a ghost that blends into the
    // wall is a fight you cannot see.
    colour: 0xd7e3ec,
    bulletProof: true,
  },
  {
    // Goes through walls, so there is nowhere to hide, and calls the biome's
    // own enemies down on you as it weakens.
    key: 'naga',
    name: 'boss.naga',
    zone: 5,
    // The one that is simply tough. Fifteen turned out to be tough in the
    // wrong way: a competent player killed it in 38 seeds of 60 and merely
    // outran it in the other 22, because health past about ten is bounded by
    // the length of the fall rather than by the player's aim. At ten it is 51
    // of 60, and still more than twice the centipede's.
    hp: 10,
    reward: 120,
    colour: 0x66d9a5,
  },
];

export function bossForZone(zone: number): BossDef | undefined {
  return BOSSES.find((b) => b.zone === zone);
}

export const BOSS_KEYS = BOSSES.map((b) => b.key);
