import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { BEDROCK, BUBBLE, HOT, STALACTITE, TNT } from '@/config/materials';
import { BIOMES, biomeAtM, biomeAtRow, loopAtM, loopSpeed } from '@/config/biomes';
import { LevelGen } from '@/core/LevelGen';
import { Rng } from '@/core/Rng';

/**
 * The six worlds.
 *
 * GDD section 2 sets one bar that is easy to claim and easy to miss: a biome
 * must differ in THREE ways at once — blocks, enemies, and a rule. These tests
 * check all three are actually different for every pair, because "six biomes"
 * that share a rule is really five.
 */

const PER = T.GEN.rowsPerLayer;

/** Layers that fall inside one zone. A zone is 120 m, which is 12.5 layers. */
const LAYERS_PER_ZONE = Math.floor((T.ZONE_M * T.PX_PER_M) / T.TILE / PER);

/**
 * Which tiles appear inside ONE zone.
 *
 * Bounded to the zone on purpose: a window even slightly wider crosses into
 * the next biome and every "only in this biome" check quietly passes for the
 * wrong reason — which is exactly what the first version of this helper did.
 */
function tilesInZone(zone: number, seed = 5, seeds = 6): Set<number> {
  const seen = new Set<number>();
  for (let s = 0; s < seeds; s++) {
    const gen = new LevelGen(new Rng(seed + s * 101));
    const from = zone * LAYERS_PER_ZONE;
    // Generate from the top so the generator's own state is real, then look
    // only at the layers inside the zone.
    for (let L = 0; L <= from + LAYERS_PER_ZONE - 1; L++) {
      const out = gen.layer(L);
      if (L < from) continue;
      for (const row of out.rows) for (const t of row) seen.add(t);
    }
  }
  return seen;
}

describe('biomes', () => {
  it('ships the six v1.0 asks for, one per zone', () => {
    // Six in v1.0, twelve once the owner asked for the crystal depths. The
    // shape of the list is what this file is about, not its length.
    expect(BIOMES.length).toBeGreaterThanOrEqual(6);
    BIOMES.forEach((b, i) => expect(b.index).toBe(i));
  });

  it('makes a zone and a biome the same thing', () => {
    // The rest room sits between zones, so it is also the seam between
    // biomes. If these two numbers ever drift the shop lands mid-biome.
    expect(biomeAtM(0)).toBe(BIOMES[0]);
    expect(biomeAtM(T.ZONE_M - 1)).toBe(BIOMES[0]);
    expect(biomeAtM(T.ZONE_M)).toBe(BIOMES[1]);
    expect(biomeAtM(T.ZONE_M * 5)).toBe(BIOMES[5]);
  });

  it('gives every biome its own rule', () => {
    const rules = BIOMES.map((b) => b.special);
    expect(new Set(rules).size).toBe(BIOMES.length);
  });

  it('gives every biome five enemies, one per role, all distinct', () => {
    const all: string[] = [];
    for (const b of BIOMES) {
      expect(b.enemies.length, b.key).toBe(5);
      all.push(...b.enemies);
    }
    expect(new Set(all).size).toBe(BIOMES.length * 5);
    expect(all.length).toBe(BIOMES.length * 5);
  });

  it('gives every biome its own palette and crystals', () => {
    const skies = BIOMES.map((b) => b.palette.sky);
    expect(new Set(skies).size).toBe(BIOMES.length);
    const crystals = BIOMES.flatMap((b) => b.crystals);
    expect(new Set(crystals).size).toBe(crystals.length);
  });

  it('keeps the first biome free of anything a beginner cannot break', () => {
    // GDD calls biome 1 the tutorial. A wall of bedrock in it would teach the
    // wrong lesson on the first run.
    expect(BIOMES[0].rock[2]).toBe(0);
    expect(BIOMES[0].special).toBe('none');
    expect(BIOMES[0].rockiness).toBeLessThan(BIOMES[5].rockiness);
  });

  it('gets rockier and harder the deeper it goes', () => {
    for (let i = 1; i < BIOMES.length; i++) {
      expect(BIOMES[i].rockiness, BIOMES[i].key).toBeGreaterThanOrEqual(BIOMES[i - 1].rockiness);
      expect(BIOMES[i].rock[2], BIOMES[i].key).toBeGreaterThanOrEqual(BIOMES[i - 1].rock[2]);
    }
  });

  it('loops the world instead of ending it, and never back to the tutorial', () => {
    const past = biomeAtM(T.ZONE_M * 6);
    expect(past).not.toBe(BIOMES[0]);
    expect(BIOMES).toContain(past);
    // Round and round: every zone past the sixth still lands on a real biome.
    for (let z = 6; z < 40; z++) {
      const b = biomeAtM(T.ZONE_M * z);
      expect(b.index).toBeGreaterThan(0);
    }
  });

  /*
   * Written against the LENGTH of the world rather than against six, because
   * the world got longer: the first pass now runs to twelve biomes and the
   * loop starts after the last of them, wherever that is.
   */
  it('counts loops and speeds enemies up by a fifth each time', () => {
    const last = BIOMES.length;
    expect(loopAtM(0)).toBe(0);
    expect(loopAtM(T.ZONE_M * (last - 1))).toBe(0);
    expect(loopAtM(T.ZONE_M * last)).toBe(1);
    expect(loopSpeed(0)).toBe(1);
    expect(loopSpeed(1)).toBeCloseTo(1.2);
  });

  it('agrees about the biome whether asked by depth or by row', () => {
    for (const m of [0, 60, 130, 250, 400, 590, 700, 1500]) {
      expect(biomeAtRow(Math.round((m * T.PX_PER_M) / T.TILE))).toBe(biomeAtM(m));
    }
  });
});

describe('each biome builds its own block', () => {
  it('grows stalactites only in the limestone', () => {
    expect(tilesInZone(1)).toContain(STALACTITE);
    expect(tilesInZone(0)).not.toContain(STALACTITE);
    expect(tilesInZone(3)).not.toContain(STALACTITE);
  });

  it('puts dynamite in the mine, and keeps it out of the first zone', () => {
    // The mine is where a barrel is the biome's whole idea, so it is dense
    // there. It is no longer the ONLY place: the deep shaft measured 0.00 TNT a
    // layer, which is why the owner asked for more bombs down there and there
    // were none. What must stay true is that the tutorial zone has none — a
    // beginner meeting dynamite before they have met a rock is not a lesson.
    expect(tilesInZone(2)).toContain(TNT);
    expect(tilesInZone(0)).not.toContain(TNT);
  });

  it('puts air only under the water', () => {
    expect(tilesInZone(4)).toContain(BUBBLE);
    expect(tilesInZone(1)).not.toContain(BUBBLE);
  });

  it('heats the floor only in the lava', () => {
    expect(tilesInZone(5)).toContain(HOT);
    expect(tilesInZone(2)).not.toContain(HOT);
  });

  it('keeps unbreakable rock out of the first zone entirely', () => {
    // Bedrock still bounds the level as its two wall columns; what must not
    // appear is bedrock in the floor a beginner has to get through.
    for (let s = 0; s < 6; s++) {
      const gen = new LevelGen(new Rng(11 + s));
      for (let L = 0; L < LAYERS_PER_ZONE; L++) {
        for (const row of gen.layer(L).rows) {
          for (let c = 1; c < T.COLS - 1; c++) expect(row[c]).not.toBe(BEDROCK);
        }
      }
    }
  });
});
