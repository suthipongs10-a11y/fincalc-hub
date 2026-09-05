import type { Affix } from '@/config/enemies';
import * as THREE from 'three';
import type { Run } from '@/core/Run';
import { Scene } from './Scene';
import { SpriteBatch } from './pixel/SpriteBatch';
import { shade } from '@/config/colour';
import { BOSSES } from '@/config/bosses';
import { GUNS, GUN_KEYS, type GunKey } from '@/config/guns';

/**
 * Everything that moves: the player, the enemies, loose items, shots.
 *
 * All of it is pixel art on the play plane, and that is the owner's call after
 * playing M3. The world earns its 3D — blocks light, shade and break into real
 * pieces — but a creature built from primitives is a coloured solid, and
 * thirty coloured solids are one enemy in thirty coats of paint. A sprite can
 * have a face, a shell, a drill or six legs at 24 px, which is the size these
 * things are actually seen at.
 *
 * So this file draws two kinds of thing. Sprites go through one batch (one
 * draw call for the lot of them), and the few objects that are better as
 * solids — the pellets, and the rock knocked loose from a boulder, which has
 * to look like it belongs to the blocks it came from — stay instanced 3D.
 *
 * Every actor is drawn on the play plane. That is not a style choice: the
 * player judges a stomp by whether their feet look like they are above an
 * enemy's head, and if either were nudged toward the camera it would draw away
 * from screen centre and the judgement would be wrong.
 */

const MAX_BULLETS = 64;
const MAX_CHUNKS = 24;

/** How much bigger the player is drawn than the box it collides with. */
const PLAYER_SCALE = 1.25;

/** Each gun's own colour, as a number, so a pod can be told apart at a glance. */
const GUN_TINT: Record<GunKey, number> = Object.fromEntries(
  GUN_KEYS.map((k) => [k, Number.parseInt(GUNS[k].col.slice(1), 16)])
) as Record<GunKey, number>;

/** A creature, loose on the floor or under the boots. Wider than the player. */
const MOUNT_SIZE = 32;
/**
 * How much of the creature's back the player is drawn up, while riding.
 *
 * The collision box does not move — the box is what a landing and a stomp are
 * judged by, and moving it would make riding change the rules by accident. But
 * the silhouette still has to read as one thing sitting on another, so the
 * player's SPRITE lifts by most of the creature's height and the creature
 * fills the gap. The bottom of the pair is still exactly the feet line, which
 * is the part the player is actually reading. Slightly less than the whole
 * height, so the two overlap rather than stack like two stickers.
 */
const MOUNT_LIFT = 0.78;

/** The rim light around the player: a miner's lamp colour, and how far it reaches. */
const RIM = 0xffd76a;
const RIM_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-2, 0],
  [2, 0],
  [0, -2],
  [0, 2],
];

/** Enraged enemies are repainted, because they are a different threat now. */
const ANGRY = 0xff2d55;
/**
 * Elites are the same sprite in a different coat, and the coat is the tell:
 * steel for a plate, ember for a floor that will be hot, acid for a thing
 * that comes apart. A plated one whose plate is gone is painted plain again —
 * that is the moment it became an ordinary creature.
 */
export const AFFIX_TINT: Record<Affix, number> = {
  plated: 0xc8d3e6,
  // Not the dull orange first tried: measured against every soil a ground
  // creature stands on, that one fell under the contrast bar 22 times (a
  // worm on farm dirt, a snail on limestone). Hot amber passes all of them
  // at the same mix, and reads as "glowing" rather than "orange".
  ember: 0xffb000,
  swarm: 0xa6ff4d,
};
export const AFFIX_MIX = 0.5;
const FLASH = 0xffffff;
/**
 * A deep boss with its plates open — the moment it can be shot.
 *
 * The plating is the mechanic the whole boss rebalance rests on (the deep four
 * are only shootable while committed to an attack), and a mechanic the player
 * cannot see is a mechanic that reads as a gun that randomly stops working.
 *
 * The tint marks the OPEN state rather than the shut one, which was the first
 * attempt and was wrong for a measured reason: cold steel over the body darkens
 * it, and a plated qilin came out at 1.26 against amber dirt — a boss that
 * vanishes into the wall for a second at a time is worse than one that never
 * closed up. Lighting up the vulnerable moment says the same thing and can only
 * make it easier to see.
 */
