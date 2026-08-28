import * as THREE from 'three';
import { T } from '@/config/tuning';
import { BOX, EMPTY, GEM, Grid, STONE } from '@/core/Grid';
import { Scene } from './Scene';
import { BOX_COLOR, GEM_COLOR, paletteAtRow } from './palette';

/**
 * Every block on screen, in one draw call.
 *
 * CLAUDE.md section 3 forbids a Mesh per block, and the reason is arithmetic:
 * a screen holds around 460 tiles, so a mesh each would spend eight times the
 * entire draw-call budget on the ground alone before an enemy existed. One
 * InstancedMesh with a per-instance colour draws all of them at once, and the
 * colour is what lets dirt, stone and the wall columns share it.
 *
 * The block is a cube whose FRONT FACE sits exactly on the play plane, not its
 * centre — the geometry is pushed back by half its depth to make that true. A
 * cube centred on z = 0 would have its visible face half a tile nearer the
 * camera than the grid says, which perspective would then draw a little too
 * far from screen centre: the block would be one place and its collision
 * another. That is the first game's bug, and this line is where it is
 * prevented.
 */

/** How deep the blocks are. A cube, so the sides read as sides. */
const DEPTH = T.TILE;
/** Rows above and below the view to keep drawn, so nothing pops at the edge. */
const MARGIN = 2;
const MAX_ROWS = Math.ceil(T.H / T.TILE) + MARGIN * 2 + 2;
const MAX_BLOCKS = MAX_ROWS * T.COLS;

/** Deterministic 0..1 from a cell, for speckling. Same cell, same shade. */
function hash(c: number, r: number): number {
  const n = Math.sin(c * 127.1 + r * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export class BlockRenderer {
  readonly blocks: THREE.InstancedMesh;
  private readonly crystals: THREE.InstancedMesh;
  private readonly marks: THREE.InstancedMesh;

  private readonly dummy = new THREE.Object3D();
  private readonly colour = new THREE.Color();
  private readonly tint = new THREE.Color();
  /** How many block instances the last sync used — the debug pool figure. */
  used = 0;

  constructor(parent: THREE.Object3D) {
    const geo = new THREE.BoxGeometry(T.TILE, T.TILE, DEPTH);
    geo.translate(0, 0, -DEPTH / 2);
    const mat = new THREE.MeshLambertMaterial({ flatShading: true });
    this.blocks = new THREE.InstancedMesh(geo, mat, MAX_BLOCKS);
    this.blocks.frustumCulled = false;

    // Crystals poke out of the face they are embedded in, so a seam of them
    // reads at a glance — they are the thing worth going out of your way for.
    const gemGeo = new THREE.OctahedronGeometry(6.5);
    const gemMat = new THREE.MeshLambertMaterial({
      color: GEM_COLOR,
      emissive: GEM_COLOR,
      emissiveIntensity: 0.55,
      flatShading: true,
    });
    this.crystals = new THREE.InstancedMesh(gemGeo, gemMat, MAX_ROWS * 6);
    this.crystals.frustumCulled = false;

    const markGeo = new THREE.BoxGeometry(9, 9, 9);
    const markMat = new THREE.MeshLambertMaterial({ color: 0x3a2400, flatShading: true });
    this.marks = new THREE.InstancedMesh(markGeo, markMat, MAX_ROWS * 3);
    this.marks.frustumCulled = false;

    parent.add(this.blocks, this.crystals, this.marks);
  }

  /** Write the visible window of the grid into the instance buffers. */
  sync(grid: Grid, camY: number): void {
    const first = Math.floor(camY / T.TILE) - MARGIN;
    const last = Math.floor((camY + T.H) / T.TILE) + MARGIN;

    let n = 0;
    let gems = 0;
    let marks = 0;

    for (let r = first; r <= last; r++) {
      const pal = paletteAtRow(r);
      for (let c = 0; c < T.COLS; c++) {
        const t = grid.tile(c, r);
        if (t === EMPTY || n >= MAX_BLOCKS) continue;

        const x = Scene.x(c * T.TILE + T.TILE / 2);
        const y = Scene.y(r * T.TILE + T.TILE / 2);
        this.dummy.position.set(x, y, Scene.PLAY_PLANE);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.blocks.setMatrixAt(n, this.dummy.matrix);

        if (t === STONE) {
          this.colour.setHex(pal.stone);
        } else if (t === BOX) {
          this.colour.setHex(BOX_COLOR);
        } else {
          // Dirt, speckled between its two shades so a wall of it is not flat.
          this.colour.setHex(pal.dirt);
          this.tint.setHex(pal.dirtDark);
          this.colour.lerp(this.tint, hash(c, r) * 0.45);
        }
        this.blocks.setColorAt(n, this.colour);
        n++;

        if (t === GEM && gems < this.crystals.count) {
          this.dummy.position.set(x, y, Scene.PLAY_PLANE);
          this.dummy.rotation.set(0.5, hash(c, r) * Math.PI, 0);
          this.dummy.updateMatrix();
          this.crystals.setMatrixAt(gems++, this.dummy.matrix);
        }
        if (t === BOX && marks < this.marks.count) {
          // On the play plane like everything else. Half of it sits inside the
          // block, which is what makes it read as set into the face — and it
          // keeps the "nothing floats toward the camera" rule without an
          // exception anyone would have to remember later.
          this.dummy.position.set(x, y, Scene.PLAY_PLANE);
          this.dummy.rotation.set(0, Math.PI / 4, Math.PI / 4);
          this.dummy.updateMatrix();
          this.marks.setMatrixAt(marks++, this.dummy.matrix);
        }
      }
    }

    this.used = n;
    this.blocks.count = n;
    this.blocks.instanceMatrix.needsUpdate = true;
    if (this.blocks.instanceColor) this.blocks.instanceColor.needsUpdate = true;
    this.crystals.count = gems;
    this.crystals.instanceMatrix.needsUpdate = true;
    this.marks.count = marks;
    this.marks.instanceMatrix.needsUpdate = true;
  }

  get capacity(): number {
    return MAX_BLOCKS;
  }
}
