import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SpriteBatch } from '@/render/pixel/SpriteBatch';

/**
 * The sprite batch, and the one property of it that a screenshot cannot check.
 *
 * Every sprite is drawn facing right and mirrored when it faces left, and it
 * is mirrored by giving the instance a negative x scale. That reverses the
 * winding of the quad's triangles, which a front-side material culls — so the
 * player and half the enemies were drawn and then discarded by the GPU the
 * moment they turned round. It took the owner reporting a vanishing character
 * twice to find, because every screenshot happened to catch things facing
 * right.
 *
 * This is the shape of bug that comes back, so it is pinned from both ends:
 * mirroring really does invert the matrix, and the material really does draw
 * both sides.
 */

/** The instanced mesh a batch adds to whatever it was parented to. */
function meshOf(parent: THREE.Object3D): THREE.InstancedMesh {
  const mesh = parent.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh);
  if (!mesh) throw new Error('the batch added no mesh');
  return mesh as THREE.InstancedMesh;
}

describe('SpriteBatch', () => {
  it('draws both sides, because mirroring reverses the winding', () => {
    const parent = new THREE.Group();
    new SpriteBatch(parent);
    const material = meshOf(parent).material as THREE.Material;
    expect(material.side, 'a front-side sprite vanishes when it faces left').toBe(
      THREE.DoubleSide
    );
  });

  it('mirrors by negative scale, which is what makes that necessary', () => {
    const parent = new THREE.Group();
    const b = new SpriteBatch(parent);
    b.begin();
    b.add('player', 100, 100, 24);
    b.add('player', 200, 100, 24, { flip: true });
    b.end();
    const mesh = meshOf(parent);
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(0, m);
    expect(m.elements[0], 'facing right').toBeGreaterThan(0);
    mesh.getMatrixAt(1, m);
    expect(m.elements[0], 'facing left').toBeLessThan(0);
    // The two are the same sprite at the same size, one reflected.
    expect(Math.abs(m.elements[0])).toBeCloseTo(24 * (14 / 18), 5);
  });

  it('puts the sprite the caller asked for at the position they asked for', () => {
    const parent = new THREE.Group();
    const b = new SpriteBatch(parent);
    b.begin();
    b.add('player', 180, 400, 30);
    b.end();
    const mesh = meshOf(parent);
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(0, m);
    // Logical (180, 400) with the shaft 360 wide: dead centre, 400 down.
    expect(m.elements[12]).toBe(0);
    expect(m.elements[13]).toBe(-400);
    expect(m.elements[14], 'on the play plane').toBe(0);
    expect(mesh.count).toBe(1);
  });

  it('drops sprites past its ceiling rather than growing during a frame', () => {
    const parent = new THREE.Group();
    const b = new SpriteBatch(parent, 4);
    b.begin();
    for (let i = 0; i < 40; i++) b.add('gem', 10 * i, 100, 12);
    b.end();
    expect(meshOf(parent).count).toBe(4);
  });

  it('ignores a sprite it has no art for instead of drawing a wrong one', () => {
    const parent = new THREE.Group();
    const b = new SpriteBatch(parent);
    b.begin();
    b.add('no-such-creature', 100, 100, 20);
    b.end();
    expect(meshOf(parent).count).toBe(0);
  });
});
