/**
 * Eight machines abandoned in the shaft, and what climbing into one changes.
 *
 * These were animals — a mole, a frog, a pangolin. The owner, after playing:
 * "เปลี่ยนพวกคางคก เป็นแนวเครื่องมือขุดเจาะ รถหรือยานขุดเจาะ เท่ๆ ไม่เอาแนวไทยครับ
 * … เอาแนวอินเตอร์ เท่ๆ จะดีกว่า" — make them drilling machines, rigs and
 * vehicles, and drop the Thai-folk styling for something international.
 *
 * The rules did not change and did not need to: every one of them was already
 * a machine's job described as an animal. A mole that sinks through soil is an
 * auger; a frog that throws you higher is a hydraulic jack; a firefly that
 * lights up hidden blocks is a scanner. Renaming them made the set MORE
 * coherent, not less — a mine full of equipment somebody left behind explains
 * why it is down there far better than a mine full of tame animals did.
 *
 * The research in `docs/RESEARCH.md` says where they belong: in a run-based
 * descent the interesting version of a choice is the one made mid-fall with
 * what the shaft happens to offer, not the one made from a menu before the
 * run starts. So a machine is FOUND — it comes out of a block on the way
 * down — and taking it is a decision because you can only ride one.
 *
 * Three rules hold the whole system together, and they are what keep it from
 * being a list of bonuses:
 *
 * 1. **One rule each.** Every machine changes exactly one thing about digging
 *    or falling. Not a stat line — a rule, the kind you can name in four words
 *    and see the moment it applies.
 * 2. **One at a time.** Climbing into a new one means leaving the one you are
 *    in. The right answer depends on what is below you: a sealed hull before
 *    the water, a pump when the water is close, an auger when the floor is
 *    thick, so the same machine is a prize in one zone and a waste in another.
 * 3. **A hit throws you out instead of costing a heart.** That is the shared
 *    cost, and it is why riding is loud: you can watch your own mistake roll
 *    away from you.
 *
 * None of them adds a button. Pillar 2 (CLAUDE.md section 1) allows exactly
 * two inputs and a machine that needed a third would not be shippable, so
 * every rule below changes something the player is already doing.
 *
 * `fromM` serves pillar 3 — "ลึกแค่ไหนก็มีของใหม่". The farm hands out the two
 * machines that explain the idea; the ones that answer a specific biome show
 * up a zone before that biome does, so finding a dive pod in the ice is the
 * game telling you what is coming.
 */

export type MountId =
  | 'auger'
  | 'jack'
  | 'scanner'
  | 'bulwark'
  | 'loader'
  | 'magrig'
  | 'divepod'
  | 'dredger';

export interface Mount {
  id: MountId;
  /** i18n key. Every one of these has a th and an en entry — a test says so. */
  name: string;
  /** i18n key for the one line that explains the rule. */
  blurb: string;
  /**
   * Bright, like everything else that moves in this game:
   * `tests/contrast.test.ts` holds the whole cast to a ratio against the
   * darkest and the lightest soil, and a machine is seen against both while it
   * is under your feet. The colours survived the rename unchanged — they were
   * chosen by measurement, and a repaint would have to be re-measured.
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
    id: 'auger',
    name: 'mount.auger',
    blurb: 'mount.auger.blurb',
    colour: 0xffa45c,
    fromM: 0,
    // The most literal answer to "I want to go down": the floor stops being a
    // floor. It is also the clearest teacher of the whole system, because you
    // cannot fail to notice it — the head keeps chewing through the soil you
    // land on and only rock will hold you, which is a different game to play
    // for as long as the machine lasts.
    digs: true,
  },
  {
    id: 'jack',
    name: 'mount.jack',
    blurb: 'mount.jack.blurb',
    colour: 0x8ee36a,
    fromM: 0,
    // The opposite lesson, from the same depth: the rams throw you further off
    // everything, which is a gift in a combo and a problem when the water is
    // close. Two machines at 0 m that disagree is what makes the first swap a
    // decision rather than an upgrade.
    bounce: 1.45,
  },
  {
    id: 'scanner',
    name: 'mount.scanner',
    blurb: 'mount.scanner.blurb',
    colour: 0xffcf4d,
    fromM: 120,
    // Limestone is where hidden blocks start mattering and it is the darkest
    // biome in the game, so the survey lamp arrives with the dark.
    reveal: 3,
  },
  {
    id: 'bulwark',
    name: 'mount.bulwark',
    blurb: 'mount.bulwark.blurb',
    colour: 0xe2cfa6,
    fromM: 240,
    // Plate against the two things that punish a fall you have committed to:
    // rock knocked loose above you, and a spiked back you were already
    // dropping onto. It does NOT let you kill a spiked enemy by landing on it
    // — that would delete the role the gun exists for (GDD section 5) — the
    // hull simply takes it and you bounce off.
    armour: true,
  },
  {
    id: 'loader',
    name: 'mount.loader',
    blurb: 'mount.loader.blurb',
    colour: 0xffa3b8,
    fromM: 240,
    // The mine is where the magazine runs out, because everything down there
    // has to be shot rather than stomped. The loader strips rounds out of the
    // spoil it scoops, so a long descent through soil stops being a slow
    // reload.
    scavenge: true,
  },
  {
    id: 'magrig',
    name: 'mount.magrig',
    blurb: 'mount.magrig.blurb',
    colour: 0xa7b6ff,
    fromM: 360,
    // Ice: you cannot stop where you mean to, so the crystals you earn are the
    // ones you slide past. The coil drags them to you instead, which is why it
    // appears in the biome that causes the problem.
    magnet: 3.5,
  },
  {
    id: 'divepod',
    name: 'mount.divepod',
    blurb: 'mount.divepod.blurb',
    colour: 0x6fe3d2,
    fromM: 360,
    // A zone EARLY, on purpose. Finding a sealed hull in the ice is the game
    // telling you what is under the ice, and carrying it down is the first time
    // a machine is worth protecting rather than spending.
    gills: true,
  },
  {
    id: 'dredger',
    name: 'mount.dredger',
    blurb: 'mount.dredger.blurb',
    colour: 0xd4a3ff,
    fromM: 480,
    // The only thing in the game that argues with the clock: it pumps the
    // shaft out behind you. Last, because the water is barely a threat in the
    // first zones and is the whole threat by the lava.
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
