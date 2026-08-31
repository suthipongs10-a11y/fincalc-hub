import { describe, expect, it } from 'vitest';
import { ART, ART_CHARS, ART_KEYS, MAX_ART } from '@/render/pixel/art';
import { buildAtlas, coloursFor, setPlayerSkin, uvRect } from '@/render/pixel/atlas';
import { AURA, AURA_BY_KEY, auraPoints } from '@/render/ActorRenderer';
import { SKINS } from '@/config/skins';
import { ENEMIES, ENEMY_KEYS } from '@/config/enemies';
import { BOSSES, type BossKind } from '@/config/bosses';
import { MOUNT_IDS } from '@/config/mounts';
import { POWER_IDS } from '@/config/powers';

/**
 * The sprites, and the sheet they are painted into.
 *
 * None of this needs a GPU or a DOM, which is the point of building the atlas
 * as raw RGBA: the pixels checked here are the pixels the shader samples.
 */

/** Everything the renderer asks for by name. */
const ITEM_KINDS = ['gem', 'heart', 'gun', 'ammo'];
/** A creature is drawn twice: loose on the floor, and under the player. */
const MOUNT_KEYS = MOUNT_IDS.map((id) => `mount.${id}`);
/** A power-up is drawn lying on the floor, and again on the HUD while it runs. */
const POWER_KEYS = POWER_IDS.map((id) => `power.${id}`);
const OTHER = ['player', 'flame', 'bomb', 'boss.plate', 'boss.joint', 'boss.mote'];

/**
 * Sprites that are light rather than matter.
 *
 * Everything else in the sheet is a body and gets a dark outline, which is what
 * keeps a creature legible against dirt of any colour. A mote of a boss's aura
 * is the opposite thing: outline one and it stops being a glow and becomes a
 * bead, and twelve beads in a ring read as a necklace rather than a field.
 */
const LIGHTS = new Set(['boss.mote']);

describe('the sprites', () => {
  it('covers every enemy in the game', () => {
    // Thirty enemies and twenty-nine sprites would quietly draw one of them as
    // another one, which is the exact failure the whole change exists to fix.
    const missing = ENEMY_KEYS.filter((k) => !ART[k]);
    expect(missing, `enemies with no sprite: ${missing.join(', ')}`).toEqual([]);
  });

  it('covers the bosses, the items and the player', () => {
    for (const b of BOSSES) {
      // The centipede is drawn from its plates and joints, not as one body.
      if (b.segments) continue;
      expect(ART[`boss.${b.key}`], b.key).toBeDefined();
    }
    for (const k of [...ITEM_KINDS, ...MOUNT_KEYS, ...POWER_KEYS, ...OTHER]) {
      expect(ART[k], k).toBeDefined();
    }
  });

  it('draws nothing the game never asks for', () => {
    const wanted = new Set([
      ...ENEMY_KEYS,
      ...BOSSES.filter((b) => !b.segments).map((b) => `boss.${b.key}`),
      ...ITEM_KINDS,
      ...MOUNT_KEYS,
      ...POWER_KEYS,
      ...OTHER,
    ]);
    const extra = ART_KEYS.filter((k) => !wanted.has(k));
    expect(extra, `sprites nothing draws: ${extra.join(', ')}`).toEqual([]);
  });

  it('is made of rectangular grids of legal characters', () => {
    for (const key of ART_KEYS) {
      const rows = ART[key].rows;
      expect(rows.length, `${key} is empty`).toBeGreaterThan(3);
      expect(rows.length, `${key} is taller than a cell`).toBeLessThanOrEqual(MAX_ART.h);
      for (const row of rows) {
        // A row longer than the first one spills into the neighbouring cell of
        // the sheet and paints over another creature.
        expect(row.length, `${key} has a ragged row: ${row}`).toBe(rows[0].length);
        expect(row.length, `${key} is wider than a cell`).toBeLessThanOrEqual(MAX_ART.w);
        for (const ch of row) {
          expect(ART_CHARS.includes(ch), `${key} uses "${ch}"`).toBe(true);
        }
      }
    }
  });

  it('draws a creature rather than a smudge', () => {
    for (const key of ART_KEYS) {
      const filled = ART[key].rows.join('').replace(/\./g, '').length;
      const area = ART[key].rows.length * ART[key].rows[0].length;
      // A quarter of the cell, at least. Anything sparser reads as a mark.
      expect(filled / area, `${key} fills only ${filled}/${area}`).toBeGreaterThan(0.25);
      if (LIGHTS.has(key)) continue;
      expect(ART[key].rows.join('').includes('#'), `${key} has no outline`).toBe(true);
    }
  });

  it('gives every enemy the colour its own table already gives it', () => {
    // Silhouette here, colour in config/enemies.ts. If a sprite carried its own
    // colours the two would drift, and a biome's palette would stop meaning
    // anything.
    for (const key of ENEMY_KEYS) {
      expect(coloursFor(key).base, key).toBeGreaterThan(0);
    }
    // Sourced from the tables, not repeated here: a second copy of a colour is
    // a second place to re-tune, and re-tuning is exactly what happens to
    // these (every one of them moved once, for contrast).
    expect(coloursFor('worm').base).toBe(ENEMIES.worm.colour);
    expect(coloursFor('stonegolem').base).toBe(ENEMIES.stonegolem.colour);
    expect(coloursFor('boss.naga').base).toBe(BOSSES.find((b) => b.key === 'naga')?.colour);
  });
});