export const OPENED = 0xffd27f;
/** How far the tint goes. */
export const OPEN_MIX = 0.4;
/**
 * And it swells, because a tint alone cannot carry this.
 *
 * A fixed warm tint moves a pale cyan qilin a long way and a sand-coloured
 * golem barely at all — measured, 0.052 of the available colour distance, which
 * is a state change nobody would notice. Size is the one marker that reads the
 * same whatever the boss is painted, so the body swells while the plates are
 * open and the tint is what makes it feel hot rather than just bigger.
 */
export const OPEN_SWELL = 1.09;

/**
 * The aura's shape, in numbers.
 *
 * Sized on screen rather than picked: at eight motes the ring reads as a
 * handful of beads, and past about twenty it closes into a solid disc that
 * swallows the boss inside it. Twelve turns, and the gaps between them are
 * what makes it turn visibly.
 */
export const AURA = {
  motes: 12,
  /** Extra motes as its health falls — the band thickens as the fight goes. */
  hurtMotes: 6,
  /** And more the moment it is shootable. */
  openMotes: 4,
  size: 7,
  /** The play plane is seen slightly from above, so a true circle reads as a ball. */
  flat: 0.55,
};

/** One reading of the ring per boss, taken from what each of them does. */
/** One mote of a ring, in world coordinates. */
export interface AuraMote {
  x: number;
  y: number;
  size: number;
}

/**
 * Where a boss's aura sits this frame.
 *
 * Pure, and separate from drawing it, because "all four rings are actually
 * drawn and no two of them are the same" is the thing the owner asked for and
 * it should be measurable without a browser. Verifying it by screenshot cost
 * four rewrites of a probe and produced one usable frame: the game clears an
 * injected boss between frames, an endless requestAnimationFrame holder defeats
 * Playwright's screenshot wait, forcing health to 1 got each boss killed by the
 * player's own falling shots before the shutter, and a chaser that has spawned
 * follows the player through every later zone, so all four pictures came out as
 * the qilin.
 */
export function auraPoints(
  boss: Pick<NonNullable<Run['boss']>, 'key' | 'x' | 'y' | 'w' | 'h' | 'hp' | 'maxHp' | 'open'>,
  t: number
): AuraMote[] {
  const cx = boss.x + boss.w / 2;
  const cy = boss.y + boss.h / 2;
  const reach = Math.max(boss.w, boss.h) * 0.5;
  // Thicker as its health goes, and it flares while the plates are open — the
  // same moment `syncBoss` marks with a swell and a warm tint. Two quiet
  // voices carry further than one loud one.
  const hurt = 1 - Math.max(0, boss.hp / boss.maxHp);
  const n = Math.round(AURA.motes + hurt * AURA.hurtMotes) + (boss.open ? AURA.openMotes : 0);
  const size = AURA.size * (boss.open ? 1.35 : 1);
  const spec = AURA_BY_KEY[boss.key] ?? AURA_BY_KEY.sentinel;

  const out: AuraMote[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + t * spec.spin;
    if (spec.rise) {
      // The dragon does not orbit: its heat comes off it and goes up, so the
      // "ring" is a column that wraps round at the top.
      const up = (t * 0.55 + i / n) % 1;
      out.push({
        x: cx + Math.sin(a * 2) * reach * 0.7,
        y: cy + boss.h * 0.3 - up * boss.h * 1.5,
        size: size * (1 - up * 0.5),
      });
      continue;
    }
    out.push({
      x: cx + Math.cos(a) * reach * spec.wide,
      y: cy + Math.sin(a) * reach * spec.wide * AURA.flat,
      size,
    });
  }
  return out;
}

export const AURA_BY_KEY: Record<string, { spin: number; wide: number; rise?: boolean }> = {
  // Tight and fast: everything about this fight is the wind-up before a charge.
  qilin: { spin: 3.4, wide: 1.15 },
  // Wide and slow, like rock caught in its own orbit.
  golem: { spin: 0.9, wide: 1.45 },
  // Does not orbit at all — heat comes off it and rises.
  dragon: { spin: 1.6, wide: 1.2, rise: true },
  // A machine's field: even, tight, and it never varies.
  sentinel: { spin: 2.1, wide: 1.05 },
};
/** A sentinel's round: cold, so it is never mistaken for a dragon's fire. */
const SHOT_COLD = 0x9fd8ff;

function instanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  n: number,
  parent: THREE.Object3D
): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.frustumCulled = false;
  m.count = 0;
  parent.add(m);
  return m;
}

export class ActorRenderer {
  private readonly sprites: SpriteBatch;

