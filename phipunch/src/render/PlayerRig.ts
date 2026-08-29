import * as THREE from 'three';
import { character } from '@/config/characters';
import type { Limb, PunchMove } from '@/config/skills';

/**
 * The fighter, as a jointed figure rather than a stack of boxes.
 *
 * The old player was four slabs and two gloves that slid outward on a strike.
 * That is enough to tell you a punch happened and not enough to tell you WHICH
 * punch — which mattered the moment the game grew a move list, because a knee
 * that looks like a jab is not a knee.
 *
 * So the body is a small skeleton: shoulders, elbows, hips and knees are real
 * pivots, and a move is a set of rotations rather than a translation. That is
 * also the cheapest possible answer to the one thing `docs/RESEARCH.md` says
 * the benchmark beats us on — variety of reaction — because five moves through
 * one rig costs five sets of numbers, not five models.
 *
 * Everything is built around the origin at the feet, so the group can be
 * dropped straight onto the floor line.
 */

const SKIN = 0xd7a374;

/** A limb segment that pivots at its top. */
class Joint {
  readonly group = new THREE.Group();
  readonly child: THREE.Group | null;

  constructor(
    parent: THREE.Object3D,
    at: [number, number, number],
    size: [number, number, number],
    mat: THREE.Material,
    childAt?: [number, number, number]
  ) {
    this.group.position.set(...at);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    // Hang the segment below the pivot, which is what makes rotation look like
    // a limb swinging rather than a box spinning about its middle.
    mesh.position.y = -size[1] / 2;
    mesh.castShadow = true;
    this.group.add(mesh);
    parent.add(this.group);

    if (childAt) {
      this.child = new THREE.Group();
      this.child.position.set(...childAt);
      this.group.add(this.child);
    } else {
      this.child = null;
    }
  }
}

export class PlayerRig {
  readonly root = new THREE.Group();

  private readonly torso: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly band: THREE.Mesh;

  /** [left, right] — index 0 is the -1 side. */
  private readonly shoulders: Joint[] = [];
  private readonly forearms: Joint[] = [];
  private readonly gloves: THREE.Mesh[] = [];
  private readonly hipJoints: Joint[] = [];
  private readonly shins: Joint[] = [];
  private readonly feet: THREE.Mesh[] = [];
  /** The thing in the character's hands, when they have one. */
  private readonly tool: THREE.Mesh;

  private skinMat: THREE.MeshLambertMaterial;
  private kitMat: THREE.MeshLambertMaterial;

  constructor(parent: THREE.Object3D) {
    this.skinMat = new THREE.MeshLambertMaterial({ color: SKIN, flatShading: true });
    this.kitMat = new THREE.MeshLambertMaterial({ color: 0xe53935, flatShading: true });

    const box = (w: number, h: number, d: number, mat: THREE.Material, y: number): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.y = y;
      m.castShadow = true;
      this.root.add(m);
      return m;
    };

    box(26, 20, 20, this.kitMat, 26); // shorts, static
    this.torso = box(28, 30, 21, this.skinMat, 51);
    this.head = box(20, 20, 19, this.skinMat, 76);
    this.band = box(23, 6, 21, this.kitMat, 87);

    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      // shoulder → upper arm, with the elbow pivot hanging off it
      const shoulder = new Joint(this.root, [side * 17, 62, 2], [10, 20, 10], this.skinMat, [0, -20, 0]);
      const fore = new Joint(shoulder.child!, [0, 0, 0], [9, 18, 9], this.skinMat, [0, -18, 0]);
      const glove = new THREE.Mesh(new THREE.BoxGeometry(14, 14, 14), this.kitMat);
      glove.castShadow = true;
      fore.child!.add(glove);

