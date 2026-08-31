/**
 * Every creature in the game, drawn as pixels.
 *
 * The owner's call after playing M3: the blocks read well in 3D — they light,
 * they shatter, they have weight — but the creatures were bare geometric
 * solids and one enemy could not be told from another. So the world stays 3D
 * and everything that lives in it is a sprite. That is the classic 2.5D trade:
 * a lit, breakable world with hand-drawn characters standing in front of it,
 * and it is the only way thirty enemies read as thirty enemies at 24 px on a
 * phone.
 *
 * These are data, not drawings on disk. There is no art pipeline, no texture
 * files and no new dependency (CLAUDE.md section 2) — the atlas is painted
 * into a canvas at boot from the grids below, which is also why this file can
 * be unit-tested with no DOM at all.
 *
 * Reading the grids:
 *
 *   .  nothing            o  the creature's own colour
 *   #  ink outline        O  the same colour, lighter — the lit side
 *   w  white              x  the same colour, darker — the shaded side
 *   a  accent (per-sprite; a flame, a lantern, a crystal)
 *
 * Only the shape is written here. The colours come from `config/enemies.ts`
 * and `config/bosses.ts`, so a creature's palette and its silhouette can never
 * drift apart, and a biome's enemies keep the colours the tables already give
 * them.
 *
 * Everything faces RIGHT. The renderer mirrors the quad for anything walking
 * the other way, which is why no sprite below is drawn facing left.
 */

export interface Art {
  /** Rows of pixels, top to bottom. Every row is the same length. */
  rows: string[];
  /** The colour the `a` slot paints with. */
  accent?: number;
  /**
   * A second accent, for the one sprite that needs three colours: the player
   * wears a coat, a hat and a scarf, and a hat the colour of the coat is not a
   * hat. Everything else in the game is one creature in one colour.
   */
  accent2?: number;
}

/** The largest grid any sprite may use. The atlas cell is this size. */
export const MAX_ART = { w: 24, h: 18 } as const;

/** Characters a grid may contain. */
export const ART_CHARS = '.#oOxwab';

const FLAME = 0xffb03a;

// ---------------------------------------------------------------------------
// 1. Farmland — the tutorial biome. Round, soft, nothing with a trick.
// ---------------------------------------------------------------------------

const worm: Art = {
  rows: [
    '.....#####......',
    '...##OOOOO##....',
    '..#OoxooxooxoO#.',
    '.#Ooxooxooxoooo#',
    '.#ooxooxooxoow#o',
    '.#ooooooooooooo#',
    '..#xx##xx##xxx#.',
    '...##..##..###..',
  ],
};

const porcupine: Art = {
  rows: [
    '.#...#...#...#..',
    '###.###.###.###.',
    '#o#o#o#o#o#o#o#.',
    '#OOOOOOOOOOOOO#.',
    '#ooooooooooooo##',
    '#oooooooooooow#o',
    '.#ooooooooooooo#',
    '..#xxxxxxxxxxx#.',
    '...##.###.###...',
    '...#...#...#....',
  ],
};

const grasshopper: Art = {
  rows: [
    '...#...........#',
    '...#o#........#.',
    '...#oo#..#####..',
    '....#oo##OOOOO##',
    '.....#ooooooow#o',
    '....#oooooooooo#',
    '...#ooooooooooo#',
    '....#xxxxxxxxx#.',
    '.....#..#..#....',
    '.....#..#..#....',
  ],
};

const centipede: Art = {
  rows: [
    '..####..',
    '.#OOOO#.',
    '#oooow#.',
    '#oooooo#',
    '.#xxxx#.',
    '#oooooo#',
    '.#xxxx#.',
    '#oooooo#',
    '.#xxxx#.',
    '#oooooo#',
    '.#xxxx#.',
    '.#oooo#.',
    '..#xx#..',
    '..#..#..',
  ],
};

const fieldcrab: Art = {
  rows: [
    '..##.........##.',
    '.#oo#.......#oo#',
    '.#oo##.....##oo#',
    '..##oo#####oo##.',
    '...#OOOOOOOOO#..',
    '..#ooowoooowoo#.',
    '.#oooooooooooo#.',
    '.#xxxxxxxxxxxx#.',
    '..#.#.#..#.#.#..',
    '..#.#.#..#.#.#..',
  ],
};

// ---------------------------------------------------------------------------
// 2. Limestone — wings and drips. The ceiling is dangerous here.
// ---------------------------------------------------------------------------

const cavemoth: Art = {
  rows: [
    '..##........##..',
    '.#OO##....##OO#.',
    '#OoooO#..#Ooooo#',
    '#ooooo#..#ooooo#',
    '.#ooo##oo##ooo#.',
    '..##.#owwo#.##..',
    '.....#oooo#.....',
    '.....#xxxx#.....',
    '......####......',
  ],
};

const spinebat: Art = {
  rows: [
    '..#..........#..',
    '.###..####..###.',
    '#o#####OO#####o#',
    '#ooooo#oo#ooooo#',
    '.#ooo#owwo#ooo#.',
    '..##.#oooo#.##..',
    '.....#xoox#.....',
    '......#..#......',
  ],
};

const batswarm: Art = {
  rows: [
    '#o#...#o#.......',
    '#ooooooo#..#o#..',
    '.#owwo#...#ooo#.',
    '..#oo#.....#w#..',
    '...........#o#..',
    '.......#o#...#o#',
    '.......#ooooooo#',
    '........#owwo#..',
    '.........#oo#...',
  ],
};

