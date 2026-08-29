import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Shape } from '@/config/enemies';

/**
 * Low-poly figures, built from boxes at boot and merged into one geometry each.
 *
 * The merge is the whole point. Twenty-four ghosts made of five meshes apiece
 * is 120 draw calls and the budget in CLAUDE.md §3 is 50. Merged into one
 * geometry per silhouette and drawn through an InstancedMesh, the entire cast
 * costs one call per shape — nine — no matter how many are on screen.
 *
 * And because the parts merge, DETAIL IS FREE. A figure made of fifteen boxes
 * costs exactly what a figure made of four costs, which is why these are built
 * out properly: horns, jaws, hands, tails, folds of cloth. The first version
 * used four boxes each and the owner's note about it was fair — they read as
 * boxes because they were boxes.
 *
 * Colour is the other half. An InstancedMesh gives one colour per instance, so
 * every part of a ghost would be the same flat shade. Each part therefore
 * carries a per-vertex MULTIPLIER instead: 1 is the ghost's own colour, below
 * one is a part in shadow, above one is a part that should catch the light.
 * Eyes come out bright, undersides come out dark, and a ghost still gets its
 * colour from `enemies.ts` rather than from here — all for no extra draw call.
 *
 * Every figure is built to the same contract: one unit tall, standing on
 * y = 0, centred on x and z. An instance then scales it to the height the
 * config asks for, and the feet land on the floor without anybody doing sums.
 */

type Part = {
  /** Size in figure units, where the whole figure is 1 tall. */
  s: [number, number, number];
  /** Centre position, same units, y measured up from the feet. */
  p: [number, number, number];
  /**
   * Brightness multiplier on the instance colour.
   * ~0.55 reads as shadow, 1 as the body, 1.8+ as something lit.
   */
  v?: number;
};