  /** Re-bake the sprite sheet — the digger changed outfit. See SpriteBatch. */
  repaintSprites(): void {
    this.sprites.repaint();
  }
  private readonly bullets: THREE.InstancedMesh;
  private readonly chunks: THREE.InstancedMesh;

  private readonly dummy = new THREE.Object3D();
  private readonly colour = new THREE.Color();

  /** Live instances after the last sync, for the debug overlay. */
  used = 0;

  constructor(parent: THREE.Object3D) {
    this.sprites = new SpriteBatch(parent);
    this.bullets = instanced(
      new THREE.BoxGeometry(4, 12, 4),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      MAX_BULLETS,
      parent
    );
    // Rock knocked out of a boulder, on its way down onto something. It is a
    // piece of the world rather than a creature, so it stays lit like one.
    this.chunks = instanced(
      new THREE.DodecahedronGeometry(9),
      new THREE.MeshLambertMaterial({ color: 0x8d8d8d, flatShading: true }),
      MAX_CHUNKS,
      parent
    );
  }

  sync(run: Run): void {
    this.sprites.begin();
    // Before the player, so the player sits on top of it: the batch draws in
    // submission order and does not write depth.
    this.syncMount(run);
    this.syncPlayer(run);
    this.syncEnemies(run);
    this.syncItems(run);
    this.syncBoss(run);
    this.sprites.end();

    this.syncBullets(run);
    this.syncChunks(run);
    this.used = this.sprites.used + this.bullets.count + this.chunks.count;
  }

  private syncPlayer(run: Run): void {
    const p = run.player;

    /*
     * Invulnerable: flash, do not vanish.
     *
     * The prototype blinks the player off every other frame for the whole 1.5
     * seconds, and the owner's screenshot is what that actually looks like —
     * "ตัวละครหายไป", a run where the one thing you are steering is missing
     * from half the frames you need it in. It flashes white instead now: the
     * same signal, on a sprite that is always there to be steered.
     */
    const blink =
      p.inv > 0 && Math.floor(p.inv * 12) % 2 === 0 ? { tint: 0xffffff, mix: 0.8 } : {};

    // Squash keeps volume, and the feet stay on the floor: a sprite squashed
    // about its own centre would lift off the ground on every landing, which
    // is the one frame the player is looking at it.
    const squash = p.squash;
    // Drawn a quarter larger than the box it collides with, and grown upward
    // from the feet. The hat and the pack are the part that overhangs, and
    // nothing is ever judged by those; the feet line, which every landing and
    // every stomp IS judged by, still sits exactly where the box does.
    const size = Math.max(p.w, p.h) * PLAYER_SCALE;
    const cx = p.x + p.w / 2;
    const feet = p.y + p.h;
    const cy = feet - this.mountTall(run) * MOUNT_LIFT - (size * squash) / 2;
    const shape = { flip: p.face < 0, sx: 1 / squash, sy: squash };

    /*
     * A lamp-lit rim, so the one thing you steer is never one of the crowd.
     *
     * Four copies of the sprite, offset a couple of pixels each way and filled
     * with flat light, drawn under the real one. That is the pixel-art way to
     * outline a shape — dilate the silhouette — and it beats scaling a copy up,
     * which thickens the rim at the extremities and leaves none in the notches
     * between an arm and a body. It breathes, slowly, so it reads as a lamp
     * rather than as a sticker.
     */
    const pulse = 0.5 + Math.sin(run.time * 3.4) * 0.5;
    const rim = shade(RIM, pulse * 0.35);
    for (const [dx, dy] of RIM_OFFSETS) {
      this.sprites.add('player', cx + dx, cy + dy, size, {
        ...shape,
        tint: rim,
        mix: 1,
      });
    }

    this.sprites.add('player', cx, cy, size, { ...shape, ...blink });

    if (p.shooting) {
      const flicker = 0.8 + Math.sin(run.time * 60) * 0.2;
      this.sprites.add('flame', cx, feet + 8 * flicker, 16 * flicker);
    }
  }