const gecko: Art = {
  rows: [
    '..####..',
    '.#OOOO#.',
    '#ooooo##',
    '#oow#oo#',
    '#oooooo#',
    '#o#oo#o#',
    '#.#oo#.#',
    '.#oooo#.',
    '#o#oo#o#',
    '#.#oo#.#',
    '.#oooo#.',
    '.#xxxx#.',
    '..#oo#..',
    '...##...',
  ],
};

const dripsnail: Art = {
  rows: [
    '...####.........',
    '..#xxxx#....#..#',
    '.#xOOOOx#...#..#',
    '#xO####Ox#..#..#',
    '#xO#ww#Ox#.##.#.',
    '#xO#w##Ox####o#.',
    '#xOO##OOxoooooo#',
    '.#xOOOOxoooooo#.',
    '..#xxxx#ooooo#..',
    '..#############.',
  ],
};

// ---------------------------------------------------------------------------
// 3. Abandoned mine — machinery, ghosts and things bolted to the floor.
// ---------------------------------------------------------------------------

const minerat: Art = {
  rows: [
    '.##.........##..',
    '#Oo#.......#oo#.',
    '#ooo#######ooo#.',
    '.#ooooooooooo##.',
    '.#oooooooooow#o#',
    '.#ooooooooooo#..',
    '..#xx#xx#xx##...',
    '..##...#..#.....',
  ],
};

const spiketrap: Art = {
  rows: [
    '..#...#...#...#.',
    '.###.###.###.###',
    '################',
    '#xxxxxxxxxxxxxx#',
    '#x##x##x##x##x#.',
    '################',
  ],
};

const lanternghost: Art = {
  rows: [
    '...######.......',
    '.##OOOOOO##.....',
    '#OoooooooOo#....',
    '#oow#oow#oo#.##.',
    '#oooooooooo#.#a#',
    '#ooooooooooo##a#',
    '#o#o#o#o#o#o#aa#',
    '.#.#.#.#.#.#.#a#',
    '.............##.',
    '................',
  ],
  accent: 0xffe082,
};

const ghostminer: Art = {
  rows: [
    '..######',
    '.#aaaa##',
    '#OOOOOO#',
    '#ooooooo',
    '#oow#oo#',
    '#oooooo#',
    '.#oooo#.',
    '#oooooo#',
    '#oooooo#',
    '.#oooo#.',
    '.#o##o#.',
    '..#..#..',
    '..#..#..',
    '...#.#..',
  ],
  accent: 0xffd54f,
};

const ghostcart: Art = {
  rows: [
    '.#............#.',
    '.#############..',
    '#xOOOOOOOOOOOx#.',
    '#xoooooooooooo#.',
    '#xoooooooooooo#.',
    '#xoooooooooooo#.',
    '.##############.',
    '..#w#......#w#..',
    '.#wxw#....#wxw#.',
    '..#w#......#w#..',
  ],
};

// ---------------------------------------------------------------------------
// 4. Ice — white on white, so these get the strongest outlines in the game.
// ---------------------------------------------------------------------------

const penguin: Art = {
  rows: [
    '.....####.......',
    '...##OOOO##.....',
    '..#Ooooooow#....',
    '..#ooooooo#a#...',
    '.#x#oooooo##....',
    '.#xx#ooooo#.....',
    '.#xxx#oooo#.....',
    '.#xxxxoooo#.....',
    '..#xxxoooo#.....',
    '...########.....',
    '....#aa##aa#....',
  ],
  accent: 0xffb300,
};

const icescorpion: Art = {
  rows: [
    '..###...........',
    '.#waw#..........',
    '.#ooo#..........',
    '..#oo#.......##.',
    '...#oo#.....#oo#',
    '...##ooooooo#oo#',
    '..#Ooooooooo##o#',
    '..#ooowoooooo#..',
    '...#xxxxxxxx#...',
    '...#.#.#.#.#....',
  ],
};

const snowowl: Art = {
  rows: [
    '..##......##....',
    '.#OO######OO#...',
    '#OoooooooooOo#..',
    '#oow#oooow#oo#..',
    '#ooooo#aoooo#o#.',
    '#oooooooooooo#..',
    '.#ooxooxooxo#...',
    '.#oxooxooxoo#...',
    '..#########.....',
    '...#a#..#a#.....',
  ],
  accent: 0xffb74d,
};

const polarbear: Art = {
  rows: [
    '.##..##.',
    '#OO##OO#',
    '#oooooo#',
    '#ow#oow#',
    '#oooooo#',
    '#o#oo#o#',
    '.#oooo#.',
    '#Oooooo#',
    '#oooooo#',
    '#oooooo#',
    '.#oooo#.',
    '.#o##o#.',
    '#o#..#o#',
    '##....##',
  ],
};

const icegiant: Art = {
  rows: [
    '...##########...',
    '..#OOOOOOOOOO#..',
    '.#Ooooooooooo#..',
    '.#owwoooowwoo#..',
    '.#oooooooooooo#.',
    '#xoooooooooooox#',
    '#xoooooooooooox#',
    '#xoo#######ooox#',
    '.#oooooooooooo#.',
    '.####oooooo####.',
    '....#oo##oo#....',
    '....####.###....',
  ],
};

// ---------------------------------------------------------------------------
// 5. Underwater — fins, tentacles and one thing that just sits there.
// ---------------------------------------------------------------------------

const flyingfish: Art = {
  rows: [
    '.##.........##..',
    '#OO##.....##OO#.',
    '#ooooO###Ooooo#.',
    '.#####ooo#####..',
    '#xoooooooooooo##',
    '#xooooooooooow#o',
    '.#xxoooooooooo#.',
    '..####xxxxxx##..',
    '......######....',
  ],
};

