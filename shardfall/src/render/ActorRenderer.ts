import * as THREE from 'three';
import type { Run } from '@/core/Run';
import { Scene } from './Scene';
import { SpriteBatch } from './pixel/SpriteBatch';
import { shade } from '@/config/colour';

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
const FLASH = 0xffffff;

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
    const cy = feet - (size * squash) / 2;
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
      const tint = e.angry ? { tint: ANGRY, mix: 0.55 } : {};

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
      this.sprites.add(it.kind, it.x, it.y + bob, it.kind === 'gem' ? 14 : 18);
    }
  }

  private syncBoss(run: Run): void {
    const boss = run.boss;
    if (boss?.alive) {
      const flash = boss.flash > 0 ? { tint: FLASH, mix: 0.75 } : {};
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
        this.sprites.add(
          `boss.${boss.key}`,
          boss.x + boss.w / 2,
          boss.y + boss.h / 2,
          Math.max(boss.w, boss.h),
          { ...flash, flip: run.player.x < boss.x }
        );
      }
    }

    for (const bomb of run.bombs) {
      // Swells as its fuse runs down, which is the only warning it gives.
      const urgency = 1 + Math.max(0, 1 - bomb.fuse / 2) * 0.4;
      this.sprites.add('bomb', bomb.x, bomb.y, 20 * urgency);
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
