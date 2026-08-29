/**
 * The five bosses, from GDD §5.
 *
 * The shape of every fight is the same and comes from Punch-Out: the boss
 * telegraphs, you read the telegraph, you answer on the right side at the right
 * time. What differs between bosses is what the telegraph MEANS — and that is
 * the whole design, because a boss whose tell means the same thing as the last
 * boss's tell is the same boss.
 *
 * The one criticism worth designing against is that a pattern game stops being
 * a game the moment the pattern is memorised. So the order of moves is drawn
 * from a seeded shuffle rather than fixed, and phase 3 shortens the windows
 * instead of adding new moves — the fight gets harder to execute rather than
 * longer to learn.
 */

/** What the player has to press when the tell fires. */
export type Answer =
  | 'same' // hit the side the boss telegraphed
  | 'opposite' // hit the other side
  | 'wait'; // press nothing at all; a strike here is punished

export interface BossMove {
  key: string;
  answer: Answer;
  /** Seconds of telegraph before the window opens. Never below T.BOSS.tellMin. */
  tell: number;
  /** Seconds the answer is accepted for. Never below T.BOSS.answerWindow. */
  window: number;
  /** Damage the boss takes when answered correctly. */
  damage: number;
}

export interface Boss {
  key: string;
  hp: number;
  w: number;
  h: number;
  col: number;
  accent: number;
  /** Which stage this boss owns. Stage 5, 10, 15, 20, 25, 30 → the last repeats. */
  stage: number;
  score: number;
  /** One move list per phase. Phase 3 is where the windows tighten. */
  phases: readonly (readonly BossMove[])[];
}

/**
 * Timings are written out per move rather than derived, so that reading this
 * file tells you how hard each fight is. `tests/boss.test.ts` checks every one
 * of them against the floors in T.BOSS — a boss that asks for a 0.3s read
 * fails the build rather than shipping and feeling unfair.
 */
const M = (key: string, answer: Answer, tell: number, window: number, damage = 1): BossMove => ({
  key,
  answer,
  tell,
  window,
  damage,
});

export const BOSSES: readonly Boss[] = [
  {
    // The temple guardian. It raises one arm; you hit the other side, because
    // stepping away from a hammer is the readable thing to do.
    key: 'yak',
    hp: 9,
    w: 74,
    h: 116,
    col: 0x7e57c2,
    accent: 0xffd23f,
    stage: 5,
    score: 600,
    phases: [
      [M('smash', 'opposite', 0.9, 0.5), M('smash', 'opposite', 0.8, 0.45)],
      [M('smash', 'opposite', 0.7, 0.4), M('stomp', 'wait', 0.75, 0.5), M('grab', 'same', 0.7, 0.4, 2)],
      [M('smash', 'opposite', 0.55, 0.3), M('grab', 'same', 0.5, 0.3, 2), M('stomp', 'wait', 0.6, 0.35)],
    ],
  },
  {
    // She moves before she strikes, so the tell is which side she LEFT.
    key: 'nak',
    hp: 11,
    w: 60,
    h: 104,
    col: 0x26a69a,
    accent: 0xffffff,
    stage: 10,
    score: 800,
    phases: [
      [M('slide', 'same', 0.8, 0.45), M('reach', 'opposite', 0.75, 0.45)],
      [M('reach', 'opposite', 0.6, 0.38), M('wail', 'wait', 0.7, 0.45), M('slide', 'same', 0.6, 0.38)],
      [M('reach', 'opposite', 0.48, 0.28, 2), M('slide', 'same', 0.45, 0.28), M('wail', 'wait', 0.5, 0.3)],
    ],
  },
  {
    // Breathes fire down one lane: the only correct answer is to not be
    // swinging at all, which is the hardest thing to ask of a player on a roll.
    key: 'phaya',
    hp: 13,
    w: 96,
    h: 92,
    col: 0x43a047,
    accent: 0xfdd835,
    stage: 15,
    score: 1100,
    phases: [
      [M('breathe', 'wait', 1.0, 0.6), M('tail', 'same', 0.8, 0.45)],
      [M('breathe', 'wait', 0.8, 0.5), M('tail', 'same', 0.65, 0.4), M('coil', 'opposite', 0.7, 0.42)],
      [M('breathe', 'wait', 0.6, 0.35), M('tail', 'same', 0.5, 0.3, 2), M('coil', 'opposite', 0.5, 0.3, 2)],
    ],
  },
  {
    // Throws, and lies about which hand. The feint is the fight.
    key: 'kuman',
    hp: 12,
    w: 56,
    h: 82,
    col: 0xef6c00,
    accent: 0xfff59d,
    stage: 20,
    score: 1400,
    phases: [
      [M('toss', 'same', 0.75, 0.45), M('feint', 'opposite', 0.8, 0.45)],
      [M('feint', 'opposite', 0.62, 0.38), M('toss', 'same', 0.6, 0.36), M('giggle', 'wait', 0.7, 0.44)],
      [M('feint', 'opposite', 0.45, 0.27, 2), M('toss', 'same', 0.45, 0.27), M('giggle', 'wait', 0.5, 0.3)],
    ],
  },
  {
    // Your own shadow, and it fights the way you have been fighting.
    key: 'nemesis',
    hp: 16,
    w: 64,
    h: 100,
    col: 0x212121,
    accent: 0xff1744,
    stage: 25,
    score: 2000,
    phases: [
      [M('mirror', 'same', 0.7, 0.42), M('counter', 'opposite', 0.7, 0.42)],
      [M('mirror', 'same', 0.58, 0.34), M('counter', 'opposite', 0.55, 0.32), M('still', 'wait', 0.65, 0.4)],
      [
        M('mirror', 'same', 0.44, 0.26, 2),
        M('counter', 'opposite', 0.42, 0.26, 2),
        M('still', 'wait', 0.45, 0.28),
      ],
    ],
  },
];

const BY_STAGE = new Map(BOSSES.map((b) => [b.stage, b]));

/** The boss for a stage, or null if it is not a boss stage. */
export function bossOfStage(stage: number): Boss | null {
  const exact = BY_STAGE.get(stage);
  if (exact) return exact;
  // Stage 30 is the rematch: the last boss, with everything sped up. Rather
  // than a sixth entry, it re-uses the nemesis, which is also the story.
  if (stage % 5 === 0) return BOSSES[BOSSES.length - 1];
  return null;
}
