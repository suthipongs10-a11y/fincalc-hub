import * as THREE from 'three';
import { T } from '@/config/tuning';
import { BOX, EMPTY, GEM, TNT, materialOf } from '@/config/materials';
import type { Run } from '@/core/Run';
import { Scene } from './Scene';
import { paletteAtRow } from './palette';

/**
 * Every block on screen, in one draw call.
 *
 * CLAUDE.md section 3 forbids a Mesh per block, and the reason is arithmetic:
 * a screen holds around 460 tiles, so a mesh each would spend eight times the
 * entire draw-call budget on the ground before an enemy existed. One
 * InstancedMesh with a per-instance colour draws all of them, and the colour
 * is what lets a dozen materials share it.
 *
 * The block is a cube whose FRONT FACE sits exactly on the play plane, not its
 * centre — the geometry is pushed back by half its depth to make that true. A
 * cube centred on z = 0 would have its visible face half a tile nearer the
 * camera, which perspective would draw a little too far from screen centre:
 * the block would be one place and its collision another. That is the first
 * game's bug, and this line is where it is prevented.
 */

const DEPTH = T.TILE;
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
  /** Cells still flaring from a break next to them, keyed by row * COLS + col. */
  private readonly pulses = new Map<number, number>();
  private readonly black = new THREE.Color(0x120a14);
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
      color: 0x7ff6ff,
      emissive: 0x7ff6ff,
      emissiveIntensity: 0.6,
      flatShading: true,
    });
    this.crystals = new THREE.InstancedMesh(gemGeo, gemMat, MAX_ROWS * 8);
    this.crystals.frustumCulled = false;

    const markGeo = new THREE.BoxGeometry(9, 9, 9);
    const markMat = new THREE.MeshLambertMaterial({ color: 0x3a2400, flatShading: true });
    this.marks = new THREE.InstancedMesh(markGeo, markMat, MAX_ROWS * 3);
    this.marks.frustumCulled = false;

    parent.add(this.blocks, this.crystals, this.marks);
  }

  /**
   * Flare the four blocks around a cell that just broke.
   *
   * The shock of a block going away should be visible in the wall it was part
   * of — without it, a hole simply appears. Keyed by cell and decayed on the
   * clock, so a chain reaction stacks up into a wave rather than a flicker.
   * Only the neighbours: the cell itself is already gone.
   */
  pulse(c: number, r: number, strength: number): void {
    for (const [dc, dr] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const key = (r + dr) * T.COLS + (c + dc);
      this.pulses.set(key, Math.max(this.pulses.get(key) ?? 0, strength));
    }
  }

  /** Write the visible window of the grid into the instance buffers. */
  sync(run: Run, camY: number, dt: number): void {
    // The flare is short on purpose: long enough to see the wall shudder, too
    // short to read as a light source.
    if (this.pulses.size > 0) {
      const decay = Math.exp(-dt * 9);
      for (const [key, v] of this.pulses) {
        const next = v * decay;
        if (next < 0.02) this.pulses.delete(key);
        else this.pulses.set(key, next);
      }
    }
    const grid = run.grid;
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
        const mat = materialOf(t);
        // A hidden block is a lie the player is meant to discover, so it is
        // simply not drawn until something hits it and it becomes a used box.
        if (mat && !mat.visible) continue;

        const x = Scene.x(c * T.TILE + T.TILE / 2);
        const y = Scene.y(r * T.TILE + T.TILE / 2);
        this.dummy.position.set(x, y, Scene.PLAY_PLANE);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.blocks.setMatrixAt(n, this.dummy.matrix);

        const paint = mat?.paint ?? 'dirt';
        if (typeof paint === 'number') {
          this.colour.setHex(paint);
        } else {
          this.colour.setHex(pal[paint]);
          if (paint === 'dirt') {
            // Speckled between the palette's two soil shades, so a wall of it
            // is not one flat rectangle.
            this.tint.setHex(pal.dirtDark);
            this.colour.lerp(this.tint, hash(c, r) * 0.45);
          }
        }

        // Damage darkens the block. This is the only way hp is legible without
        // a health bar over every tile: a block that has taken a hit looks
        // like it has taken a hit.
        const hp = mat?.hp ?? 1;
        if (Number.isFinite(hp) && hp > 1) {
          const hurt = grid.damage(c, r) / hp;
          if (hurt > 0) this.colour.lerp(this.black, hurt * 0.45);
        }

        // Something next to this one just broke.
        const pulse = this.pulses.get(r * T.COLS + c);
        if (pulse) this.colour.lerp(this.tint.setHex(0xffffff), pulse * 0.5);

        // A lit stick pulses, which is the only warning the player gets.
        if (t === TNT && run.fuses.some((f) => f.c === c && f.r === r)) {
          this.colour.lerp(this.tint.setHex(0xffffff), 0.5 + Math.sin(run.time * 40) * 0.4);
        }

        this.blocks.setColorAt(n, this.colour);
        n++;

        if (t === GEM && gems < this.crystals.count + 1 && gems < MAX_ROWS * 8) {
          this.dummy.rotation.set(0.5, hash(c, r) * Math.PI, 0);
          this.dummy.updateMatrix();
          this.crystals.setMatrixAt(gems++, this.dummy.matrix);
        }
        if (t === BOX && marks < MAX_ROWS * 3) {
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
