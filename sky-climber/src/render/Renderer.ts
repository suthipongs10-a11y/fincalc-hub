import type { World } from '@/sim/world';

/**
 * The renderer contract.
 *
 * The simulation knows nothing about how it is drawn, so swapping the visual
 * style — flat 2D, the 2.5D renderer, or the true 3D one — means writing
 * another class here and changing one line in GameScene. Gameplay, physics and
 * tests are untouched by that swap, which is the whole point of keeping
 * `src/sim` free of engine imports.
 *
 * The effect hooks below are part of the contract rather than extras on one
 * class: GameScene fires them from the simulation's event stream, so any
 * renderer has to answer them or a stomp would land in silence and a hit would
 * not flash. What each one *looks* like is entirely the renderer's business.
 */

/** Families of particle burst. A renderer maps these to whatever it draws. */
export type BurstKind = 'land' | 'stomp' | 'coin' | 'wall' | 'power' | 'hurt';

export interface Renderer {
  /** Draw one frame. Called every render tick after the sim has stepped. */
  draw(world: World, timeMs: number): void;
  /** Called when the viewport changes. */
  resize(width: number, height: number): void;
  /** Release every GPU/display object this renderer owns. */
  destroy(): void;

  /** Throw a burst of particles at a world position. */
  emit(kind: BurstKind, x: number, y: number, accent?: number): void;
  /** Register a landing of the given impact, for squash and camera kick. */
  land(impact: number): void;
  /** Flash the whole screen, used sparingly for power-ups and personal bests. */
  screenFlash(color: number, strength?: number): void;
  /**
   * Kick the view. Called alongside Phaser's own camera shake, which moves the
   * HUD; a renderer that draws the world somewhere other than the Phaser canvas
   * has to move the world itself or the two come apart.
   */
  shake(intensity: number): void;
  /** Accent colour of the biome at this height, so bursts match the palette. */
  accentAt(metres: number): number;
  /** Re-colour the player after a skin change. */
  setPlayerColor(color: number): void;
}
