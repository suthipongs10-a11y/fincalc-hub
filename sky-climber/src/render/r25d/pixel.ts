/**
 * Tiny pixel-art canvas.
 *
 * Sprites are generated into textures at boot rather than shipped as PNGs, so
 * the download stays at zero bytes and the whole look can be re-tuned by editing
 * data instead of reopening an art tool. When hand-drawn art arrives it replaces
 * `buildTextures()` alone: the renderer already draws textures by key, so
 * nothing downstream changes.
 */

export type Grid = number[][];

/** Transparent. Every palette index below is an actual 0xRRGGBB colour. */
export const NONE = -1;

export class Pix {
  readonly px: Grid;

  constructor(
    readonly w: number,
    readonly h: number
  ) {
    this.px = Array.from({ length: h }, () => Array<number>(w).fill(NONE));
  }

  set(x: number, y: number, color: number): void {
    // Floor rather than trust the caller: a fractional coordinate indexes a row
    // that does not exist, and the shape helpers derive coordinates from real
    // numbers all over the place.
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    this.px[iy][ix] = color;
  }

  rect(x: number, y: number, w: number, h: number, color: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color);
  }

  /** Filled ellipse, the workhorse for round bodies. */
  ellipse(cx: number, cy: number, rx: number, ry: number, color: number): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, color);
      }
    }
  }

  tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, color: number): void {
    const minX = Math.min(x0, x1, x2);
    const maxX = Math.max(x0, x1, x2);
    const minY = Math.min(y0, y1, y2);
    const maxY = Math.max(y0, y1, y2);
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area === 0) return;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const w0 = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / area;
        const w1 = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / area;
        if (w0 >= 0 && w1 >= 0 && w0 + w1 <= 1) this.set(x, y, color);
      }
    }
  }

  /** Copy the left half over the right, so a body only has to be drawn once. */
  mirrorX(): void {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < Math.floor(this.w / 2); x++) {
        this.px[y][this.w - 1 - x] = this.px[y][x];
      }
    }
  }

  /** Darken the bottom rows and lighten the top: instant volume, no shading pass. */
  shadeVertical(topLighten = 1.18, bottomDarken = 0.72): void {
    for (let y = 0; y < this.h; y++) {
      const t = y / Math.max(1, this.h - 1);
      const f = topLighten + (bottomDarken - topLighten) * t;
      for (let x = 0; x < this.w; x++) {
        const c = this.px[y][x];
        if (c === NONE) continue;
        this.px[y][x] = scale(c, f);
      }
    }
  }

  /**
   * Lighten the pixels along the edge that faces the light, darken the ones
   * facing away.
   *
   * `shadeVertical` gives a body volume, but volume alone still reads as a flat
   * sticker because nothing on the sprite says where the light is. A rim does:
   * one lit pixel along the upper-left silhouette and one shadowed pixel along
   * the lower-right is enough for the eye to place a light source, and it costs
   * a single pass over the grid.
   */
  rimLight(lit = 1.55, shadowed = 0.66, dx = -1, dy = -1): void {
    const copy = this.px.map((r) => [...r]);
    const empty = (x: number, y: number) =>
      x < 0 || y < 0 || x >= this.w || y >= this.h || copy[y][x] === NONE;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = copy[y][x];
        if (c === NONE) continue;
        // A pixel on the lit edge has nothing between it and the light.
        if (empty(x + dx, y + dy)) this.px[y][x] = scale(c, lit);
        else if (empty(x - dx, y - dy)) this.px[y][x] = scale(c, shadowed);
      }
    }
  }

  /**
   * Darken the lowest solid pixel of every column.
   *
   * Contact shadow: without it a sprite standing on a platform looks pasted
   * onto it rather than resting on it.
   */
  occlude(factor = 0.55): void {
    for (let x = 0; x < this.w; x++) {
      for (let y = this.h - 1; y >= 0; y--) {
        const c = this.px[y][x];
        if (c === NONE) continue;
        this.px[y][x] = scale(c, factor);
        break;
      }
    }
  }

  /** One-pixel dark outline around the silhouette, which reads at small sizes. */
  outline(color = 0x1a1420): void {
    const copy = this.px.map((r) => [...r]);
    const solid = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < this.w && y < this.h && copy[y][x] !== NONE;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (copy[y][x] !== NONE) continue;
        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
          this.px[y][x] = color;
        }
      }
    }
  }

  /** Render to an ImageData-backed canvas at `scale` device pixels per art pixel. */
  toCanvas(scale = 3): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.w * scale;
    canvas.height = this.h * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.px[y][x];
        if (c === NONE) continue;
        ctx.fillStyle = `#${c.toString(16).padStart(6, '0')}`;
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    return canvas;
  }
}

export function scale(color: number, factor: number): number {
  const r = Math.max(0, Math.min(255, Math.round(((color >> 16) & 0xff) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((color >> 8) & 0xff) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((color & 0xff) * factor)));
  return (r << 16) | (g << 8) | b;
}