  private syncEnemies(run: Run): void {
    for (const e of run.enemies) {
      if (!e.alive) continue;
      const size = Math.max(e.w, e.h);
      const cx = e.x + e.w / 2;
      const cy = e.y + e.h / 2;
      const tint = e.angry
        ? { tint: ANGRY, mix: 0.55 }
        : e.affix && (e.affix !== 'plated' || e.plate)
          ? { tint: AFFIX_TINT[e.affix], mix: AFFIX_MIX }
          : {};

      if (e.role === 'flier') {
        // Wings beat: the body squashes on the downbeat rather than rolling,
        // which is what a two-frame flap would look like if it had frames.
        const beat = Math.sin(run.time * 14 + e.ph);
        this.sprites.add(e.key, cx, cy, size, {
          ...tint,
          flip: e.vx < 0,
          sy: 1 - beat * 0.12,
          sx: 1 + beat * 0.06,
        });
      } else if (e.role === 'wall') {
        // A clinger faces away from the wall it is holding, or it looks like
        // it is walking into the rock.
        this.sprites.add(e.key, cx, cy, size, { ...tint, flip: e.side > 0 });
      } else {
        // A walk, from the only thing a still sprite can do: rise and fall
        // with its own stride. Ties to distance travelled rather than to the
        // clock, so a slow tank plods and a rat scurries.
        const step = Math.sin(e.x * 0.25 + e.ph) * 0.06;
        this.sprites.add(e.key, cx, cy, size, {
          ...tint,
          flip: e.vx < 0,
          sy: 1 - step,
          sx: 1 + step,
        });
      }
    }
  }

  private syncItems(run: Run): void {
    for (const it of run.items) {
      // A dropped thing bobs, so it reads as loose rather than embedded.
      const bob = Math.sin(run.time * 6 + it.x * 0.1) * 1.5;
      if (it.kind === 'gun' && it.gun) {
        // Same pod, its own colour. Six sprites would say no more than six
        // colours do at 18 px, and the name is spoken when it is taken.
        this.sprites.add('gun', it.x, it.y + bob, 18, {
          tint: GUN_TINT[it.gun],
          mix: 0.8,
        });
        continue;
      }
      if (it.kind === 'power' && it.power) {
        // Bigger than a crystal and lit by its own colour, because it lies in
        // a crowd of crystals and has to be worth the detour at a glance.
        this.sprites.add(`power.${it.power}`, it.x, it.y + bob, 18);
        continue;
      }
      if (it.kind === 'mount' && it.mount) {
        // A loose creature is drawn as itself, at the size it will be when it
        // is under your boots — you have to recognise it from across the shaft
        // to decide whether it is worth the fall.
        this.sprites.add(`mount.${it.mount}`, it.x, it.y + bob, MOUNT_SIZE);
        continue;
      }
      this.sprites.add(it.kind, it.x, it.y + bob, it.kind === 'gem' ? 14 : 18);
    }
  }

  /**
   * The creature under the player's boots.
   *
   * Drawn before the player and low enough that the player sits ON it: the
   * feet line is what every landing and every stomp is judged by (ARCH.md
   * section 2), and it belongs to the pair, not to either half of it.
   * The creature runs — the same distance-tied stride the enemies use, so it
   * scrabbles when you are moving and settles when you are not.
   */
  /**
   * How tall the creature being ridden is drawn, in logical px. 0 on foot.
   *
   * Measured from the sheet rather than assumed: the creatures are not all the
   * same shape — an eel is seven rows and a mole is nine — and a hard-coded
   * aspect would sink one of them into the floor and float the other.
   */
  private mountTall(run: Run): number {
    const m = run.mount;
    if (!m) return 0;
    const art = this.sprites.atlas.rects[`mount.${m.id}`];
    if (!art) return 0;
    return (art.h / Math.max(art.w, art.h)) * MOUNT_SIZE;
  }

  private syncMount(run: Run): void {
    const m = run.mount;
    if (!m) return;
    const p = run.player;
    const step = Math.sin(p.x * 0.3) * 0.08;
    // Its own feet on the floor: the creature is what is standing there now.
    const tall = this.mountTall(run);
    this.sprites.add(`mount.${m.id}`, p.x + p.w / 2, p.y + p.h - tall / 2, MOUNT_SIZE, {
      flip: p.face < 0,
      sy: 1 - step,
      sx: 1 + step,
    });
  }