describe('the ring a boss turns inside', () => {
  /*
   * "บอสทำไมตัวบอสมันเหมือนกัน" — why do the bosses look the same.
   *
   * They looked the same because at 72 to 84 px on a 360 px screen four
   * rounded silhouettes ARE the same, whatever colour they are painted. The
   * ring is what tells them apart now, so the thing worth holding is that the
   * four rings are four rings and not one ring in four colours.
   */
  it('gives every chaser a ring, and no two of them the same one', () => {
    const deep = BOSSES.filter((b) => b.chases);
    expect(deep.length).toBeGreaterThan(1);
    const seen = new Set<string>();
    for (const b of deep) {
      const spec = AURA_BY_KEY[b.key];
      expect(spec, `${b.key} has no aura`).toBeDefined();
      // Read as the player reads it: how fast it turns, how wide it sits, and
      // whether it turns at all.
      const shape = `${spec.spin}|${spec.wide}|${spec.rise ?? false}`;
      expect(seen.has(shape), `${b.key} turns exactly like another boss`).toBe(false);
      seen.add(shape);
    }
  });

  /** A boss standing still at full health, for the geometry to be read off. */
  const standing = (key: BossKind, over: Partial<{ hp: number; open: boolean }> = {}) => {
    const def = BOSSES.find((b) => b.key === key)!;
    return {
      key,
      x: 100,
      y: 400,
      w: def.w ?? 54,
      h: def.h ?? 34,
      hp: over.hp ?? def.hp,
      maxHp: def.hp,
      open: over.open ?? false,
    };
  };

  it('actually places a ring for every one of the four', () => {
    // The thing a screenshot was supposed to prove and could not: four rewrites
    // of a browser probe produced one usable frame. This reads the geometry.
    for (const b of BOSSES.filter((x) => x.chases)) {
      const ring = auraPoints(standing(b.key), 0.3);
      expect(ring.length, `${b.key} draws no aura at all`).toBeGreaterThan(6);
      // Around the body, not inside it: a ring drawn at the centre is a smudge.
      const cx = 100 + (b.w ?? 54) / 2;
      const cy = 400 + (b.h ?? 34) / 2;
      const far = Math.max(...ring.map((m) => Math.hypot(m.x - cx, m.y - cy)));
      expect(far, `${b.key}'s aura sits on top of it`).toBeGreaterThan(10);
    }
  });

  it('turns, so the ring is a ring and not a decal', () => {
    for (const b of BOSSES.filter((x) => x.chases)) {
      const now = auraPoints(standing(b.key), 0);
      const later = auraPoints(standing(b.key), 0.5);
      const moved = now.some((m, i) =>
        Math.hypot(m.x - later[i].x, m.y - later[i].y) > 1);
      expect(moved, `${b.key}'s aura is painted on`).toBe(true);
    }
  });

  it('thickens the ring when it is hurt and again when it opens', () => {
    // The flare is half of the tell that a boss can be shot right now; the
    // other half is the body swelling. Measured through the geometry rather
    // than by reading the constants back, which would hold nothing.
    for (const b of BOSSES.filter((x) => x.chases)) {
      const calm = auraPoints(standing(b.key), 0.2).length;
      const hurt = auraPoints(standing(b.key, { hp: 1 }), 0.2).length;
      const open = auraPoints(standing(b.key, { open: true }), 0.2).length;
      expect(hurt, `${b.key} looks the same at one heart`).toBeGreaterThan(calm);
      expect(open, `${b.key} looks the same when it can be shot`).toBeGreaterThan(calm);
    }
    void AURA;
  });
});

