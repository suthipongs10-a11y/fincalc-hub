/**
 * What a crystal buys: how the digger looks.
 *
 * CLAUDE.md section 1 is the whole design here — crystals may be spent on
 * skins, costumes and a continue, and on nothing else. No skin touches a
 * number: not speed, not hearts, not dig rate. A shop that sells advantage
 * turns every balance decision into a pricing decision, and this game's
 * balance is measured by a bot against a stall rate, which a paid advantage
 * would quietly invalidate.
 *
 * A skin is three colours, because that is exactly what the player sprite
 * already takes: `base` is the canvas coat, `accent` the scarf, `accent2` the
 * hat and boots (`render/pixel/art.ts`). Repainting an existing sprite rather
 * than drawing a new one is not a shortcut — the silhouette IS the character,
 * and eight different outlines would mean eight things to read at a glance
 * where the game wants one.
 *
 * Prices are in crystals, the currency dug out of the shaft. They rise with
 * how loud the skin is rather than with anything it does, so the expensive one
 * is the show-off one and never the good one.
 */

export interface Skin {
  id: string;
  /** i18n keys. */
  name: string;
  blurb: string;
  /** The coat, the scarf, and the hat-and-boots. */
  base: number;
  accent: number;
  accent2: number;
  /** Crystals. Zero means it is the one you start with. */
  price: number;
}

export const SKINS: Skin[] = [
  {
    // The one from every screenshot so far. Free, and never removed from the
    // list: a player who spent crystals on a look must be able to go back.
    id: 'canvas',
    name: 'skin.canvas',
    blurb: 'skin.canvas.blurb',
    base: 0xf0e2c8,
    accent: 0xe8452f,
    accent2: 0x6b4326,
    price: 0,
  },
  {
    id: 'jade',
    name: 'skin.jade',
    blurb: 'skin.jade.blurb',
    base: 0xd8f2e0,
    accent: 0x1fa46a,
    accent2: 0x1d4d3a,
    price: 400,
  },
  {
    id: 'indigo',
    name: 'skin.indigo',
    blurb: 'skin.indigo.blurb',
    base: 0xdbe4ff,
    accent: 0x3a55d9,
    accent2: 0x1b2350,
    price: 400,
  },
  {
    id: 'saffron',
    name: 'skin.saffron',
    blurb: 'skin.saffron.blurb',
    base: 0xffe9c4,
    accent: 0xff8a1f,
    accent2: 0x6b3b0a,
    price: 700,
  },
  {
    id: 'rose',
    name: 'skin.rose',
    blurb: 'skin.rose.blurb',
    base: 0xffe1ec,
    accent: 0xf2437f,
    accent2: 0x5c1230,
    price: 700,
  },
  {
    // The one skin darker than the caves. Sold with the warning written into
    // its own description rather than balanced with a penalty: a skin that made
    // you harder to see would be a skin that changes the game.
    id: 'coal',
    name: 'skin.coal',
    blurb: 'skin.coal.blurb',
    base: 0x8d8698,
    accent: 0xffc247,
    accent2: 0x1a1620,
    price: 1000,
  },
  {
    id: 'frost',
    name: 'skin.frost',
    blurb: 'skin.frost.blurb',
    base: 0xeafaff,
    accent: 0x35d3f2,
    accent2: 0x11485c,
    price: 1000,
  },
  {
    // Bought with money rather than crystals, in the starter bundle. Still a
    // repaint and nothing else — CLAUDE.md section 1 again.
    id: 'gold',
    name: 'skin.gold',
    blurb: 'skin.gold.blurb',
    base: 0xffeaa0,
    accent: 0xffb300,
    accent2: 0x6b4a00,
    price: -1,
  },
];

export const DEFAULT_SKIN = 'canvas';

export function skinById(id: string): Skin {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}

/** The ones a player can buy with crystals, in shop order. */
export const BUYABLE_SKINS = SKINS.filter((s) => s.price > 0);
