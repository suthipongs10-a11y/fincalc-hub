/**
 * Seven bosses: three early, then one every five zones for as long as the run
 * lasts.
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
 *
 * ---
 *
 * The last three bosses used to be all of them, and the last one was fought at
 * zone 5. Past 600 m the game had no bosses at all, which the owner found the
 * hard way at 2,400 m: "เกมช่วงลึกๆ ไม่ค่อยมีอะไรพิเศษ … ทุก 5 โซน เพิ่มบอสให้
 * หน่อยครับ". So there are four more, on a five-zone cycle that never ends, and
 * they are the four he named: กิเลน, โกเลม, มังกร, หุ่นยนต์.
 *
 * They are ordered by how hard they are to fight, not by when he said them —
 * "ไล่ตามความเก่ง" — and each one attacks in the way he described. Bigger, too,
 * by about a third: they are the reward for getting deep and they should fill
 * more of the screen than the ones guarding the first six hundred metres.
 *
 * Every one of the four can also FOLLOW YOU DOWN. See `Run.stepBoss`: outrunning
 * a deep boss into the rest room no longer loses it, it waits outside the room
 * and comes back with whatever health you left it.
 */

export type BossKind =
  | 'centipede' | 'digger' | 'naga'
  // The deep four, in the order they are met.
  | 'qilin' | 'golem' | 'dragon' | 'sentinel';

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
  /** Wider and taller than the early three, in px. Defaults to the old size. */
  w?: number;
  h?: number;
  /**
   * It does not give up when you reach the rest room.
   *
   * The early three break off, which is a deliberate escape hatch while the
   * player is still learning. The deep four wait for you and come back — the
   * owner asked for it in as many words: "บอสถ้าไม่โดนจัดการ มันจะตามเราลงมา
   * เรื่อยๆ".
   */
  chases?: boolean;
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

/**
 * The deep cycle, in difficulty order.
 *
 * A charger you can read, a slow thing that hits the floor, a flyer that sets
 * the air on fire, and a machine that shoots back. Each is one attack, which is
 * the same rule the mounts and the biomes follow: a boss you cannot describe in
 * four words is a boss nobody learns to fight.
 */
const DEEP: BossDef[] = [
  {
    // Fast, and it telegraphs. It winds up on one side of the shaft and runs
    // straight across; everything about the fight is reading that wind-up.
    key: 'qilin',
    name: 'boss.qilin',
    zone: 10,
    // Every one of these four is a measured number, not a guess: 60 seeds,
    // pistol only, the same policy `tests/boss.test.ts` uses.
    //
    // Nine was measured against a fight that no longer exists. These four used
    // to be shootable the entire time, which made them stationary targets under
    // a downward-only gun: they died in under three seconds and health was
    // priced to stretch that out. Now they are plated except while committed
    // to an attack, so health buys hits in a narrow window instead of seconds
    // of held trigger, and the same nine came out at 67%. Five is 80% — a
    // fight a competent player wins four times in five and loses the fifth.
    //
    // Re-measured at 200 seeds once the plates actually cycled (they had been
    // open 100% of the time after the first charge — see updateBoss): five is
    // 83%, with the bot now holding fire through the wind-up and spending a
    // full magazine on the recovery, which it does directly under the gun.
    hp: 5,
    reward: 150,
    colour: 0x8fe3ff,
    w: 72,
    h: 44,
    chases: true,
  },
  {
    // "โกเลมไล่มาทุบเรา". It comes down on top of you and hits the floor, and
    // the floor gives — which is what makes it dangerous in a game where the
    // floor is the only thing holding you up.
    key: 'golem',
    name: 'boss.golem',
    // Pale stone, not the tan it started as. The deep four are met in every
    // biome the loop passes through, not one, so their colours are measured
    // against the WORST of the twelve soils rather than against the one biome
    // that happens to sit at their first zone — #b9a17e read 1.43 against the
    // ice, which is a golem you find out about by being hit by it.
    zone: 15,
    // Seven, and the drop from nine is a bug being paid for rather than a
    // change of heart: the slam used to call the same blast the dynamite uses,
    // and that blast is also the one way into an armoured boss — so the golem
    // was punching itself in the face every time it hit the ground. With the
    // fist doing what it says instead (see `Run.crackFloor`) the same nine came
    // out at 48%. Seven is 77%; six is 98%.
    /*
     * Six, from seven, and the reason is the band, not the boss.
     *
     * Once the plates cycled properly (see updateBoss), seven measured 59% at
     * 200 seeds with 82 fights ending neither in a kill nor a death: the bot
     * had landed six hits and then dug into the rest room before the seventh
     * window came round. A slam cycle is two seconds and the band is only so
     * deep. Six is 98% — a cliff, not a slope, because the limit is how many
     * windows fit in the descent — and the golem still follows a player who
     * did not finish it, so a run that reaches the room at one hit point meets
     * it again below.
     */
    hp: 6,
    reward: 200,
    colour: 0xd8c9a8,
    w: 76,
    h: 60,
    chases: true,
  },
  {
    // "มังกรพ่นไฟ". Fireballs that fall and burn where they land, so the shaft
    // below you stops being safe ground for a while.
    key: 'dragon',
    name: 'boss.dragon',
    // Lifted from #ff7a4d for the same reason: saturated orange measured 1.38
    // against amber soil, and a dragon in the amber vents is a dragon you meet.
    zone: 20,
    // Eight. Six, down from fourteen, was priced while the plates never
    // actually closed (see updateBoss); with the wind-up plated again the bot
    // holds fire, falls fast past the fan and killed it 200 times in 200 at
    // six. Eight measured 82% at 200 seeds, ten 66% — eight is the number that
    // keeps the fight the four-in-five its brief asked for.
    //
    // The original reasoning, still true: the drop from fourteen is the
    // plating rather than a change of heart: the deep four are only shootable while committed, so
    // roughly forty per cent of the fight is spent with the gun useful and
    // health has to be priced against that. The cliff here is one attack window
    // wide — 6 is killed in 98% of seeds, 7 in 60% — because a window admits a
    // fixed number of shots and needing one more window than the fall allows is
    // the whole difference.
    hp: 8,
    reward: 260,
    colour: 0xffb089,
    w: 84,
    h: 48,
    chases: true,
  },
  {
    // "หุ่นยนต์ยิงกระสุนได้". The only thing in the game that shoots back, which
    // is why it is last: every other fight is about where you are, and this one
    // is about where you are going to be.
    key: 'sentinel',
    name: 'boss.sentinel',
    zone: 25,
    // The hardest fight and the LOWEST health of the deep four, which is the
    // point: it shoots back, so 14 came out at 53% while the dragon's 14 came
    // out at 93%. Health is not difficulty, and pricing it as though it were is
    // how a boss becomes a wall.
    //
    // Eight, not ten, because of where it is met: zone 25 is the third lap of
    // the world and the lap condition there is `weightless`. Measured at that
    // zone the cliff is brutal — hp 8 wins 95% of seeds, hp 10 wins 38% — and
    // it is a cliff, not a slope, because low gravity changes how long the
    // player hangs where they can shoot. A number tuned in a vacuum would have
    // been tuned for a fight nobody has.
    //
    // Seven, and the cliff here is one point wide: 7 is killed in 60 seeds of
    // 60 and 8 in 41 of them. That is the plating quantising the fight — a
    // window admits a fixed number of shots, so one more point of health can
    // mean one more window than the fall allows.
    //
    // It is also the one of the four the bot never dies to, at any health. That
    // is a limit of the harness rather than a finding about the fight: the
    // policy oscillates around whatever it is shooting at, which is exactly the
    // movement a leading shot cannot hit. Worth feeling in the hand. See STATUS.
    hp: 7,
    reward: 320,
    colour: 0xc0d0ff,
    w: 72,
    h: 56,
    chases: true,
  },
];