describe('the sheet', () => {
  const atlas = buildAtlas();

  it('fits every sprite into its own cell without overlapping', () => {
    const seen: Array<{ key: string; x: number; y: number }> = [];
    for (const key of ART_KEYS) {
      const r = atlas.rects[key];
      expect(r, key).toBeDefined();
      expect(r.x + r.w, `${key} runs off the right`).toBeLessThanOrEqual(atlas.w);
      expect(r.y + r.h, `${key} runs off the bottom`).toBeLessThanOrEqual(atlas.h);
      const cell = { x: Math.floor(r.x / MAX_ART.w), y: Math.floor(r.y / MAX_ART.h) };
      const clash = seen.find((s) => s.x === cell.x && s.y === cell.y);
      expect(clash, `${key} shares a cell with ${clash?.key}`).toBeUndefined();
      seen.push({ key, ...cell });
    }
  });

  it('paints the pixels the art asks for, in the right places', () => {
    const at = (x: number, y: number): number[] => {
      const p = (y * atlas.w + x) * 4;
      return [atlas.pixels[p], atlas.pixels[p + 1], atlas.pixels[p + 2], atlas.pixels[p + 3]];
    };
    for (const key of ART_KEYS) {
      const r = atlas.rects[key];
      const rows = ART[key].rows;
      for (let y = 0; y < rows.length; y++) {
        for (let x = 0; x < rows[y].length; x++) {
          const opaque = at(r.x + x, r.y + y)[3] === 255;
          expect(opaque, `${key} at ${x},${y}`).toBe(rows[y][x] !== '.');
        }
      }
    }
  });

  it('uses the creature colour for `o` and a lighter one for `O`', () => {
    const r = atlas.rects.worm;
    const rows = ART.worm.rows;
    const find = (ch: string): [number, number] => {
      for (let y = 0; y < rows.length; y++) {
        const x = rows[y].indexOf(ch);
        if (x >= 0) return [x, y];
      }
      throw new Error(ch);
    };
    const px = ([x, y]: [number, number]): number[] => {
      const p = ((r.y + y) * atlas.w + r.x + x) * 4;
      return [atlas.pixels[p], atlas.pixels[p + 1], atlas.pixels[p + 2]];
    };
    const base = px(find('o'));
    const light = px(find('O'));
    const c = ENEMIES.worm.colour;
    expect(base).toEqual([(c >> 16) & 255, (c >> 8) & 255, c & 255]);
    for (let i = 0; i < 3; i++) expect(light[i]).toBeGreaterThan(base[i]);
  });

  it('points a sprite at its own rows, and leaves the flip to the shader', () => {
    /*
     * The convention, and the reason it is pinned: the sheet is written
     * top-down and a texture's v axis runs bottom-up, so exactly one flip has
     * to happen. Doing it here, by returning `1 - (y + h) / H`, mirrors the
     * whole sheet — every rect then lands on some other creature's cell, and
     * the game drew the player as an upside-down piranha and the boss as three
     * geckos. The flip belongs in the vertex shader, on the quad's own v.
     */
    for (const key of ART_KEYS) {
      const r = atlas.rects[key];
      expect(uvRect(atlas, key), key).toEqual([
        r.x / atlas.w,
        r.y / atlas.h,
        r.w / atlas.w,
        r.h / atlas.h,
      ]);
    }
  });

  it('stays small enough to be a rounding error in the build', () => {
    /*
     * Nothing here ships: the sheet is painted at boot from the text grids in
     * `art.ts`, so this is one small texture in GPU memory rather than bytes
     * in the 40 MB app budget (CLAUDE.md section 3). The cap is here to catch
     * the cell size quietly doubling, not to ration sprites — the cast has
     * gone from forty creatures to fifty-seven with the creatures you ride and
     * the power-ups, and it is still smaller than a single 256x256 texture.
     */
    expect(atlas.pixels.length).toBeLessThan(256 * 1024);
    expect(atlas.w * atlas.h * 4).toBe(atlas.pixels.length);
  });
});

/**
 * Outfits.
 *
 * A skin is three colours swapped into the one sprite that has its own palette,
 * so the whole feature is "does the sheet come out different, and only where it
 * should". Worth a test because the alternative is noticing in a screenshot,
 * and the last two rendering bugs in this project were both invisible until
 * somebody looked at a picture.
 */
describe('a digger in a different outfit', () => {
  function pixelsOf(key: string, atlas: ReturnType<typeof buildAtlas>): string {
    const r = atlas.rects[key];
    const out: number[] = [];
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const i = (y * atlas.w + x) * 4;
        out.push(atlas.pixels[i], atlas.pixels[i + 1], atlas.pixels[i + 2], atlas.pixels[i + 3]);
      }
    }
    return out.join(',');
  }

  it('repaints the player and nothing else', () => {
    const before = buildAtlas();
    const plain = pixelsOf('player', before);
    const worm = pixelsOf('worm', before);

    const jade = SKINS.find((s) => s.id === 'jade')!;
    setPlayerSkin({ base: jade.base, accent: jade.accent, accent2: jade.accent2 });
    const after = buildAtlas();

    expect(pixelsOf('player', after)).not.toBe(plain);
    expect(pixelsOf('worm', after)).toBe(worm);

    setPlayerSkin(null);
    expect(pixelsOf('player', buildAtlas())).toBe(plain);
  });

  it('gives every outfit a sheet of its own', () => {
    const sheets = new Set<string>();
    for (const skin of SKINS) {
      setPlayerSkin({ base: skin.base, accent: skin.accent, accent2: skin.accent2 });
      sheets.add(pixelsOf('player', buildAtlas()));
    }
    setPlayerSkin(null);
    expect(sheets.size).toBe(SKINS.length);
  });
});
