import * as THREE from 'three';
import { T } from '@/config/tuning';
import { Scene } from './Scene';

/**
 * Dust and sparks — the half of a breaking block that is not a piece of it.
 *
 * The pieces (DebrisRenderer) were the M2 answer to "แตกแล้วสะใจ" and they are
 * the solid half: chunks with weight that bounce and settle. What was missing
 * is everything a real block does that is not solid. A pick through rock
 * throws powder that hangs and drifts, and it strikes sparks that fly, streak
 * and die in a quarter of a second. Together they read as a break; pieces
 * alone read as an object being deleted into cubes.
 *
 * Two pools, because they are opposites and each is wrong drawn as the other:
 *
 *   dust    slow, soft, dark, grows as it fades, drifts UP as it thins out —
 *           normal blending, so it darkens what is behind it like real powder
 *   sparks  fast, tiny, brighter than anything else on screen, stretched along
 *           the direction they fly and pulled down by gravity — additive, so
 *           two crossing sparks are brighter where they cross
 *
 * Both are render-only: nothing here is ever read back by the rules, so a
 * phone that drops half of them plays exactly the same run (ARCH.md section
 * 4). The count is held under the section 3 particle budget by a hard cap and
 * a ring buffer — a chain of TNT recycles the oldest rather than allocating
 * inside a frame.
 */

/** Section 3 gives 800; dust is the one you notice missing, so it gets more. */
const MAX_DUST = Math.round(T.BUDGET.particles * 0.6);
const MAX_SPARK = T.BUDGET.particles - MAX_DUST;

const SPARK_GRAVITY = 900;
const DUST_RISE = -26;

const VERT = /* glsl */ `
attribute vec4 aTint;
varying vec4 vTint;
void main() {
  vTint = aTint;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
varying vec4 vTint;
void main() {
  gl_FragColor = vTint;
  #include <colorspace_fragment>
}
`;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  grow: number;
  life: number;
  max: number;
  /** Sparks only: stretched along the way they are going. */
  streak: boolean;
  r: number;
  g: number;
  b: number;
}

class Pool {
  readonly mesh: THREE.InstancedMesh;
  private readonly tint: THREE.InstancedBufferAttribute;
  private readonly items: Particle[] = [];
  private readonly dummy = new THREE.Object3D();
  private next = 0;
  live = 0;

  constructor(parent: THREE.Object3D, private readonly max: number, additive: boolean) {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.tint.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aTint', this.tint);

    this.mesh = new THREE.InstancedMesh(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
      max
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    // Sparks go over the dust they were struck out of.
    this.mesh.renderOrder = additive ? 3 : 2;
    parent.add(this.mesh);
  }

  add(p: Particle): void {
    if (this.items.length < this.max) {
      this.items.push(p);
      return;
    }
    // Full: overwrite the oldest rather than allocate mid-frame.
    this.items[this.next] = p;
    this.next = (this.next + 1) % this.max;
  }

  update(dt: number, gravity: number, drag: number): void {
    let n = 0;
    for (const p of this.items) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += gravity * dt;
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const age = 1 - p.life / p.max;
      const size = p.size * (1 + p.grow * age);
      const fade = p.life / p.max;

      this.dummy.position.set(Scene.x(p.x), Scene.y(p.y), Scene.PLAY_PLANE);
      if (p.streak) {
        const speed = Math.hypot(p.vx, p.vy);
        this.dummy.rotation.set(0, 0, Math.atan2(-p.vy, p.vx));
        this.dummy.scale.set(size * (1 + speed / 260), size * 0.55, 1);
      } else {
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(size, size, 1);
      }
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(n, this.dummy.matrix);

      const i = n * 4;
      this.tint.array[i] = p.r;
      this.tint.array[i + 1] = p.g;
      this.tint.array[i + 2] = p.b;
      // Squared, so a particle spends most of its life visible and then goes
      // quickly — a linear fade reads as a smear.
      this.tint.array[i + 3] = fade * fade;
      n++;
      if (n >= this.max) break;
    }
    this.live = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tint.needsUpdate = true;
  }
}

