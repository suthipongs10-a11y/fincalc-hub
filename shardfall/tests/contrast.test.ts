import { describe, expect, it } from 'vitest';
import { BIOMES } from '@/config/biomes';
import { ENEMIES, ENEMY_KEYS } from '@/config/enemies';
import { BOSSES } from '@/config/bosses';
import { CONTRAST, contrast, luminance } from '@/config/colour';
import { coloursFor } from '@/render/pixel/atlas';

/**
 * Nothing may hide in its own biome.
 *
 * The owner's screenshot after the sprites went in: a brown porcupine, on
 * brown dirt, in front of a brown background — "โทนสีมันดูเหมือนกันเกินไป
 * ดูยากครับ". Every colour in that picture was fine on its own, which is the
 * whole problem: a palette is a set of relationships, and a list of hex values
 * does not show them. Measured, twenty of these pairs were failing.
 *
 * So the palettes now follow one rule, and this test is the rule:
 *
 *   the background is nearly black · the terrain is mid-dark · every creature
 *   is bright
 *
 * which is what makes a creature readable against both the block it stands on
 * and the shaft it falls through — the two backgrounds it is ever seen on.
 */

const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0');

describe('every biome separates its own three layers', () => {
  for (const biome of BIOMES) {
    const p = biome.palette;

    it(`${biome.key}: blocks stand out from the background behind them`, () => {
      const r = contrast(p.dirt, p.sky);
      expect(r, `dirt ${hex(p.dirt)} on sky ${hex(p.sky)} = ${r.toFixed(2)}`).toBeGreaterThanOrEqual(
        CONTRAST.dirtOnSky
      );
      // The far background is darker still, so depth reads as depth.
      expect(luminance(p.deep)).toBeLessThan(luminance(p.sky));
    });

    it(`${biome.key}: rock is a different material from soil`, () => {
      const r = contrast(p.stone, p.dirt);
      expect(r, `stone ${hex(p.stone)} on dirt ${hex(p.dirt)} = ${r.toFixed(2)}`).toBeGreaterThanOrEqual(
        CONTRAST.stoneOnDirt
      );
      // Damaged blocks darken toward this, so it has to stay below the soil.
      expect(luminance(p.dirtDark)).toBeLessThan(luminance(p.dirt));
    });

    it(`${biome.key}: all five creatures read against ground and against air`, () => {
      for (const key of biome.enemies) {
        const e = ENEMIES[key];
        const onDirt = contrast(e.colour, p.dirt);
        const onSky = contrast(e.colour, p.sky);
        expect(
          onDirt,
          `${key} ${hex(e.colour)} on dirt ${hex(p.dirt)} = ${onDirt.toFixed(2)}`
        ).toBeGreaterThanOrEqual(CONTRAST.enemyOnDirt);
        expect(
          onSky,
          `${key} ${hex(e.colour)} on sky ${hex(p.sky)} = ${onSky.toFixed(2)}`
        ).toBeGreaterThanOrEqual(CONTRAST.enemyOnSky);
      }
    });
  }
});

describe('the things that are the same in every biome', () => {
  it('gives every boss a colour that works in the biome it appears in', () => {
    /*
     * The early three are fought once, at a fixed zone, so one biome is the
     * whole question. The deep four are on a five-zone cycle that never ends —
     * a golem is met at 15, at 35, at 55 — so "the biome it appears in" is all
     * of them, and the honest bar is the worst soil in the game.
     *
     * That is not pedantry: the golem shipped at #b9a17e, which passes against
     * its first biome and reads 1.43 against the ice it is also fought in.
     */
    for (const b of BOSSES) {
      const palettes = b.chases
        ? BIOMES.map((x) => x.palette)
        : [BIOMES[b.zone % BIOMES.length].palette];
      for (const p of palettes) {
        const onDirt = contrast(b.colour, p.dirt);
        expect(onDirt, `${b.key} ${hex(b.colour)} on ${hex(p.dirt)} = ${onDirt.toFixed(2)}`)
          .toBeGreaterThanOrEqual(CONTRAST.enemyOnDirt);
      }
    }
  });

  it('keeps a segmented boss readable part by part', () => {
    // The centipede is not drawn in its own colour at all — it is drawn as
    // plates and joints, and those are what the player has to tell apart from
    // the wall and from each other.
    const p = BIOMES[BOSSES[0].zone % BIOMES.length].palette;
    for (const part of ['boss.plate', 'boss.joint']) {
      const c = coloursFor(part).base;
      const onDirt = contrast(c, p.dirt);
      const onSky = contrast(c, p.sky);
      expect(onDirt, `${part} ${hex(c)} on dirt = ${onDirt.toFixed(2)}`).toBeGreaterThanOrEqual(
        CONTRAST.enemyOnDirt
      );
      expect(onSky, `${part} ${hex(c)} on sky = ${onSky.toFixed(2)}`).toBeGreaterThanOrEqual(
        CONTRAST.enemyOnSky
      );
    }
    // And from each other: armour and soft parts must not read as one body.
    const apart = contrast(coloursFor('boss.plate').base, coloursFor('boss.joint').base);
    expect(apart, `plate against joint = ${apart.toFixed(2)}`).toBeGreaterThan(1.2);
  });

  it('keeps the player brighter than any ground it lands on', () => {
    // The player is one colour everywhere, so the coat has to clear the
    // lightest terrain in the game rather than an average — which is why it is
    // pale canvas and not the orange it started as.
    const suit = coloursFor('player').base;
    for (const biome of BIOMES) {
      const r = contrast(suit, biome.palette.dirt);
      expect(r, `player on ${biome.key} dirt = ${r.toFixed(2)}`).toBeGreaterThanOrEqual(
        CONTRAST.enemyOnDirt
      );
    }
  });

  it('measures contrast the way the standard does', () => {
    // A sanity check on the maths itself, so a broken formula cannot quietly
    // pass every palette above.
    expect(contrast(0x000000, 0xffffff)).toBeCloseTo(21, 1);
    expect(contrast(0x808080, 0x808080)).toBe(1);
    expect(luminance(0xffffff)).toBeCloseTo(1, 5);
    expect(luminance(0x000000)).toBeCloseTo(0, 5);
  });

  it('holds every enemy in the game to the rule, not just the five on show', () => {
    // A creature can be spawned outside its home biome (a naga's summons, a
    // split child drifting into the next zone), so nothing may be readable
    // only where it was designed.
    const darkest = BIOMES.reduce((a, b) =>
      luminance(a.palette.dirt) < luminance(b.palette.dirt) ? a : b
    );
    const lightest = BIOMES.reduce((a, b) =>
      luminance(a.palette.dirt) > luminance(b.palette.dirt) ? a : b
    );
    for (const key of ENEMY_KEYS) {
      const c = ENEMIES[key].colour;
      const worst = Math.min(
        contrast(c, darkest.palette.dirt),
        contrast(c, lightest.palette.dirt)
      );
      expect(worst, `${key} ${hex(c)} at its worst = ${worst.toFixed(2)}`).toBeGreaterThan(1.3);
    }
  });
});