const seaurchin: Art = {
  rows: [
    '...#..#..#..#...',
    '....#.#..#.#....',
    '..#..#####..#...',
    '...##ooooo##....',
    '.###ooxxxoo###..',
    '.#..#oxwxo#..#..',
    '.###ooxxxoo###..',
    '...##ooooo##....',
    '..#..#####..#...',
    '....#.#..#.#....',
    '...#..#..#..#...',
  ],
};

const piranha: Art = {
  rows: [
    '.....##.........',
    '..###OO#........',
    '.#Ooooooo####...',
    '#Oooooowo#ooo#..',
    '#owwwwoooo#oo#..',
    '#o#w#w#ooo#o#...',
    '.#xxxxxxx#o#....',
    '..#######.#.....',
  ],
};

const wallsquid: Art = {
  rows: [
    '..####..',
    '.#OOOO#.',
    '#OooooO#',
    '#ow##wo#',
    '#oooooo#',
    '#oooooo#',
    '.#oooo#.',
    '#o#oo#o#',
    '#o#oo#o#',
    '#o#oo#o#',
    '.#.##.#.',
    '#o#..#o#',
    '#.#..#.#',
    '.#....#.',
  ],
};

const giantturtle: Art = {
  rows: [
    '....########....',
    '..##xxxxxxxx##..',
    '.#xOO##OO##OOx#.',
    '#xOooooooooooOx#',
    '#xoo##oo##oooox#',
    '#xoooooooooooox#',
    '.#xxxxxxxxxxxx#.',
    '####oooo####oo##',
    '#oo#xxxx#oo#ww#.',
    '####....####w#..',
  ],
};

// ---------------------------------------------------------------------------
// 6. Lava — everything here glows, so these carry an accent colour.
// ---------------------------------------------------------------------------

/*
 * EMBER HOPPER. This was a lava frog — two eyes on stalks and splayed legs —
 * until the owner asked for the toads to go: "เปลี่ยนพวกคางคก". It kept the
 * job (it hops, you stomp it) and lost the face: a cracked lump of cooling
 * magma on two stubby legs, glowing along the fissures. Nothing in the lava
 * biome needs to be an animal for the biome to read.
 */
const slagbound: Art = {
  rows: [
    '.....######.....',
    '...##OaaaaO##...',
    '..#OooaooaooO#..',
    '.#OoooaooaoooO#.',
    '#Ooooaooooaoooo#',
    '#oooaooooooooao#',
    '.#xxaxxxxxxaxx#.',
    '..##a######a##..',
    '..#oo#....#oo#..',
    '..####....####..',
  ],
  accent: FLAME,
};

const hotrock: Art = {
  rows: [
    '....######......',
    '..##xaaax##.....',
    '.#xoaoooax#.....',
    '#xooooaoooo##...',
    '#ooaooooooaoo#..',
    '#oooooaooooooo#.',
    '.#ooaoooooaoo#..',
    '.#oooooaooooo#..',
    '..#xxxxxxxxx#...',
    '...#########....',
  ],
  accent: FLAME,
};

const firespirit: Art = {
  rows: [
    '...#....##......',
    '..#a#..#aa#.....',
    '..#aa##aaa#.....',
    '.#aaaaaaaaa#....',
    '.#aOOOOOOOa#....',
    '#aOow#w#ooOa#...',
    '#aOoooooooOa#...',
    '#aOoooooooOa#...',
    '.#aOooooooa#....',
    '..#aaooooa#.....',
    '...#aaaaa#......',
    '....#####.......',
  ],
  accent: FLAME,
};

const firesnake: Art = {
  rows: [
    '..####..',
    '.#Oaao#.',
    '#Oow#oo#',
    '#ooooao#',
    '.#oaoo#.',
    '..#oo#..',
    '.#oaoo#.',
    '.#ooao#.',
    '..#oo#..',
    '.#oaoo#.',
    '.#ooao#.',
    '..#oo#..',
    '..#aa#..',
    '...##...',
  ],
  accent: FLAME,
};

const stonegolem: Art = {
  rows: [
    '..###....###....',
    '.#xO#####Oxo#...',
    '#xOooooooooox#..',
    '#xoawooooawoox#.',
    '#xoooooooooooox#',
    '#xooo######ooox#',
    '#xoooooooooooox#',
    '.#xoooooooooox#.',
    '..############..',
    '..#oo##..##oo#..',
    '..#oo#....#oo#..',
    '..####....####..',
  ],
  accent: FLAME,
};

// ---------------------------------------------------------------------------
// The player, and the three bosses.
// ---------------------------------------------------------------------------

/**
 * The one sprite whose colours are its own rather than a table's: the player
 * has to read as the same person in every biome, so its palette is fixed and
 * `o` is the suit.
 */
const player: Art = {
  rows: [
    '.....####.....',
    '...##bbbb##...',
    '..#bbbbbbbb#..',
    '..#bbbbbbbb#..',
    '.#aaaaaaaaaa#.',
    '##############',
    '.####....####.',
    '..#ww#oo#ww#..',
    '..#ww#oo#ww#..',
    '...#oooooo#...',
    '..#aaaaaaaa#..',
    '.#oooooooooo#.',
    '#oox#oooo#xoo#',
    '#ooo#oooo#ooo#',
    '#oooo####oooo#',
    '.#oo#....#oo#.',
    '.#bb#....#bb#.',
    '.####....####.',
  ],
  accent: 0xe8452f,
  accent2: 0x6b4326,
};

/** The muzzle flash under the boots, drawn only while the gun is firing. */
const flame: Art = {
  rows: [
    '.#aa#...',
    '#aaaa#..',
    '#aOOa#..',
    '.#aa#...',
    '..##....',
  ],
  accent: 0xffdc50,
};