/** Assemble parts into one geometry, normalised to unit height on the floor. */
function build(parts: Part[]): THREE.BufferGeometry {
  const geos = parts.map((part) => {
    const g = new THREE.BoxGeometry(part.s[0], part.s[1], part.s[2]);
    g.translate(part.p[0], part.p[1], part.p[2]);
    // Bake the shade into the vertices so one instance colour can still paint a
    // figure that has light and dark in it.
    const v = part.v ?? 1;
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    col.fill(v);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  const merged = mergeGeometries(geos, false);
  if (!merged) throw new Error('failed to merge a figure');
  for (const g of geos) g.dispose();
  merged.computeBoundingBox();
  const bb = merged.boundingBox!;
  const height = bb.max.y - bb.min.y;
  // Normalise: unit height, feet at y = 0, centred horizontally.
  merged.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  merged.scale(1 / height, 1 / height, 1 / height);
  merged.computeVertexNormals();
  return merged;
}

/** Two eyes at a height, as bright chips. Every face in the cast uses these. */
function eyes(y: number, spread: number, z: number, size = 0.09, v = 2.1): Part[] {
  return [
    { s: [size, size * 1.1, 0.05], p: [-spread, y, z], v },
    { s: [size, size * 1.1, 0.05], p: [spread, y, z], v },
  ];
}

/**
 * The nine silhouettes. They are drawn to read at 40 logical pixels tall on a
 * phone, which is the size these things are actually seen at — so the shapes
 * are exaggerated well past anatomy on purpose. A ghost's whole job is to be
 * identifiable in half a second.
 */
export function buildShapes(): Record<Shape, THREE.BufferGeometry> {
  return {
    /*
     * A draped sheet. Wide shoulders, no legs, and a hem that breaks into
     * points — the hem is what stops it reading as a pillar, and the sunken
     * eye sockets are what stop it reading as furniture.
     */
    sheet: build([
      { s: [0.6, 0.34, 0.42], p: [0, 0.86, 0] }, // hood
      { s: [0.68, 0.34, 0.44], p: [0, 0.58, 0] }, // shoulders
      { s: [0.58, 0.26, 0.4], p: [0, 0.3, 0], v: 0.8 }, // body
      { s: [0.46, 0.2, 0.24], p: [-0.06, 0.16, 0.04], v: 0.55 }, // hem shadow
      { s: [0.14, 0.16, 0.2], p: [-0.24, 0.12, 0], v: 0.62 }, // hem points
      { s: [0.14, 0.2, 0.2], p: [0.02, 0.08, 0], v: 0.62 },
      { s: [0.14, 0.14, 0.2], p: [0.26, 0.14, 0], v: 0.62 },
      { s: [0.4, 0.2, 0.1], p: [0, 0.84, 0.18], v: 0.35 }, // shaded face recess
      ...eyes(0.86, 0.13, 0.24),
      { s: [0.13, 0.3, 0.13], p: [-0.36, 0.5, 0.06], v: 0.85 }, // sleeves
      { s: [0.13, 0.3, 0.13], p: [0.36, 0.5, 0.06], v: 0.85 },
    ]),

    /*
     * Stretched and thin, with a hollow ribcage and a hanging jaw. Reads as
     * "this one takes a few" from the height alone.
     */
    tall: build([
      { s: [0.28, 0.26, 0.24], p: [0, 1.52, 0] }, // skull
      { s: [0.2, 0.1, 0.2], p: [0, 1.36, 0.03], v: 0.5 }, // jaw
      ...eyes(1.56, 0.08, 0.13, 0.07, 2.3),
      { s: [0.12, 0.16, 0.12], p: [0, 1.28, 0], v: 0.7 }, // neck
      { s: [0.38, 0.34, 0.26], p: [0, 1.05, 0] }, // chest
      { s: [0.3, 0.06, 0.22], p: [0, 0.9, 0.04], v: 0.5 }, // ribs
      { s: [0.3, 0.06, 0.22], p: [0, 0.78, 0.04], v: 0.5 },
      { s: [0.26, 0.24, 0.22], p: [0, 0.62, 0], v: 0.8 }, // waist
      { s: [0.12, 0.42, 0.12], p: [-0.25, 1.0, 0], v: 0.9 }, // arms
      { s: [0.12, 0.42, 0.12], p: [0.25, 1.0, 0], v: 0.9 },
      { s: [0.13, 0.13, 0.13], p: [-0.25, 0.74, 0.02], v: 1.3 }, // hands
      { s: [0.13, 0.13, 0.13], p: [0.25, 0.74, 0.02], v: 1.3 },
      { s: [0.15, 0.44, 0.15], p: [-0.09, 0.22, 0], v: 0.75 }, // legs
      { s: [0.15, 0.44, 0.15], p: [0.09, 0.22, 0], v: 0.75 },
    ]),

    /*
     * A floating head trailing entrails — the krasue silhouette. Nothing else
     * in the cast is a lone lump with a tail, so it is never confused.
     */
    skull: build([
      { s: [0.56, 0.5, 0.48], p: [0, 0.76, 0] }, // head
      { s: [0.5, 0.14, 0.42], p: [0, 0.9, 0.02], v: 1.35 }, // hair band
      { s: [0.34, 0.12, 0.34], p: [0, 0.5, 0], v: 0.55 }, // neck stump
      ...eyes(0.8, 0.14, 0.25, 0.11, 2.4),
      { s: [0.22, 0.07, 0.16], p: [0, 0.66, 0.22], v: 1.5 }, // grin
      { s: [0.2, 0.22, 0.18], p: [0.02, 0.34, 0], v: 0.72 }, // entrails
      { s: [0.15, 0.2, 0.14], p: [-0.04, 0.18, 0], v: 0.62 },
      { s: [0.11, 0.16, 0.11], p: [0.05, 0.05, 0], v: 0.52 },
    ]),

    /*
     * Ribs and a skull, gappy on purpose — you can see the stage through it,
     * which is the tell that it is bone rather than cloth.
     */
    bones: build([
      { s: [0.3, 0.28, 0.26], p: [0, 1.12, 0] }, // skull
      { s: [0.22, 0.09, 0.22], p: [0, 0.96, 0.02], v: 0.5 }, // jaw
      ...eyes(1.15, 0.08, 0.14, 0.08, 2.3),
      { s: [0.1, 0.32, 0.1], p: [0, 0.72, 0], v: 0.85 }, // spine
      { s: [0.44, 0.07, 0.2], p: [0, 0.86, 0] }, // ribs
      { s: [0.42, 0.07, 0.2], p: [0, 0.74, 0] },
      { s: [0.38, 0.07, 0.2], p: [0, 0.62, 0] },
      { s: [0.32, 0.12, 0.2], p: [0, 0.48, 0], v: 0.75 }, // pelvis
      { s: [0.1, 0.34, 0.1], p: [-0.26, 0.78, 0], v: 0.9 }, // arms
      { s: [0.1, 0.34, 0.1], p: [0.26, 0.78, 0], v: 0.9 },
      { s: [0.11, 0.4, 0.11], p: [-0.11, 0.22, 0], v: 0.8 }, // legs
      { s: [0.11, 0.4, 0.11], p: [0.11, 0.22, 0], v: 0.8 },
    ]),

    /*
     * Squat and wide, carrying something on its front. The load is what makes
     * the shape mean "this one is holding a thing".
     */
    round: build([
      { s: [0.8, 0.56, 0.56], p: [0, 0.46, 0] }, // body
      { s: [0.62, 0.14, 0.5], p: [0, 0.74, 0], v: 1.2 }, // collar
      { s: [0.34, 0.3, 0.3], p: [0, 0.88, 0] }, // head
      ...eyes(0.92, 0.1, 0.17, 0.09, 2.2),
      { s: [0.36, 0.32, 0.2], p: [0, 0.42, 0.32], v: 1.45 }, // the load
      { s: [0.42, 0.08, 0.16], p: [0, 0.6, 0.34], v: 1.6 }, // its rim
      { s: [0.18, 0.28, 0.18], p: [-0.46, 0.5, 0.06], v: 0.85 }, // arms round it
      { s: [0.18, 0.28, 0.18], p: [0.46, 0.5, 0.06], v: 0.85 },
      { s: [0.16, 0.16, 0.2], p: [-0.16, 0.08, 0.04], v: 0.6 }, // feet
      { s: [0.16, 0.16, 0.2], p: [0.16, 0.08, 0.04], v: 0.6 },
    ]),

    /*
     * Small, round-headed and top-heavy — a child's proportions, not a short
     * adult's. Hitting one costs a heart, so the read has to be instant.
     */
    child: build([
      { s: [0.44, 0.4, 0.36], p: [0, 0.78, 0] }, // big head
      { s: [0.46, 0.1, 0.38], p: [0, 0.97, 0], v: 1.3 }, // hair
      ...eyes(0.8, 0.12, 0.19, 0.1, 2.2),
      { s: [0.14, 0.06, 0.1], p: [0, 0.7, 0.19], v: 1.6 }, // smile
      { s: [0.34, 0.36, 0.28], p: [0, 0.4, 0] }, // body
      { s: [0.1, 0.26, 0.1], p: [-0.22, 0.44, 0], v: 0.9 }, // arms
      { s: [0.1, 0.26, 0.1], p: [0.22, 0.44, 0], v: 0.9 },
      { s: [0.12, 0.22, 0.12], p: [-0.09, 0.11, 0], v: 0.75 }, // legs
      { s: [0.12, 0.22, 0.12], p: [0.09, 0.11, 0], v: 0.75 },
    ]),

    /*
     * Four legs, a long spine and a tail: dogs, nagas, anything that runs low
     * to the ground.
     */
    beast: build([
      { s: [0.9, 0.36, 0.4], p: [0, 0.5, 0] }, // body
      { s: [0.3, 0.3, 0.32], p: [0.56, 0.62, 0] }, // head
      { s: [0.22, 0.12, 0.22], p: [0.72, 0.54, 0], v: 1.2 }, // snout
      ...eyes(0.68, 0.1, 0.17, 0.07, 2.3).map((e) => ({ ...e, p: [e.p[0] + 0.56, e.p[1], e.p[2]] as [number, number, number] })),
      { s: [0.09, 0.14, 0.06], p: [0.46, 0.8, 0.06], v: 1.25 }, // ears
      { s: [0.09, 0.14, 0.06], p: [0.46, 0.8, -0.06], v: 1.25 },
      { s: [0.44, 0.1, 0.1], p: [-0.6, 0.62, 0], v: 0.9 }, // tail
      { s: [0.2, 0.09, 0.09], p: [-0.82, 0.72, 0], v: 0.8 },
      { s: [0.12, 0.3, 0.12], p: [-0.32, 0.18, 0.13], v: 0.7 }, // legs
      { s: [0.12, 0.3, 0.12], p: [0.34, 0.18, 0.13], v: 0.7 },
      { s: [0.12, 0.3, 0.12], p: [-0.32, 0.18, -0.13], v: 0.55 },
      { s: [0.12, 0.3, 0.12], p: [0.34, 0.18, -0.13], v: 0.55 },
    ]),

    /*
     * Bulky, plated and horned. The plate is proud of the body and lighter than
     * it, so a shield reads as a shield rather than as a fat ghost — that one
     * distinction decides whether a player knows to reach for a weapon.
     */
    armour: build([
      { s: [0.66, 0.62, 0.44], p: [0, 0.72, 0] }, // torso
      { s: [0.86, 0.14, 0.5], p: [0, 1.0, 0], v: 1.25 }, // pauldrons
      { s: [0.36, 0.32, 0.32], p: [0, 1.2, 0] }, // head
      { s: [0.3, 0.1, 0.28], p: [0, 1.1, 0.04], v: 0.45 }, // visor slot
      ...eyes(1.22, 0.1, 0.18, 0.08, 2.4),
      { s: [0.11, 0.26, 0.11], p: [-0.24, 1.44, 0], v: 1.15 }, // horns
      { s: [0.11, 0.26, 0.11], p: [0.24, 1.44, 0], v: 1.15 },
      { s: [0.84, 0.58, 0.14], p: [0, 0.74, 0.3], v: 1.5 }, // the plate
      { s: [0.2, 0.5, 0.16], p: [0, 0.74, 0.4], v: 1.75 }, // its boss
      { s: [0.2, 0.34, 0.2], p: [-0.38, 0.62, 0], v: 0.85 }, // arms
      { s: [0.2, 0.34, 0.2], p: [0.38, 0.62, 0], v: 0.85 },
      { s: [0.22, 0.4, 0.22], p: [-0.18, 0.2, 0], v: 0.7 }, // legs
      { s: [0.22, 0.4, 0.22], p: [0.18, 0.2, 0], v: 0.7 },
    ]),

    /*
     * An ordinary person: upright, even shoulders, a hat, obvious legs.
     * Everything the ghosts are not, because "do not hit this" has to land in
     * well under the half second GDD §4 allows.
     */
    person: build([
      { s: [0.3, 0.3, 0.26], p: [0, 1.24, 0] }, // head
      { s: [0.52, 0.07, 0.46], p: [0, 1.42, 0], v: 1.35 }, // hat brim
      { s: [0.26, 0.12, 0.24], p: [0, 1.48, 0], v: 1.35 }, // crown
      ...eyes(1.26, 0.09, 0.14, 0.07, 2.1),
      { s: [0.44, 0.5, 0.28], p: [0, 0.8, 0] }, // torso
      { s: [0.46, 0.1, 0.3], p: [0, 0.58, 0], v: 1.2 }, // sash
      { s: [0.12, 0.44, 0.12], p: [-0.28, 0.82, 0], v: 0.9 }, // arms
      { s: [0.12, 0.44, 0.12], p: [0.28, 0.82, 0], v: 0.9 },
      { s: [0.13, 0.13, 0.13], p: [-0.28, 0.56, 0.02], v: 1.15 }, // hands
      { s: [0.13, 0.13, 0.13], p: [0.28, 0.56, 0.02], v: 1.15 },
      { s: [0.16, 0.5, 0.16], p: [-0.1, 0.26, 0], v: 0.8 }, // legs
      { s: [0.16, 0.5, 0.16], p: [0.1, 0.26, 0], v: 0.8 },
      { s: [0.17, 0.08, 0.22], p: [-0.1, 0.04, 0.03], v: 0.6 }, // feet
      { s: [0.17, 0.08, 0.22], p: [0.1, 0.04, 0.03], v: 0.6 },
    ]),
  };
}

/** The animals. Same contract: one unit tall, standing on y = 0. */
export function buildMountShapes(): Record<string, THREE.BufferGeometry> {
  const quad = (body: Part[], legY = 0.2, legH = 0.4): Part[] => [
    ...body,
    { s: [0.16, legH, 0.16], p: [-0.34, legY, 0.16] },
    { s: [0.16, legH, 0.16], p: [0.34, legY, 0.16] },
    { s: [0.16, legH, 0.16], p: [-0.34, legY, -0.16] },
    { s: [0.16, legH, 0.16], p: [0.34, legY, -0.16] },
  ];
  return {
    buffalo: build(
      quad([
        { s: [1.1, 0.5, 0.56], p: [0, 0.66, 0] },
        { s: [0.4, 0.36, 0.4], p: [0.62, 0.72, 0] },
        { s: [0.9, 0.1, 0.1], p: [0.62, 0.94, 0] },
      ])
    ),
    elephant: build(
      quad(
        [
          { s: [1.2, 0.66, 0.7], p: [0, 0.74, 0] },
          { s: [0.5, 0.5, 0.5], p: [0.72, 0.8, 0] },
          { s: [0.16, 0.6, 0.16], p: [0.92, 0.5, 0] },
          { s: [0.1, 0.4, 0.36], p: [0.66, 0.86, 0.3] },
          { s: [0.1, 0.4, 0.36], p: [0.66, 0.86, -0.3] },
        ],
        0.22,
        0.44
      )
    ),
    horse: build(
      quad([
        { s: [1.0, 0.42, 0.44], p: [0, 0.74, 0] },
        { s: [0.34, 0.5, 0.3], p: [0.6, 0.9, 0] },
        { s: [0.5, 0.12, 0.12], p: [-0.6, 0.86, 0] },
      ])
    ),
    tiger: build(
      quad([
        { s: [1.05, 0.4, 0.46], p: [0, 0.6, 0] },
        { s: [0.38, 0.34, 0.38], p: [0.6, 0.66, 0] },
        { s: [0.6, 0.1, 0.1], p: [-0.66, 0.66, 0] },
      ])
    ),
    rooster: build([
      { s: [0.6, 0.62, 0.44], p: [0, 0.5, 0] },
      { s: [0.28, 0.3, 0.26], p: [0.26, 0.92, 0] },
      { s: [0.1, 0.18, 0.1], p: [0.26, 1.14, 0] },
      { s: [0.36, 0.4, 0.1], p: [-0.34, 0.72, 0] },
      { s: [0.1, 0.24, 0.1], p: [-0.08, 0.12, 0] },
      { s: [0.1, 0.24, 0.1], p: [0.1, 0.12, 0] },
    ]),
    nagamount: build([
      { s: [1.3, 0.34, 0.4], p: [0, 0.44, 0] },
      { s: [0.34, 0.5, 0.36], p: [0.66, 0.78, 0] },
      { s: [0.5, 0.16, 0.3], p: [0.66, 1.02, 0] },
      { s: [0.6, 0.24, 0.3], p: [-0.7, 0.3, 0] },
    ]),
    boar: build(
      quad(
        [
          { s: [0.96, 0.44, 0.48], p: [0, 0.56, 0] },
          { s: [0.42, 0.36, 0.4], p: [0.56, 0.56, 0] },
          { s: [0.16, 0.16, 0.1], p: [0.78, 0.5, 0.14] },
        ],
        0.17,
        0.34
      )
    ),
    turtle: build(
      quad(
        [
          { s: [1.1, 0.44, 0.8], p: [0, 0.5, 0] },
          { s: [0.3, 0.26, 0.28], p: [0.64, 0.44, 0] },
        ],
        0.13,
        0.26
      )
    ),
  };
}
