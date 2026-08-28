/**
 * Write the sprite sheet out as a PNG so it can be looked at.
 *
 * Thirty creatures drawn as text grids are thirty creatures nobody has seen.
 * This renders the same atlas the game builds, scaled up with the names
 * underneath, and writes it to `.art/sheet.png` — the art in `art.ts` was
 * corrected against this, not imagined.
 *
 *   npm run art:sheet
 *
 * The PNG is written by hand from zlib, which node already has: a texture
 * viewer is not worth a dependency (CLAUDE.md section 2), and the encoder is
 * thirty lines.
 */
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildAtlas } from '@/render/pixel/atlas';
import { ART_KEYS, MAX_ART } from '@/render/pixel/art';

const SCALE = 6;
/** Blank rows under each sprite, so the cells read as separate. */
const LABEL_H = 7;
const COLS = 8;
const BG = [24, 20, 34, 255];

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const body = out.subarray(4, 8 + data.length);
  view.setUint32(8 + data.length, crc32(body) >>> 0);
  return out;
}

function png(rgba: Uint8Array, w: number, h: number): Buffer {
  const raw = new Uint8Array((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filter: none
    raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from(chunk('IHDR', ihdr)),
    Buffer.from(chunk('IDAT', new Uint8Array(deflateSync(Buffer.from(raw))))),
    Buffer.from(chunk('IEND', new Uint8Array(0))),
  ]);
}

const atlas = buildAtlas();
const rows = Math.ceil(ART_KEYS.length / COLS);
const cellW = MAX_ART.w * SCALE;
const cellH = (MAX_ART.h + LABEL_H) * SCALE;
const W = COLS * cellW;
const H = rows * cellH;
const out = new Uint8Array(W * H * 4);
for (let i = 0; i < W * H; i++) out.set(BG, i * 4);

ART_KEYS.forEach((key, i) => {
  const r = atlas.rects[key];
  const cx = (i % COLS) * cellW;
  const cy = Math.floor(i / COLS) * cellH;
  // Centre each sprite in its cell so proportions are comparable by eye.
  const padX = Math.floor(((MAX_ART.w - r.w) / 2) * SCALE);
  const padY = Math.floor(((MAX_ART.h - r.h) / 2) * SCALE);
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const s = ((r.y + y) * atlas.w + r.x + x) * 4;
      if (atlas.pixels[s + 3] === 0) continue;
      for (let dy = 0; dy < SCALE; dy++) {
        for (let dx = 0; dx < SCALE; dx++) {
          const px = cx + padX + x * SCALE + dx;
          const py = cy + padY + y * SCALE + dy;
          const d = (py * W + px) * 4;
          out[d] = atlas.pixels[s];
          out[d + 1] = atlas.pixels[s + 1];
          out[d + 2] = atlas.pixels[s + 2];
          out[d + 3] = 255;
        }
      }
    }
  }
  // A one-pixel rule under each sprite, so cells are countable in the image.
  for (let x = 0; x < cellW - 2; x++) {
    const d = ((cy + cellH - 3) * W + cx + 1) * 4 + x * 4;
    out[d] = 90;
    out[d + 1] = 80;
    out[d + 2] = 110;
    out[d + 3] = 255;
  }
});

mkdirSync('.art', { recursive: true });
writeFileSync('.art/sheet.png', png(out, W, H));
console.log(
  `art sheet — ${ART_KEYS.length} sprites, atlas ${atlas.w}x${atlas.h} px ` +
    `(${(atlas.pixels.length / 1024).toFixed(0)} KB of RGBA)\n` +
    `wrote .art/sheet.png (${W}x${H}) · order:\n  ` +
    ART_KEYS.map((k, i) => `${i % COLS === 0 && i > 0 ? '\n  ' : ''}${k}`).join(' ')
);