  /**
   * The ring of power a deep boss turns inside.
   *
   * Two complaints, one answer. "ทำไมตัวบอสมันเหมือนกัน" — at 72 to 84 px on a
   * 360 px screen the four sprites read as coloured blobs, so whatever tells
   * them apart has to be bigger than the sprite. And "ทำให้บอสเด่น ดูน่ากลัว
   * ขึ้นด้วยพวกออร่าหรือมีพลังหมุนรอบตัวมัน" — a boss that arrives looking like a
   * large enemy is a boss nobody braces for.
   *
   * Drawn here rather than thrown from the particle pool, and that is the whole
   * reason it works: pool motes live in world space, so a boss that moves —
   * and all four of them move constantly — leaves its own aura behind. Measured
   * on screen, that version read as a scatter of dots trailing off to one side.
   * These are placed from the boss's centre every frame, so the ring travels
   * with it and actually turns.
   *
   * Same instanced batch as every other sprite, so it costs no draw call.
   *
   * Each of the four reads its own way, taken from what it does rather than
   * from its colour: the charger's ring is tight and fast, the stone one grinds
   * a wide slow band, the dragon's rises off it like heat instead of orbiting,
   * and the machine holds an even ring that never varies. One rule each, the
   * same discipline the mounts and the biomes follow.
   */
  private auraFor(boss: NonNullable<Run['boss']>, colour: number, t: number): void {
    for (const m of auraPoints(boss, t)) {
      this.sprites.add('boss.mote', m.x, m.y, m.size, { tint: colour, mix: 1 });
    }
  }

  private syncBoss(run: Run): void {
    const boss = run.boss;
    if (boss?.alive) {
      // A hit always wins the tint: it is the feedback that says the shot
      // counted, and it lasts a frame or two against a state that lasts a
      // second. Otherwise the body shows whether the plates are shut.
      const lit = boss.open && boss.segments.length === 0;
      const flash = boss.flash > 0
        ? { tint: FLASH, mix: 0.75 }
        : lit ? { tint: OPENED, mix: OPEN_MIX } : {};
      if (boss.segments.length > 0) {
        for (const s of boss.segments) {
          if (!s.alive) continue;
          this.sprites.add(
            s.armored ? 'boss.plate' : 'boss.joint',
            s.x + s.w / 2,
            s.y + s.h / 2,
            Math.max(s.w, s.h),
            flash
          );
        }
      } else {
        // The ring goes down first, so the boss is drawn on top of its own
        // aura rather than behind it.
        const def = BOSSES.find((b) => b.key === boss.key);
        if (def?.chases) this.auraFor(boss, def.colour, run.time);
        this.sprites.add(
          `boss.${boss.key}`,
          boss.x + boss.w / 2,
          boss.y + boss.h / 2,
          Math.max(boss.w, boss.h) * (lit ? OPEN_SWELL : 1),
          { ...flash, flip: run.player.x < boss.x }
        );
      }
    }

    for (const bomb of run.bombs) {
      // Swells as its fuse runs down, which is the only warning it gives.
      const urgency = 1 + Math.max(0, 1 - bomb.fuse / 2) * 0.4;
      this.sprites.add('bomb', bomb.x, bomb.y, 20 * urgency);
    }

    /*
     * What the deep bosses throw. Drawn as the flame sprite either way and
     * separated by size and tint rather than by a second sprite: a dragon's
     * fire is big and warm, a sentinel's round is small and cold, and at this
     * scale those two facts are the whole difference a player can read.
     */
    for (const shot of run.shots) {
      this.sprites.add(
        'flame',
        shot.x,
        shot.y,
        shot.fire ? 18 : 10,
        shot.fire ? {} : { tint: SHOT_COLD, mix: 0.85 }
      );
    }
  }

  private syncBullets(run: Run): void {
    let n = 0;
    for (const b of run.bullets) {
      if (n >= MAX_BULLETS) break;
      this.dummy.rotation.set(0, 0, 0);
      // A heavy shot draws as a long streak, which is the whole read on the
      // laser: you can see it is a beam and not a pellet.
      this.dummy.scale.set(1, b.dmg >= 3 ? 4 : 1, 1);
      this.dummy.position.set(Scene.x(b.x), Scene.y(b.y), Scene.PLAY_PLANE);
      this.dummy.updateMatrix();
      this.bullets.setMatrixAt(n, this.dummy.matrix);
      this.colour.set(b.col);
      this.bullets.setColorAt(n, this.colour);
      n++;
    }
    this.commit(this.bullets, n, true);
    this.dummy.scale.setScalar(1);
  }

  private syncChunks(run: Run): void {
    let n = 0;
    for (const k of run.chunks) {
      if (n >= MAX_CHUNKS) break;
      this.dummy.scale.setScalar(1);
      this.dummy.rotation.set(k.y * 0.02, k.x * 0.02, 0);
      this.dummy.position.set(Scene.x(k.x), Scene.y(k.y), Scene.PLAY_PLANE);
      this.dummy.updateMatrix();
      this.chunks.setMatrixAt(n, this.dummy.matrix);
      n++;
    }
    this.commit(this.chunks, n, false);
  }

  private commit(mesh: THREE.InstancedMesh, count: number, colours: boolean): void {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (colours && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
