import * as THREE from 'three';
import { shade } from '@kit/core/colour';
import type { EnemyKind, ItemKind } from '@/sim/types';

/**
 * Every model in the 3D renderer, built from primitives at boot.
 *
 * No meshes are loaded from disk. That keeps the download at zero bytes, which
 * is the same bargain the 2.5D renderer struck with its procedural pixel art,
 * and it means a skin change is a colour write rather than a new asset.
 *
 * Materials are shared and cached by colour: a few hundred boxes drawing with
 * eight materials batches far better than a few hundred boxes each owning one.
 */

const matCache = new Map<string, THREE.MeshLambertMaterial>();

export function mat(color: number, opts: { emissive?: number; flat?: boolean } = {}): THREE.MeshLambertMaterial {
  const key = `${color}|${opts.emissive ?? 0}|${opts.flat ? 1 : 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({
      color,
      emissive: opts.emissive ?? 0x000000,
      // Flat shading reads the facets, which is what makes low-poly look
      // deliberate rather than like a smooth model that failed to load.
      flatShading: opts.flat ?? true,
    });
    matCache.set(key, m);
  }
  return m;
}

export function disposeMaterials(): void {
  for (const m of matCache.values()) m.dispose();
  matCache.clear();
}

/** One shared unit cube; every box in the game is this scaled. */
export const BOX = new THREE.BoxGeometry(1, 1, 1);
export const SPHERE = new THREE.IcosahedronGeometry(0.5, 1);
export const GEM = new THREE.OctahedronGeometry(0.5, 0);

function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(BOX, mat(color));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  return m;
}

/**
 * The platform slab.
 *
 * Six faces, three materials: a lit top the player lands on, darker sides, and
 * a front face between the two so the leading edge reads as an edge. The top
 * is what the eye tracks when judging a jump, so it stays the brightest thing
 * in the scene after the player.
 */
export function makePlatform(): THREE.Mesh {
  const mesh = new THREE.Mesh(BOX, [mat(0x888888), mat(0x888888), mat(0xffffff), mat(0x444444), mat(0xbbbbbb), mat(0x666666)]);
  return mesh;
}

/** Re-colour a platform slab for its biome. */
export function paintPlatform(mesh: THREE.Mesh, top: number, side: number): void {
  const faces = mesh.material as THREE.Material[];
  // Face order for BoxGeometry is [+X, -X, +Y, -Y, +Z, -Z]. Verified on screen
  // with a debug palette rather than trusted from memory, because getting it
  // wrong puts the grass on the underside and nothing in the code says so.
  faces[0] = mat(shade(side, 0.92)); // right
  faces[1] = mat(shade(side, 0.92)); // left
  faces[2] = mat(top); // the landing surface
  // The underside is what the player sees of every platform above them, so it
  // gets a lifted side colour rather than a darkened one: the camera looks
  // straight ahead and the key light never reaches this face, so anything
  // subtle here renders as a black hole in the level.
  faces[3] = mat(shade(side, 1.35)); // bottom
  faces[4] = mat(shade(top, 0.72)); // front edge: top colour, stepped down
  faces[5] = mat(shade(side, 0.7)); // back
}

/**
 * The player: a squirrel read at a glance from body, ears, tail and eyes.
 *
 * Assembled as a group so the whole thing can be turned to face the direction
 * of travel and squashed on landing without touching the parts.
 */
export interface PlayerModel {
  group: THREE.Group;
  recolour(color: number): void;
}

export function makePlayer(color: number): PlayerModel {
  const group = new THREE.Group();
  const body = box(15, 15, 14, color);
  const earL = box(4, 6, 4, color, -4.5, 9.5, 0);
  const earR = box(4, 6, 4, color, 4.5, 9.5, 0);
  const tail = box(5, 13, 5, color, 0, 5, -10);
  tail.rotation.x = -0.5;
  const muzzle = box(7, 5, 3, 0xfff1de, 0, -2, 7.5);
  const eyeL = box(2.6, 2.6, 2, 0x241a12, -3.6, 2.4, 7.4);
  const eyeR = box(2.6, 2.6, 2, 0x241a12, 3.6, 2.4, 7.4);
  group.add(body, earL, earR, tail, muzzle, eyeL, eyeR);

  return {
    group,
    recolour(next: number) {
      for (const part of [body, earL, earR, tail]) {
        (part as THREE.Mesh).material = mat(part === tail ? shade(next, 0.86) : next);
      }
    },
  };
}

/**
 * Enemies. Silhouette carries the threat: a walker is low and wide, a hopper is
 * tall, a flyer has wings held out, a bomb is a sphere with a fuse. The player
 * has to read "can I stomp this" in a fraction of a second, and shape does that
 * faster than colour.
 */
export function makeEnemy(kind: EnemyKind): THREE.Group {
  const g = new THREE.Group();
  const body = box(16, 14, 14, 0xffffff);
  body.name = 'body';
  g.add(body);

  if (kind === 'flyer') {
    const wingL = box(10, 2.5, 8, 0xf2f6ff, -12, 3, 0);
    const wingR = box(10, 2.5, 8, 0xf2f6ff, 12, 3, 0);
    wingL.name = 'wingL';
    wingR.name = 'wingR';
    g.add(wingL, wingR);
  } else if (kind === 'bomb') {
    const fuse = new THREE.Mesh(SPHERE, mat(0xffd166, { emissive: 0x8a5a00 }));
    fuse.scale.setScalar(5);
    fuse.position.set(0, 10, 0);
    fuse.name = 'fuse';
    g.add(fuse);
  } else if (kind === 'hopper') {
    const footL = box(5, 4, 6, 0xffffff, -5, -9, 1);
    const footR = box(5, 4, 6, 0xffffff, 5, -9, 1);
    g.add(footL, footR);
  }

  const eyeL = box(3, 3, 2, 0xfff3b0, -4, 3, 7.2);
  const eyeR = box(3, 3, 2, 0xfff3b0, 4, 3, 7.2);
  g.add(eyeL, eyeR);
  return g;
}

/** Tint every non-eye part of an enemy to the biome's body colour. */
export function paintEnemy(g: THREE.Group, color: number): void {
  for (const child of g.children) {
    const mesh = child as THREE.Mesh;
    if (mesh.name === 'fuse') continue;
    const isWing = mesh.name === 'wingL' || mesh.name === 'wingR';
    const isEye = mesh.scale.x === 3 && mesh.scale.z === 2;
    if (isEye) continue;
    mesh.material = mat(isWing ? shade(color, 1.9) : color);
  }
}

/** Colour and shape for each pickup, so a power-up reads before it is grabbed. */
const ITEM_LOOK: Record<ItemKind, { color: number; geo: 'gem' | 'sphere' | 'box' }> = {
  mushroom: { color: 0xff6b6b, geo: 'sphere' },
  chili: { color: 0xff4d3d, geo: 'gem' },
  feather: { color: 0xa8e6ff, geo: 'box' },
  orb: { color: 0xffd166, geo: 'gem' },
  heart: { color: 0xff8fab, geo: 'sphere' },
  fruit: { color: 0xffc857, geo: 'sphere' },
  magnet: { color: 0xc77dff, geo: 'box' },
  aura: { color: 0x64dfdf, geo: 'sphere' },
  scope: { color: 0x8ef0c8, geo: 'gem' },
  slow: { color: 0x9bb1ff, geo: 'gem' },
  rocket: { color: 0xff8c42, geo: 'box' },
  wings: { color: 0xf2f6ff, geo: 'box' },
  balloon: { color: 0xff5d8f, geo: 'sphere' },
};

export function makePickup(): THREE.Mesh {
  const m = new THREE.Mesh(GEM, mat(0xffffff, { emissive: 0x222222 }));
  return m;
}

export function paintPickup(mesh: THREE.Mesh, kind: ItemKind): void {
  const look = ITEM_LOOK[kind] ?? { color: 0xffffff, geo: 'gem' as const };
  mesh.geometry = look.geo === 'sphere' ? SPHERE : look.geo === 'box' ? BOX : GEM;
  // Emissive so a pickup stays readable in the shadow of a platform above it.
  mesh.material = mat(look.color, { emissive: shade(look.color, 0.35) });
}
