import * as THREE from 'three';
import { Scene } from '../Scene';
import { buildAtlas, uvRect, type Atlas } from './atlas';

/**
 * Every sprite on screen, in one draw call.
 *
 * A Mesh per creature would be the obvious way and would spend the section 3
 * budget on quads: a dozen enemies, their drops, a boss made of five segments
 * and the player is twenty draw calls for eighty triangles. So all of it goes
 * through one InstancedMesh over one atlas, with two extra per-instance
 * attributes doing the work a separate material would otherwise do:
 *
 *   aUvRect  which sprite this instance shows — offset and size in UV space
 *   aTint    a colour to mix toward, and how far: a white flash on a hit, red
 *            on an enraged enemy, and nothing at all the rest of the time
 *
 * The sprites sit exactly on the play plane, like everything else that the
 * player judges a position by (ARCH.md section 2). They are drawn with depth
 * testing but no depth write, after the blocks, so a sprite and the front face
 * of the block behind it can share a z without fighting over it — nudging the
 * sprites toward the camera instead would have made every one of them draw a
 * fraction of a pixel away from where the grid says it is, which is the exact
 * bug the projection guard exists to catch.
 */

const VERT = /* glsl */ `
attribute vec4 aUvRect;
attribute vec4 aTint;
varying vec2 vUv;
varying vec4 vTint;
void main() {
  // The sheet is written top-down and v runs bottom-up, so the top of the
  // quad has to take the first row of the sprite.
  vUv = aUvRect.xy + vec2(uv.x, 1.0 - uv.y) * aUvRect.zw;
  vTint = aTint;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
varying vec4 vTint;
void main() {
  vec4 texel = texture2D(map, vUv);
  if (texel.a < 0.5) discard;
  gl_FragColor = vec4(mix(texel.rgb, vTint.rgb, vTint.a), 1.0);
  #include <colorspace_fragment>
}
`;

export interface SpriteOptions {
  /** Mirror horizontally. Every sprite is drawn facing right. */
  flip?: boolean;
  /** Squash and stretch, around the sprite's centre. */
  sx?: number;
  sy?: number;
  /** Radians, anticlockwise. */
  rot?: number;
  /** A colour to mix toward, and how far (0..1). */
  tint?: number;
  mix?: number;
}

const NO_TINT = new THREE.Color(1, 1, 1);

export class SpriteBatch {
  readonly atlas: Atlas;
  private readonly mesh: THREE.InstancedMesh;
  private readonly uv: THREE.InstancedBufferAttribute;
  private readonly tint: THREE.InstancedBufferAttribute;
  private readonly dummy = new THREE.Object3D();
  private readonly colour = new THREE.Color();
  private readonly rects: Record<string, [number, number, number, number]> = {};
  private n = 0;

  /** How many sprites were drawn in the last frame, for the debug overlay. */
  used = 0;

  private readonly texture: THREE.DataTexture;

  constructor(parent: THREE.Object3D, private readonly max = 160) {
    this.atlas = buildAtlas();
    const texture = new THREE.DataTexture(
      this.atlas.pixels,
      this.atlas.w,
      this.atlas.h,
      THREE.RGBAFormat
    );
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    this.texture = texture;

    const material = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: true,
      depthWrite: false,
      /*
       * Both sides, and this line is load-bearing.
       *
       * A sprite is mirrored by giving its instance a negative x scale, which
       * reverses the winding of its two triangles — and a front-side material
       * culls exactly that. So every sprite facing LEFT was drawn and then
       * thrown away by the GPU: the player vanished the moment they turned
       * round, and so did half the enemies. That is the whole of the owner's
       * "อยู่ดีๆตัวหาย", and it survived two rounds of looking for it because
       * every screenshot happened to catch things facing right.
       *
       * A quad has no inside, so drawing both faces costs nothing: the same
       * fragments are shaded either way.
       */
      side: THREE.DoubleSide,
    });

    const geo = new THREE.PlaneGeometry(1, 1);
    this.uv = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.uv.setUsage(THREE.DynamicDrawUsage);
    this.tint.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aUvRect', this.uv);
    geo.setAttribute('aTint', this.tint);

    this.mesh = new THREE.InstancedMesh(geo, material, max);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 1;
    parent.add(this.mesh);

    for (const key of Object.keys(this.atlas.rects)) {
      this.rects[key] = uvRect(this.atlas, key);
    }
  }

  begin(): void {
    this.n = 0;
  }

  /**
   * Draw one sprite, centred on a logical position.
   *
   * `size` is the larger of the two sides the sprite may occupy — the quad is
   * fitted inside it at the art's own aspect, so a wide creature stays wide
   * and nothing is ever stretched to fill a box it was not drawn for.
   */
  add(key: string, x: number, y: number, size: number, opts: SpriteOptions = {}): void {
    if (this.n >= this.max) return;
    const rect = this.rects[key];
    const art = this.atlas.rects[key];
    if (!rect || !art) return;

    const longest = Math.max(art.w, art.h);
    const w = (art.w / longest) * size * (opts.sx ?? 1);
    const h = (art.h / longest) * size * (opts.sy ?? 1);

    this.dummy.position.set(Scene.x(x), Scene.y(y), Scene.PLAY_PLANE);
    this.dummy.rotation.set(0, 0, opts.rot ?? 0);
    this.dummy.scale.set(opts.flip ? -w : w, h, 1);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(this.n, this.dummy.matrix);

    const i = this.n * 4;
    this.uv.array.set(rect, i);
    const mix = opts.mix ?? 0;
    const c = opts.tint === undefined ? NO_TINT : this.colour.setHex(opts.tint);
    this.tint.array[i] = c.r;
    this.tint.array[i + 1] = c.g;
    this.tint.array[i + 2] = c.b;
    this.tint.array[i + 3] = mix;
    this.n++;
  }

  end(): void {
    this.mesh.count = this.n;
    this.used = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.uv.needsUpdate = true;
    this.tint.needsUpdate = true;
  }

  /**
   * Re-bake the sheet after the digger's colours change.
   *
   * Only the pixels move: every sprite keeps its size and its place, so the
   * rects and the UVs stay exactly as they were and this is one upload rather
   * than a rebuilt mesh. Called when a player puts on a different outfit, which
   * is the only thing in the game that repaints a sprite.
   */
  repaint(): void {
    const fresh = buildAtlas();
    this.atlas.pixels.set(fresh.pixels);
    this.texture.needsUpdate = true;
  }
}
