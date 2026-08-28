import * as THREE from 'three';
import { T } from '@/config/tuning';
import { Scene } from './Scene';

/**
 * The half-second after something breaks.
 *
 * GDD section 3.2 lists four things that have to happen and this file owns all
 * of them, because they only work together: the freeze says "that connected",
 * the shake says "that was heavy", the flash says "that was valuable", and the
 * slow-motion says "that was a moment". Any one of them alone reads as a bug.
 *
 * All of it is render-side. Freezing time here changes how many simulation
 * steps a frame runs, never what a step does, so a seed still produces the
 * same cave — which is the line ARCH.md draws and the reason juice is safe to
 * pile on as thickly as the frame budget allows.
 */

/** How long a full-strength shake lasts. Levels scale the amplitude, not this. */
const SHAKE_SECONDS = 0.32;
const SHAKE_PX = 14;
/** GDD section 3.2: a crystal flash is 80 ms. */
const FLASH_SECONDS = 0.08;
const RING_SECONDS = 0.34;
const RINGS = 12;

export class Juice {
  /** Seconds of simulation still frozen. */
  private stop = 0;
  /** Seconds of slow motion left, and how slow. */
  private slow = 0;
  private shakeT = 0;
  private shakeAmp = 0;
  private flashT = 0;
  private readonly flash: THREE.Mesh;
  private readonly flashMat: THREE.MeshBasicMaterial;

  private readonly rings: THREE.Mesh[] = [];
  private readonly ringT: number[] = [];
  private next = 0;

  constructor(private readonly stage: Scene, parent: THREE.Object3D) {
    // A quad hung in front of the camera. Additive, so a flash brightens the
    // scene rather than painting over it.
    const geo = new THREE.PlaneGeometry(T.W * 1.2, T.H * 1.2);
    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.flash = new THREE.Mesh(geo, this.flashMat);
    this.flash.renderOrder = 100;
    this.flash.frustumCulled = false;
    parent.add(this.flash);

    const ringGeo = new THREE.RingGeometry(0.8, 1, 24);
    for (let i = 0; i < RINGS; i++) {
      const m = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthTest: false,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      m.visible = false;
      m.renderOrder = 50;
      m.frustumCulled = false;
      parent.add(m);
      this.rings.push(m);
      this.ringT.push(0);
    }
  }

  /** Freeze everything for a moment. GDD: 30-60 ms on a hard break. */
  hitStop(kind: keyof typeof T.JUICE.hitStopMs): void {
    const ms = T.JUICE.hitStopMs[kind];
    if (ms > 0) this.stop = Math.max(this.stop, ms / 1000);
  }

  /** 0 for soil, 1 for rock, 2 for crystal and dynamite. */
  shake(level: number): void {
    const amp = T.JUICE.shake[Math.min(level, T.JUICE.shake.length - 1)];
    if (amp <= 0) return;
    // A bigger shake replaces a smaller one; they do not stack into nausea.
    if (amp >= this.shakeAmp || this.shakeT <= 0) {
      this.shakeAmp = amp;
      this.shakeT = SHAKE_SECONDS;
    }
  }

  burst(colour: number): void {
    this.flashMat.color.setHex(colour);
    this.flashT = FLASH_SECONDS;
  }

  /** An expanding circle where something valuable came apart. */
  ring(x: number, y: number, colour: number): void {
    const i = this.next++ % RINGS;
    const m = this.rings[i];
    (m.material as THREE.MeshBasicMaterial).color.setHex(colour);
    m.position.set(Scene.x(x), Scene.y(y), Scene.PLAY_PLANE);
    m.visible = true;
    this.ringT[i] = RING_SECONDS;
  }

  slowMo(seconds: number = T.JUICE.slowMoS): void {
    this.slow = Math.max(this.slow, seconds);
  }

  /**
   * How fast time should run this frame, and how much of it to skip.
   * Returns the multiplier the game loop should apply to real elapsed time.
   */
  timeScale(): number {
    if (this.stop > 0) return 0;
    return this.slow > 0 ? 0.35 : 1;
  }

  update(dt: number): void {
    if (this.stop > 0) this.stop -= dt;
    if (this.slow > 0) this.slow -= dt;

    if (this.flashT > 0) {
      this.flashT -= dt;
      this.flashMat.opacity = Math.max(0, this.flashT / FLASH_SECONDS) * 0.55;
    } else if (this.flashMat.opacity !== 0) {
      this.flashMat.opacity = 0;
    }

    for (let i = 0; i < RINGS; i++) {
      if (this.ringT[i] <= 0) continue;
      this.ringT[i] -= dt;
      const k = Math.max(0, this.ringT[i] / RING_SECONDS);
      const m = this.rings[i];
      if (k <= 0) {
        m.visible = false;
        continue;
      }
      m.scale.setScalar(6 + (1 - k) * 70);
      (m.material as THREE.MeshBasicMaterial).opacity = k * 0.7;
    }

    if (this.shakeT > 0) this.shakeT -= dt;
  }

  /**
   * Offset the camera and pin the flash quad to it.
   *
   * The shake moves the CAMERA, never the world: shaking the world would move
   * blocks away from where the grid says they are, which is the one thing
   * ARCH.md section 2 will not allow.
   */
  applyTo(camY: number): void {
    const cam = this.stage.camera;
    if (this.shakeT > 0) {
      const k = (this.shakeT / SHAKE_SECONDS) * this.shakeAmp * SHAKE_PX;
      cam.position.x = (Math.random() * 2 - 1) * k;
      cam.position.y += (Math.random() * 2 - 1) * k;
    } else if (cam.position.x !== 0) {
      cam.position.x = 0;
    }
    this.flash.position.set(cam.position.x, cam.position.y, Scene.PLAY_PLANE + 400);
    void camY;
  }
}
