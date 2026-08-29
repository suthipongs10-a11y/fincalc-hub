/**
 * Six scenes of five stages, and the tempo each one runs at.
 *
 * The tempo column is the owner's request ("ดนตรี มีช้า เร็ว สลับกับด่าน") and
 * it is also what the pacing research says a fast game needs: an unbroken climb
 * fatigues people, and the contrast between a slow stage and a fast one is what
 * makes the fast one feel fast. So the campaign deliberately zig-zags — the
 * graveyard at 76 BPM sits between the fair at 92 and the market at 118, and
 * hell arrives at 132 only after the river has brought you back down to 104.
 *
 * Combo tempo from GDD §6.1 rides ON TOP of this: the stage sets the floor, the
 * player's combo sets how far above it the band plays.
 */

export interface Scene {
  key: string;
  /** 1-based. Stage numbers are (scene - 1) * 5 + 1 .. scene * 5. */
  index: number;
  /** Beats per minute with no combo — the stage's resting pulse. */
  bpm: number;
  /** Backdrop and ground colours, and the light that ties them together. */
  sky: number;
  ground: number;
  fog: number;
  light: number;
  /** The one extra rule this scene plays by, from GDD §6.3. */
  rule: 'none' | 'crowded' | 'thrown' | 'dark' | 'water' | 'burning';
  /** Ghosts this scene leans on, over and above the shared pool. */
  featured: readonly string[];
  /** How many ghosts a stage in this scene is worth. */
  quota: number;
}

export const SCENES: readonly Scene[] = [
  {
    key: 'fair',
    index: 1,
    bpm: 92,
    sky: 0x2a1a50,
    ground: 0x4a3728,
    fog: 0x1a1040,
    light: 0xffd9a0,
    rule: 'none',
    featured: ['sheet', 'villager', 'preta', 'krasue'],
    quota: 60,
  },
  {
    // The slow one, on purpose, and the first place the player is asked to wait
    // rather than swing. 76 BPM is a walking pulse.
    key: 'graveyard',
    index: 2,
    bpm: 76,
    sky: 0x0f172a,
    ground: 0x27303f,
    fog: 0x020617,
    light: 0x93c5fd,
    rule: 'dark',
    featured: ['bones', 'hopper', 'jarghost', 'nurse'],
    quota: 75,
  },
  {
    // Everything the graveyard was not: crowded, bright, and busy enough that
    // the friendlies are a real problem.
    key: 'market',
    index: 3,
    bpm: 118,
    sky: 0x3b0764,
    ground: 0x4c1d95,
    fog: 0x1e1b4b,
    light: 0xfde68a,
    rule: 'crowded',
    featured: ['skewer', 'potthrower', 'child', 'stray'],
    quota: 90,
  },
  {
    key: 'house',
    index: 4,
    bpm: 84,
    sky: 0x1c1917,
    ground: 0x292524,
    fog: 0x0c0a09,
    light: 0xa78bfa,
    rule: 'dark',
    featured: ['trickster', 'shieldghost', 'boxer', 'lady'],
    quota: 96,
  },
  {
    key: 'river',
    index: 5,
    bpm: 104,
    sky: 0x082f49,
    ground: 0x0c4a6e,
    fog: 0x082f49,
    light: 0x67e8f9,
    rule: 'water',
    featured: ['naga', 'floater', 'monk', 'lantern'],
    /*
     * Shorter than the climb suggests it should be, because of what is in it:
     * two throwers, two fliers and a bystander. Thrown things have a deadline
     * rather than a distance, so the river spends hearts faster per ghost than
     * any other scene — its last regular stage cleared 42% at a quota of 120
     * while everything either side of it sat above 80. Fewer ghosts, same
     * pressure.
     */
    quota: 104,
  },
  {
    key: 'hell',
    index: 6,
    bpm: 132,
    sky: 0x450a0a,
    ground: 0x7f1d1d,
    fog: 0x1c0505,
    light: 0xfb923c,
    rule: 'burning',
    featured: ['ogre', 'gunner', 'twinface', 'nemesis'],
    // Trimmed with the mounts. 188 ghosts on three hearts was survivable only
    // while a plate was soaking a hit every twenty kills.
    quota: 124,
  },
];

export const STAGES_PER_SCENE = 5;
export const TOTAL_STAGES = SCENES.length * STAGES_PER_SCENE;

export function sceneOfStage(stage: number): Scene {
  const i = Math.floor((stage - 1) / STAGES_PER_SCENE);
  return SCENES[Math.max(0, Math.min(SCENES.length - 1, i))];
}

/** Every fifth stage is a boss. */
export function isBossStage(stage: number): boolean {
  return stage % STAGES_PER_SCENE === 0;
}

/**
 * How many ghosts a stage asks for. It ramps inside a scene as well as between
 * them, so stage 5 of the fair is meaningfully longer than stage 1.
 */
export function quotaOfStage(stage: number): number {
  const scene = sceneOfStage(stage);
  const within = (stage - 1) % STAGES_PER_SCENE;
  return Math.round(scene.quota * (0.75 + within * 0.125));
}
