import { T } from '@/config/tuning';
import type { StepInput } from '@/core/Run';

/**
 * One finger, no buttons.
 *
 * CLAUDE.md section 1 fixes the scheme: touch on the ground jumps, hold in the
 * air fires downward, and which side of the screen you are touching steers.
 * The middle band does nothing, which is what makes "hold still and dig
 * straight down" possible without a second finger.
 *
 * The dead zone is decided here and nowhere else. The core is handed a plain
 * -1, 0 or 1, so it never learns that a screen exists — which is what lets the
 * bot drive the same rules with no screen at all.
 */

export class Input {
  private held = false;
  /** Logical x of the touch, 0..T.W. */
  private px = T.W / 2;
  private keyL = false;
  private keyR = false;
  /** Set on the frame a press begins; cleared once the sim has consumed it. */
  private pressed = false;

  /**
   * A tap on a button is not a tap on the world.
   *
   * The HTML overlay lives INSIDE the box this listens on, so every press on
   * a shop card, an upgrade or "dive" also bubbled up here and became a jump.
   * That is how a player ended up leaving the rest room in mid-air with the
   * floor still shut under them, twice. The core refuses to move a resting
   * player as well — belt and braces, because this class of bug is silent and
   * only shows up as a run that ended for no visible reason.
   */
  private static fromUi(e: PointerEvent): boolean {
    const t = e.target;
    return t instanceof Element && t.closest('#ui') !== null;
  }

  private readonly onDown = (e: PointerEvent) => {
    if (Input.fromUi(e)) return;
    e.preventDefault();
    this.held = true;
    this.pressed = true;
    this.px = this.toLogical(e.clientX);
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  private readonly onMove = (e: PointerEvent) => {
    if (this.held && !Input.fromUi(e)) this.px = this.toLogical(e.clientX);
  };
  private readonly onUp = () => {
    this.held = false;
  };
  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keyL = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keyR = true;
    if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      this.held = true;
      this.pressed = true;
    }
  };
  private readonly onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keyL = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keyR = false;
    if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS') this.held = false;
  };

  constructor(private readonly surface: HTMLElement) {
    surface.addEventListener('pointerdown', this.onDown);
    surface.addEventListener('pointermove', this.onMove);
    surface.addEventListener('pointerup', this.onUp);
    surface.addEventListener('pointercancel', this.onUp);
    globalThis.addEventListener('keydown', this.onKeyDown);
    globalThis.addEventListener('keyup', this.onKeyUp);
  }

  /** Screen x to the logical 0..W the game is authored in. */
  private toLogical(clientX: number): number {
    const r = this.surface.getBoundingClientRect();
    return r.width > 0 ? ((clientX - r.left) / r.width) * T.W : T.W / 2;
  }

  /**
   * Read the input for one simulation step. `first` marks the first sub-step of
   * a frame: a press is an edge, and firing it once per sub-step would turn one
   * tap into several jumps on a slow frame.
   */
  read(first: boolean): StepInput {
    const rel = this.px / T.W;
    let dirX = 0;
    if (this.held) {
      if (rel < T.MOVE_DEAD_ZONE[0]) dirX = -1;
      else if (rel > T.MOVE_DEAD_ZONE[1]) dirX = 1;
    }
    if (this.keyL) dirX = -1;
    if (this.keyR) dirX = 1;

    const press = first && this.pressed;
    if (press) this.pressed = false;
    return { hold: this.held, dirX, press };
  }

  /** Drop a press nobody consumed, so it cannot fire into the next run. */
  clear(): void {
    this.pressed = false;
    this.held = false;
  }

  destroy(): void {
    this.surface.removeEventListener('pointerdown', this.onDown);
    this.surface.removeEventListener('pointermove', this.onMove);
    this.surface.removeEventListener('pointerup', this.onUp);
    this.surface.removeEventListener('pointercancel', this.onUp);
    globalThis.removeEventListener('keydown', this.onKeyDown);
    globalThis.removeEventListener('keyup', this.onKeyUp);
  }
}
