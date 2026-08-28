import * as THREE from 'three';
import { PROTO } from '@/config/tuning';
import type { Run } from '@/core/Run';
import { Scene } from './Scene';
import { BOSSES } from '@/config/bosses';
import { defOf } from '@/core/Enemy';
import { GEM_COLOR } from './palette';

/**
 * Everything that moves: the player, the enemies, loose items, shots.
 *
 * Enemies, items and bullets go through InstancedMesh pools — there can be a
 * dozen enemies and thirty pellets in the air at once, and a Mesh each would
 * spend the draw-call budget on things that are four triangles apiece. The
 * player is the exception: there is exactly one, it is what the eye follows,
 * and a handful of small parts is what makes it read as a person in gunboots
 * rather than a coloured box.
 *
 * Every actor is drawn on the play plane. That is not a style choice — the
 * player judges a stomp by whether their feet look like they are above an
 * enemy's head, and if either of them were nudged toward the camera it would
 * be drawn away from screen centre and the judgement would be wrong.
 */

const MAX_ENEMIES = 48;
const MAX_ITEMS = 32;
const MAX_BULLETS = 64;
const MAX_CHUNKS = 24;
const MAX_BOSS_PARTS = 12;
const MAX_BOMBS = 8;

/** Colours that do not change with depth: the player reads them as state. */
const SKIN = 0xffd7b5;
const SUIT = 0xffb74d;
const HELMET = 0xffee58;
const BOOT = 0x37474f;

