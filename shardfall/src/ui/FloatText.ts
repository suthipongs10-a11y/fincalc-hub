import { T } from '@/config/tuning';

/**
 * Numbers that leap off the thing that earned them and fly to the counter.
 *
 * GDD section 3.2 asks for floating numbers, and the first version did the
 * plain thing: rise a little, fade out. The owner played it and asked for what
 * a match-3 game does instead — "ตัวเลขต้องมีสีเด่นชัด เด้งขึ้นมาบนหัวตัวละคร
 * แล้ววิ่งไปที่คะแนนรวม" — and the difference is not decoration. A number that
 * fades where it was born tells you something happened. A number that pops over
 * your head and then flies into the crystal counter tells you where the reward
 * WENT, and it draws your eye to the total at the moment the total changes.
 *
 * Two phases, and both matter:
 *
 *   pop   the text overshoots its size, which is what reads as "landed"
 *   fly   it accelerates toward the counter, shrinking, and is gone on arrival
 *
 * Plain HTML positioned in the logical 360x640 space. The play plane projects
 * 1:1, so a world point at (x, y) with the camera at `camY` is simply at
 * (x, y - camY) inside the overlay — no projection maths, and it cannot drift
 * out of step with the renderer.
 */

const MAX = 18;
/** Seconds of the pop, then of the flight. A rising float uses `LIFE`. */
const POP = 0.26;
const FLY = 0.42;
const LIFE = 0.9;
const RISE = 34;

/** Where a flying number goes when nothing has said otherwise. */
const FALLBACK_TARGET = { x: 26, y: 46 };

/**
 * Puts the middle of the text on the coordinate, not its top-left corner.
 *
 * In the transform rather than a negative margin because the percentages are
 * of the element's own box: one rule that is exact for "+3" and for the name of
 * a gun in Thai, and stays exact when the font finally loads.
 */
const CENTRE = 'translate(-50%, -50%)';

interface Slot {
  el: HTMLElement;
  /** World position it was born at. */
  x: number;
  y: number;
  life: number;
  /** Total life it started with, so the phase can be worked out from `life`. */
  span: number;
  /** Flies to the counter rather than rising and fading. */
  fly: boolean;
  /** Screen position at the end of the pop, frozen so the flight is smooth. */
  fromX: number;
  fromY: number;
}

/** Overshoot: 0 -> 1.18 -> 1. What makes the number land rather than appear. */
function pop(k: number): number {
  return k < 0.55 ? 0.4 + (k / 0.55) * 0.78 : 1.18 - ((k - 0.55) / 0.45) * 0.18;
}

/** Slow, then fast: a number that leaves reluctantly and arrives decisively. */
function ease(k: number): number {
  return k * k * (3 - 2 * k) * 0.35 + k * k * k * 0.65;
}

export class FloatText {
  private readonly slots: Slot[] = [];
  private next = 0;
  private aim: () => { x: number; y: number } = () => FALLBACK_TARGET;

  constructor(parent: HTMLElement) {
    const root = document.createElement('div');
    root.className = 'floats';
    for (let i = 0; i < MAX; i++) {
      const el = document.createElement('span');
      el.className = 'float';
      el.style.opacity = '0';
      root.append(el);
      this.slots.push({
        el, x: 0, y: 0, life: 0, span: LIFE, fly: false, fromX: 0, fromY: 0,
      });
    }
    parent.append(root);
  }

  /**
   * Where flying numbers should land.
   *
   * A callback rather than a pair of numbers because the HUD measures its own
   * counter: the overlay is scaled by one CSS transform on the frame, so an
   * element's offset inside it is already in logical px, and asking the element
   * where it is beats writing down where it was on the day this was built.
   */
  aimAt(at: () => { x: number; y: number }): void {
    this.aim = at;
  }

  /**
   * `tier` picks the size: 0 plain, 1 notable, 2 the big ones, and `'name'` for
   * a label — the name of a gun or a buff, which wants to be readable rather
   * than shouted, and would look absurd at score-number scale.
   *
   * `fly` sends it to the counter instead of letting it fade where it was.
   */
  add(text: string, x: number, y: number, tier: number | 'name' = 0, colour?: string, fly = false): void {
    const s = this.slots[this.next];
    this.next = (this.next + 1) % MAX;
    s.el.textContent = text;
    s.el.dataset.tier = String(tier);
    // The glow is drawn from the text colour, so one value sets both.
    s.el.style.color = colour ?? '';
    s.el.style.setProperty('--glow', colour ?? '#ffd23f');
    s.fly = fly;
    s.span = fly ? POP + FLY : LIFE;
    s.x = x;
    s.y = y;
    s.life = s.span;
  }

  update(dt: number, camY: number): void {
    const target = this.aim();
    for (const s of this.slots) {
      if (s.life <= 0) {
        if (s.el.style.opacity !== '0') s.el.style.opacity = '0';
        continue;
      }
      s.life -= dt;
      const age = s.span - s.life;

      if (!s.fly) {
        const k = Math.max(0, s.life / s.span);
        const y = s.y - camY - (1 - k) * RISE;
        s.el.style.transform = `translate(${s.x}px, ${y}px) ${CENTRE} scale(1)`;
        s.el.style.opacity = String(Math.min(1, k * 2));
        // Off the top or bottom of the play area: stop paying for it.
        if (y < -20 || y > T.H + 20) s.life = 0;
        continue;
      }

      if (age <= POP) {
        const k = age / POP;
        const x = s.x;
        const y = s.y - camY - k * 12;
        // Frozen at the end of the pop so the flight starts from where the
        // number actually is, not from where the camera has since moved it.
        s.fromX = x;
        s.fromY = y;
        s.el.style.transform = `translate(${x}px, ${y}px) ${CENTRE} scale(${pop(k).toFixed(3)})`;
        s.el.style.opacity = String(Math.min(1, k * 4));
        continue;
      }

      const k = Math.min(1, (age - POP) / FLY);
      const e = ease(k);
      const x = s.fromX + (target.x - s.fromX) * e;
      const y = s.fromY + (target.y - s.fromY) * e;
      const scale = 1 - k * 0.55;
      s.el.style.transform = `translate(${x}px, ${y}px) ${CENTRE} scale(${scale.toFixed(3)})`;
      // Holds its brightness almost the whole way, then goes out at the counter
      // rather than fading over the journey — the arrival is the point.
      s.el.style.opacity = String(k > 0.82 ? (1 - k) / 0.18 : 1);
      if (k >= 1) s.life = 0;
    }
  }

  clear(): void {
    for (const s of this.slots) {
      s.life = 0;
      s.el.style.opacity = '0';
    }
  }
}
