import { T } from '@/config/tuning';
import { biomeAtM, loopAtM, type BiomePalette } from '@/config/biomes';

/**
 * Colours, resolved from the biome table.
 *
 * The palette used to live here as its own list, back when the world had three
 * depth bands ported from the prototype. It now belongs to `config/biomes.ts`
 * with everything else that makes a biome a place — this file is only the
 * lookup the renderer wants, plus the one thing that IS a rendering decision:
 * how the world darkens each time it loops.
 */

export interface Palette extends BiomePalette {
  key: string;
}

/** GDD section 2: the repeat is the same world, darker. */
const LOOP_DARKEN = 0.16;

function darken(hex: number, amount: number): number {
  if (amount <= 0) return hex;
  const k = Math.max(0, 1 - amount);
  const r = Math.round(((hex >> 16) & 255) * k);
  const g = Math.round(((hex >> 8) & 255) * k);
  const b = Math.round((hex & 255) * k);
  return (r << 16) | (g << 8) | b;
}

function paletteOf(metres: number): Palette {
  const biome = biomeAtM(metres);
  const shade = Math.min(0.55, loopAtM(metres) * LOOP_DARKEN);
  const p = biome.palette;
  return {
    key: biome.key,
    sky: darken(p.sky, shade),
    deep: darken(p.deep, shade),
    dirt: darken(p.dirt, shade),
    dirtDark: darken(p.dirtDark, shade),
    stone: darken(p.stone, shade),
    // The enemy colour does NOT darken: it is the one thing on screen that has
    // to stay readable no matter how deep the run goes.
    enemy: p.enemy,
  };
}

export function paletteAtM(metres: number): Palette {
  return paletteOf(metres);
}

export function paletteAtRow(row: number): Palette {
  return paletteOf(rowToM(row));
}

function rowToM(row: number): number {
  return Math.max(0, (row * T.TILE) / T.PX_PER_M);
}

/** Crystal and box colours are the same at every depth — they are landmarks. */
export const GEM_COLOR = 0x7ff6ff;
export const BOX_COLOR = 0xffb300;
