/**
 * ท่าต่อย and ท่าพิเศษ — the strike moves every character throws, and the
 * special moves that fire on their own.
 *
 * The owner asked for a skill system with punch moves and special moves. The
 * punch half is also the one place `docs/RESEARCH.md` admits the benchmark
 * beats us outright: OFDP ships around a thousand reaction animations, and
 * that variety is most of why a one-dimensional game does not feel like one.
 * We cannot match the count, but the principle costs nothing — a strike should
 * not look the same twice in a row, and which limb comes out should be legible.
 *
 * A move changes how a strike LOOKS and SOUNDS and how long it takes — not how
 * far it reaches.
 *
 * That last part was learned the hard way. The first version let each move
 * shift the reach by up to 12%, on the theory that a knee is shorter than a
 * kick. It is, and it cost two thirds of the bot's average combo and eight
 * stages of the campaign, because the strike box is the one thing the player
 * aims with: a box that quietly changes size between strikes is a box you
 * cannot learn. CLAUDE.md §1 locks it at 72px and that lock turns out to mean
 * exactly what it says.
 *
 * So the rhythm comes from timing and commitment instead. The boxer's elbow is
 * short and quick, the vendor's scoop is slow and heavy, and both of them hit
 * anything inside the same 72 pixels.
 */

/** Which limb throws it. The rig animates each of these differently. */
export type Limb = 'fist' | 'elbow' | 'knee' | 'foot' | 'palm' | 'tool';

export interface PunchMove {
  key: string;
  limb: Limb;
  /** Seconds the throw takes. Shorter reads as faster, not as stronger. */
  time: number;
  /** How far the body leans into it, 0..1. */
  commit: number;
  /** Pitch of the impact, so the ear hears the difference too. */
  pitch: number;
}

const M = (key: string, limb: Limb, time: number, commit: number, pitch: number): PunchMove => ({
  key,
  limb,
  time,
  commit,
  pitch,
});

/**
 * The move lists.
 *
 * Muay Thai's own weapons are the organising idea for the fighter — fist, elbow,
 * knee, shin — and the other five characters each get a set that says what they
 * are: the vendor swings a wok, the dancer strikes with open palms, the kid
 * never touches anything at all.
 */
export const PUNCHES: Record<string, readonly PunchMove[]> = {
  // หมัด · ศอก · เข่า · เตะ — the four weapons, in the order they escalate.
  boxer: [
    M('jab', 'fist', 0.12, 0.5, 1.0),
    M('cross', 'fist', 0.15, 0.75, 0.92),
    M('elbow', 'elbow', 0.11, 0.85, 1.18),
    M('knee', 'knee', 0.13, 0.9, 0.86),
    M('roundhouse', 'foot', 0.18, 1.0, 0.78),
  ],
  // Mostly the pan — wide, heavy, slow enough to see coming — with a shove and
  // a stomp for anything that gets inside it. A character who throws every
  // strike with the same limb has a move list on paper only.
  panvendor: [
    M('swing', 'tool', 0.17, 0.8, 0.72),
    M('chop', 'tool', 0.14, 0.6, 0.84),
    M('shove', 'palm', 0.12, 0.5, 1.0),
    M('scoop', 'tool', 0.19, 0.95, 0.66),
    M('stomp', 'foot', 0.16, 0.85, 0.7),
  ],
  // A staff, held two-handed: sweeps and thrusts rather than punches, with a
  // warding palm and a low sweep of the leg.
  shaman: [
    M('sweep', 'tool', 0.16, 0.7, 0.9),
    M('jab', 'tool', 0.12, 0.5, 1.05),
    M('seal', 'palm', 0.15, 0.8, 1.25),
    M('trip', 'foot', 0.15, 0.75, 0.85),
  ],
  // Dance postures: open hands, high elbows, a spinning turn.
  likay: [
    M('palm', 'palm', 0.12, 0.5, 1.12),
    M('fan', 'palm', 0.14, 0.65, 1.2),
    M('turn', 'elbow', 0.16, 0.9, 0.95),
    M('kick', 'foot', 0.17, 0.95, 0.82),
  ],
  // A torch swung like a baton, an elbow when the torch is out of position,
  // and a boot for anything that ducks under both.
  guard: [
    M('baton', 'tool', 0.13, 0.6, 0.95),
    M('backhand', 'tool', 0.15, 0.75, 0.88),
    M('shoulder', 'elbow', 0.12, 0.7, 1.1),
    M('boot', 'foot', 0.14, 0.8, 0.8),
  ],
  // Mostly the sling at different draws, plus a panicked shove and a scramble
  // kick for anything that gets close enough to make the sling useless.
  slingkid: [
    M('snap', 'tool', 0.1, 0.35, 1.3),
    M('draw', 'tool', 0.14, 0.55, 1.15),
    M('shove', 'palm', 0.11, 0.45, 1.35),
    M('lob', 'tool', 0.16, 0.7, 1.0),
    M('scramble', 'foot', 0.15, 0.8, 0.95),
  ],
};

export function punchesFor(characterKey: string): readonly PunchMove[] {
  return PUNCHES[characterKey] ?? PUNCHES.boxer;
}

// ---------------------------------------------------------------------------
// บุญ — the special moves that fire on their own
// ---------------------------------------------------------------------------

/**
 * What a boon does when it lands. `Arena` switches on this and nothing else
 * does, so adding a ninth boon means adding one case in one place.
 */
export type BoonEffect =
  | 'lightning' // clears one lane outright
  | 'stampede' // clears both lanes
  | 'holyWater' // every ordinary ghost on screen falls
  | 'mud' // everything on screen slows right down for a while
  | 'firecrackers' // a chain down whichever lane is fuller
  | 'dance' // everything freezes where it stands
  | 'blessing' // a heart back
  | 'spirit'; // the ult gauge fills instantly

export interface Boon {
  key: string;
  effect: BoonEffect;
  /** Relative chance of being the one that fires. */
  weight: number;
  /** Seconds the effect lasts, for the ones that are a state. */
  time: number;
  col: number;
}

/**
 * GDD §6.2 asks for eight, firing every 25–40 strikes.
 *
 * They are deliberately a mix of "clear the screen" and "buy time": a run of
 * eight screen-clears would make the boon the game. The two that are neither —
 * the heart and the full gauge — are the ones that turn a bad run around, which
 * is the moment the system exists for.
 */
export const BOONS: readonly Boon[] = [
  { key: 'lightning', effect: 'lightning', weight: 1.2, time: 0, col: 0xbae6fd },
  { key: 'stampede', effect: 'stampede', weight: 0.8, time: 0, col: 0x92400e },
  { key: 'holywater', effect: 'holyWater', weight: 1.0, time: 0, col: 0xa7f3d0 },
  { key: 'mud', effect: 'mud', weight: 1.1, time: 5, col: 0x57534e },
  { key: 'firecrackers', effect: 'firecrackers', weight: 1.1, time: 0, col: 0xf87171 },
  { key: 'dance', effect: 'dance', weight: 0.9, time: 3.5, col: 0xf472b6 },
  { key: 'blessing', effect: 'blessing', weight: 0.7, time: 0, col: 0xfde047 },
  { key: 'spirit', effect: 'spirit', weight: 0.9, time: 0, col: 0xc4b5fd },
];

/** Strikes between boon rolls, per GDD §6.2. */
export const BOON_EVERY = { min: 25, max: 40 } as const;
