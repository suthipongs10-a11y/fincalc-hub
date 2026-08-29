import * as THREE from 'three';
import { T } from '@/config/tuning';
import type { GameEvent } from '@/core/types';
import { Scene } from './Scene';

/**
 * Debris and sparks.
 *
 * GDD §6.5 asks for at least six pieces from every death and a different look
 * per kind, which is a lot of short-lived objects; they all come out of two
 * fixed pools and two draw calls, and nothing is allocated once the game is
 * running. The budget in CLAUDE.md §3 is 400 debris and 600 particles, and the
 * pools are sized under it rather than trusted to stay under it.
 */

interface Bit {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  spin: number;
  life: number;
  maxLife: number;
  size: number;
  col: THREE.Color;
}

const GRAVITY = -900;

class Pool {
  readonly mesh: THREE.InstancedMesh;
  private bits: Bit[] = [];
  private at = 0;

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, parent: THREE.Object3D) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    parent.add(this.mesh);
    for (let i = 0; i < cap; i++) {
      this.bits.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        spin: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        col: new THREE.Color(),
      });
    }
  }

  /** Ring buffer: the oldest bit is reused, so a burst never allocates. */
  take(): Bit {
    const b = this.bits[this.at];
    this.at = (this.at + 1) % this.bits.length;
    return b;
  }

  update(dt: number, dummy: THREE.Object3D, gravity: number): number {
    let n = 0;
    for (const b of this.bits) {
      if (b.life <= 0) continue;
      b.life -= dt;
      if (b.life <= 0) continue;
      b.vel.y += gravity * dt;
      b.pos.addScaledVector(b.vel, dt);
      // Bounce once off the floor rather than sinking through it.
      if (b.pos.y < Scene.FLOOR + 2 && b.vel.y < 0) {
        b.pos.y = Scene.FLOOR + 2;
        b.vel.y *= -0.32;
        b.vel.x *= 0.7;
      }
      const t = b.life / b.maxLife;
      dummy.position.copy(b.pos);
      dummy.rotation.set(b.life * b.spin, b.life * b.spin * 0.7, b.life * b.spin * 1.3);
      dummy.scale.setScalar(b.size * (0.35 + t * 0.65));
      dummy.updateMatrix();
      this.mesh.setMatrixAt(n, dummy.matrix);
      this.mesh.setColorAt(n, b.col);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    return n;
  }
}

export class Fx {
  private debris: Pool;
  private sparks: Pool;
  private dummy = new THREE.Object3D();
  private col = new THREE.Color();

  used = 0;

  constructor(parent: THREE.Object3D) {
    // Chunks are lit, so they belong to the world the ghost came from.
    this.debris = new Pool(
      new THREE.DodecahedronGeometry(5, 0),
      new THREE.MeshLambertMaterial({ flatShading: true }),
      Math.floor(T.BUDGET.debris * 0.9),
      parent
    );
    // Sparks are additive: they are light, not matter, and they have to stay
    // visible against the bright end of the market and the dark end of hell.
    this.sparks = new Pool(
      new THREE.BoxGeometry(3, 3, 3),
      new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
      Math.floor(T.BUDGET.particles * 0.9),
      parent
    );
  }

  /**
   * Turn a frame's events into effects.
   *
   * The per-kind look GDD §6.5 asks for comes from the shape of the burst —
   * how many pieces, how fast, how much they spread — rather than from separate
   * assets, which is what keeps twenty-four distinct deaths inside two pools.
   */
  feed(events: readonly GameEvent[]): void {
    for (const e of events) {
      const side = e.side ?? 1;
      const x = Scene.x(side, e.x ?? 40);
      const y = Scene.FLOOR + 40;
      const col = e.col ?? 0xffffff;
      switch (e.kind) {
        case 'hit':
          this.burst(this.sparks, x, y, col, 7, 220, 0.3);
          break;
        case 'kill':
          this.burst(this.debris, x, y, col, T.JUICE.debrisMin + 4, 300, 0.85);
          this.burst(this.sparks, x, y, 0xfff0c0, 10, 340, 0.35);
          break;
        case 'break':
          this.burst(this.debris, x, y - 14, col, 12, 260, 0.9);
          break;
        case 'friendly':
          this.burst(this.sparks, x, y, 0xff3355, 18, 300, 0.5);
          break;
        case 'heal':
          this.burst(this.sparks, x, y, 0x86efac, 16, 180, 0.7);
          break;
        case 'parry':
          this.burst(this.sparks, x, y, 0xffffff, 20, 420, 0.35);
          break;
        case 'gong':
          this.burst(this.sparks, x, y, 0xfbbf24, 22, 260, 0.55);
          break;
        case 'finisher':
        case 'duelWin':
          this.burst(this.sparks, x, y, 0xffd23f, 34, 460, 0.6);
          this.burst(this.debris, x, y, 0xffd23f, 16, 340, 0.9);
          break;
        case 'ult':
          for (const s of [-1, 1]) {
            this.burst(this.sparks, Scene.x(s, 90), y, 0xffe066, 40, 520, 0.7);
          }
          break;
        case 'boon':
          // Across the whole width, because a boon is a screen-wide event.
          for (const sx of [-160, -80, 0, 80, 160]) {
            this.burst(this.sparks, sx, y + 40, col, 22, 380, 0.8);
          }
          break;
        case 'mount':
          this.burst(this.debris, 0, Scene.FLOOR + 6, 0xd6d3d1, 18, 220, 0.7);
          break;
        case 'hurt':
          this.burst(this.sparks, 0, y, 0xff5252, 24, 300, 0.5);
          break;
        default:
          break;
      }
    }
  }

  private burst(pool: Pool, x: number, y: number, colour: number, n: number, speed: number, life: number): void {
    this.col.setHex(colour);
    for (let i = 0; i < n; i++) {
      const b = pool.take();
      b.pos.set(x, y, (Math.random() * 2 - 1) * 14);
      const a = Math.random() * Math.PI * 2;
      const p = Math.random() * Math.PI;
      b.vel.set(
        Math.cos(a) * Math.sin(p) * speed * (0.4 + Math.random() * 0.6),
        Math.abs(Math.cos(p)) * speed * (0.5 + Math.random() * 0.5),
        Math.sin(a) * Math.sin(p) * speed * 0.35
      );
      b.spin = (Math.random() * 2 - 1) * 14;
      b.maxLife = life * (0.6 + Math.random() * 0.8);
      b.life = b.maxLife;
      b.size = 0.6 + Math.random() * 0.9;
      b.col.copy(this.col);
    }
  }

  update(dt: number): void {
    const d = this.debris.update(dt, this.dummy, GRAVITY);
    const s = this.sparks.update(dt, this.dummy, GRAVITY * 0.25);
    this.used = d + s;
  }
}
