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
 * Every figure is built to the same contract: one unit tall, standing on
 * y = 0, centred on x and z. An instance then scales it to the height the
 * config asks for, and the feet land on the floor without anybody doing sums.
 */

type Part = {
  /** Size in figure units, where the whole figure is 1 tall. */
  s: [number, number, number];
  /** Centre position, same units, y measured up from the feet. */
  p: [number, number, number];
};

/** Assemble parts into one geometry, normalised to unit height on the floor. */
function build(parts: Part[]): THREE.BufferGeometry {
  const geos = parts.map((part) => {
    const g = new THREE.BoxGeometry(part.s[0], part.s[1], part.s[2]);
    g.translate(part.p[0], part.p[1], part.p[2]);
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

/**
 * The nine silhouettes. They are drawn to read at 40 logical pixels tall on a
 * phone, which is the size these things are actually seen at — so the shapes
 * are exaggerated well past anatomy on purpose. A ghost's whole job is to be
 * identifiable in half a second.
 */
export function buildShapes(): Record<Shape, THREE.BufferGeometry> {
  return {
    // A draped sheet: wide, hunched, no legs. The default ghost.
    sheet: build([
      { s: [0.62, 0.62, 0.42], p: [0, 0.62, 0] },
      { s: [0.5, 0.34, 0.36], p: [0, 0.2, 0] },
      { s: [0.16, 0.16, 0.1], p: [-0.15, 0.72, 0.22] },
      { s: [0.16, 0.16, 0.1], p: [0.15, 0.72, 0.22] },
    ]),

    // Stretched and thin. Reads as "this one takes a few".
    tall: build([
      { s: [0.3, 0.3, 0.26], p: [0, 1.5, 0] },
      { s: [0.36, 1.0, 0.3], p: [0, 0.85, 0] },
      { s: [0.14, 0.5, 0.14], p: [-0.24, 0.9, 0] },
      { s: [0.14, 0.5, 0.14], p: [0.24, 0.9, 0] },
      { s: [0.16, 0.4, 0.16], p: [-0.1, 0.2, 0] },
      { s: [0.16, 0.4, 0.16], p: [0.1, 0.2, 0] },
    ]),

    // A floating head with entrails: the krasue silhouette, and nothing else
    // in the cast is a lone sphere-ish lump, so it never gets confused.
    skull: build([
      { s: [0.6, 0.55, 0.5], p: [0, 0.72, 0] },
      { s: [0.12, 0.12, 0.08], p: [-0.15, 0.8, 0.24] },
      { s: [0.12, 0.12, 0.08], p: [0.15, 0.8, 0.24] },
      { s: [0.2, 0.28, 0.18], p: [0, 0.3, 0] },
      { s: [0.14, 0.22, 0.12], p: [0.06, 0.08, 0] },
    ]),

    // Ribs and a skull. Gappy on purpose — you can see through it.
    bones: build([
      { s: [0.34, 0.32, 0.28], p: [0, 1.05, 0] },
      { s: [0.42, 0.1, 0.24], p: [0, 0.82, 0] },
      { s: [0.42, 0.1, 0.24], p: [0, 0.64, 0] },
      { s: [0.42, 0.1, 0.24], p: [0, 0.46, 0] },
      { s: [0.12, 0.44, 0.12], p: [-0.12, 0.22, 0] },
      { s: [0.12, 0.44, 0.12], p: [0.12, 0.22, 0] },
    ]),

    // Squat and wide: the thing that carries a pot, or blocks a lane.
    round: build([
      { s: [0.86, 0.66, 0.6], p: [0, 0.4, 0] },
      { s: [0.34, 0.3, 0.3], p: [0, 0.86, 0] },
      { s: [0.2, 0.24, 0.18], p: [-0.5, 0.42, 0] },
      { s: [0.2, 0.24, 0.18], p: [0.5, 0.42, 0] },
    ]),

    // Small. It has to read as a child at a glance, because hitting it is a
    // mistake that costs a heart.
    child: build([
      { s: [0.44, 0.4, 0.34], p: [0, 0.78, 0] },
      { s: [0.38, 0.44, 0.3], p: [0, 0.36, 0] },
      { s: [0.12, 0.28, 0.12], p: [-0.09, 0.14, 0] },
      { s: [0.12, 0.28, 0.12], p: [0.09, 0.14, 0] },
    ]),

    // Four legs and a long body: dogs, nagas, anything that runs low.
    beast: build([
      { s: [1.0, 0.42, 0.44], p: [0, 0.52, 0] },
      { s: [0.36, 0.36, 0.34], p: [0.56, 0.66, 0] },
      { s: [0.14, 0.32, 0.14], p: [-0.36, 0.16, 0.14] },
      { s: [0.14, 0.32, 0.14], p: [0.36, 0.16, 0.14] },
      { s: [0.14, 0.32, 0.14], p: [-0.36, 0.16, -0.14] },
      { s: [0.14, 0.32, 0.14], p: [0.36, 0.16, -0.14] },
      { s: [0.5, 0.14, 0.14], p: [-0.62, 0.62, 0] },
    ]),

    // Bulky and plated, with the plate proud of the body so a shield reads as
    // a shield rather than as a fat ghost.
    armour: build([
      { s: [0.74, 0.72, 0.5], p: [0, 0.72, 0] },
      { s: [0.4, 0.34, 0.34], p: [0, 1.22, 0] },
      { s: [0.9, 0.62, 0.16], p: [0, 0.74, 0.32] },
      { s: [0.2, 0.4, 0.2], p: [-0.2, 0.2, 0] },
      { s: [0.2, 0.4, 0.2], p: [0.2, 0.2, 0] },
      { s: [0.12, 0.3, 0.12], p: [-0.28, 1.34, 0] },
      { s: [0.12, 0.3, 0.12], p: [0.28, 1.34, 0] },
    ]),

    // An ordinary person. Upright, even shoulders, obvious legs — everything
    // the ghosts are not, because "do not hit this" has to be instant.
    person: build([
      { s: [0.34, 0.32, 0.28], p: [0, 1.22, 0] },
      { s: [0.46, 0.56, 0.3], p: [0, 0.78, 0] },
      { s: [0.13, 0.46, 0.13], p: [-0.3, 0.8, 0] },
      { s: [0.13, 0.46, 0.13], p: [0.3, 0.8, 0] },
      { s: [0.17, 0.5, 0.17], p: [-0.11, 0.25, 0] },
      { s: [0.17, 0.5, 0.17], p: [0.11, 0.25, 0] },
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
