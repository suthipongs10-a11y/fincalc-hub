import Phaser from 'phaser';
import { T, T25D } from '@/config/tuning';
import type { DecorKind } from '@/config/biomes';
import { mix, shade as scale } from '@/render/r25d/projection';

/**
 * The parallax backdrop.
 *
 * Depth here comes from four things layered in order: a banded sky, one
 * celestial anchor that barely moves, silhouette ridges generated once and
 * tiled vertically, and ambient particles that belong to the biome. Everything
 * is precomputed or pooled — a backdrop that allocates is a backdrop that
 * stutters, and this draws behind every single frame of the game.
 */

export interface Palette {
  sky0: number;
  sky1: number;
  fog: number;
  accent: number;
}

/** A ridge is a closed silhouette generated once and reused every frame. */
interface Ridge {
  /** Height above the ridge baseline at each sample, in px. */
  heights: number[];
  /** Vertical span the ridge tiles over. */
  tile: number;
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
}

const RIDGE_SAMPLES = 22;
const MOTES = 46;

export class Backdrop {
  private ridges = new Map<string, Ridge>();
  private motes: Mote[] = [];
  private seed = 0x2f6b1c;

  constructor() {
    for (let i = 0; i < MOTES; i++) {
      this.motes.push({
        x: this.rnd() * T.W,
        y: this.rnd() * T.H,
        vx: 0,
        vy: 0,
        r: 1 + this.rnd() * 2.5,
        phase: this.rnd() * Math.PI * 2,
      });
    }
  }

  private rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /**
   * Build (or fetch) a ridge silhouette for a biome layer. Shapes differ per
   * biome: jagged peaks read as mountains, rounded lobes as cloud banks.
   */
  private ridge(key: string, kind: DecorKind, amp: number, tile: number): Ridge {
    const found = this.ridges.get(key);
    if (found) return found;
    const heights: number[] = [];
    let h = amp * 0.5;
    for (let i = 0; i < RIDGE_SAMPLES; i++) {
      if (kind === 'clouds') {
        // Smooth lobes: a cloud bank has no corners.
        h = amp * (0.45 + 0.45 * Math.sin(i * 0.9) + 0.2 * this.rnd());
      } else if (kind === 'stars') {
        // Low, slow swells - a nebula horizon rather than terrain.
        h = amp * (0.3 + 0.25 * Math.sin(i * 0.5) + 0.15 * this.rnd());
      } else {
        // Terrain: a random walk with occasional sharp peaks.
        h += (this.rnd() - 0.5) * amp * 0.7;
        if (this.rnd() < 0.18) h += amp * 0.5;
        h = Math.max(amp * 0.15, Math.min(amp, h));
      }
      heights.push(h);
    }
    // Close the loop so the tiled seam never shows a step.
    heights[RIDGE_SAMPLES - 1] = heights[0];
    const made = { heights, tile };
    this.ridges.set(key, made);
    return made;
  }

  draw(
    g: Phaser.GameObjects.Graphics,
    pal: Palette,
    camY: number,
    t: number,
    kind: DecorKind,
    /** Where the celestial anchor sits, as a fraction of the screen. */
    celestial: { x: number; y: number } = { x: 0.74, y: 0.15 }
  ): void {
    this.drawSky(g, pal);
    this.drawCelestial(g, pal, camY, t, kind, celestial);
    // Two ridges at different parallax rates: the far one is the horizon, the
    // near one passes fast enough to sell the climb.
    this.drawRidge(g, pal, camY, kind, `${kind}-far`, 0.1, 120, 0.1, 1);
    this.drawRidge(g, pal, camY, kind, `${kind}-near`, 0.26, 78, 0.16, 0.55);
    this.drawMotes(g, pal, camY, t, kind);
  }

  /** Banded sky: three stops read as atmosphere where two read as a gradient. */
  private drawSky(g: Phaser.GameObjects.Graphics, pal: Palette): void {
    const mid = mix(pal.sky0, pal.sky1, 0.5);
    const horizon = scale(mid, 1.12);
    g.fillGradientStyle(pal.sky0, pal.sky0, horizon, horizon, 1);
    g.fillRect(0, 0, T.W, T.H * 0.55);
    g.fillGradientStyle(horizon, horizon, pal.sky1, pal.sky1, 1);
    g.fillRect(0, T.H * 0.55 - 1, T.W, T.H * 0.45 + 1);
  }

