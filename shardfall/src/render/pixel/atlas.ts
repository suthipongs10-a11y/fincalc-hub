import { ART, ART_KEYS, MAX_ART, type Art } from './art';
import { ENEMIES } from '@/config/enemies';
import { MOUNTS } from '@/config/mounts';
import { POWERS } from '@/config/powers';
import { BOSSES } from '@/config/bosses';
import { GEM_COLOR } from '../palette';

/**
 * One texture holding every sprite in the game, painted from `art.ts`.
 *
 * It is built as raw RGBA rather than through a canvas, for two reasons that
 * both matter more than they look. The first is that a canvas would drag the
 * DOM into the one part of the renderer worth testing — this way `npm test`
 * checks the actual pixels the GPU will see. The second is that the sheet can
 * be written out as a PNG by a script (`npm run art:sheet`) and looked at,
 * which is how the art below was corrected: drawing thirty creatures blind and
 * hoping is not a method.
 *
 * Every sprite gets the same cell so the packing is a division rather than a
 * bin-packer. At 24x16 per cell and forty-odd sprites the whole sheet is under
 * 200x100 px — smaller than one block texture would have been.
 */

/** Colours a sprite is painted with. `o`, `O` and `x` all come from `base`. */
export interface SpriteColours {
  base: number;
  accent: number;
  accent2?: number;
}

export interface AtlasRect {
  /** Pixel position of the sprite inside the sheet. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Atlas {
  pixels: Uint8Array;
  w: number;
  h: number;
  rects: Record<string, AtlasRect>;
}

const COLS = 8;
/** Ink is one colour for every creature: an outline that changes tone stops
 * reading as an outline, and against six biome palettes it is what keeps a
 * sprite legible on a lit wall of dirt. */
const INK = 0x140f1e;
const WHITE = 0xf6f2ff;
const DEFAULT_ACCENT = 0xffd23f;

function shade(hex: number, amount: number): number {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  const f = (c: number): number =>
    amount >= 0
      ? Math.round(c + (255 - c) * amount)
      : Math.round(c * (1 + amount));
  return (f(r) << 16) | (f(g) << 8) | f(b);
}

/**
 * The digger's three colours, when a skin has replaced the default ones.
 *
 * A module-level override rather than an import of the save, because this file
 * is render code and CLAUDE.md section 1 keeps the layers apart in one
 * direction: render may read the game, the game may not reach into render, and
 * neither may reach into the save from here. `main.ts` owns the wiring, sets
 * this once at boot and again when the player changes outfit, and this file
 * stays a pure function of its inputs — which is also what lets the sprite
 * test build an atlas without a browser or a save.
 */
let playerSkin: SpriteColours | null = null;

export function setPlayerSkin(colours: SpriteColours | null): void {
  playerSkin = colours;
}

/** What each sprite is painted with. Enemies and bosses bring their own. */
export function coloursFor(key: string): SpriteColours {
  if (key === 'player' && playerSkin) return playerSkin;
  const enemy = ENEMIES[key];
  if (enemy) return { base: enemy.colour, accent: ART[key]?.accent ?? DEFAULT_ACCENT };

  const boss = BOSSES.find((b) => `boss.${b.key}` === key);
  if (boss) return { base: boss.colour, accent: ART[key]?.accent ?? DEFAULT_ACCENT };

  // A creature you ride is drawn under your own boots and carried across
  // biomes, so it takes its colour from the same table the contrast test
  // measures — nothing may be readable only where it was found.
  const mount = MOUNTS.find((m) => `mount.${m.id}` === key);
  if (mount) return { base: mount.colour, accent: ART[key]?.accent ?? DEFAULT_ACCENT };

  // A power-up is read off the floor in a crowd of crystals and hearts, so
  // each one owns a colour and the sprite is painted from it.
  const power = POWERS.find((pw) => `power.${pw.id}` === key);
  if (power) return { base: power.colour, accent: ART[key]?.accent ?? DEFAULT_ACCENT };

  const fixed: Record<string, number> = {
    // The player is the same person in every biome, so it takes no palette
    // from anywhere. A pale canvas coat, because it has to stay the brightest
    // thing on screen in all six of them; the hat, boots and scarf are the
    // sprite's own two accents.
    player: 0xf0e2c8,
    flame: 0xffdc50,
    // Boss body parts. Cold light plating, warm joints: the place to shoot has
    // to be obvious at a glance, and hue does that better than brightness —
    // the first plate was a mid grey that measured 1.2 against the limestone
    // it is fought in, so the body vanished into the wall behind it. The
    // plates are near-white rather than merely light because both parts have
    // to clear that same pale wall, which leaves brightness as the only room
    // left to separate armour from joint.
    'boss.plate': 0xeceaf2,
    'boss.joint': 0xffb494,
    gem: GEM_COLOR,
    heart: 0xff4d6d,
    gun: 0xff7043,
    ammo: 0xffd23f,
    bomb: 0xd94141,
  };
  return {
    base: fixed[key] ?? 0xffffff,
    accent: ART[key]?.accent ?? DEFAULT_ACCENT,
  };
}

function paletteOf(art: Art, c: SpriteColours): Record<string, number> {
  return {
    '#': INK,
    o: c.base,
    O: shade(c.base, 0.3),
    x: shade(c.base, -0.38),
    w: WHITE,
    a: art.accent ?? c.accent,
    b: art.accent2 ?? c.accent2 ?? INK,
  };
}

/**
 * Paint every sprite into one RGBA buffer.
 *
 * `colourOf` is injected so a test can paint the sheet in flat colours and
 * still check the shapes, and so the PNG script can do the same.
 */
export function buildAtlas(colourOf: (key: string) => SpriteColours = coloursFor): Atlas {
  const rows = Math.ceil(ART_KEYS.length / COLS);
  const w = COLS * MAX_ART.w;
  const h = rows * MAX_ART.h;
  const pixels = new Uint8Array(w * h * 4);
  const rects: Record<string, AtlasRect> = {};

  ART_KEYS.forEach((key, i) => {
    const art = ART[key];
    const ox = (i % COLS) * MAX_ART.w;
    const oy = Math.floor(i / COLS) * MAX_ART.h;
    const pal = paletteOf(art, colourOf(key));

    art.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.') continue;
        const hex = pal[ch];
        if (hex === undefined) continue;
        const p = ((oy + y) * w + ox + x) * 4;
        pixels[p] = (hex >> 16) & 255;
        pixels[p + 1] = (hex >> 8) & 255;
        pixels[p + 2] = hex & 255;
        pixels[p + 3] = 255;
      }
    });

    rects[key] = { x: ox, y: oy, w: art.rows[0].length, h: art.rows.length };
  });

  return { pixels, w, h, rects };
}

/**
 * The rect a shader needs: the sprite's offset and size in UV space.
 *
 * These are the buffer's own rows, not flipped. The art is written top-down
 * and a texture's v axis runs bottom-up, so exactly one flip has to happen
 * somewhere, and it belongs in the shader — flipping here instead mirrors the
 * whole sheet, which points every rect at some other creature's cell. That is
 * not a hypothetical: it shipped for an hour, and the player drew as an
 * upside-down piranha while the boss drew as three geckos.
 */
export function uvRect(atlas: Atlas, key: string): [number, number, number, number] {
  const r = atlas.rects[key];
  if (!r) throw new Error(`no sprite for ${key}`);
  return [r.x / atlas.w, r.y / atlas.h, r.w / atlas.w, r.h / atlas.h];
}
