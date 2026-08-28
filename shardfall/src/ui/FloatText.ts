import { T } from '@/config/tuning';

/**
 * Numbers that rise off the thing that earned them.
 *
 * GDD section 3.2 asks for this by name, and the reason is that a crystal
 * counter in the corner is arithmetic while a "+12" lifting off the block you
 * just broke is a reward. Bigger combos get bigger text, so the player can see
 * a run going well without reading it.
 *
 * Plain HTML positioned in the logical 360x640 space. The play plane projects
 * 1:1, so a world point at (x, y) with the camera at `camY` is simply at
 * (x, y - camY) inside the overlay — no projection maths, and it cannot drift
 * out of step with the renderer.
 */

const MAX = 14;
const LIFE = 0.9;
const RISE = 34;

interface Slot {
  el: HTMLElement;
  x: number;
  y: number;
  life: number;
}

export class FloatText {
  private readonly slots: Slot[] = [];
  private next = 0;

  constructor(parent: HTMLElement) {
    const root = document.createElement('div');
    root.className = 'floats';
    for (let i = 0; i < MAX; i++) {
      const el = document.createElement('span');
      el.className = 'float';
      el.style.opacity = '0';
      root.append(el);
      this.slots.push({ el, x: 0, y: 0, life: 0 });
    }
    parent.append(root);
  }

  /** `tier` scales the text: 0 plain, 1 notable, 2 the big ones. */
  add(text: string, x: number, y: number, tier = 0, colour?: string): void {
    const s = this.slots[this.next];
    this.next = (this.next + 1) % MAX;
    s.el.textContent = text;
    s.el.dataset.tier = String(tier);
    s.el.style.color = colour ?? '';
    s.x = x;
    s.y = y;
    s.life = LIFE;
  }

  update(dt: number, camY: number): void {
    for (const s of this.slots) {
      if (s.life <= 0) {
        if (s.el.style.opacity !== '0') s.el.style.opacity = '0';
        continue;
      }
      s.life -= dt;
      const k = Math.max(0, s.life / LIFE);
      const y = s.y - camY - (1 - k) * RISE;
      s.el.style.transform = `translate(${s.x}px, ${y}px)`;
      s.el.style.opacity = String(Math.min(1, k * 2));
      // Off the top or bottom of the play area: stop paying for it.
      if (y < -20 || y > T.H + 20) s.life = 0;
    }
  }

  clear(): void {
    for (const s of this.slots) {
      s.life = 0;
      s.el.style.opacity = '0';
    }
  }
}
