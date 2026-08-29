/**
 * Eight creatures that live in the shaft, and what riding one changes.
 *
 * The owner asked for rideable animals ("ตัวละครเลือกขี่สัตว์ได้หลายชนิด"). The
 * research in `docs/RESEARCH.md` says where they belong: in a run-based
 * descent the interesting version of a choice is the one made mid-fall with
 * what the shaft happens to offer, not the one made from a menu before the
 * run starts. So a creature is FOUND — it comes out of a block on the way
 * down — and taking it is a decision because you can only ride one.
 *
 * Three rules hold the whole system together, and they are what keep it from
 * being a list of bonuses:
 *
 * 1. **One rule each.** Every creature changes exactly one thing about
 *    digging or falling. Not a stat line — a rule, the kind you can name in
 *    four words and see the moment it applies.
 * 2. **One at a time.** Meeting a new creature means giving up the one you
 *    are riding. The right answer depends on what is below you: gills before
 *    the water, an otter when the water is close, a mole when the floor is
 *    thick, so the same creature is a prize in one zone and a waste in
 *    another.
 * 3. **A hit throws you off instead of costing a heart.** That is the shared
 *    cost, and it is why riding is loud: you can see your own mistake run
 *    away from you.
 *
 * None of them adds a button. Pillar 2 (CLAUDE.md section 1) allows exactly
 * two inputs and a creature that needed a third would not be shippable, so
 * every rule below changes something the player is already doing.
 *
 * `fromM` serves pillar 3 — "ลึกแค่ไหนก็มีของใหม่". The farm hands out the two
 * creatures that explain the idea; the ones that answer a specific biome show
 * up a zone before that biome does, so finding an eel in the ice is the game
 * telling you what is coming.
 */

export type MountId =
  | 'mole'
  | 'frog'
  | 'firefly'
  | 'pangolin'
  | 'ant'
  | 'beetle'
  | 'eel'
  | 'otter';

export interface Mount {
  id: MountId;
  /** i18n key. Every one of these has a th and an en entry — a test says so. */
  name: string;
  /** i18n key for the one line that explains the rule. */
  blurb: string;
  /**
   * Bright, like every creature in the game: `tests/contrast.test.ts` holds
   * the whole cast to a ratio against the darkest and the lightest soil, and
   * a mount is seen against both while it is under your feet.
   */
  colour: number;
  /** Metres before this one starts turning up. */
  fromM: number;

  // --- the one rule. Exactly one of these per creature. ---

  /** Soil gives way under your feet, free and without ammo. */
  digs?: boolean;
  /** Every launch is multiplied: the jump off the floor and the stomp bounce. */
  bounce?: number;
  /** Hidden blocks within this many tiles give themselves away. */
  reveal?: number;
  /** Falling rock and the spiked backs of enemies bounce off instead of hurting. */
  armour?: boolean;
  /** Breaking a block hands back one round. */
  scavenge?: boolean;
  /** Multiplier on how far a crystal will come to you. */
  magnet?: number;
  /** The air meter does not drain, wherever you are. */
  gills?: boolean;
  /** Multiplier on how fast the water climbs. Below 1 is slower. */
  calm?: number;
}

export const MOUNTS: Mount[] = [
  {
    id: 'mole',
    name: 'mount.mole',
    blurb: 'mount.mole.blurb',
    colour: 0xffa45c,
    fromM: 0,
    // The most literal answer to "I want to go down": the floor stops being a
    // floor. It is also the clearest teacher of the whole system, because you
    // cannot fail to notice it — you keep sinking through the soil you land on
    // and only rock will hold you, which is a different game to play for as
    // long as it lasts.
    digs: true,
  },
  {
    id: 'frog',
    name: 'mount.frog',
    blurb: 'mount.frog.blurb',
    colour: 0x8ee36a,
    fromM: 0,
    // The opposite lesson, from the same depth: everything that throws you
    // upward throws you further, which is a gift in a combo and a problem when
    // the water is close. Two creatures at 0 m that disagree is what makes the
    // first swap a decision rather than an upgrade.
    bounce: 1.45,
  },
  {
    id: 'firefly',
    name: 'mount.firefly',
    blurb: 'mount.firefly.blurb',
    colour: 0xffcf4d,
    fromM: 120,
    // Limestone is where hidden blocks start mattering and it is the darkest
    // biome in the game, so the light arrives with the dark.
    reveal: 3,
  },
  {
    id: 'pangolin',
    name: 'mount.pangolin',
    blurb: 'mount.pangolin.blurb',
    colour: 0xe2cfa6,
    fromM: 240,
    // Armour against the two things that punish a fall you have committed to:
    // rock knocked loose above you, and a spiked back you were already
    // dropping onto. It does NOT let you kill a spiked enemy by landing on it
    // — that would delete the role the gun exists for (GDD section 5) — you
    // simply bounce off unharmed.
    armour: true,
  },
  {
    id: 'ant',
    name: 'mount.ant',
    blurb: 'mount.ant.blurb',
    colour: 0xffa3b8,
    fromM: 240,
    // The mine is where the magazine runs out, because everything down there
    // has to be shot rather than stomped. This one turns digging itself into
    // the refill, so a long descent through soil stops being a slow reload.
    scavenge: true,
  },
  {
    id: 'beetle',
    name: 'mount.beetle',
    blurb: 'mount.beetle.blurb',
    colour: 0xa7b6ff,
    fromM: 360,
    // Ice: you cannot stop where you mean to, so the crystals you earn are the
    // ones you slide past. This is the creature that fixes that, and it is why
    // it appears in the biome that causes the problem.
    magnet: 3.5,
  },
  {
    id: 'eel',
    name: 'mount.eel',
    blurb: 'mount.eel.blurb',
    colour: 0x6fe3d2,
    fromM: 360,
    // A zone EARLY, on purpose. Finding one in the ice is the game telling you
    // what is under the ice, and carrying it down is the first time a creature
    // is worth protecting rather than spending.
    gills: true,
  },
  {
    id: 'otter',
    name: 'mount.otter',
    blurb: 'mount.otter.blurb',
    colour: 0xd4a3ff,
    fromM: 480,
    // The only thing in the game that argues with the clock. It is last
    // because the water is barely a threat in the first zones and is the whole
    // threat by the lava.
    calm: 0.55,
  },
];

export const MOUNT_IDS = MOUNTS.map((m) => m.id);

const BY_ID = new Map<MountId, Mount>(MOUNTS.map((m) => [m.id, m]));

export function mountOf(id: MountId): Mount {
  const m = BY_ID.get(id);
  if (!m) throw new Error(`mounts: no creature called ${id}`);
  return m;
}

/** Everything that can turn up at this depth. Never empty: the farm has two. */
export function mountsAtM(metres: number): Mount[] {
  return MOUNTS.filter((m) => metres >= m.fromM);
}
