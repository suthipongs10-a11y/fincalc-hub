import * as THREE from 'three';
import { T } from '@/config/tuning';

/**
 * The three.js surface everything is drawn on.
 *
 * M0 only stands this up so the debug overlay has real numbers to report and
 * the camera contract is settled before any gameplay leans on it. It draws a
 * placeholder grid of blocks and nothing else.
 *
 * The camera rule, from `docs/ARCH.md`: the grid is the game and 3D is only how
 * it is drawn, so the play plane must project 1:1 — one tile of grid is exactly
 * `T.TILE` logical pixels on screen, at every depth the player can be. That is
 * why the camera is placed by solving for the distance that makes it true
 * rather than by eye. The first game learned this the expensive way: markers
 * nudged a few units toward the camera rendered higher than the height they
 * claimed, and the game felt wrong to play for reasons no screenshot showed.
 */

/** Vertical field of view. Narrow: a wide lens bends the outer columns. */
const FOV_DEG = 40;

export class Scene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  /** Distance at which the play plane measures exactly T.H logical px tall. */
  static readonly DIST = T.H / 2 / Math.tan((FOV_DEG * Math.PI) / 360);

  private blocks: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      // Section 3: antialias off on mobile, pixelRatio capped at 2.
      antialias: false,
    });
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x08060c, 1);

    this.camera = new THREE.PerspectiveCamera(FOV_DEG, T.W / T.H, 10, 4000);
    this.camera.position.set(0, 0, Scene.DIST);
    this.camera.lookAt(0, 0, 0);

    this.scene.add(new THREE.HemisphereLight(0xbcd8ff, 0x241a2e, 1.4));
    const key = new THREE.DirectionalLight(0xfff1dd, 1.8);
    key.position.set(-200, 400, 500);
    this.scene.add(key, key.target);

    // Section 3: every block of a material lives in ONE InstancedMesh. Building
    // it this way from the first commit is deliberate — a Mesh-per-block
    // scaffold would read fine at M0 and blow the 60 draw-call budget the
    // moment a real level existed, and by then it is a rewrite, not a fix.
    const geo = new THREE.BoxGeometry(T.TILE, T.TILE, T.TILE);
    const mat = new THREE.MeshLambertMaterial({ color: 0x8b5a2b, flatShading: true });
    this.blocks = new THREE.InstancedMesh(geo, mat, T.COLS * 12);
    this.scene.add(this.blocks);
    this.fillPlaceholder();
  }

  /** A slab of blocks, purely so M0 has something on screen to measure. */
  private fillPlaceholder(): void {
    let i = 0;
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < T.COLS; col++) {
        const solid = col === 0 || col === T.COLS - 1 || row % T.GEN.rowsPerLayer === 3;
        if (!solid) continue;
        this.dummy.position.set(
          (col + 0.5) * T.TILE - T.W / 2,
          -((row + 0.5) * T.TILE) + T.H / 2,
          0
        );
        this.dummy.updateMatrix();
        this.blocks.setMatrixAt(i++, this.dummy.matrix);
      }
    }
    this.blocks.count = i;
    this.blocks.instanceMatrix.needsUpdate = true;
  }

  resize(cssW: number, cssH: number): void {
    this.renderer.setSize(cssW, cssH, false);
    this.camera.aspect = T.W / T.H;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** What the debug overlay reports. Read from three, never estimated. */
  stats(): { drawCalls: number; triangles: number } {
    const info = this.renderer.info.render;
    return { drawCalls: info.calls, triangles: info.triangles };
  }
}
