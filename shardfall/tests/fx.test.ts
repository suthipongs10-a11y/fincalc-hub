import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { FxRenderer } from '@/render/FxRenderer';

/**
 * Dust and sparks against the section 3 particle budget.
 *
 * Like the debris test, this runs in plain node: three's scene graph needs no
 * WebGL context until something is rendered, so the pool arithmetic can be
 * checked the same way the core is. The budget is the whole point — a chain of
 * TNT is exactly when the frame rate matters and exactly when an unbounded
 * pool would spend it.
 */

const stage = (): FxRenderer => new FxRenderer(new THREE.Group());

describe('FxRenderer', () => {
  it('never exceeds the section 3 particle budget, however much goes off at once', () => {
    const fx = stage();
    // Far past any real frame: a cluster of TNT emits a few hundred.
    for (let i = 0; i < 300; i++) {
      fx.puff(180, 400, 10, 0x8b5a2b);
      fx.spark(180, 400, 8, 0xffd23f);
    }
    fx.update(1 / 60);
    expect(fx.used).toBeLessThanOrEqual(T.BUDGET.particles);
    expect(fx.used).toBeGreaterThan(0);
  });

  it('clears out on its own — nothing lingers for a second', () => {
    const fx = stage();
    fx.puff(180, 400, 12, 0x8b5a2b);
    fx.spark(180, 400, 12, 0xffd23f);
    fx.update(1 / 60);
    expect(fx.used).toBe(24);

    // The longest life any particle can be given is 0.64 s of dust.
    for (let i = 0; i < 60; i++) fx.update(1 / 60);
    expect(fx.used).toBe(0);
  });

  it('lets sparks die well before the dust they were struck out of', () => {
    const dustOnly = stage();
    const sparkOnly = stage();
    dustOnly.puff(180, 400, 20, 0x8b5a2b);
    sparkOnly.spark(180, 400, 20, 0xffd23f);
    // A third of a second: past every spark, inside most of the dust.
    for (let i = 0; i < 24; i++) {
      dustOnly.update(1 / 60);
      sparkOnly.update(1 / 60);
    }
    expect(sparkOnly.used, 'sparks are meant to be gone by now').toBe(0);
    expect(dustOnly.used, 'dust hangs').toBeGreaterThan(0);
  });

  it('costs two draw calls no matter how much is on screen', () => {
    // One mesh for dust and one for sparks, because they blend differently:
    // powder darkens what is behind it, a spark adds to it.
    const parent = new THREE.Group();
    const fx = new FxRenderer(parent);
    fx.puff(180, 400, 40, 0x8b5a2b);
    fx.spark(180, 400, 40, 0xffd23f);
    fx.update(1 / 60);
    const meshes = parent.children.filter((c) => (c as THREE.InstancedMesh).isInstancedMesh);
    expect(meshes.length).toBe(2);
    const blends = meshes.map((m) => (m as THREE.Mesh).material as THREE.Material);
    expect(blends.some((m) => m.blending === THREE.AdditiveBlending)).toBe(true);
    expect(blends.some((m) => m.blending === THREE.NormalBlending)).toBe(true);
  });

  it('keeps every particle on the play plane', () => {
    // Debris is the one thing allowed off it (it declares an exemption the
    // projection guard prints). Dust and sparks are flat quads and stay put,
    // so the guard has nothing new to forgive.
    const parent = new THREE.Group();
    const fx = new FxRenderer(parent);
    fx.puff(180, 400, 12, 0x8b5a2b);
    fx.update(1 / 60);
    const mesh = parent.children[0] as THREE.InstancedMesh;
    const m = new THREE.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      expect(m.elements[14]).toBe(0);
    }
    expect(mesh.userData.offPlane).toBeUndefined();
  });
});