BOSSES.push(...DEEP);

/** How often a boss turns up once the deep cycle starts. */
export const DEEP_EVERY = 5;
/** The first zone of the deep cycle. */
export const DEEP_FROM = DEEP[0].zone;

/**
 * Which boss guards this zone, if any.
 *
 * The first three are fixed. From zone 10 the deep four cycle every five zones
 * forever, so a run at 4,000 m still meets one — and meets a different one than
 * it did five zones ago.
 */
export function bossForZone(zone: number): BossDef | undefined {
  const fixed = BOSSES.find((b) => b.zone === zone && !DEEP.includes(b));
  if (fixed) return fixed;
  if (zone < DEEP_FROM || (zone - DEEP_FROM) % DEEP_EVERY !== 0) return undefined;
  return DEEP[Math.floor((zone - DEEP_FROM) / DEEP_EVERY) % DEEP.length];
}

/**
 * Extra health a boss carries the deeper it is met.
 *
 * Without this the cycle is four fights repeated forever, which is the same
 * "ลึกๆลงไปมันค่อนข้างจะเหมือนเดิม" complaint in a new costume. One more point
 * per full turn of the cycle, so the sentinel at zone 45 is a harder sentinel
 * than the one at zone 25 rather than an identical one.
 */
export function bossHpAt(def: BossDef, zone: number): number {
  if (zone < DEEP_FROM) return def.hp;
  const laps = Math.floor((zone - DEEP_FROM) / (DEEP_EVERY * DEEP.length));
  return def.hp + laps;
}

/**
 * How much faster a deeper turn of the cycle attacks.
 *
 * Same argument as `bossHpAt` and a better lever than it. Health was measured
 * not to matter — doubling it moved the kill rate from 98% to 98%, because the
 * length of the fall bounds the fight, not the boss — so the cycle repeating
 * forever was four fights on a loop however much health they carried. What
 * makes a deeper boss a harder boss is how often it makes the player move.
 *
 * A quarter more per full turn: the twelfth cycle is not a boss with an
 * unreadable telegraph, because `windUp` is floored in `Boss.ts`.
 */
export function bossHardAt(zone: number): number {
  if (zone < DEEP_FROM) return 1;
  const laps = Math.floor((zone - DEEP_FROM) / (DEEP_EVERY * DEEP.length));
  return 1 + laps * 0.25;
}

export const BOSS_KEYS = BOSSES.map((b) => b.key);

/** Does this one follow you past the rest room? */
export function bossChases(key: BossKind): boolean {
  return BOSSES.find((b) => b.key === key)?.chases === true;
}

/** Its i18n name, for a boss that is announced twice. */
export function bossNameOf(key: BossKind): string {
  return BOSSES.find((b) => b.key === key)?.name ?? 'hud.boss';
}
