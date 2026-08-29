import * as THREE from 'three';
import type { Arena } from '@/core/Arena';
import { Scene } from './Scene';

/**
 * A health bar over every head, and over the fighter's.
 *
 * Before this the only way to know how many more hits something needed was a
 * scrap of floating text that said "2 more" and then faded — readable when you
 * had a moment to read it, useless in the middle of the exchange it mattered
 * in. A bar is readable at a glance and, more importantly, it is readable while
 * you are looking at something else.
 *
 * Three instanced meshes: the plate behind, the fill in front, and a slim
 * bright cap on the fill so a nearly-empty bar is still visible against a dark
 * stage. Everything sits on the play plane, where the camera is level and a
 * plain quad already faces it — no billboarding needed.
 *
 * Bars are drawn ONLY where they say something. A one-hit ghost with a full bar
 * is a bar that has never once been useful, and thirty of them turn the screen
 * into a bar chart. So they appear on anything that takes more than one hit,
 * on anything already damaged, on shields, and on the player.
 */

const MAX_BARS = 40;
/** Bar geometry, in logical pixels. */
const W = 30;
const H = 5;
const LIFT = 14;

function instanced(mat: THREE.Material, parent: THREE.Object3D): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, MAX_BARS);
  m.frustumCulled = false;
  m.count = 0;
  /*
   * Declared UI, so the projection guard leaves it alone.
   *
   * The fill sits a hair in front of its own plate, which puts it off the play
   * plane — and `check:3d` is right to notice. The rule it enforces is that
   * anything JUDGED BY THE STRIKE BOX must project 1:1, because a ghost drawn
   * a little closer would be drawn a little bigger than the box it is measured
   * against. A bar is measured against nothing.
   */
  m.userData.ui = true;
  parent.add(m);
  return m;
}

export class HealthBars {
  private readonly plate: THREE.InstancedMesh;
  private readonly fill: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly col = new THREE.Color();

  used = 0;

  constructor(parent: THREE.Object3D) {
    // Unlit, and drawn after everything: a bar is UI that happens to live in
    // the world, so it must not be shaded by the scene's light or hidden by a
    // ghost standing in front of it.
    const flat = (opacity: number): THREE.Material =>
      new THREE.MeshBasicMaterial({ transparent: true, opacity, depthTest: false });
    this.plate = instanced(flat(0.55), parent);
    this.fill = instanced(flat(1), parent);
    this.plate.renderOrder = 900;
    this.fill.renderOrder = 901;
  }

  sync(arena: Arena): void {
    let n = 0;

    const bar = (x: number, y: number, frac: number, colour: number, width = W): void => {
      if (n >= MAX_BARS) return;
      const f = Math.max(0, Math.min(1, frac));

      this.dummy.position.set(x, y, Scene.PLAY_PLANE + 1);
      this.dummy.scale.set(width + 2, H + 2, 1);
      this.dummy.updateMatrix();
      this.plate.setMatrixAt(n, this.dummy.matrix);
      this.col.setHex(0x000000);
      this.plate.setColorAt(n, this.col);

      // The fill grows from the left edge rather than from the middle, so a
      // bar draining reads as a bar draining.
      this.dummy.position.set(x - (width * (1 - f)) / 2, y, Scene.PLAY_PLANE + 2);
      this.dummy.scale.set(Math.max(0.001, width * f), H, 1);
      this.dummy.updateMatrix();
      this.fill.setMatrixAt(n, this.dummy.matrix);
      this.col.setHex(colour);
      this.fill.setColorAt(n, this.col);

      n++;
    };

    for (const e of arena.enemies) {
      if (e.dead || e.hidden || e.illusion) continue;
      const damaged = e.hp < e.kind.hp || e.shield > 0;
      // Say something, or say nothing.
      if (e.kind.hp <= 1 && !damaged) continue;
      if (e.kind.role === 'friendly') continue;

      const x = Scene.x(e.side, e.x);
      const y = Scene.FLOOR + e.kind.h + LIFT + (e.kind.fly ? 54 : 0);

      if (e.shield > 0) {
        // A plate is not health and must not look like it: its own bar, above,
        // in the cold colour the shield itself is drawn in.
        bar(x, y + H + 3, e.shield / 2, 0x93c5fd, W * 0.8);
      }
      const frac = e.hp / e.kind.hp;
      // Green while it is a chore, amber while it is nearly done, red on the
      // last hit — the colour is the count, for anyone not reading the length.
      const colour = frac > 0.6 ? 0x7ee787 : frac > 0.3 ? 0xffd23f : 0xff5252;
      bar(x, y, frac, colour);
    }

    /*
     * The fighter's own bar.
     *
     * The hearts are already in the corner of the HUD, and the corner of the
     * HUD is exactly where nobody is looking during an exchange. This one is
     * where the eyes already are.
     */
    const hp = Math.max(0, arena.hearts);
    const lift = arena.mounted ? arena.mountKind.h * 0.82 : 0;
    bar(0, Scene.FLOOR + 100 + lift, hp / 3, hp > 1 ? 0xff4d6d : 0xff2d55, 44);

    for (const mesh of [this.plate, this.fill]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.used = n;
  }
}
