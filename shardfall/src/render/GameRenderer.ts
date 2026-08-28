import * as THREE from 'three';
import { T } from '@/config/tuning';
import type { Run } from '@/core/Run';
import { ActorRenderer } from './ActorRenderer';
import { BlockRenderer } from './BlockRenderer';
import { Scene } from './Scene';
import { WaterRenderer } from './WaterRenderer';
import { paletteAtM } from './palette';

/**
 * Draws one run. Reads the core, never writes to it — ARCH.md section 1.
 *
 * Everything the player looks at hangs off one group so the whole scene can be
 * torn down between runs without leaking instances into the next one.
 */

const BACKDROP_Z = -1200;

export class GameRenderer {
  private readonly root = new THREE.Group();
  private readonly blocks: BlockRenderer;
  private readonly actors: ActorRenderer;
  private readonly water: WaterRenderer;
  private readonly backdrop: THREE.Mesh;
  private readonly skyTop = new THREE.Color();
  private readonly skyBottom = new THREE.Color();

  constructor(private readonly stage: Scene) {
    stage.scene.add(this.root);
    this.backdrop = this.makeBackdrop();
    this.root.add(this.backdrop);
    this.blocks = new BlockRenderer(this.root);
    this.actors = new ActorRenderer(this.root);
    this.water = new WaterRenderer(this.root);
  }

  /**
   * A single unlit gradient quad far behind the play plane.
   *
   * Unlit on purpose: the first game let its backdrop take the key light and
   * the sky ended up brighter than the platforms, so the eye kept landing on
   * the part of the screen that could not be stood on.
   */
  private makeBackdrop(): THREE.Mesh {
    // Sized to just cover the view at its own depth, so the full sky-to-deep
    // gradient maps onto the screen. A larger plane only shows its middle
    // band, which is why the first version looked like a flat black pit.
    const dist = Scene.DIST - BACKDROP_Z;
    const height = 2 * dist * Math.tan((40 * Math.PI) / 360) * 1.04;
    const geo = new THREE.PlaneGeometry((height * T.W) / T.H, height);
    const colours = new Float32Array(geo.attributes.position.count * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    return mesh;
  }

  private paintBackdrop(metres: number): void {
    const pal = paletteAtM(Math.max(0, metres));
    this.skyTop.setHex(pal.sky);
    this.skyBottom.setHex(pal.deep);
    const geo = this.backdrop.geometry as THREE.PlaneGeometry;
    const pos = geo.attributes.position;
    const col = geo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const c = pos.getY(i) > 0 ? this.skyTop : this.skyBottom;
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  /**
   * `alpha` is how far the frame sits between the last two simulation steps.
   * Only the camera is interpolated: it is what every other pixel is measured
   * against, so smoothing it smooths the whole picture, and the actors stay on
   * exactly the coordinates the rules put them at.
   */
  draw(run: Run, alpha = 1): void {
    const camY = run.prev.camY + (run.camY - run.prev.camY) * alpha;
    this.stage.follow(camY);
    this.backdrop.position.set(0, -(camY + T.H / 2), BACKDROP_Z);
    this.paintBackdrop(run.depth);
    this.blocks.sync(run.grid, camY);
    this.actors.sync(run);
    this.water.sync(run.waterY, run.time);
  }

  /** Instance usage, for the `?debug=1` overlay. */
  pool(): { used: number; size: number } {
    return { used: this.blocks.used + this.actors.used, size: this.blocks.capacity };
  }

  destroy(): void {
    this.stage.scene.remove(this.root);
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }
}