  /** One large anchor high in the sky, so the eye has somewhere to rest. */
  private drawCelestial(
    g: Phaser.GameObjects.Graphics,
    pal: Palette,
    camY: number,
    t: number,
    kind: DecorKind,
    celestial: { x: number; y: number }
  ): void {
    const x = T.W * celestial.x;
    // Barely parallaxes: something this far away should feel almost fixed.
    const y = T.H * celestial.y + ((camY * 0.02) % 60);
    const glow = kind === 'rocks' ? 0xff7a3c : kind === 'stars' ? 0xbfa8ff : 0xfff0c4;

    for (let i = 3; i >= 1; i--) {
      g.fillStyle(glow, 0.05 * i);
      g.fillCircle(x, y, 26 + i * 13);
    }
    g.fillStyle(kind === 'stars' ? scale(glow, 0.85) : glow, kind === 'rocks' ? 0.85 : 0.9);
    g.fillCircle(x, y, 22);
    if (kind === 'stars') {
      // A ring, so the space anchor is a planet rather than another moon.
      g.lineStyle(3, scale(glow, 1.15), 0.55);
      g.strokeEllipse(x, y, 78, 20);
    } else if (kind === 'clouds') {
      g.fillStyle(0xffffff, 0.5);
      g.fillCircle(x - 6, y - 6, 8);
    }
    void pal;
    void t;
  }

  private drawRidge(
    g: Phaser.GameObjects.Graphics,
    pal: Palette,
    camY: number,
    kind: DecorKind,
    key: string,
    parallax: number,
    amp: number,
    alpha: number,
    tint: number
  ): void {
    const tile = T.H * 1.6;
    const r = this.ridge(key, kind, amp, tile);
    const shift = ((camY * parallax) % tile + tile) % tile;
    const step = T.W / (RIDGE_SAMPLES - 1);
    const color = tint < 1 ? scale(pal.fog, tint) : pal.fog;

    // Draw this tile and the one above so the silhouette never pops in.
    for (const base of [T.H * 0.72 + shift, T.H * 0.72 + shift - tile]) {
      if (base < -amp || base > T.H + amp) continue;
      g.fillStyle(color, alpha);
      g.beginPath();
      g.moveTo(0, T.H + 40);
      for (let i = 0; i < RIDGE_SAMPLES; i++) {
        g.lineTo(i * step, base - r.heights[i]);
      }
      g.lineTo(T.W, T.H + 40);
      g.closePath();
      g.fillPath();
    }
  }

  /**
   * Ambient motes. Each biome moves them differently, which does more for a
   * sense of place than colour alone: fireflies drift, mist streaks sideways,
   * stars sit still and twinkle, embers rise.
   */
  private drawMotes(
    g: Phaser.GameObjects.Graphics,
    pal: Palette,
    camY: number,
    t: number,
    kind: DecorKind
  ): void {
    const drift = ((camY * T25D.parallax[3]) % T.H + T.H) % T.H;
    for (const m of this.motes) {
      let x = m.x;
      let y = ((m.y + drift) % T.H + T.H) % T.H;
      let a = 0.35;
      let r = m.r;
      let color = pal.fog;

      switch (kind) {
        case 'hills':
          // Fireflies: a slow wander plus a pulse, warm against the green.
          x += Math.sin(t * 0.7 + m.phase) * 14;
          y += Math.cos(t * 0.5 + m.phase) * 10;
          a = 0.25 + Math.abs(Math.sin(t * 1.6 + m.phase)) * 0.55;
          color = 0xffe89a;
          break;
        case 'clouds':
          // Mist: wide, faint, streaming sideways.
          x = (m.x + t * 12 + m.phase * 20) % (T.W + 60) - 30;
          a = 0.1;
          r = m.r * 5;
          color = 0xffffff;
          break;
        case 'stars':
          a = 0.2 + Math.abs(Math.sin(t * 1.1 + m.phase)) * 0.7;
          r = m.r * 0.7;
          color = 0xffffff;
          break;
        case 'rocks':
          // Embers rise and fade, so the abyss always feels like it is burning.
          y = ((m.y - t * 26 + m.phase * 40) % T.H + T.H) % T.H;
          x += Math.sin(t * 1.4 + m.phase) * 6;
          a = 0.2 + Math.abs(Math.sin(t * 0.9 + m.phase)) * 0.5;
          color = 0xff9a3c;
          break;
      }
      g.fillStyle(color, a);
      g.fillCircle(x, y, r);
    }
  }
}
