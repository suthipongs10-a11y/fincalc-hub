import * as THREE from 'three';
import { T } from '@/config/tuning';
import type { Grid } from '@/core/Grid';
import { Scene } from './Scene';

/**
 * The pieces.
 *
 * This is the first pillar of the game made literal: GDD section 3.2 asks for
 * at least six real pieces per block, with physics, one bounce, and a life of
 * 0.6 seconds. Fewer than that and a block does not break, it disappears.
 *
 * Everything here is render-side and says nothing back to the rules — the
 * division ARCH.md section 4 draws. The core decides HOW MANY pieces a
 * material throws and what colour they are, because that has to be the same on
 * every device; where they fly is decided here with ordinary `Math.random`,
 * because it must never matter. That is what makes it safe to drop pieces on a
 * slow phone to hold the frame rate: the run plays out identically either way.
 *
 * One InstancedMesh, one draw call, a hard cap at the section 3 budget. Pieces
 * are a fixed ring buffer, so a chain of explosions recycles the oldest
 * instead of allocating during a frame.
 */

const MAX = T.BUDGET.debris;
const GRAVITY = 1500;
const BOUNCE = 0.42;
const SPREAD = 210;
const LIFT = 190;

interface Piece {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rvx: number;
  rvy: number;
  size: number;
  life: number;
  max: number;
  bounced: boolean;
}

export class DebrisRenderer {
  private readonly mesh: THREE.InstancedMesh;
  private readonly pieces: Piece[] = [];
  private readonly colours: THREE.Color[] = [];
  private readonly dummy = new THREE.Object3D();
  private next = 0;
  /** Pieces alive after the last update — the debug overlay's debris figure. */
  used = 0;

  constructor(parent: THREE.Object3D) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshLambertMaterial({ flatShading: true });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    // The ONE thing allowed off the play plane, and it is declared here so the
    // projection guard reports the exception instead of failing on it. Pieces
    // fly toward and away from the camera because that is what sells them as
    // three-dimensional — and it is safe precisely because no player ever
    // lines a jump up against a crumb of dirt. Everything they DO measure
    // against stays on z = 0.
    this.mesh.userData.offPlane = 'debris: decoration only, never measured against';
    parent.add(this.mesh);

    for (let i = 0; i < MAX; i++) {
      this.pieces.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rvx: 0, rvy: 0,
        size: 1, life: 0, max: 1, bounced: false,
      });
      this.colours.push(new THREE.Color());
    }
  }

  /**
   * Throw `count` pieces from a point. `size` is the material's [small, large]
   * range — GDD asks for a mix, and a spray of identical cubes looks synthetic.
   */
  spawn(x: number, y: number, count: number, colour: number, size: [number, number]): void {
    for (let i = 0; i < count; i++) {
      const p = this.pieces[this.next];
      this.colours[this.next].setHex(colour);
      this.next = (this.next + 1) % MAX;

      p.x = x + (Math.random() * 2 - 1) * T.TILE * 0.35;
      p.y = y + (Math.random() * 2 - 1) * T.TILE * 0.35;
      p.z = (Math.random() * 2 - 1) * T.TILE * 0.3;
      p.vx = (Math.random() * 2 - 1) * SPREAD;
      p.vy = -LIFT * (0.4 + Math.random());
      p.vz = (Math.random() * 2 - 1) * 60;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.rvx = (Math.random() * 2 - 1) * 12;
      p.rvy = (Math.random() * 2 - 1) * 12;
      p.size = size[0] + Math.random() * (size[1] - size[0]);
      p.max = T.JUICE.debrisLife * (0.75 + Math.random() * 0.5);
      p.life = p.max;
      p.bounced = false;
    }
  }

  /** Step the pieces and write them into the instance buffer. */
  update(dt: number, grid: Grid, camY: number): void {
    let live = 0;
    for (let i = 0; i < MAX; i++) {
      const p = this.pieces[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;

      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.rvx * dt;
      p.ry += p.rvy * dt;

      // One bounce, per GDD. After that they settle rather than jitter.
      if (p.vy > 0) {
        const r = Math.floor((p.y + p.size) / T.TILE);
        const c = Math.floor(p.x / T.TILE);
        if (grid.solid(c, r)) {
          p.y = r * T.TILE - p.size;
          if (p.bounced) {
            p.vy = 0;
            p.vx *= 0.7;
          } else {
            p.vy = -p.vy * BOUNCE;
            p.vx *= 0.8;
            p.bounced = true;
          }
        }
      }

      // Off the bottom of the view: gone, not drawn.
      if (p.y > camY + T.H + 40) {
        p.life = 0;
        continue;
      }

      const fade = Math.min(1, p.life / (p.max * 0.4));
      this.dummy.position.set(Scene.x(p.x), Scene.y(p.y), Scene.PLAY_PLANE + p.z);
      this.dummy.rotation.set(p.rx, p.ry, 0);
      this.dummy.scale.setScalar(p.size * 2 * fade);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(live, this.dummy.matrix);
      this.mesh.setColorAt(live, this.colours[i]);
      live++;
    }

    this.used = live;
    this.mesh.count = live;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  get capacity(): number {
    return MAX;
  }
}
