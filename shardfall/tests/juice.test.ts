import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { MATERIALS, materialOf, DIRT, GEM, GRAVEL, HARD, TNT } from '@/config/materials';
import { Juice } from '@/render/Juice';
import type { Scene } from '@/render/Scene';

/**
 * The juice checklist of GDD section 3.2, made mechanical.
 *
 * The M2 gate is "shooting dirt / stone / crystal / TNT is satisfying, every
 * item on the checklist". Satisfying is a judgement only the owner can make,
 * but "every item on the checklist" is not — each line of that list is a
 * property something in the code either has or does not, and leaving it to a
 * play-through is how one material quietly ends up without a sound.
 */

/** Juice only touches the camera, so a bare one is enough to drive it. */
const fakeStage = () =>
  ({ camera: new THREE.PerspectiveCamera() }) as unknown as Scene;

const juice = () => new Juice(fakeStage(), new THREE.Group());

describe('Juice', () => {
  it('freezes the simulation and then gives it back', () => {
    const j = juice();
    expect(j.timeScale()).toBe(1);
    j.hitStop('hard');
    expect(j.timeScale()).toBe(0);
    j.update(T.JUICE.hitStopMs.hard / 1000 + 0.001);
    expect(j.timeScale()).toBe(1);
  });

  it('does not freeze on soft things', () => {
    const j = juice();
    j.hitStop('soft');
    expect(j.timeScale()).toBe(1);
  });

  it('freezes for between 30 and 60 ms on a hard break, as GDD asks', () => {
    expect(T.JUICE.hitStopMs.hard).toBeGreaterThanOrEqual(30);
    expect(T.JUICE.hitStopMs.hard).toBeLessThanOrEqual(60);
    expect(T.JUICE.hitStopMs.crystal).toBeGreaterThanOrEqual(T.JUICE.hitStopMs.hard);
  });

  it('slows time for a quarter second, then lets it run', () => {
    const j = juice();
    j.slowMo();
    expect(j.timeScale()).toBeGreaterThan(0);
    expect(j.timeScale()).toBeLessThan(1);
    j.update(T.JUICE.slowMoS + 0.001);
    expect(j.timeScale()).toBe(1);
  });

  it('never lets a freeze and a slow-down fight each other', () => {
    // A freeze wins: it is the shorter and the more urgent of the two.
    const j = juice();
    j.slowMo();
    j.hitStop('crystal');
    expect(j.timeScale()).toBe(0);
  });

  it('recentres the camera once a shake ends', () => {
    const stage = fakeStage();
    const j = new Juice(stage, new THREE.Group());
    j.shake(2);
    j.applyTo(0);
    expect(Math.abs(stage.camera.position.x)).toBeGreaterThan(0);
    j.update(1);
    j.applyTo(0);
    expect(stage.camera.position.x).toBe(0);
  });

  it('ignores a shake of level zero', () => {
    const stage = fakeStage();
    const j = new Juice(stage, new THREE.Group());
    j.shake(0);
    j.applyTo(0);
    expect(stage.camera.position.x).toBe(0);
  });
});

describe('the GDD section 3.2 checklist, per material', () => {
  const breakables = Object.values(MATERIALS).filter((m) => Number.isFinite(m.hp));

  it('covers every breakable material', () => {
    expect(breakables.length).toBeGreaterThanOrEqual(11);
  });

  it('gives each one six or more pieces, in mixed sizes, with a colour', () => {
    for (const m of breakables) {
      expect(m.debris, m.name).toBeGreaterThanOrEqual(T.JUICE.debrisMin);
      expect(m.debrisSize[1], m.name).toBeGreaterThan(m.debrisSize[0]);
      expect(m.paint, m.name).toBeDefined();
    }
  });

  it('gives each one a shake level and a freeze', () => {
    for (const m of breakables) {
      expect(T.JUICE.shake[m.shake], m.name).toBeDefined();
      expect(T.JUICE.hitStopMs[m.hitStop], m.name).toBeDefined();
    }
  });

  it('gives each one a sound', () => {
    for (const m of breakables) expect(m.sound, m.name).toBeTruthy();
  });

  it('escalates soil, rock and crystal in that order', () => {
    // The four the gate names by hand: dirt, stone, crystal, TNT.
    const soil = materialOf(DIRT);
    const rock = materialOf(HARD);
    const crystal = materialOf(GEM);
    const bomb = materialOf(TNT);
    expect(soil?.shake).toBeLessThan(rock?.shake ?? 9);
    expect(rock?.shake).toBeLessThan(crystal?.shake ?? 9);
    expect(crystal?.shake).toBe(bomb?.shake);
    expect(T.JUICE.hitStopMs[soil?.hitStop ?? 'soft'])
      .toBeLessThan(T.JUICE.hitStopMs[crystal?.hitStop ?? 'soft']);
    expect(materialOf(GRAVEL)?.debris).toBeGreaterThan(soil?.debris ?? 99);
  });

  it('flashes only for the things worth flashing for', () => {
    // Crystals because they are the prize, dynamite and hot rock because they
    // are the danger. A flash on ordinary soil would make the signal worthless.
    const flashing = breakables.filter((m) => m.flash !== undefined).map((m) => m.name);
    expect(flashing.sort()).toEqual(['gem', 'hot', 'tnt']);
  });
});
