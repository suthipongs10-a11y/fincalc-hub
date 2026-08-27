import * as THREE from 'three';
import { T } from '@/config/tuning';

/**
 * Vertical field of view.
 *
 * Narrow on purpose. A wide lens would bend the outer platforms away from the
 * player and make a jump that is legal in the simulation look impossible, which
 * is the one thing a renderer swap must never do.
 */
export const FOV_DEG = 42;

/**
 * The WebGL surface the 3D renderer draws on.
 *
 * Three.js needs its own canvas and Phaser will not share one, so this puts a
 * second canvas in the same container, underneath Phaser's. Phaser keeps input,
 * the HUD and every menu; only the play field moves to WebGL. That split is
 * what makes 3D a swap rather than a rewrite.
 *
 * The two canvases must agree on their box to the pixel or the world will not
 * line up with the HUD drawn over it. Phaser's Scale.FIT letterboxes and
 * centres its canvas by writing inline styles, so rather than re-deriving that
 * maths, this copies the result.
 */
export class Stage {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;

  private host: HTMLCanvasElement;
  private lastBox = '';

  /**
   * The one live stage, if any.
   *
   * A browser allows only a handful of WebGL contexts per page — leak a few and
   * the whole page loses its context and goes black, which is a far worse
   * failure than anything a renderer bug would normally cause. A scene torn
   * down in an unusual order (an error mid-`create`, a stop the scene did not
   * expect) must not be able to strand one, so construction is defined to
   * replace whatever came before rather than to add to it.
   */
  private static current: Stage | null = null;

  constructor(phaserCanvas: HTMLCanvasElement) {
    Stage.current?.destroy();
    Stage.current = this;
    this.host = phaserCanvas;
    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'absolute';
    this.canvas.style.pointerEvents = 'none'; // Phaser above still gets taps
    this.canvas.style.display = 'block';

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      // The default powerPreference already picks the discrete GPU where there
      // is one; asking for high-performance on a phone only costs battery.
      alpha: false,
    });
    this.renderer.setClearColor(0x0b1020, 1);

    /**
     * The visible slab at the play plane must be exactly the 360x640 the
     * simulation uses, or the walls the player bounces off would not be where
     * the screen says they are.
     *
     * For a perspective camera, visible height at distance D is
     * `2 * D * tan(fov/2)`; solving for H = 640 fixes D. The width then follows
     * from the aspect ratio, and 360/640 is exactly the aspect Scale.FIT keeps.
     */
    this.camera = new THREE.PerspectiveCamera(FOV_DEG, T.W / T.H, 10, 6000);

    // Insert behind Phaser's canvas rather than appending, so z-order needs no
    // z-index and no stacking context.
    phaserCanvas.parentElement?.insertBefore(this.canvas, phaserCanvas);
    this.sync();
  }

  /** Distance from the play plane that shows exactly T.H world units. */
  static readonly DIST = T.H / 2 / Math.tan((FOV_DEG * Math.PI) / 360);

  /**
   * Match the host canvas's on-screen box. Cheap enough to call every frame:
   * it compares a string and returns, which is what makes it correct through
   * an orientation change or a browser chrome resize without a resize handler.
   */
  sync(): void {
    const s = this.host.style;
    const box = `${s.width}|${s.height}|${s.marginLeft}|${s.marginTop}|${this.host.width}`;
    if (box === this.lastBox) return;
    this.lastBox = box;

    this.canvas.style.width = s.width;
    this.canvas.style.height = s.height;
    this.canvas.style.marginLeft = s.marginLeft;
    this.canvas.style.marginTop = s.marginTop;
    this.canvas.style.left = s.left;
    this.canvas.style.top = s.top;

    // Draw at the same backing-store resolution Phaser uses, so the 3D image is
    // as sharp as the HUD over it rather than an upscale of a smaller buffer.
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.host.width, this.host.height, false);
    this.camera.aspect = T.W / T.H;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  destroy(): void {
    if (Stage.current === this) Stage.current = null;
    // Release the GL context explicitly. `dispose()` alone leaves the context
    // alive until the canvas is collected, which can be several runs later.
    this.renderer.forceContextLoss();
    this.renderer.dispose();
    this.canvas.remove();
  }
}
