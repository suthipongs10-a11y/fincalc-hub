import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { T, PROTO } from '@/config/tuning';
import { GUNS, GUN_KEYS, type GunKey } from '@/config/guns';

/**
 * The port against the thing it is a port of.
 *
 * The M1 gate is "feels like v3", and feel is not a matter of opinion here —
 * it is a list of numbers in `docs/prototype/dig-down-v3.html`. Reading them
 * out of that file and comparing, rather than trusting that they were copied
 * correctly, is the difference between a claim and a check. The gun table
 * especially: four guns times nine fields is thirty-six chances to fat-finger
 * a digit, and a shotgun with the wrong pellet life is a different weapon.
 */

const SRC = readFileSync(
  new URL('../docs/prototype/dig-down-v3.html', import.meta.url),
  'utf8'
);

/** The `// ---------- tuning ----------` block, where the constants live. */
function tuningBlock(): string {
  const from = SRC.indexOf('---------- tuning ----------');
  const to = SRC.indexOf('---------- audio ----------');
  expect(from, 'prototype tuning block not found').toBeGreaterThan(-1);
  expect(to).toBeGreaterThan(from);
  return SRC.slice(from, to);
}

/** Every `NAME = number` in a chunk of the prototype. */
function consts(text: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of text.matchAll(/\b([A-Z_][A-Z_0-9]*)\s*=\s*(-?[\d.]+)/g)) {
    out[m[1]] = Number(m[2]);
  }
  return out;
}

/** The prototype's GUNS table, field for field. */
function protoGuns(): Record<string, Record<string, number | string>> {
  const from = SRC.indexOf('const GUNS = {');
  const to = SRC.indexOf('};', from);
  const body = SRC.slice(from, to);
  const out: Record<string, Record<string, number | string>> = {};
  for (const line of body.split('\n')) {
    const head = /^\s*(\w+)\s*:\s*\{(.*)\}\s*,?\s*$/.exec(line);
    if (!head) continue;
    const fields: Record<string, number | string> = {};
    for (const f of head[2].matchAll(/(\w+)\s*:\s*(?:'([^']*)'|(-?[\d.]+))/g)) {
      fields[f[1]] = f[3] !== undefined ? Number(f[3]) : f[2];
    }
    out[head[1]] = fields;
  }
  return out;
}