const colour = new THREE.Color();

export class FxRenderer {
  private readonly dust: Pool;
  private readonly sparks: Pool;

  /** Particles alive after the last update, for the debug overlay. */
  used = 0;

  constructor(parent: THREE.Object3D) {
    this.dust = new Pool(parent, MAX_DUST, false);
    this.sparks = new Pool(parent, MAX_SPARK, true);
  }

  /**
   * Powder thrown out of a break.
   *
   * `spread` is how wide the cloud is thrown, which is what separates a pick
   * strike from a stick of dynamite going off.
   */
  puff(x: number, y: number, n: number, hex: number, spread = 70, size = 7): void {
    colour.setHex(hex);
    // Powder is what the block was, only darker and dulled — the same colour
    // at full strength reads as smoke made of paint.
    const r = colour.r * 0.72;
    const g = colour.g * 0.72;
    const b = colour.b * 0.72;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = spread * (0.35 + Math.random() * 0.65);
      const max = 0.34 + Math.random() * 0.3;
      this.dust.add({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.7 + DUST_RISE,
        size: size * (0.6 + Math.random() * 0.8),
        grow: 1.6,
        life: max,
        max,
        streak: false,
        r,
        g,
        b,
      });
    }
  }

  /**
   * Power turning around a boss.
   *
   * The owner, on the four deep bosses: "ทำให้บอสเด่น ดูน่ากลัวขึ้นด้วยพวกออร่า
   * หรือมีพลังหมุนรอบตัวมัน". At the size they are drawn — 72 to 84 px on a
   * 360 px screen — the sprites read as coloured blobs, and four coloured blobs
   * read as one boss in four colours. A ring of its own energy is what says
   * "this is the thing the zone was building up to" without redrawing anything.
   *
   * Launched along the tangent rather than outward, which is the whole
   * difference between a swirl and an explosion: the dust pool's heavy drag
   * then bleeds the motion off in about a third of a second, so what the eye
   * sees is a turning band rather than motes leaving.
   *
   * `spin` is how fast it turns and `flat` squashes the ring, because the play
   * plane is seen slightly from above and a true circle reads as a ball.
   */
  aura(
    x: number, y: number, radius: number, n: number, hex: number,
    spin = 90, size = 4, flat = 0.62
  ): void {
    colour.setHex(hex);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = radius * (0.86 + Math.random() * 0.22);
      const max = 0.3 + Math.random() * 0.25;
      this.dust.add({
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r * flat,
        vx: -Math.sin(a) * spin,
        vy: Math.cos(a) * spin * flat,
        size: size * (0.7 + Math.random() * 0.6),
        // Shrinks rather than blooms: a boss's aura that grows as it fades
        // turns into smoke and hides the boss inside it.
        grow: -0.5,
        life: max,
        max,
        streak: false,
        r: colour.r,
        g: colour.g,
        b: colour.b,
      });
    }
  }

  /** Struck metal or stone: fast, bright, gone. */
  spark(x: number, y: number, n: number, hex: number, speed = 260): void {
    colour.setHex(hex);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.5 + Math.random() * 0.9);
      const max = 0.16 + Math.random() * 0.22;
      this.sparks.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 60,
        size: 2.2 + Math.random() * 2.4,
        grow: -0.4,
        life: max,
        max,
        streak: true,
        r: colour.r,
        g: colour.g,
        b: colour.b,
      });
    }
  }

  update(dt: number): void {
    // Dust barely falls and loses its speed fast; sparks are the opposite.
    this.dust.update(dt, 40, 0.94);
    this.sparks.update(dt, SPARK_GRAVITY, 0.99);
    this.used = this.dust.live + this.sparks.live;
  }
}
