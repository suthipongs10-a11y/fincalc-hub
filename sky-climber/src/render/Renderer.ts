import type { World } from '@/sim/world';

/**
 * The renderer contract.
 *
 * The simulation knows nothing about how it is drawn, so swapping the visual
 * style — flat 2D, the 2.5D renderer we ship, or a true 3D one later — means
 * writing another class here and changing one line in GameScene. Gameplay,
 * physics and tests are untouched by that swap, which is the whole point of
 * keeping `src/sim` free of engine imports.
 */
export interface Renderer {
  /** Draw one frame. Called every render tick after the sim has stepped. */
  draw(world: World, timeMs: number): void;
  /** Called when the viewport changes. */
  resize(width: number, height: number): void;
  /** Release every GPU/display object this renderer owns. */
  destroy(): void;
}