/** Boss 1: armoured plate. Bullets ring off this. */
const bossPlate: Art = {
  rows: [
    '.########.',
    '#xOOOOOOx#',
    '#xo####ox#',
    '#xo#ww#ox#',
    '#xo####ox#',
    '#xoooooox#',
    '#xo####ox#',
    '#xxxxxxxx#',
    '.########.',
  ],
};

/** Boss 1: the soft joint between two plates. The only way in. */
const bossJoint: Art = {
  rows: [
    '..####..',
    '.#Oooo#.',
    '#oooooo#',
    '#oawwao#',
    '#oooooo#',
    '.#xxxx#.',
    '..####..',
  ],
  accent: 0xff4d6d,
};

/** Boss 2: the ghost digger, drill and all. Immune to everything you fire. */
const bossDigger: Art = {
  rows: [
    '....##########..........',
    '..##OOOOOOOOOO##........',
    '.#Ooooooooooooo#........',
    '#Ooow#ooooow#oo#........',
    '#ooooooooooooooo##......',
    '#ooo#ooooo#ooooooo##....',
    '#oooooooooooooooaaao##..',
    '.#ooooooooooooooaaaaao##',
    '.#xxxxxxxxxxxxxxaaaao##.',
    '..#xxxxxxxxxxxxxaaao##..',
    '...#############aao##...',
    '.................a##....',
  ],
  accent: 0xcfd8dc,
};

/** Boss 3: the naga. Goes through walls, so it is drawn without feet. */
const bossNaga: Art = {
  rows: [
    '..............#####.....',
    '............##OOOOO##...',
    '...........#Oooooooo#...',
    '..#####....#Oow#oow#o#..',
    '.##OOO##..#Oooooooooo#..',
    '#Ooooooo##Ooooooaaooo#..',
    '#ooooooooooooooaaaao#...',
    '#ooooooooooooooooo##....',
    '.#xxoooooooooooo##......',
    '..##xxxxoooooo##........',
    '....####xxxx###.........',
    '........#####...........',
  ],
  accent: 0xfff176,
};

/*
 * The deep four, at the full 24x18 the atlas cell allows.
 *
 * Bigger than the early three because the owner asked for it — "บอสขอตัวใหญ่
 * นิดนึง" — and because they arrive after two thousand metres of the same
 * silhouettes. Each is built around the one thing it does, so the shape tells
 * you the fight before the first attack does: horns forward on the charger,
 * fists on the golem, jaws and wings on the dragon, an eye and a barrel on the
 * machine.
 */

/** QILIN — horned, four-legged, and always facing the way it is about to run. */
const bossQilin: Art = {
  rows: [
    '.....a....a.............',
    '......a..a..............',
    '.......aa...............',
    '...#########............',
    '..#OOOooooo##...........',
    '.#Ooow#oooooo##.........',
    '#Oooooooooooooo##.......',
    '#ooooooooooooooooo##....',
    '#Ooooooooooooooooooo#...',
    '.#xoooooooooooooooo#aa..',
    '..#xxooooooooooooo#aaaa.',
    '...##x##xx##xx##x#aaa...',
    '....#o#..#o#..#o#.......',
    '....###..###..###.......',
  ],
  accent: 0xfff2a8,
};

/** GOLEM — a slab of rock with two fists, and the fists are the whole fight. */
const bossGolem: Art = {
  rows: [
    '.....##########.........',
    '....#OOOOOOOOOO#........',
    '...#Ooow##oow#oo#.......',
    '..#Ooooooooooooo#.......',
    '..#oooooo##ooooo#.......',
    '.##ooooooooooooo##......',
    '#aa#ooooooooooooo#aa#...',
    '#aaa#xxxxxxxxxxx#aaaa#..',
    '#aaa#..........#aaaaa#..',
    '#aa#............#aaaa#..',
    '.##..............##a##..',
    '...####....####.........',
    '..#Oxxo#..#Oxxo#........',
    '..######..######........',
  ],
  accent: 0x8f7f66,
};

/** DRAGON — wings up, jaws down. What comes out of the jaws is the fight. */
const bossDragon: Art = {
  rows: [
    '#x#..................#x#',
    '#xx#................#xx#',
    '#xxx#....######....#xxx#',
    '#xxxx#..#OOOOOO#..#xxxx#',
    '#xxxxx##Ooow#oo##xxxxx#.',
    '.#xxxx#Oooooooooo#xxxx#.',
    '..#xxx#oooooooooo#xxx#..',
    '...##xx#oooooooo#xx##...',
    '.....##Ooooooooo##......',
    '.......#ooooooo#........',
    '.......#xoooox#.........',
    '........#a##a#..........',
    '........aaaaaa..........',
    '.........aaaa...........',
  ],
  accent: 0xffb03a,
};

/** SENTINEL — one eye, one barrel, and a hull that says neither is decoration. */
const bossSentinel: Art = {
  rows: [
    '....##############......',
    '...#OOOOOOOOOOOOO#......',
    '..#Oooooooooooooo#......',
    '..#Ooo#aaaaaa#ooo#......',
    '..#Ooo#awwwwa#ooo#......',
    '..#Ooo#aaaaaa#ooo#......',
    '..#Oooooooooooooo#aaaa..',
    '..#Ooooooooooooooo#aaaa.',
    '..#xoooooooooooooo#aaaa.',
    '..#xxxxxxxxxxxxxxx#aaaa.',
    '...#O#O#O#O#O#O#O#aaaa..',
    '...###############......',
    '....##..........##......',
    '...####........####.....',
  ],
  accent: 0x6fd6ff,
};

// ---------------------------------------------------------------------------
// Pickups. Small, high contrast, and readable while everything else moves.
// ---------------------------------------------------------------------------

