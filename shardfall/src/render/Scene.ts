import * as THREE from 'three';
import { T } from '@/config/tuning';

/**
 * The stage: renderer, camera, lights. It knows nothing about the game.
 *
 * The camera rule, from ARCH.md section 2: the play plane must project exactly
 * 1:1, so one logical pixel of grid is one logical pixel on screen at z = 0.
 * The distance is solved for rather than chosen by eye, and the camera does not
 * tilt.
 *
 * CLAUDE.md section 3 suggests "perspective tilted down slightly". It is not
 * taken, and the reason is worth writing down: any tilt makes the vertical
 * scale depend on depth, so a block would no longer be drawn where the grid
 * says it is. The first game shipped that bug — markers nudged a few units
 * toward the camera drew high enough that players reported jumps "not reaching
 * the guide line" — and it cost a day to find. The 3D read comes from lighting
 * and from the block sides that perspective reveals away from screen centre,
 * neither of which can lie about a position. Recorded in STATUS.md.
 */

const FOV_DEG = 40;

export class Scene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  /** Distance at which the play plane measures exactly T.H logical px tall. */
  static readonly DIST = T.H / 2 / Math.tan((FOV_DEG * Math.PI) / 360);
  /** Everything gameplay-related is drawn on this plane. */
  static readonly PLAY_PLANE = 0;

  private readonly key: THREE.DirectionalLight;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x08060c, 1);

    this.camera = new THREE.PerspectiveCamera(FOV_DEG, T.W / T.H, 10, 6000);
    this.camera.position.set(0, 0, Scene.DIST);

    // The two lights are balanced so a front face comes out at roughly its own
    // colour, a top face about a third brighter, and the sides darker. That
    // ordering is what makes a cube read as a cube from a camera that will not
    // tilt to show its top — get it wrong and the level looks like flat tiles.
    this.scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x1a1224, 0.65));
    this.key = new THREE.DirectionalLight(0xfff1dd, 1.0);
    this.key.position.set(-250, 700, 700);
    this.scene.add(this.key, this.key.target);
  }

  /** Point the camera at a logical y. The camera never moves in x or z. */
  follow(camY: number): void {
    const y = -(camY + T.H / 2);
    this.camera.position.y = y;
    this.key.position.set(-250, y + 700, 700);
    this.key.target.position.set(0, y, 0);
    this.key.target.updateMatrixWorld();
  }

  resize(cssW: number, cssH: number): void {
    this.renderer.setSize(cssW, cssH, false);
    this.camera.aspect = T.W / T.H;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  stats(): { drawCalls: number; triangles: number } {
    const info = this.renderer.info.render;
    return { drawCalls: info.calls, triangles: info.triangles };
  }

  /** Logical x to world X. Logical space is 0..W; the world is centred on 0. */
  static x(x: number): number {
    return x - T.W / 2;
  }

  /** Logical y (down-positive) to world Y (up-positive). */
  static y(y: number): number {
    return -y;
  }
}
