import * as THREE from 'three';
import { mix, shade } from '@kit/core/colour';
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

const flatCache = new Map<number, THREE.MeshBasicMaterial>();

/**
 * Unlit material, for anything that is scenery rather than geometry.
 *
 * The backdrop must not take the play area's key light. Lit, a distant cloud
 * gets the same crisp shading as a platform and reads as something solid at
 * the same distance — the salmon cloud biome made that obvious, where the
 * ranges out-contrasted the platforms the player was trying to land on. Unlit,
 * a backdrop shape stays exactly the flat colour it was given and recedes.
 */
export function flatMat(color: number): THREE.MeshBasicMaterial {
  let m = flatCache.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, fog: false });
    flatCache.set(color, m);
  }
  return m;
}

export function disposeMaterials(): void {
  for (const m of flatCache.values()) m.dispose();
  flatCache.clear();
  for (const m of matCache.values()) m.dispose();
  matCache.clear();
}

/** One shared unit cube; every box in the game is this scaled. */
export const BOX = new THREE.BoxGeometry(1, 1, 1);
export const SPHERE = new THREE.IcosahedronGeometry(0.5, 1);
export const GEM = new THREE.OctahedronGeometry(0.5, 0);
/** Four-sided pyramid, for backdrop ranges. Never used for anything landable. */
export const PEAK = new THREE.ConeGeometry(0.5, 1, 4, 1);
/** Lumpier solid, for rock biomes and bubbles. */
export const ROCK = new THREE.DodecahedronGeometry(0.5, 0);
export const PLANE = new THREE.PlaneGeometry(1, 1);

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
  /** Beating wings, shown only while the player is carrying them. */
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  /** Balloon and its tether, shown only while the player is carrying one. */
  balloon: THREE.Group;
  /** Star-power halo. */
  halo: THREE.Mesh;
  /** Base skin colour, before any power tint. */
  skin(): number;
  recolour(color: number): void;
  /** Tint for the active power, or -1 to clear it. */
  tint(color: number): void;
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

  // Wings. Flattened wedges either side, rotated on the flap so the downstroke
  // lands on the frame the simulation actually grants height.
  const wing = (side: 1 | -1): THREE.Mesh => {
    const m = new THREE.Mesh(PEAK, mat(0xe8f8ff));
    // A cone's height runs along its LOCAL Y and its radius across XZ, so the
    // span goes in y and the mesh is laid on its side. Scaling x instead gives
    // a 4-unit stub, which is why the first version looked absent; keeping the
    // z radius large gives a needle, which is why the second one looked wrong.
    // Broad in the plane the camera faces, thin front-to-back: a wing.
    m.scale.set(11, 21, 3);
    m.rotation.z = -side * Math.PI * 0.5;
    m.rotation.y = side * 0.25; // swept back a little
    m.position.set(side * 13, 2, -2);
    m.visible = false;
    return m;
  };
  const wingL = wing(-1);
  const wingR = wing(1);
  group.add(wingL, wingR);

  // Balloon. Big and unmissable on purpose: it is the most forgiving thing in
  // the game and the player should never be unsure whether they still have one.
  const balloon = new THREE.Group();
  const bulb = new THREE.Mesh(SPHERE, mat(0xff8fab, { emissive: 0x4a1728, flat: false }));
  bulb.scale.set(30, 34, 30);
  bulb.position.y = 34;
  const knot = new THREE.Mesh(PEAK, mat(0xd45a7a));
  knot.scale.set(8, 7, 8);
  knot.rotation.z = Math.PI;
  knot.position.y = 17;
  const string = box(1.2, 18, 1.2, 0xffd9e4, 0, 8, 0);
  balloon.add(bulb, knot, string);
  balloon.visible = false;
  group.add(balloon);

  // Star-power halo: a sphere around the whole character rather than a ring, so
  // it reads from any facing.
  const halo = new THREE.Mesh(SPHERE, mat(0xffd60a, { emissive: 0xffa000, flat: false }));
  halo.scale.setScalar(30);
  (halo.material as THREE.MeshLambertMaterial).transparent = true;
  (halo.material as THREE.MeshLambertMaterial).opacity = 0.26;
  halo.visible = false;
  group.add(halo);

  let base = color;
  const skinParts = [body, earL, earR, tail];
  const paint = (c: number): void => {
    for (const part of skinParts) {
      part.material = mat(part === tail ? shade(c, 0.86) : c);
    }
  };

  return {
    group,
    wingL,
    wingR,
    balloon,
    halo,
    skin: () => base,
    recolour(next: number) {
      base = next;
      paint(next);
    },
    // A power TINTS the character rather than replacing it, so the skin the
    // player chose is still the character they are looking at.
    tint(c: number) {
      paint(c < 0 ? base : mix(base, c, 0.55));
    },
  };
}

/** The spring cap that sits on a platform. Compresses when stood on. */
export function makeSpring(): THREE.Group {
  const g = new THREE.Group();
  const coil = new THREE.Mesh(BOX, mat(0xc9d1d9));
  coil.name = 'coil';
  coil.scale.set(16, 10, 16);
  coil.position.y = 5;
  const cap = new THREE.Mesh(BOX, mat(0xff6b6b, { emissive: 0x3a0d0d }));
  cap.name = 'cap';
  cap.scale.set(22, 4, 22);
  cap.position.y = 12;
  g.add(coil, cap);
  return g;
}

/** Set a spring's compression, 0 relaxed to 1 fully squashed. */
export function setSpring(g: THREE.Group, squash: number): void {
  const coil = g.getObjectByName('coil') as THREE.Mesh;
  const cap = g.getObjectByName('cap') as THREE.Mesh;
  const h = 10 * (1 - squash * 0.6);
  coil.scale.y = h;
  coil.position.y = h / 2;
  cap.position.y = h + 2;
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