const gem: Art = {
  rows: [
    '..####..',
    '.#OOww#.',
    '#OoooOo#',
    '#oooooo#',
    '.#oooo#.',
    '..#oo#..',
    '...##...',
  ],
};

const heart: Art = {
  rows: [
    '.##..##.',
    '#OO##OO#',
    '#oooooo#',
    '#oooooo#',
    '.#oooo#.',
    '..#oo#..',
    '...##...',
  ],
};

const gunPickup: Art = {
  rows: [
    '..######',
    '.#OOOOO#',
    '#ooooo##',
    '#oo#####',
    '#oo#....',
    '#xx#....',
    '.##.....',
  ],
};

const ammo: Art = {
  rows: [
    '.##..##.',
    '#OO##OO#',
    '#oo##oo#',
    '#oo##oo#',
    '#xx##xx#',
    '.##..##.',
  ],
};

/** Dynamite the ghost digger drops. Its own sprite so the fuse is visible. */
const bomb: Art = {
  rows: [
    '.....#a.',
    '....#a#.',
    '..####..',
    '.#Oooo#.',
    '#oooooo#',
    '#ooooOo#',
    '.#xxxx#.',
    '..####..',
  ],
  accent: 0xffd54f,
};

// ---------------------------------------------------------------------------
// 7. The machines you ride. Wide and low, because the player sits on top of
//    one: anything tall would put a cab where the boots go, and the feet line
//    is what every landing in this game is judged by.
//
//    These were animals until the owner asked for equipment instead — "แนว
//    เครื่องมือขุดเจาะ รถหรือยานขุดเจาะ". At sixteen pixels a machine reads by
//    exactly two things: a hard flat underside (tracks, skids, a hull) and one
//    working part on the right in the accent colour — a drill head, a scoop,
//    a magnet, a lamp. That working part is the sprite's whole job: it is what
//    tells you which rule you just climbed into, from across the shaft, while
//    falling.
// ---------------------------------------------------------------------------

/*
 * The grammar, arrived at by drawing them once and looking at the result: the
 * first pass gave every machine a rounded hull and a one-pixel working part,
 * and on screen they were eight coloured blobs — the jack read as a cushion,
 * the dredger still read as a fish. At sixteen pixels a machine is three things
 * and it needs all three:
 *
 *   a FLAT bottom edge          tracks, wheels or skids. Nothing alive is flat
 *                               underneath, so this alone kills the animal read
 *   a CAB                       one white window, which puts a driver in it
 *   a FAT working part          the drill, dish, scoop or magnet, in the accent
 *                               colour and at least three pixels across, or it
 *                               disappears at this size
 *
 * The accent is the part that says WHICH machine, so it is always on the right,
 * always the widest thing outside the hull, and never shares a colour with the
 * body.
 */

/** AUGER CRAWLER — tracked, with a drill head. The reason the floor gives way. */
const mountAuger: Art = {
  rows: [
    '.###########....',
    '#OOOOOOOOOOO#...',
    '#OoooowwoooO#aa.',
    '#Ooooooooooo#aaa',
    '#ooooooooooo#aaa',
    '#xxxxxxxxxxx#aa.',
    '#O#O#O#O#O#O#...',
    '.###########....',
  ],
  accent: 0xdfe6f2,
};

/** JUMP JACK — a hull on two hydraulic rams, coiled and about to go. */
const mountJack: Art = {
  rows: [
    '..###########...',
    '.#OOOOOOOOOO#...',
    '#OoowwoooooooO#.',
    '#ooooooooooooo#.',
    '#xxxxxxxxxxxxx#.',
    '.#aaa#...#aaa#..',
    '.#aaa#...#aaa#..',
    '##aaa##.##aaa##.',
  ],
  accent: 0xf6ffb0,
};

/** SCAN DRONE — hovering, with a survey dish. It finds the hidden stone. */
const mountScanner: Art = {
  rows: [
    '..########..aaa.',
    '.#OOOOOOO#.aaaa.',
    '#OoowwoooO#aaaaa',
    '#Ooooooooo#aaaa.',
    '#ooooooooo#aaa..',
    '#xxxxxxxxx#.....',
    '.#a#....#a#.....',
    '..a......a......',
  ],
  accent: 0xfff6c8,
};

/** PLATE HAULER — overlapping armour the whole way along, on heavy wheels. */
const mountBulwark: Art = {
  rows: [
    '.#############..',
    '#xOx#xOx#xOx#O#.',
    '#xOx#xOx#xOx#Ow#',
    '#xOx#xOx#xOx#O#.',
    '#xOx#xOx#xOx#O#.',
    '#xxxxxxxxxxxxx#.',
    '#OO#O#O#O#O#OO#.',
    '.#############..',
  ],
};

/** SALVAGE LOADER — a scoop out front. What it digs, it strips for rounds. */
const mountLoader: Art = {
  rows: [
    '..########..aaa.',
    '.#OOOOOOO#.aaaa.',
    '#OoowwoooO#aaaaa',
    '#Ooooooooo#aaaa.',
    '#ooooooooo#aaaa.',
    '#xxxxxxxxx#aaa..',
    '#OO#O#O#OO#.....',
    '.##########.....',
  ],
  accent: 0xffc79a,
};

/** MAGNET RIG — the coil drags a crystal to you across a gap you cannot cross. */
const mountMagrig: Art = {
  rows: [
    '..########..aaa.',
    '.#OOOOOOO#.aa#a.',
    '#OoowwoooO#aa#..',
    '#Ooooooooo#aa#..',
    '#ooooooooo#aa#..',
    '#xxxxxxxxx#aa#a.',
    '#O#O#O#O#O#.aaa.',
    '.##########.....',
  ],
  accent: 0xff6b6b,
};