      // hip → thigh → shin → foot
      const hip = new Joint(this.root, [side * 8, 26, 0], [12, 20, 12], this.skinMat, [0, -20, 0]);
      const shin = new Joint(hip.child!, [0, 0, 0], [11, 18, 11], this.skinMat, [0, -18, 0]);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 18), this.kitMat);
      foot.position.set(0, -2, 3);
      foot.castShadow = true;
      shin.child!.add(foot);

      this.shoulders.push(shoulder);
      this.forearms.push(fore);
      this.gloves.push(glove);
      this.hipJoints.push(hip);
      this.shins.push(shin);
      this.feet.push(foot);
    }

    // Held in the right hand and hidden unless the character carries something.
    this.tool = new THREE.Mesh(new THREE.BoxGeometry(10, 34, 10), this.kitMat);
    this.tool.position.set(0, -14, 4);
    this.tool.castShadow = true;
    this.tool.visible = false;
    this.forearms[1].child!.add(this.tool);

    parent.add(this.root);
    this.idle(0);
  }

  /** Colour and equip the rig for a character. */
  apply(key: string): void {
    const c = character(key);
    this.skinMat.color.setHex(c.col);
    this.kitMat.color.setHex(c.accent);

    // Who carries what. The shapes are crude on purpose — at 90 logical pixels
    // tall the read is "long thing" versus "round thing", not the object.
    const held: Record<string, [number, number, number] | null> = {
      boxer: null,
      panvendor: [26, 8, 26], // a wok, flat and wide
      shaman: [7, 46, 7], // a staff
      likay: null,
      guard: [8, 30, 8], // a torch
      slingkid: [16, 14, 5], // a slingshot
    };
    const size = held[key] ?? null;
    this.tool.visible = size !== null;
    if (size) {
      this.tool.geometry.dispose();
      this.tool.geometry = new THREE.BoxGeometry(...size);
      this.tool.position.set(0, -size[1] / 2 - 4, 4);
    }
  }

  /** Flash the whole figure white — invulnerability, without going missing. */
  setFlash(on: number): void {
    this.skinMat.emissive.setScalar(on);
    this.kitMat.emissive.setScalar(on);
  }

  /**
   * The resting stance: a slow breath and a light bounce.
   *
   * A fighter that stands perfectly still between strikes reads as a paused
   * game, so idle is never actually still.
   */
  idle(time: number): void {
    const breath = Math.sin(time * 2.1);
    this.torso.position.y = 51 + breath * 0.8;
    this.head.position.y = 76 + breath * 1.1;
    this.band.position.y = 87 + breath * 1.1;

    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      // Guard up, elbows in — the hands live near the chin, which is where a
      // punch has to come from if it is going to look like one.
      this.shoulders[i].group.rotation.set(0.15 + breath * 0.05, 0, side * -0.5);
      this.forearms[i].group.rotation.set(0, 0, side * -1.5);
      this.hipJoints[i].group.rotation.set(0, 0, side * 0.06);
      this.shins[i].group.rotation.set(0, 0, side * -0.04);
      this.gloves[i].scale.setScalar(1);
    }
  }

  /**
   * Throw a move.
   *
   * `t` runs 1 → 0 across the strike. The pose is driven off a single
   * ease-in-out so every move shares the same snap, and the limbs each move
   * differently — which is the whole point of having a move list.
   */
  strike(move: PunchMove, side: -1 | 1, t: number, time: number): void {
    this.idle(time);
    const i = side < 0 ? 0 : 1;
    const other = 1 - i;
    // 0 at rest, 1 at full extension, back to 0.
    const swing = Math.sin(Math.max(0, Math.min(1, t)) * Math.PI);
    const s = side;

    // The whole body turns into it. Without this the limb looks detached.
    this.root.rotation.y = -s * swing * 0.35 * move.commit;
    this.torso.rotation.y = -s * swing * 0.3;
    this.head.rotation.y = -s * swing * 0.2;

    const limb: Limb = move.limb;

    if (limb === 'fist' || limb === 'palm' || limb === 'tool') {
      // Straight out from the shoulder, elbow unfolding as it goes.
      this.shoulders[i].group.rotation.z = s * (-0.5 + swing * (limb === 'tool' ? 2.4 : 2.0));
      this.shoulders[i].group.rotation.x = 0.15 - swing * (limb === 'tool' ? 0.9 : 0.5);
      this.forearms[i].group.rotation.z = s * (-1.5 + swing * 1.4);
      this.gloves[i].scale.setScalar(1 + swing * 0.35);
      // The other hand pulls back — that counter-rotation is most of what makes
      // a punch look thrown rather than extended.
      this.shoulders[other].group.rotation.z = -s * (0.5 + swing * 0.35);
    } else if (limb === 'elbow') {
      /*
       * Elbow up and driven across.
       *
       * The camera looks straight down -Z, so anything animated on the X axis
       * moves into the screen and foreshortens to nothing. The first version of
       * this move did exactly that and read as "arm folded, standing still".
       * Everything here is in the XY plane the camera can actually see: the
       * elbow lifts above the shoulder line and swings out sideways with the
       * forearm shut against it.
       */
      this.shoulders[i].group.rotation.z = s * (-0.5 + swing * 2.3);
      this.shoulders[i].group.rotation.x = 0.15 - swing * 0.3;
      this.forearms[i].group.rotation.z = s * (-1.5 - swing * 1.1);
      this.gloves[i].scale.setScalar(1);
      this.torso.rotation.z = -s * swing * 0.25;
      this.shoulders[other].group.rotation.z = -s * (0.5 + swing * 0.5);
    } else if (limb === 'knee') {
      /*
       * The knee drives UP, not forward — same reason as the elbow. A knee
       * thrown along Z is a knee the player never sees.
       */
      this.hipJoints[i].group.rotation.z = s * (0.06 + swing * 1.7);
      this.hipJoints[i].group.rotation.x = -swing * 0.5;
      // Shin folded hard against the thigh, which is what makes it a knee and
      // not a raised leg.
      this.shins[i].group.rotation.z = s * swing * 1.5;
      this.shins[i].group.rotation.x = swing * 0.6;
      // The body folds over it and the arms pull down, the way they do on a
      // real knee — the pull is where the power comes from.
      this.torso.rotation.z = -s * swing * 0.4;
      this.head.rotation.z = -s * swing * 0.3;
      for (const j of [0, 1]) {
        this.shoulders[j].group.rotation.z = (j === i ? s : -s) * (0.5 + swing * 0.9);
        this.shoulders[j].group.rotation.x = 0.15 + swing * 0.6;
      }
      this.root.position.y = swing * 8;
    } else if (limb === 'foot') {
      // A roundhouse: the hip swings the whole leg through, shin trailing.
      this.hipJoints[i].group.rotation.x = -swing * 1.2;
      this.hipJoints[i].group.rotation.z = s * (0.06 + swing * 1.5);
      this.shins[i].group.rotation.z = s * swing * 0.5;
      this.shins[i].group.rotation.x = swing * 0.5;
      this.torso.rotation.z = -s * swing * 0.3;
      this.shoulders[other].group.rotation.z = -s * (0.5 + swing * 1.1);
      this.root.position.y = swing * 4;
    }
  }

  /** Reset the transforms an animation moves that idle does not. */
  rest(): void {
    this.root.rotation.y = 0;
    this.root.position.y = 0;
    this.torso.rotation.set(0, 0, 0);
    this.head.rotation.set(0, 0, 0);
  }

  /** Stagger: the price of a whiff, and it has to look like one. */
  stagger(amount: number, side: -1 | 1, time: number): void {
    this.idle(time);
    this.root.rotation.z = side * amount * 0.22;
    this.root.rotation.y = side * amount * 0.5;
    this.root.position.y = -amount * 4;
    this.head.rotation.z = -side * amount * 0.3;
    for (const j of [0, 1]) this.shoulders[j].group.rotation.z += side * amount * 0.5;
  }

  setPosition(x: number, y: number, z: number): void {
    this.root.position.set(x, y + this.root.position.y, z);
  }
}
