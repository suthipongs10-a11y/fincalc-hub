import { T } from '@/config/tuning';

/**
 * Depth palettes, ported from the prototype's three.
 *
 * These are NOT the six biomes of GDD section 2 — those arrive in M3 with
 * their own rules, enemy sets and materials, and building them now would be
 * doing M3's work early. This is the colour half only, which the M1 gate needs
 * because "feels like v3" includes the moment the ground turns to ice.
 */

export interface Palette {
  /** i18n key for the name shown in the HUD. */
  key: string;
  fromM: number;
  sky: number;
  deep: number;
  dirt: number;
  dirtDark: number;
  stone: number;
  enemy: number;
}

export const PALETTES: Palette[] = [
  {
    key: 'biome.soil', fromM: 0,
    sky: 0x3a2617, deep: 0x1d120a,
    dirt: 0x8b5a2b, dirtDark: 0x5e3b1a, stone: 0x6b6b6b, enemy: 0x4caf50,
  },
  {
    key: 'biome.ice', fromM: 70,
    sky: 0x16324a, deep: 0x06111c,
    dirt: 0x7fb3d5, dirtDark: 0x4a7fa3, stone: 0x9aa7b5, enemy: 0xff8a65,
  },
  {
    key: 'biome.deep', fromM: 160,
    sky: 0x3a0a0a, deep: 0x120202,
    dirt: 0x7a2e2e, dirtDark: 0x4a1616, stone: 0x3d3d3d, enemy: 0xb388ff,
  },
];

export function paletteAtM(metres: number): Palette {
  let out = PALETTES[0];
  for (const p of PALETTES) if (metres >= p.fromM) out = p;
  return out;
}

/** The palette for a grid row, which is what the block renderer wants. */
export function paletteAtRow(row: number): Palette {
  return paletteAtM(Math.max(0, (row * T.TILE) / T.PX_PER_M));
}

/** Crystal and box colours are the same at every depth — they are landmarks. */
export const GEM_COLOR = 0x7ff6ff;
export const BOX_COLOR = 0xffb300;