/** DIVE POD — a sealed hull and a screw. The water cannot get into this one. */
const mountDivepod: Art = {
  rows: [
    '.....########...',
    '...##OOOOOOO##..',
    '#a##OowwwoooooO#',
    'aaa#Oowwwooooooo',
    '#a##Oooooooooo##',
    '...##xxxxxxxx#..',
    '.....########...',
    '................',
  ],
  accent: 0xbfe9ff,
};

/** PUMP DREDGER — the intake pipe. It empties the shaft behind you as you fall. */
const mountDredger: Art = {
  rows: [
    '.....#########..',
    'aaa##OOOOOOOOO#.',
    'aaa#OoowwoooooO#',
    'aaa#Ooooooooooo#',
    'aaa#Oooooooooo#.',
    'aaa##xxxxxxxx#..',
    '.....#O#..#O#...',
    '.....###..###...',
  ],
  accent: 0x9be8ff,
};

// ---------------------------------------------------------------------------
// 8. Power-ups. Small, because they lie on the floor next to crystals and
//    hearts and have to be told apart from them at a glance while falling.
// ---------------------------------------------------------------------------

const powYantra: Art = {
  rows: [
    '########',
    '#oaaaao#',
    '#a#oo#a#',
    '#aooooa#',
    '#a#oo#a#',
    '#oaaaao#',
    '########',
  ],
  accent: 0x8b1a1a,
};

const powRaft: Art = {
  rows: [
    '.######.',
    '#oxoxoxo',
    '#oxoxoxo',
    'axoxoxoa',
    '#oxoxoxo',
    '.######.',
  ],
  accent: 0x6b4b2a,
};

const powTime: Art = {
  rows: [
    '.######.',
    '#wwwwww#',
    '.#Oooo#.',
    '..#oo#..',
    '.#oooO#.',
    '#wwwwww#',
    '.######.',
  ],
};

const powMagnet: Art = {
  rows: [
    '.##..##.',
    '#Oo##oO#',
    '#oo##oo#',
    '#oo##oo#',
    '#oooooo#',
    '.#Oooo#.',
    '..####..',
  ],
};

const powWings: Art = {
  rows: [
    '.##....##.',
    '#Ooo##ooO#',
    '#oooooooo#',
    '#xoo##oox#',
    '.#o#..#o#.',
    '..##..##..',
  ],
};

const powBomb: Art = {
  rows: [
    '.....#a.',
    '..###.a.',
    '.#Oooo#.',
    '#oooooo#',
    '#Ooooox#',
    '.#oxxx#.',
    '..####..',
  ],
  accent: 0xffd23f,
};

/**
 * One mote of a boss's aura.
 *
 * Deliberately tiny and round, with no outline: a ring of these is read as a
 * band of light, and an outline at this size turns each one into a bead. `o`
 * takes the boss's own colour, so the four rings tell the four bosses apart at
 * a glance — which is the thing the sprites themselves stopped doing once they
 * were all 72 to 84 px of rounded silhouette.
 */
const bossMote: Art = {
  rows: [
    '.OO.',
    'Oooo',
    'Oooo',
    '.OO.',
  ],
};

const powStar: Art = {
  rows: [
    '...##...',
    '..#oo#..',
    '##oooo##',
    '#oooooo#',
    '.#oooo#.',
    '.#o##o#.',
    '.##..##.',
  ],
};

/*
 * The three that keep you alive.
 *
 * All three read as one shape at 8 px: a heart, a jar, a shield. `o` is the
 * power's own colour off `config/powers.ts`, so the silhouette carries the
 * meaning and the paint carries which one it is.
 */
const powVessel: Art = {
  rows: [
    '.##..##.',
    '#oo##oo#',
    '#oooooo#',
    '#oooooo#',
    '.#oooo#.',
    '..#oo#..',
    '...##...',
  ],
};

/** A stoppered jar of salve. */
const powMend: Art = {
  rows: [
    '..####..',
    '..#oo#..',
    '.######.',
    '#oooooo#',
    '#o#oo#o#',
    '#oooooo#',
    '.######.',
  ],
};

/** A charm on a cord: a shield with a notch out of the top. */
const powWard: Art = {
  rows: [
    '.#.##.#.',
    '########',
    '#oooooo#',
    '#o####o#',
    '#oooooo#',
    '.#oooo#.',
    '..####..',
  ],
};

const powGiant: Art = {
  rows: [
    '..####..',
    '.#OwwO#.',
    '#OowwooO',
    '#owwwwo#',
    '.######.',
    '..#aa#..',
    '..#aa#..',
  ],
  accent: 0xf3e0c0,
};

/**
 * Every sprite in the game, by key.
 *
 * Enemy keys match `config/enemies.ts` exactly and a test fails if one is
 * missing — thirty enemies with twenty-nine sprites would silently draw one of
 * them as something else, which is the exact failure this whole change is
 * meant to fix.
 */

// ---------------------------------------------------------------------------
// 7-12. The crystal depths. Everything down here is faceted rather than furry:
// hard edges, a lit facet and a shaded one, so a creature reads as grown out of
// the wall it is standing on. Same five roles as every biome above.
// ---------------------------------------------------------------------------

const sporehop: Art = {
  rows: [
    '....####....',
    '..##OOOO##..',
    '.#OoooooooO#',
    '#Oooowooooo#',
    '#ooooooooox#',
    '.#xxxxxxxx#.',
    '..#o#..#o#..',
    '..##....##..',
  ],
};

const thornpod: Art = {
  rows: [
    '..#..#..#..#',
    '.###.##.###.',
    '#O#o#o#o#o#O',
    '#OOOOOOOOOO#',
    '#oooowoooooo',
    '#oooooooooo#',
    '.#xxxxxxxx#.',
    '..##.##.##..',
  ],
};

