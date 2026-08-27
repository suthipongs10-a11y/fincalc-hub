import Phaser from 'phaser';
import { T } from '@/config/tuning';
import { toScreen } from '@/render/r25d/projection';

/**
 * The lava.
 *
 * It is the only thing in the game that can end a run outright, so it has to
 * read as dangerous from the far edge of the screen and as imminent when it is
 * close. Built from a bright crust, three wave layers moving at different
 * speeds, bubbles that rise and pop at the surface, and embers that carry the
 * heat up into the play area. Bubbles and embers are pooled; nothing here
 * allocates per frame.
 */

interface Bubble {
  x: number;
  /** Depth below the surface, in px. Counts down as the bubble rises. */
  depth: number;
  r: number;
  speed: number;
  /** Seconds left of the pop animation, or 0 while rising. */
  pop: number;
}

interface Ember {
  x: number;
  /** Height above the surface, in px. */
  rise: number;
  vx: number;
  speed: number;
  r: number;
  life: number;
}

const BUBBLES = 14;
const EMBERS = 26;
const CREST_STEP = 8;

export class Lava {
  private bubbles: Bubble[] = [];
  private embers: Ember[] = [];
  private seed = 0x51ac3d;

  constructor() {
    for (let i = 0; i < BUBBLES; i++) {
      this.bubbles.push({
        x: this.rnd() * T.W,
        depth: this.rnd() * 70,
        r: 2 + this.rnd() * 4,
        speed: 14 + this.rnd() * 22,
        pop: 0,
      });
    }
    for (let i = 0; i < EMBERS; i++) {
      this.embers.push({
        x: this.rnd() * T.W,
        rise: this.rnd() * 120,
        vx: (this.rnd() - 0.5) * 14,
        speed: 18 + this.rnd() * 26,
        r: 1 + this.rnd() * 2,
        life: this.rnd(),
      });
    }
  }

  private rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /**
   * @param proximity 0 when the lava is a screen away, 1 when it is at the
   *        player's feet. Drives how loud every part of the effect gets.
   */
  draw(
    g: Phaser.GameObjects.Graphics,
    lavaY: number,
    camY: number,
    t: number,
    dt: number,
    proximity: number
  ): void {
    const surface = toScreen(0, lavaY, camY).y;
    // Simulate a little past the top edge so nothing pops in when it arrives.
    if (surface < -140) return;
    const top = surface;

    this.drawGlow(g, top, proximity);
    this.drawBody(g, top, t);
    this.drawBubbles(g, top, dt, proximity);
    this.drawCrest(g, top, t, proximity);
    this.drawEmbers(g, top, dt, proximity);
  }

  /** Heat haze and light spilling upward onto the play area. */
  private drawGlow(g: Phaser.GameObjects.Graphics, top: number, proximity: number): void {
    const reach = 70 + proximity * 90;
    for (let i = 4; i >= 1; i--) {
      g.fillStyle(0xff4a10, (0.035 + proximity * 0.055) * i * 0.5);
      g.fillRect(0, top - (reach * i) / 4, T.W, (reach * i) / 4);
    }
  }

  /** Body plus three wave layers, each slower and darker than the one above. */
  private drawBody(g: Phaser.GameObjects.Graphics, top: number, t: number): void {
    g.fillStyle(0x8c1a05, 1);
    g.fillRect(0, top, T.W, T.H - top + 60);

    const layers: Array<[number, number, number, number]> = [
      // [colour, amplitude, speed, vertical offset]
      [0xc22d06, 7, 1.3, 10],
      [0xe8500f, 5, 2.1, 5],
      [0xff6a1f, 3.5, 3.2, 0],
    ];
    for (const [color, amp, speed, off] of layers) {
      g.fillStyle(color, 1);
      g.beginPath();
      g.moveTo(0, T.H + 60);
      for (let x = 0; x <= T.W; x += CREST_STEP) {
        const y =
          top + off + Math.sin(x * 0.045 + t * speed) * amp + Math.sin(x * 0.017 - t * speed * 0.6) * amp * 0.6;
        g.lineTo(x, y);
      }
      g.lineTo(T.W, T.H + 60);
      g.closePath();
      g.fillPath();
    }
  }

  /** Bubbles rise through the body and flatten into a ring at the surface. */
  private drawBubbles(
    g: Phaser.GameObjects.Graphics,
    top: number,
    dt: number,
    proximity: number
  ): void {
    for (const b of this.bubbles) {
      if (b.pop > 0) {
        b.pop -= dt;
        const k = Math.max(0, b.pop / 0.25);
        g.lineStyle(1.5, 0xffd166, k * 0.8);
        g.strokeCircle(b.x, top + 2, b.r * (1 + (1 - k) * 2.4));
        if (b.pop <= 0) {
          b.x = this.rnd() * T.W;
          b.depth = 40 + this.rnd() * 90;
          b.r = 2 + this.rnd() * 4;
        }
        continue;
      }
      b.depth -= b.speed * dt * (0.7 + proximity * 0.6);
      if (b.depth <= 0) {
        b.pop = 0.25;
        continue;
      }
      const y = top + b.depth;
      if (y > T.H + 20) continue;
      g.fillStyle(0xffa23c, 0.5);
      g.fillCircle(b.x, y, b.r);
      g.fillStyle(0xffe066, 0.6);
      g.fillCircle(b.x - b.r * 0.3, y - b.r * 0.3, b.r * 0.45);
    }
  }

  /** The bright crust: the line the player is actually racing. */
  private drawCrest(
    g: Phaser.GameObjects.Graphics,
    top: number,
    t: number,
    proximity: number
  ): void {
    g.lineStyle(2.5, 0xffd166, 0.75 + proximity * 0.25);
    g.beginPath();
    for (let x = 0; x <= T.W; x += CREST_STEP) {
      const y = top + Math.sin(x * 0.045 + t * 3.2) * 3.5 + Math.sin(x * 0.017 - t * 1.9) * 2;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokePath();
    // A second, brighter pass that pulses when the lava is close.
    if (proximity > 0.35) {
      g.lineStyle(1, 0xfff3b0, (proximity - 0.35) * (0.9 + Math.sin(t * 8) * 0.3));
      g.beginPath();
      for (let x = 0; x <= T.W; x += CREST_STEP) {
        const y = top + Math.sin(x * 0.045 + t * 3.2) * 3.5 + Math.sin(x * 0.017 - t * 1.9) * 2;
        if (x === 0) g.moveTo(x, y - 2);
        else g.lineTo(x, y - 2);
      }
      g.strokePath();
    }
  }

  /** Embers drift up into the play area, carrying the threat with them. */
  private drawEmbers(
    g: Phaser.GameObjects.Graphics,
    top: number,
    dt: number,
    proximity: number
  ): void {
    const reach = 90 + proximity * 150;
    for (const e of this.embers) {
      e.rise += e.speed * dt;
      e.x += e.vx * dt;
      if (e.rise > reach || e.x < -10 || e.x > T.W + 10) {
        e.x = this.rnd() * T.W;
        e.rise = 0;
        e.vx = (this.rnd() - 0.5) * 14;
        e.life = 0.6 + this.rnd() * 0.4;
      }
      const k = 1 - e.rise / reach;
      const y = top - e.rise;
      if (y < -20) continue;
      g.fillStyle(0xffb703, k * e.life * (0.45 + proximity * 0.5));
      g.fillCircle(e.x, y, e.r * (0.5 + k * 0.8));
    }
  }
}