/** Each boss has its own colour, taken from the table rather than the depth. */
function bossColour(key: string): number {
  return BOSSES.find((b) => b.key === key)?.colour ?? 0xffffff;
}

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
  private readonly player = new THREE.Group();
  private readonly body: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly helmet: THREE.Mesh;
  private readonly bootL: THREE.Mesh;
  private readonly bootR: THREE.Mesh;
  private readonly flame: THREE.Mesh;

  private readonly walkers: THREE.InstancedMesh;
  private readonly spikes: THREE.InstancedMesh;
  private readonly bats: THREE.InstancedMesh;
  private readonly items: THREE.InstancedMesh;
  private readonly bullets: THREE.InstancedMesh;
  private readonly chunks: THREE.InstancedMesh;
  private readonly bossParts: THREE.InstancedMesh;
  private readonly bombs: THREE.InstancedMesh;

  private readonly dummy = new THREE.Object3D();
  private readonly colour = new THREE.Color();

  /** Live instances after the last sync, for the debug overlay. */
  used = 0;

  constructor(parent: THREE.Object3D) {
    const lambert = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) =>
      new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

    // The player carries a little of its own light. Against a wall of dirt lit
    // by the same lamp, an unlit figure sinks into the background exactly when
    // it matters most — mid-fall, with something coming at it.
    const part = (w: number, h: number, d: number, color: number): THREE.Mesh => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        lambert(color, { emissive: color, emissiveIntensity: 0.28 })
      );
      this.player.add(m);
      return m;
    };

    // Built from the feet up, the way the prototype draws it: the player's
    // origin is the sole of the boots, so squash reads as weight on landing.
    this.body = part(20, 24, 16, SUIT);
    this.head = part(14, 10, 14, SKIN);
    this.helmet = part(22, 5, 16, HELMET);
    this.bootL = part(7, 4, 12, BOOT);
    this.bootR = part(7, 4, 12, BOOT);
    this.flame = new THREE.Mesh(
      new THREE.ConeGeometry(6, 16, 6),
      new THREE.MeshBasicMaterial({ color: 0xffdc50, transparent: true, opacity: 0.75 })
    );
    this.flame.rotation.x = Math.PI; // point it downward
    this.player.add(this.flame);
    parent.add(this.player);

    const enemyGeo = new THREE.BoxGeometry(
      PROTO.enemySize.w, PROTO.enemySize.h, PROTO.enemySize.w
    );
    this.walkers = instanced(enemyGeo, lambert(0xffffff), MAX_ENEMIES, parent);
    this.spikes = instanced(
      new THREE.ConeGeometry(13, 24, 5),
      lambert(0xffffff, { emissive: 0x2a0000 }),
      MAX_ENEMIES,
      parent
    );
    this.bats = instanced(
      new THREE.BoxGeometry(PROTO.batSize.w, PROTO.batSize.h, 12),
      lambert(0xffffff),
      MAX_ENEMIES,
      parent
    );
    this.items = instanced(
      new THREE.OctahedronGeometry(7),
      lambert(0xffffff, { emissive: 0x222222 }),
      MAX_ITEMS,
      parent
    );
    this.bullets = instanced(
      new THREE.BoxGeometry(4, 12, 4),
      new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: false }),
      MAX_BULLETS,
      parent
    );
    // Rock knocked out of a boulder, on its way down onto something.
    this.chunks = instanced(
      new THREE.DodecahedronGeometry(9),
      lambert(0x8d8d8d),
      MAX_CHUNKS,
      parent
    );
    // A boss is drawn from its own parts, so an armoured plate and a soft
    // joint look different — the player has to be able to see where to shoot.
    this.bossParts = instanced(
      new THREE.BoxGeometry(1, 1, 22),
      lambert(0xffffff, { emissive: 0x1a1020 }),
      MAX_BOSS_PARTS,
      parent
    );
    this.bombs = instanced(
      new THREE.IcosahedronGeometry(9),
      lambert(0xd94141, { emissive: 0x5a0f0f }),
      MAX_BOMBS,
      parent
    );
  }

  sync(run: Run): void {
    this.syncPlayer(run);
    this.syncEnemies(run);
    this.syncItems(run);
    this.syncBullets(run);
    this.syncChunks(run);
    this.syncBoss(run);
    this.used =
      this.walkers.count + this.spikes.count + this.bats.count +
      this.items.count + this.bullets.count + this.chunks.count +
      this.bossParts.count + this.bombs.count;
  }

  private syncPlayer(run: Run): void {
    const p = run.player;
    // Blink while invulnerable, the same cadence the prototype uses.
    this.player.visible = !(p.inv > 0 && Math.floor(p.inv * 12) % 2 === 0);
    if (!this.player.visible) return;

    const cx = Scene.x(p.x + p.w / 2);
    const feet = Scene.y(p.y + p.h);
    this.player.position.set(cx, feet, Scene.PLAY_PLANE);
    // Squash keeps volume: wider when flatter. The origin is at the feet, so
    // a landing compresses downward instead of sinking through the floor.
    this.player.scale.set(1 / p.squash, p.squash, 1);

    this.body.position.set(0, 12, 0);
    this.head.position.set(0, 19, 1);
    this.helmet.position.set(0, 26.5, 0);
    this.bootL.position.set(-5.5, 2, 2);
    this.bootR.position.set(5.5, 2, 2);
    this.head.position.x = p.face * 1.5;

    this.flame.visible = p.shooting;
    if (p.shooting) {
      this.flame.position.set(0, -6, 2);
      this.flame.scale.setScalar(0.8 + Math.sin(run.time * 60) * 0.2);
    }
  }

  private syncEnemies(run: Run): void {
    let w = 0;
    let s = 0;
    let b = 0;
    for (const e of run.enemies) {
      if (!e.alive) continue;
      const x = Scene.x(e.x + e.w / 2);
      const y = Scene.y(e.y + e.h / 2);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.position.set(x, y, Scene.PLAY_PLANE);

      const def = defOf(e);
      // Colour comes from the creature, not the depth: thirty enemies that all
      // took the biome's tint would be one enemy in six coats of paint.
      // An enraged one is repainted, because it is a different threat now.
      this.colour.setHex(e.angry ? 0xff2d55 : def.colour);

      if (e.role === 'flier') {
        if (b >= MAX_ENEMIES) continue;
        // Wings beat by rolling the body; cheaper than a second mesh and it
        // reads at this size.
        this.dummy.rotation.z = Math.sin(run.time * 18 + e.ph) * 0.35;
        this.dummy.scale.set(e.w / PROTO.batSize.w, e.h / PROTO.batSize.h, 1);
        this.dummy.updateMatrix();
        this.bats.setMatrixAt(b, this.dummy.matrix);
        this.bats.setColorAt(b, this.colour);
        b++;
      } else if (e.role === 'spike' || (e.angry && e.role !== 'wall')) {
        if (s >= MAX_ENEMIES) continue;
        this.dummy.scale.set(e.w / PROTO.enemySize.w, e.h / PROTO.enemySize.h, 1);
        this.dummy.updateMatrix();
        this.spikes.setMatrixAt(s, this.dummy.matrix);
        this.spikes.setColorAt(s, this.colour);
        s++;
      } else {
        if (w >= MAX_ENEMIES) continue;
        this.dummy.scale.set(e.w / PROTO.enemySize.w, e.h / PROTO.enemySize.h, 1);
        this.dummy.updateMatrix();
        this.walkers.setMatrixAt(w, this.dummy.matrix);
        this.walkers.setColorAt(w, this.colour);
        w++;
      }
    }
    this.commit(this.walkers, w, true);
    this.commit(this.spikes, s, true);
    this.commit(this.bats, b, true);
  }

  private syncItems(run: Run): void {
    let n = 0;
    for (const it of run.items) {
      if (n >= MAX_ITEMS) break;
      this.dummy.rotation.set(0, run.time * 2.5, 0);
      this.dummy.scale.setScalar(it.kind === 'gem' ? 0.85 : 1.15);
      this.dummy.position.set(Scene.x(it.x), Scene.y(it.y), Scene.PLAY_PLANE);
      this.dummy.updateMatrix();
      this.items.setMatrixAt(n, this.dummy.matrix);
      this.colour.setHex(
        it.kind === 'gem' ? GEM_COLOR
        : it.kind === 'heart' ? 0xff4d6d
        : it.kind === 'gun' ? 0xff7043
        : 0xffd23f
      );
      this.items.setColorAt(n, this.colour);
      n++;
    }
    this.commit(this.items, n, true);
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

  private syncBoss(run: Run): void {
    let n = 0;
    const boss = run.boss;
    if (boss?.alive) {
      const parts = boss.segments.length > 0
        ? boss.segments.filter((s) => s.alive)
        : [{ x: boss.x, y: boss.y, w: boss.w, h: boss.h, armored: false }];
      for (const part of parts) {
        if (n >= MAX_BOSS_PARTS) break;
        const armored = 'armored' in part && part.armored;
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(part.w, part.h, 1);
        this.dummy.position.set(
          Scene.x(part.x + part.w / 2),
          Scene.y(part.y + part.h / 2),
          Scene.PLAY_PLANE
        );
        this.dummy.updateMatrix();
        this.bossParts.setMatrixAt(n, this.dummy.matrix);
        // White while it is taking a hit; plating reads darker than the soft
        // parts so the place to shoot is visible without a tutorial.
        this.colour.setHex(
          boss.flash > 0 ? 0xffffff : armored ? 0x5c5560 : bossColour(boss.key)
        );
        this.bossParts.setColorAt(n, this.colour);
        n++;
      }
      this.dummy.scale.setScalar(1);
    }
    this.commit(this.bossParts, n, true);

    let b = 0;
    for (const bomb of run.bombs) {
      if (b >= MAX_BOMBS) break;
      this.dummy.rotation.set(bomb.y * 0.02, bomb.x * 0.02, 0);
      // Swells as its fuse runs down, which is the only warning it gives.
      const urgency = 1 + Math.max(0, 1 - bomb.fuse / 2) * 0.4;
      this.dummy.scale.setScalar(urgency);
      this.dummy.position.set(Scene.x(bomb.x), Scene.y(bomb.y), Scene.PLAY_PLANE);
      this.dummy.updateMatrix();
      this.bombs.setMatrixAt(b, this.dummy.matrix);
      b++;
    }
    this.dummy.scale.setScalar(1);
    this.commit(this.bombs, b, false);
  }

  private commit(mesh: THREE.InstancedMesh, count: number, colours: boolean): void {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (colours && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
