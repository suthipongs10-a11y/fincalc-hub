import * as THREE from 'three';
import { T } from '@/config/tuning';
import { Scene } from './Scene';

/**
 * The water coming down from above.
 *
 * It is one long box rather than a surface plane: the player has to read at a
 * glance that everything above the line is gone, and a filled volume says that
 * where a thin surface only implies it. The line itself ripples, because a flat
 * horizontal edge sliding down the screen looks like a UI element instead of a
 * threat.
 *
 * Drawn slightly toward the camera so it covers the blocks it has swallowed —
 * it is the one thing in the scene that is allowed to, because the player never
 * measures a jump against water, only against how much time is left.
 */

const SEGMENTS = 24;
const RIPPLE_AMP = 5;
const RIPPLE_RATE = 5;
/** How far up the column of water reaches. Well past the top of any view. */
const DEPTH_ABOVE = 4000;

export class WaterRenderer {
  private readonly mesh: THREE.Mesh;
  private readonly geo: THREE.PlaneGeometry;
  private readonly base: Float32Array;

  constructor(parent: THREE.Object3D) {
    this.geo = new THREE.PlaneGeometry(T.W, DEPTH_ABOVE, SEGMENTS, 1);
    this.base = new Float32Array(this.geo.attributes.position.array);
    const mat = new THREE.MeshLambertMaterial({
      color: 0x2b7fd4,
      emissive: 0x0d2b5a,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    parent.add(this.mesh);
  }

  /** `waterY` is the logical y of the surface. */
  sync(waterY: number, time: number): void {
    // The plane's own origin is its centre, so put the bottom edge on the line.
    this.mesh.position.set(0, Scene.y(waterY) + DEPTH_ABOVE / 2, Scene.PLAY_PLANE + T.TILE);

    const pos = this.geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const bx = this.base[i * 3];
      const by = this.base[i * 3 + 1];
      // Only the bottom row of vertices ripples; the rest is bulk water.
      const isEdge = by < 0;
      pos.setY(i, by + (isEdge ? Math.sin(bx * 0.06 + time * RIPPLE_RATE) * RIPPLE_AMP : 0));
    }
    pos.needsUpdate = true;
  }
}
