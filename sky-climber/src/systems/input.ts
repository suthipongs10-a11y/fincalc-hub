import Phaser from 'phaser';
import { T } from '@/config/tuning';
import type { Input as SimInput } from '@/sim/types';

/**
 * Turns pointers and dev keyboard into the two-field input the sim consumes.
 *
 * The whole game is one finger: which half of the screen you touch picks the
 * direction, holding charges, releasing jumps. There are no on-screen buttons
 * and adding one would break the design rule in CLAUDE.md §1.
 */
export class InputSystem {
  private held = false;
  private dir: -1 | 0 | 1 = 0;
  private keys?: Record<string, Phaser.Input.Keyboard.Key>;
  private detach: Array<() => void> = [];

  constructor(private scene: Phaser.Scene) {
    const down = (p: Phaser.Input.Pointer) => {
      this.held = true;
      this.dir = this.sideOf(p);
    };
    const move = (p: Phaser.Input.Pointer) => {
      // Sliding across the middle re-aims without cancelling the charge.
      if (this.held && p.isDown) this.dir = this.sideOf(p);
    };
    const up = () => {
      this.held = false;
    };

    scene.input.on('pointerdown', down);
    scene.input.on('pointermove', move);
    scene.input.on('pointerup', up);
    scene.input.on('pointerupoutside', up);
    this.detach.push(() => {
      scene.input.off('pointerdown', down);
      scene.input.off('pointermove', move);
      scene.input.off('pointerup', up);
      scene.input.off('pointerupoutside', up);
    });

    if (scene.input.keyboard) {
      this.keys = scene.input.keyboard.addKeys('LEFT,RIGHT,SPACE,A,D') as Record<
        string,
        Phaser.Input.Keyboard.Key
      >;
    }
  }

  /** Which half of the play area the pointer is on, in logical coordinates. */
  private sideOf(p: Phaser.Input.Pointer): -1 | 1 {
    const x = this.toLogicalX(p.x);
    return x < T.W / 2 ? -1 : 1;
  }

  private toLogicalX(screenX: number): number {
    const scale = this.scene.scale;
    const rect = scale.canvasBounds;
    const w = rect.width || scale.gameSize.width;
    return (screenX / w) * T.W;
  }

  read(): SimInput {
    let dir = this.dir;
    let held = this.held;
    const k = this.keys;
    if (k) {
      if (k.LEFT?.isDown || k.A?.isDown) dir = -1;
      else if (k.RIGHT?.isDown || k.D?.isDown) dir = 1;
      if (k.SPACE?.isDown) held = true;
      else if (k.SPACE && !k.SPACE.isDown && !this.held) held = false;
    }
    return { dir, held };
  }

  /** Force the released state, e.g. when a scene pauses mid-charge. */
  release(): void {
    this.held = false;
  }

  destroy(): void {
    for (const d of this.detach) d();
    this.detach = [];
  }
}
