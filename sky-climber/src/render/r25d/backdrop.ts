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
    this.drawShafts(g, camY, t, kind, celestial);
    // Three ridges at different parallax rates. Two read as "there is a
    // background"; three read as distance, because the eye needs more than one
    // interval to infer a rate of falloff. Each is lighter and slower than the
    // one in front of it, which is what atmospheric perspective actually is.
    this.drawRidge(g, pal, camY, kind, `${kind}-far`, 0.07, 130, 0.13, 1.25);
    this.drawRidge(g, pal, camY, kind, `${kind}-mid`, 0.14, 104, 0.19, 0.8);
    this.drawRidge(g, pal, camY, kind, `${kind}-near`, 0.26, 78, 0.27, 0.45);
    this.drawHaze(g, pal);
    this.drawMotes(g, pal, camY, t, kind);
    this.drawVignette(g);
  }

  /**
   * Light shafts from the celestial anchor.
   *
   * A flat sky gives the eye nothing to travel along. Four wedges fanning out
   * of the light source do, they cost four triangles, and they tie the anchor
   * to the rest of the frame instead of leaving it a sticker in the corner.
   */
  private drawShafts(
    g: Phaser.GameObjects.Graphics,
    camY: number,
    t: number,
    kind: DecorKind,
    celestial: { x: number; y: number }
  ): void {
    // Space has no atmosphere to scatter light in, so it gets none.
    if (kind === 'stars') return;
    const x = T.W * celestial.x;
    const y = T.H * celestial.y + ((camY * 0.02) % 60);
    const color = kind === 'rocks' ? 0xff7a3c : 0xfff0c4;
    for (let i = 0; i < 4; i++) {
      // Breathe each shaft on its own period so the fan never pulses as a unit.
      const a = -0.55 + i * 0.42 + Math.sin(t * 0.16 + i) * 0.05;
      const spread = 0.1 + Math.sin(t * 0.21 + i * 1.7) * 0.022;
      const len = T.H * 1.25;
      g.fillStyle(color, 0.032);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.sin(a - spread) * len, y + Math.cos(a - spread) * len);
      g.lineTo(x + Math.sin(a + spread) * len, y + Math.cos(a + spread) * len);
      g.closePath();
      g.fillPath();
    }
  }

  /**
   * A band of haze across the horizon line.
   *
   * The ridges stop dead where they meet the sky. Real distance does not have
   * an edge, so a soft band over the seam is what turns three cut-outs into one
   * receding space.
   */
  private drawHaze(g: Phaser.GameObjects.Graphics, pal: Palette): void {
    const base = T.H * 0.72;
    for (let i = 0; i < 5; i++) {
      g.fillStyle(pal.fog, 0.035);
      g.fillRect(0, base - 26 + i * 11, T.W, 13);
    }
  }

  /**
   * Corner darkening.
   *
   * Drawn into the backdrop rather than over the game, so it deepens the sky
   * without ever muddying a platform or a sprite the player needs to read.
   */
  private drawVignette(g: Phaser.GameObjects.Graphics): void {
    for (let i = 0; i < 5; i++) {
      const inset = i * 9;
      g.fillStyle(0x000814, 0.05);
      g.fillRect(0, 0, T.W, 22 - inset > 0 ? 22 - inset : 1);
      g.fillRect(0, T.H - (22 - inset > 0 ? 22 - inset : 1), T.W, 22 - inset > 0 ? 22 - inset : 1);
      g.fillRect(0, 0, 20 - inset > 0 ? 20 - inset : 1, T.H);
      g.fillRect(T.W - (20 - inset > 0 ? 20 - inset : 1), 0, 20 - inset > 0 ? 20 - inset : 1, T.H);
    }
  }

  /**
   * Banded sky.
   *
   * Four stops rather than two. A single linear ramp between two colours is the
   * one thing that always reads as a gradient rather than as air; inserting a
   * lifted band above the horizon and a deepened one at the zenith gives the
   * curve a shape, and shape is what the eye accepts as atmosphere.
   */
  private drawSky(g: Phaser.GameObjects.Graphics, pal: Palette): void {
    const zenith = scale(pal.sky0, 0.82);
    const upper = pal.sky0;
    const horizon = scale(mix(pal.sky0, pal.sky1, 0.62), 1.16);
    const lower = pal.sky1;
    const stops: [number, number, number][] = [
      [0, 0.22, zenith],
      [0.22, 0.55, upper],
      [0.55, 0.78, horizon],
      [0.78, 1, lower],
    ];
    for (let i = 0; i < stops.length; i++) {
      const [a, b, c] = stops[i];
      const next = stops[i + 1]?.[2] ?? lower;
      g.fillGradientStyle(c, c, next, next, 1);
      g.fillRect(0, T.H * a - (i ? 1 : 0), T.W, T.H * (b - a) + 1);
    }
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
