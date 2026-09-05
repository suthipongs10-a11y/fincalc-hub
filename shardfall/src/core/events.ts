/**
 * What the core tells the outside world.
 *
 * ARCH.md section 3: core talks to everything else through events and nothing
 * else. Sound and picture read the same list in the same frame, so an
 * explosion can never play half a beat away from the flash that caused it, and
 * a renderer can be replaced wholesale without the rules noticing — which is
 * the trick that let the first game move from 2.5D to 3D by changing one line.
 *
 * Events carry positions in logical pixels, the same space the grid uses.
 */

export type RunEvent =
  | { t: 'jump'; x: number; y: number }
  | { t: 'land'; x: number; y: number; combo: number }
  | { t: 'shoot'; x: number; y: number; gun: string }
  /** A block came apart. `pieces` is how many — see the debris note in ARCH.md. */
  | { t: 'break'; c: number; r: number; tile: number; x: number; y: number; pieces: number }
  /** A block took a hit and held. The player must hear the difference. */
  | { t: 'crack'; c: number; r: number; tile: number; x: number; y: number; left: number }
  /** A hidden block gave itself away. */
  | { t: 'reveal'; x: number; y: number }
  /** A fuse is lit. */
  | { t: 'fuse'; x: number; y: number; seconds: number }
  /** It went off. */
  | { t: 'explode'; x: number; y: number; cells: number }
  /** A chunk broke free of a big rock and started falling. */
  | { t: 'chunk'; x: number; y: number }
  /** A falling chunk landed on something. */
  | { t: 'crush'; x: number; y: number }
  /** A number to float up from a point: crystals gained, combo paid. */
  | { t: 'score'; x: number; y: number; n: number }
  /** A bullet hit unbreakable stone. */
  | { t: 'spark'; x: number; y: number }
  | { t: 'hit'; x: number; y: number }
  | { t: 'kill'; x: number; y: number; kind: string; affix?: string }
  /** Shot and survived. It is dangerous now, and the player has to be told. */
  | { t: 'enrage'; x: number; y: number; kind: string }
  /** A bullet bounced off something armoured. */
  | { t: 'clang'; x: number; y: number }
  | { t: 'stomp'; x: number; y: number; combo: number }
  | { t: 'hurt'; x: number; y: number; reason: 'enemy' | 'spike' }
  | { t: 'pickup'; x: number; y: number; kind: string; gun?: string }
  /** A combo crossed 8, 15 or 25. */
  | { t: 'reward'; x: number; y: number; kind: 'gems' | 'ammo' | 'heart'; combo: number }
  /** The player reached a rest room. The water is held; here are the cards. */
  | { t: 'rest'; zone: number; offer: string[] }
  /** A run was paid for and resumed where it ended. */
  | { t: 'revive'; x: number; y: number }
  /** The green depth closed a hole you dug. */
  | { t: 'regrow'; x: number; y: number }
  /** An upgrade was taken. */
  | { t: 'upgrade'; id: string }
  /** Two upgrades the run holds have combined into a third thing. */
  | { t: 'evolve'; id: string; a: string; b: string }
  /** Something was bought in the shop. */
  | { t: 'bought'; id: string; price: number }
  /** The floor opened and the descent continues. */
  | { t: 'dive'; zone: number }
  /**
   * The shaft crossed into a new biome.
   *
   * Twelve worlds went in and nothing on screen ever said you had entered one:
   * the palette changed, the rules changed, and the player was left to work out
   * which. The owner asked for it directly — "เวลาเปลี่ยนพื้นที่ … ให้มีตัวหนังสือ
   * ลอยมาหรือขึ้นมาบอกด้วยให้ชัดเจน". `rule` is the biome's special, which is
   * the half that matters: the name is which room you are in, the rule is what
   * is different about it.
   */
  | { t: 'biome'; key: string; rule: string; index: number }
  /** A boss arrived. */
  | { t: 'bossIn'; key: string; name: string }
  /**
   * The world went round again, and the whole shaft is under a new condition.
   *
   * Separate from `biome` because it is a different piece of news: `biome` says
   * which room you are in, this says what is true of ALL the rooms from here
   * down. A player who is not told has no way to find out except by dying to it.
   */
  | { t: 'lap'; loop: number; rule: string }
  /** A deep boss let you into the rest room, and is waiting outside it. */
  | { t: 'bossWaits'; key: string }
  /**
   * A boss is close. Fired once, `BOSS.warnM` metres before the fight.
   *
   * Separate from `bossIn` because it is the half the owner was missing: by the
   * time a boss has arrived, the useful moment to react to it has gone.
   */
  | { t: 'bossWarn'; key: string; name: string }
  /** A boss threw something at the player. Fire burns; a round rings. */
  | { t: 'bossShot'; x: number; y: number; fire: boolean }
  /** A boss took damage, or a shot rang off its armour. */
  | { t: 'bossHit'; x: number; y: number }
  /** The player reached the rest room with the boss still up. It breaks off. */
  | { t: 'bossFled'; key: string }
  /** A boss died. The screen is about to fill with crystals. */
  | { t: 'bossDown'; key: string; x: number; y: number; reward: number }
  /**
   * The player moved into an obstacle — a vent, a web, a mud pot, a column of
   * bubbles. Sent on entry only, not for every frame spent inside one.
   */
  | { t: 'hazard'; x: number; y: number; kind: string }
  /** A power-up was taken. `seconds` is 0 for the ones that happen at once. */
  | { t: 'power'; x: number; y: number; id: string; seconds: number }
  /** One ran out. */
  | { t: 'powerEnd'; id: string }
  /** A creature was tamed. The one being ridden, if any, has just run off. */
  | { t: 'mount'; x: number; y: number; id: string }
  /**
   * Thrown off.
   *
   * `hit` is false when the creature was swapped for another one, and true
   * when something hurt the player — which is the whole point of riding, so
   * the difference has to reach the sound and the screen.
   */
  | { t: 'dismount'; x: number; y: number; id: string; hit: boolean }
  /** A shield soaked a hit that would have cost a heart. */
  | { t: 'shielded'; x: number; y: number }
  | { t: 'gameover'; reason: 'water' | 'hearts' };

export type EventSink = RunEvent[];
