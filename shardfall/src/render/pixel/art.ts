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

const lavafrog: Art = {
  rows: [
    '..##........##..',
    '.#ww#......#ww#.',
    '.#o##oooooo##o#.',
    '#OooooooooooooO#',
    '#oooaaoooaaoooo#',
    '#oooooooooooooo#',
    '.#xxxxxxxxxxxx#.',
    '..##oo####oo##..',
    '..#oo#..#oo#....',
    '..###....###....',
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
// 7. The creatures you ride. Wide and low, because the player sits on top of
//    one: anything tall would put a head where the boots go, and the feet line
//    is what every landing in this game is judged by.
// ---------------------------------------------------------------------------

const mountMole: Art = {
  rows: [
    '....######......',
    '..##OOOOOO##....',
    '.#OoooooooooO#..',
    '#Oooooo#woooooO#',
    '#ooooooooooooaa#',
    '#Ooooooooooooaa#',
    '.#xxooooooxxx#..',
    '..#a##xx##a#....',
    '..#a#....#a#....',
  ],
  accent: 0xffc6d0,
};

const mountFrog: Art = {
  rows: [
    '..##........##..',
    '.#wO#......#Ow#.',
    '.#woo#....#oow#.',
    '..#ooo####ooo#..',
    '.#Ooooooooooo#..',
    '#Oooooooooooox#.',
    '#ooooooooooo#x#.',
    '.#x##oooooo#x#..',
    '..##a#####a##...',
  ],
  accent: 0xf6ffb0,
};

const mountFirefly: Art = {
  rows: [
    '...#######......',
    '..#Owwwwwo#.....',
    '.#Oowwwwwoo#....',
    'aaxoooooooooO#..',
    'aaaxoooooooowo#.',
    'aaxoooooooooO#..',
    '..#OoooooooO#...',
    '...#########....',
  ],
  accent: 0xfff6c8,
};

const mountPangolin: Art = {
  rows: [
    '.......#####....',
    '.....##xOxOx##..',
    '...##xOxOxOxOx#.',
    '..#xOxOxOxOxO#o#',
    '.#xOxOxOxOxOx#ow',
    '#xxOxOxOxOxOx#o#',
    '.##xOxOxOxOx###.',
    '...##x##x##x#...',
  ],
};

const mountAnt: Art = {
  rows: [
    '..#####....###..',
    '.#OooooO#.#OooO#',
    '#Ooooooxxxoooo#a',
    '#ooooooxxxooow#.',
    '#Ooooooxxxoooo#a',
    '.#OooooO#.#OooO#',
    '..#####...#####.',
    '..#..#....#..#..',
  ],
  accent: 0x6b4326,
};

const mountBeetle: Art = {
  rows: [
    '....######......',
    '..##OoooooO#....',
    '.#OooooxooooO#..',
    '#OooooxxooooO#a#',
    '#Oooooxxoooow#aa',
    '#OooooxxooooO#a#',
    '.#OooooxooooO#..',
    '..#x#.#x#.#x#...',
  ],
  accent: 0x8c7a52,
};

const mountEel: Art = {
  rows: [
    '..........######',
    '........##Ooooow',
    '.....####oooooo#',
    '..###Oooooooo##.',
    '.#xoooooooo##...',
    '#xxoooooo##.....',
    '#xx#####........',
    '.##.............',
  ],
};

const mountOtter: Art = {
  rows: [
    '..........####..',
    '........##OoooO#',
    '.....###oooowoo#',
    '..###Ooooooooo#a',
    '#Ooooooooooooo#.',
    '#oooooooooooo#..',
    '.#xoooooooox#...',
    '..##x##..##x#...',
  ],
  accent: 0xfff4d0,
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
  lavafrog,
  hotrock,
  firespirit,
  firesnake,
  stonegolem,

  player,
  flame,

  'boss.plate': bossPlate,
  'boss.joint': bossJoint,
  'boss.digger': bossDigger,
  'boss.naga': bossNaga,

  gem,
  heart,
  gun: gunPickup,
  ammo,
  bomb,

  // the creatures you ride
  'mount.mole': mountMole,
  'mount.frog': mountFrog,
  'mount.firefly': mountFirefly,
  'mount.pangolin': mountPangolin,
  'mount.ant': mountAnt,
  'mount.beetle': mountBeetle,
  'mount.eel': mountEel,
  'mount.otter': mountOtter,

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