describe('the port matches prototype v3', () => {
  const P = consts(tuningBlock());

  it('found the prototype constants to compare against', () => {
    // If the prototype is ever reformatted this test must fail loudly rather
    // than quietly compare nothing and pass.
    expect(Object.keys(P).length).toBeGreaterThanOrEqual(9);
  });

  it('uses the same movement and gravity numbers', () => {
    expect(T.G).toBe(P.G);
    expect(T.FALL_MAX).toBe(P.FALL_MAX);
    expect(T.HOVER_VY).toBe(P.HOVER_VY);
    expect(T.SHOOT_KICK).toBe(P.SHOOT_KICK);
    expect(T.JUMP_VY).toBe(P.JUMP_VY);
    expect(T.MOVE_SPD).toBe(P.MOVE_SPD);
    expect(T.STOMP_BOUNCE).toBe(P.STOMP_BOUNCE);
  });

  it('uses the same depth scale', () => {
    expect(T.PX_PER_M).toBe(P.PX_PER_M);
  });

  /*
   * The water is the one place the port deliberately leaves the prototype, and
   * it is here rather than deleted so the gap stays a decision instead of
   * becoming drift. The owner played the built game and asked for it twice:
   * "น้ำไม่ต้องเร่งให้ลงมาไวขนาดนี้ก็ได้ครับ", and then again once the game
   * had enough in it to want to look at — "น้ำไม่ต้องลงมาเร็วขนาดนี้ครับ จะได้
   * เล่นให้ได้นานๆ ... เพราะกำลังสนุกๆ แต่น้ำมาไวเกินไป". Every number below
   * is slower than v3 and the shape of the rule is untouched — a floor that
   * grows with depth, plus a rubber band on a player who is far ahead.
   *
   * The floor on the floor moved with the second request: a rise the player
   * can outrun by standing still is not a chase, so it stays above half the
   * prototype's, and three power-ups now answer the water directly rather
   * than the rate having to carry the whole argument.
   */
  it('runs the water slower than the prototype, on purpose', () => {
    expect(T.WATER.base).toBeLessThan(P.WATER_BASE);
    expect(T.WATER.perM).toBeLessThan(0.4);
    expect(T.WATER.maxBonus).toBeLessThan(80);
    // More slack before the chase starts, and a gentler pull once it does.
    expect(T.WATER.rubberGap).toBeGreaterThan(0.85);
    expect(T.WATER.rubberK).toBeLessThan(0.4);
    // Still a threat, though: the rest room head start and the yantra are
    // reprieves, and a reprieve from nothing is not worth taking.
    expect(T.WATER.base).toBeGreaterThan(P.WATER_BASE * 0.5);
  });

  it('carries the numbers the prototype writes inline', () => {
    // These have no name in the prototype, so they are matched against the
    // expressions they appear in rather than against a constant.
    expect(SRC).toContain('P.inv=1.5');
    expect(T.INV_TIME).toBe(1.5);
    // The water expressions are still matched, because the prototype is still
    // where the RULE comes from — only the four constants in it were slowed,
    // and the test above is what holds that.
    expect(SRC).toContain('Math.min(80, maxD*.4)');
    expect(SRC).toContain('gap > H*.85');
    expect(SRC).toContain('(gap-H*.85)*.4');
    expect(SRC).toContain('r % 4');
    expect(T.GEN.rowsPerLayer).toBe(4);
  });

  it('reproduces the prototype\u2019s four guns exactly, and only adds beside them', () => {
    /*
     * The four the prototype had are untouched, value for value — the M1 gate
     * is that the port feels like v3, and a re-tuned pistol fails that on its
     * own. The ones beside them are GDD section 6's, added as the owner asked
     * for weapons that work the way Contra's do; the prototype never had them,
     * so there is nothing to compare them against except the rule that they
     * must not quietly replace one of the four.
     */
    const proto = protoGuns();
    const ported = Object.keys(proto).sort();
    for (const key of ported) {
      expect(GUN_KEYS, `${key} is missing from the port`).toContain(key);
      expect({ key, ...pick(GUNS[key as GunKey]) }, key).toEqual({ key, ...pick(proto[key]) });
    }
    const added = GUN_KEYS.filter((k) => !ported.includes(k)).sort();
    expect(added).toEqual(['auger', 'bouncer', 'grenade', 'hammer']);
  });

  it('keeps the ported constants that live outside section 5', () => {
    expect(PROTO.player).toEqual({ w: 20, h: 24 });
    expect(SRC).toContain('w:20, h:24');
    expect(PROTO.stompReach).toBe(14);
    expect(SRC).toContain('- e.y < 14');
    expect(PROTO.camAnchor).toBe(0.42);
    expect(SRC).toContain('H*.42');
    expect(PROTO.camEase).toBe(7);
    expect(SRC).toContain('dt*7');
    expect(PROTO.bulletStepPx).toBe(12);
    expect(SRC).toContain('b.vy*dt/12');
  });
});

/** The gun fields worth comparing — everything but the display name. */
function pick(g: Record<string, unknown>): Record<string, unknown> {
  const { rate, ammo, spd, n, spread, dmg, pierce, col, life } = g as Record<string, unknown>;
  return { rate, ammo, spd, n, spread, dmg, pierce, col, life };
}

describe('the feel that follows from those numbers', () => {
  it('gives a jump that clears two tiles but never a layer', () => {
    const apex = (T.JUMP_VY * T.JUMP_VY) / (2 * T.G);
    expect(apex).toBeCloseTo(54.4, 1);
    expect(apex / T.TILE).toBeGreaterThan(2);
    expect(apex).toBeLessThan(T.GEN.rowsPerLayer * T.TILE);
  });

  it('makes the boots a brake, not a jetpack', () => {
    // Hovering descends at a tenth of terminal velocity, and the one kick per
    // airtime is worth barely half a tile of height.
    expect(T.HOVER_VY / T.FALL_MAX).toBeLessThan(0.1);
    const kickRise = (T.SHOOT_KICK * T.SHOOT_KICK) / (2 * T.G);
    expect(kickRise).toBeLessThan(T.TILE);
  });

  it('never lets a combo turn into climbing', () => {
    // A stomp bounces you almost as high as a jump, but deliberately not
    // higher: a chain of stomps keeps you alive in the air, it does not carry
    // you back up. In a game about falling that ceiling is the point.
    expect(T.STOMP_BOUNCE).toBeLessThanOrEqual(Math.abs(T.JUMP_VY));
    expect(T.STOMP_BOUNCE).toBeGreaterThan(Math.abs(T.JUMP_VY) * 0.9);
  });

  it('lets the water take a still player in well under a minute', () => {
    const startGap = T.H * 0.6 + T.TILE * 3;
    expect(startGap / T.WATER.base).toBeLessThan(60);
  });
});
