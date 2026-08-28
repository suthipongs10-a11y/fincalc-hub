import { T } from '@/config/tuning';
import type { Side } from '@/core/types';

/**
 * Two halves of the screen, and a hold.
 *
 * CLAUDE.md §3 puts input latency at one frame, and the way that gets lost is
 * never the hardware — it is a state machine that records the tap and acts on
 * it next update. So `onStrike` fires from inside the pointerdown handler and
 * the simulation applies it there and then. Nothing is queued.
 *
 * `latency` is measured rather than assumed: the time from the pointer event's
 * own timestamp to the moment the strike was applied. The debug overlay shows
 * it because a claim about latency that nobody measures is just a hope.
 */
export class Input {
  /** Milliseconds from pointer event to applied strike, last 30 taps. */
  private samples: number[] = [];
  private held: { side: Side; at: number; fired: boolean } | null = null;

  onStrike: (side: Side) => void = () => {};
  onUlt: (side: Side) => void = () => {};
  /** Any interaction at all — used to start audio, which needs a gesture. */
  onAnyInput: () => void = () => {};

  constructor(private target: HTMLElement) {
    target.addEventListener('pointerdown', this.down, { passive: false });
    target.addEventListener('pointerup', this.up);
    target.addEventListener('pointercancel', this.up);
    window.addEventListener('keydown', this.key);
    window.addEventListener('keyup', this.up);
  }

  private sideOf(clientX: number): Side {
    return clientX < window.innerWidth / 2 ? -1 : 1;
  }

  private down = (e: PointerEvent): void => {
    e.preventDefault();
    this.onAnyInput();
    const side = this.sideOf(e.clientX);
    this.held = { side, at: performance.now(), fired: false };
    const t0 = e.timeStamp || performance.now();
    this.onStrike(side);
    // `timeStamp` is on the same clock as performance.now() in every browser
    // that matters, so this is the real end-to-end number, not a frame count.
    const dt = performance.now() - t0;
    if (dt >= 0 && dt < 200) {
      this.samples.push(dt);
      if (this.samples.length > 30) this.samples.shift();
    }
  };

  private up = (): void => {
    this.held = null;
  };

  private key = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    this.onAnyInput();
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.held = { side: -1, at: performance.now(), fired: false };
      this.onStrike(-1);
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.held = { side: 1, at: performance.now(), fired: false };
      this.onStrike(1);
    }
  };

  /** Called once a frame: turns a long press into the ultimate. */
  update(): void {
    if (!this.held || this.held.fired) return;
    if ((performance.now() - this.held.at) / 1000 >= T.HOLD_ULT) {
      this.held.fired = true;
      this.onUlt(this.held.side);
    }
  }

  /** Median tap-to-strike latency in ms, or -1 before anything was measured. */
  latency(): number {
    if (this.samples.length === 0) return -1;
    const s = [...this.samples].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  }

  dispose(): void {
    this.target.removeEventListener('pointerdown', this.down);
    this.target.removeEventListener('pointerup', this.up);
    this.target.removeEventListener('pointercancel', this.up);
    window.removeEventListener('keydown', this.key);
    window.removeEventListener('keyup', this.up);
  }
}