const sporemoth: Art = {
  rows: [
    '.##......##.',
    '#OO##..##OO#',
    '#oooo##oooo#',
    '.#oo#ww#oo#.',
    '..###oo###..',
    '....#oo#....',
    '....#xx#....',
    '.....##.....',
  ],
};

const vinecrawler: Art = {
  rows: [
    '..####..',
    '.#OOOO#.',
    '#ooowoo#',
    '#oooooo#',
    '.#o##o#.',
    '#oooooo#',
    '.#xxxx#.',
    '#oooooo#',
    '.#o##o#.',
    '.#oooo#.',
    '..#xx#..',
    '...##...',
  ],
};

const mossgolem: Art = {
  rows: [
    '..##....##..',
    '.#Oo####oO#.',
    '#OooOOOOooO#',
    '#oowoooowoo#',
    '#oooooooooo#',
    '#xoooooooox#',
    '.#xxxxxxxx#.',
    '.#o#....#o#.',
    '.###....###.',
  ],
};

const rosebeetle: Art = {
  rows: [
    '...######...',
    '..#OOOOOO#..',
    '.#OoooooooO#',
    '#Ooooowooooo',
    '#oo#oooo#oo#',
    '#oooooooooo#',
    '.#xxxxxxxx#.',
    '..#.#..#.#..',
  ],
};

const shardquill: Art = {
  rows: [
    '.#.#.#.#.#.#',
    '###########.',
    '#OOOOOOOOO#.',
    '#oooowoooo##',
    '#ooooooooo#o',
    '#xxxxxxxxx#.',
    '.##.##.##...',
  ],
};

const prismbat: Art = {
  rows: [
    '#o#......#o#',
    '#oo#....#oo#',
    '#ooo####ooo#',
    '.#OOwwwwOO#.',
    '..#oooooo#..',
    '...#xxxx#...',
    '....#..#....',
  ],
};

const rosecrawler: Art = {
  rows: [
    '..####..',
    '.#OOOO#.',
    '#Ooowo##',
    '#oooooo#',
    '#o#oo#o#',
    '.#oooo#.',
    '#o#oo#o#',
    '.#oooo#.',
    '.#xxxx#.',
    '..#oo#..',
    '..#..#..',
  ],
};

const geodeshell: Art = {
  rows: [
    '...######...',
    '..#OOOOOO#..',
    '.#O######O#.',
    '#Oo#wwww#oO#',
    '#oo#oooo#oo#',
    '#ooo####ooo#',
    '#xoooooooox#',
    '.#xxxxxxxx#.',
    '..##....##..',
  ],
};

const driftjelly: Art = {
  rows: [
    '...####.....',
    '..#OOOO#....',
    '.#OooooooO#.',
    '#Ooowooooo#.',
    '#ooooooooo#.',
    '.#xx##xx#x#.',
    '.#o#.#o#.#o#',
    '..#...#...#.',
  ],
};

const voidurchin: Art = {
  rows: [
    '..#..#..#...',
    '#.###.##.#.#',
    '.#OOOOOOO#..',
    '#OooooooooO#',
    '#oowoooowoo#',
    '.#ooooooo#..',
    '#.#xxxxx#.#.',
    '..#..#..#...',
  ],
};

const nullmoth: Art = {
  rows: [
    '.##......##.',
    '#OO#....#OO#',
    '#ooo#..#ooo#',
    '.#oo####oo#.',
    '..#owwwwo#..',
    '...#oooo#...',
    '...#xxxx#...',
    '....####....',
  ],
};

const gravcrawler: Art = {
  rows: [
    '..####..',
    '.#OOOO#.',
    '#Oooooo#',
    '#oow#oo#',
    '.#oooo#.',
    '#o#oo#o#',
    '#.#oo#.#',
    '.#oooo#.',
    '.#xxxx#.',
    '#o#oo#o#',
    '..####..',
  ],
};

const amethystbrute: Art = {
  rows: [
    '..#....#....',
    '.###..###...',
    '#OOO##OOO#..',
    '#OooooooO##.',
    '#oowoooooo#o',
    '#oooooooooo#',
    '#xoooooooox#',
    '.#xxxxxxxx#.',
    '.##.####.##.',
  ],
};

const emberhop: Art = {
  rows: [
    '....####....',
    '..##OOOO##..',
    '.#OoooooooO#',
    '#Ooowoooooo#',
    '#ooooooooox#',
    '.#xxxxxxx#..',
    '..#o#.#o#...',
    '..##...##...',
  ],
};

const cinderquill: Art = {
  rows: [
    '.#..#..#..#.',
    '###.###.###.',
    '#O#o#o#o#o#.',
    '#OOOOOOOOO##',
    '#oooowooooo#',
    '#ooooooooo#o',
    '.#xxxxxxx#..',
    '..##.#.##...',
  ],
};

const ashkite: Art = {
  rows: [
    '#oo#......#o',
    '#ooo##..##oo',
    '.#oooo##ooo#',
    '..#OOwwwwO#.',
    '...#oooooo#.',
    '....#xxxx#..',
    '.....####...',
  ],
};

const ventcrawler: Art = {
  rows: [
    '..####..',
    '.#OOOO#.',
    '#Ooowoo#',
    '#oooooo#',
    '.#o##o#.',
    '#oooooo#',
    '#o#oo#o#',
    '.#oooo#.',
    '.#xxxx#.',
    '#oooooo#',
    '..#..#..',
  ],
};

const amberhusk: Art = {
  rows: [
    '..########..',
    '.#OOOOOOOO#.',
    '#OooooooooO#',
    '#oowoooowoo#',
    '#oooooooooo#',
    '#o########o#',
    '#xoooooooox#',
    '.#xxxxxxxx#.',
    '..#.#..#.#..',
  ],
};

