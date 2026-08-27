import type Phaser from 'phaser';
import { T } from '@/config/tuning';

/**
 * Render resolution.
 *
 * Authored resolution and RENDER resolution are different things, and conflating
 * them is why the game looked soft on a phone. Everything is authored against a
 * fixed 360x640 so layout maths never has to care about the device — but the
 * canvas was also only 360x640 REAL pixels. Measured on a 390 CSS px viewport at
 * devicePixelRatio 3, that buffer was stretched across 1170x2080 device pixels:
 * a 3.25x upscale, every pixel on screen an interpolated guess, the game drawing
 * roughly a tenth of the pixels the panel could show.
 *
 * Phaser dropped its `resolution` option because it never worked properly, and
 * the Scale Manager's `zoom` only affects display size under FIT — measured, it
 * left the backing store at 360x640. So the game canvas is made
 * `logical x RENDER_SCALE` and every camera is zoomed by the same factor, which
 * keeps world coordinates at 360x640 for every scene, the HUD and the renderer.
 */

/** Device pixels per logical pixel. Read once: it must not change mid-session. */
export const RENDER_SCALE: number = (() => {
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  // Capped at 3, and rounded to an integer. Past 3 the fill-rate cost outruns
  // any visible gain on a phone-sized panel, and an integer factor keeps the
  // pixel art landing on whole device pixels instead of smearing across them.
  return Math.max(1, Math.min(3, Math.round(dpr)));
})();

/** Canvas size in real pixels. */
export const CANVAS_W = T.W * RENDER_SCALE;
export const CANVAS_H = T.H * RENDER_SCALE;

/** The app's background, painted by each scene's camera. */
export const BACKDROP = '#0b1020';

/**
 * Map a scene's camera so world (0,0)-(360,640) fills the canvas.
 *
 * Must be called from every scene that draws. Without it a scene renders its
 * 360x640 layout into the top-left ninth of the canvas.
 *
 * It also paints the background. The Phaser canvas is transparent at the game
 * level so the 3D renderer's canvas can show through beneath it, which means
 * the app background is now every scene's own responsibility — and this is the
 * one function every scene already calls, so it is the one place it can live.
 */
export function fitCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setZoom(RENDER_SCALE);
  cam.centerOn(T.W / 2, T.H / 2);
  cam.setBackgroundColor(BACKDROP);
}

/**
 * Make a scene's camera see-through, for the frames where something behind the
 * Phaser canvas is doing the drawing.
 */
export function clearBackground(scene: Phaser.Scene): void {
  scene.cameras.main.setBackgroundColor('rgba(0,0,0,0)');
}
