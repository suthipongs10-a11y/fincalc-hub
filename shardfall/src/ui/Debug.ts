import { T } from '@/config/tuning';
import { t } from '@/i18n';

/**
 * The `?debug=1` overlay.
 *
 * CLAUDE.md section 3 asks for this from the start and section 7 makes it a
 * rule: measure every time something new goes on screen, and treat going over
 * budget as a bug to fix now rather than later. That only works if the numbers
 * are always one query parameter away and are read from the renderer rather
 * than estimated — so every value here comes from `renderer.info`, and each row
 * marks itself against the matching limit in `T.BUDGET`.
 *
 * The overlay writes to the DOM four times a second, not every frame: a layout
 * pass per frame would make the tool the thing that breaks the budget.
 */

export interface DebugSample {
  drawCalls: number;
  triangles: number;
  /** Instanced-pool occupancy — debris, particles, actors, as they arrive. */
  pool: { used: number; size: number };
  particles: { used: number; size: number };
}

/** Refresh interval for the text. Fast enough to read, cheap enough to ignore. */
const FLUSH_MS = 250;

/**
 * Below this the frame counter is flagged. Section 3 wants a locked 60 and
 * tolerates a dip to 45 only for a boss death or a chain explosion, so the line
 * sits between: low enough not to cry at one slow frame, high enough that a
 * real regression shows up.
 */
const FPS_FLOOR = 55;

interface Row {
  el: HTMLElement;
  label: HTMLElement;
  value: HTMLElement;
}

export class Debug {
  /** True when the page was opened with `?debug=1`. */
  static enabled(search: string = globalThis.location?.search ?? ''): boolean {
    return new URLSearchParams(search).get('debug') === '1';
  }

  private readonly root: HTMLElement;
  private readonly rows: Record<'fps' | 'drawCalls' | 'triangles' | 'pool' | 'particles', Row>;
  private readonly verdict: HTMLElement;

  private frames = 0;
  private since = 0;
  private fps = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'debug';

    const mk = (key: string): Row => {
      const el = document.createElement('div');
      el.className = 'debug__row';
      const label = document.createElement('span');
      const value = document.createElement('span');
      label.dataset.i18n = key;
      el.append(label, value);
      this.root.append(el);
      return { el, label, value };
    };

    this.rows = {
      fps: mk('debug.fps'),
      drawCalls: mk('debug.drawCalls'),
      triangles: mk('debug.triangles'),
      pool: mk('debug.pool'),
      particles: mk('debug.particles'),
    };

    this.verdict = document.createElement('div');
    this.verdict.className = 'debug__verdict';
    this.root.append(this.verdict);

    parent.append(this.root);
    this.retranslate();
  }

  /** Re-read the labels after a language switch. */
  retranslate(): void {
    for (const row of Object.values(this.rows)) {
      row.label.textContent = t(row.label.dataset.i18n ?? '');
    }
  }

  /**
   * Call once per rendered frame, after `render()`, with the renderer's own
   * counters. `now` is the `requestAnimationFrame` timestamp.
   */
  frame(now: number, sample: DebugSample): void {
    this.frames++;
    if (this.since === 0) this.since = now;
    const elapsed = now - this.since;
    if (elapsed < FLUSH_MS) return;

    this.fps = (this.frames * 1000) / elapsed;
    this.frames = 0;
    this.since = now;

    const over =
      this.set('fps', Math.round(this.fps), this.fps < FPS_FLOOR) |
      this.set('drawCalls', sample.drawCalls, sample.drawCalls > T.BUDGET.drawCalls) |
      this.set('triangles', sample.triangles, sample.triangles > T.BUDGET.tris) |
      this.set(
        'pool',
        `${sample.pool.used}/${sample.pool.size}`,
        sample.pool.used > T.BUDGET.debris
      ) |
      this.set(
        'particles',
        `${sample.particles.used}/${sample.particles.size}`,
        sample.particles.used > T.BUDGET.particles
      );

    this.verdict.textContent = t(over ? 'debug.budgetOver' : 'debug.budgetOk');
    this.verdict.classList.toggle('is-over', over !== 0);
  }

  /** Writes one row; returns 1 if it is over its limit, so callers can OR them. */
  private set(key: keyof Debug['rows'], value: string | number, over: boolean): 0 | 1 {
    const row = this.rows[key];
    const text = String(value);
    if (row.value.textContent !== text) row.value.textContent = text;
    row.el.classList.toggle('is-over', over);
    return over ? 1 : 0;
  }

  destroy(): void {
    this.root.remove();
  }
}