const gildedmite: Art = {
  rows: [
    '...######...',
    '..#OOOOOO#..',
    '.#OoooooooO#',
    '#Ooowooowoo#',
    '#oooooooooo#',
    '.#xxxxxxxx#.',
    '..#.#..#.#..',
    '..#.#..#.#..',
  ],
};

const goldspine: Art = {
  rows: [
    '..#.#..#.#..',
    '.###.##.###.',
    '#OOOOOOOOOO#',
    '#OooooooooO#',
    '#oowoooowoo#',
    '#oooooooooo#',
    '.#xxxxxxxx#.',
    '..##.##.##..',
  ],
};

const coinmoth: Art = {
  rows: [
    '..##....##..',
    '.#OO#..#OO#.',
    '#Oooo##oooO#',
    '#ooo#ww#ooo#',
    '.#o#oooo#o#.',
    '...#oooo#...',
    '...#xxxx#...',
    '....####....',
  ],
};

const bullioncrawler: Art = {
  rows: [
    '..####..',
    '.#OOOO#.',
    '#OooooO#',
    '#oow#oo#',
    '#oooooo#',
    '.#xxxx#.',
    '#OooooO#',
    '#oooooo#',
    '.#xxxx#.',
    '#oooooo#',
    '..#oo#..',
  ],
};

const goldenidol: Art = {
  rows: [
    '....####....',
    '..##OOOO##..',
    '.#OoooooooO#',
    '#OowoooowoO#',
    '#oooooooooo#',
    '#o#oooooo#o#',
    '#xoooooooox#',
    '.#xxxxxxxx#.',
    '.####..####.',
  ],
};

const glasshop: Art = {
  rows: [
    '.....##.....',
    '...##OO##...',
    '..#OooooO#..',
    '.#Ooowoooo#.',
    '#OooooooooO#',
    '#ooooooooox#',
    '.#xxxxxxx#..',
    '..#o#.#o#...',
  ],
};

const prismquill: Art = {
  rows: [
    '..#..#..#...',
    '.###.##.###.',
    '#O#O#O#O#O#.',
    '#OOOOOOOOO##',
    '#ooowooooo#o',
    '#ooooooooo#.',
    '.#xxxxxxx#..',
    '..##.##.##..',
  ],
};

const glasswing: Art = {
  rows: [
    '#o#........#',
    '#ooo#....#oo',
    '.#oooo##ooo#',
    '..#OOwwwwO#.',
    '..#oooooooo#',
    '...#xxxxxx#.',
    '....##..##..',
  ],
};

const clearcrawler: Art = {
  rows: [
    '..####..',
    '.#OOOO#.',
    '#Ooowo##',
    '#oooooo#',
    '.#o##o#.',
    '.#oooo#.',
    '#o#oo#o#',
    '.#oooo#.',
    '.#xxxx#.',
    '#o#oo#o#',
    '..#..#..',
  ],
};

const crystalward: Art = {
  rows: [
    '.....##.....',
    '...##OO##...',
    '..#OooooO#..',
    '.#Oooooooo#.',
    '#OowoooowoO#',
    '#oooooooooo#',
    '#o#oooooo#o#',
    '.#xxxxxxxx#.',
    '..##....##..',
  ],
};

export const ART: Record<string, Art> = {
  // farmland
  worm,
  porcupine,
  grasshopper,
  centipede,
  fieldcrab,
  // limestone
  cavemoth,
  spinebat,
  batswarm,
  gecko,
  dripsnail,
  // mine
  minerat,
  spiketrap,
  lanternghost,
  ghostminer,
  ghostcart,
  // ice
  penguin,
  icescorpion,
  snowowl,
  polarbear,
  icegiant,
  // underwater
  flyingfish,
  seaurchin,
  piranha,
  wallsquid,
  giantturtle,
  // lava
  slagbound,
  hotrock,
  firespirit,
  firesnake,
  stonegolem,

  player,
  flame,

  'boss.mote': bossMote,
  'boss.plate': bossPlate,
  'boss.joint': bossJoint,
  'boss.digger': bossDigger,
  'boss.naga': bossNaga,
  'boss.qilin': bossQilin,
  'boss.golem': bossGolem,
  'boss.dragon': bossDragon,
  'boss.sentinel': bossSentinel,

  gem,
  heart,
  gun: gunPickup,
  ammo,
  bomb,

  // the creatures you ride
  'mount.auger': mountAuger,
  'mount.jack': mountJack,
  'mount.scanner': mountScanner,
  'mount.bulwark': mountBulwark,
  'mount.loader': mountLoader,
  'mount.magrig': mountMagrig,
  'mount.divepod': mountDivepod,
  'mount.dredger': mountDredger,

  // power-ups
  'power.yantra': powYantra,
  'power.raft': powRaft,
  'power.timecrystal': powTime,
  'power.magnet': powMagnet,
  'power.wings': powWings,
  'power.pocketbomb': powBomb,
  'power.star': powStar,
  'power.giant': powGiant,

  // the crystal depths
  sporehop, thornpod, sporemoth, vinecrawler, mossgolem,
  rosebeetle, shardquill, prismbat, rosecrawler, geodeshell,
  driftjelly, voidurchin, nullmoth, gravcrawler, amethystbrute,
  emberhop, cinderquill, ashkite, ventcrawler, amberhusk,
  gildedmite, goldspine, coinmoth, bullioncrawler, goldenidol,
  glasshop, prismquill, glasswing, clearcrawler, crystalward,
  'power.vessel': powVessel,
  'power.mend': powMend,
  'power.ward': powWard,
};

export const ART_KEYS = Object.keys(ART);
