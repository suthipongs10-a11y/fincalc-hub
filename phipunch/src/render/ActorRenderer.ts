import * as THREE from 'three';
import type { Shape } from '@/config/enemies';
import { character } from '@/config/characters';
import { FIELD, T } from '@/config/tuning';
import type { Arena } from '@/core/Arena';
import { Scene } from './Scene';
import { buildMountShapes, buildShapes } from './shapes';

/**
 * Everyone on the field: ghosts, furniture, thrown things, and the fighter.
 *
 * Ghosts go through one InstancedMesh per silhouette, so the whole cast costs
 * nine draw calls however many of them turn up. The player and the animal under
 * them are the exception — there is only ever one of each, and they need to be
 * posed rather than placed, so they are built as real meshes.
 *
 * Everything is drawn on the play plane at z = 0, where the projection is 1:1.
 * A ghost nudged toward the camera would grow, and a player judging a strike by
 * whether something looks inside the box would be judging the wrong thing.
 */

/**
 * What the renderer needs to know about a boss.
 *
 * Declared here rather than imported from `core/Boss` so that the dependency
 * keeps running one way: render reads core's shape, core never learns that a
 * renderer exists.
 */
export interface BossView {
  cfg: { w: number; h: number; col: number; accent: number };
  state: string;
  timer: number;
  tellLen: number;
  tellSide: number;
  phase: number;
  flash: number;
  dead: boolean;
}

/** How far behind the play plane a boss stands, and how much bigger it reads. */
const BOSS_DEPTH = 240;
const BOSS_PRESENCE = 1.55;

const MAX_PER_SHAPE = 28;
const MAX_PROJECTILES = 16;

/** The five kinds of furniture, which between them cover all twelve obstacles. */
type Prop = 'box' | 'slab' | 'lamp' | 'panel' | 'cloud';

const PROP_OF: Record<string, Prop> = {
  wall: 'box',
  rubble: 'box',
  stall: 'box',
  cart: 'box',
  mud: 'slab',
  caltrop: 'slab',
  gong: 'panel',
  fire: 'cloud',
  smoke: 'cloud',
  cloth: 'panel',
  mirror: 'panel',
  lantern: 'lamp',
  firecracker: 'lamp',
};

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, parent: THREE.Object3D) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.frustumCulled = false;
  m.castShadow = true;
  m.receiveShadow = false;
  m.count = 0;
  parent.add(m);
  return m;
}

export class ActorRenderer {
  private readonly ghosts = new Map<Shape, THREE.InstancedMesh>();
  private readonly props = new Map<Prop, THREE.InstancedMesh>();
  private readonly shots: THREE.InstancedMesh;

  private readonly player = new THREE.Group();
  private readonly fists: THREE.Mesh[] = [];
  private readonly body: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly mountShapes: Record<string, THREE.BufferGeometry>;
  private mountMesh: THREE.Mesh;
  private mountKey = '';
  /** The boss, when there is one. Built from the same silhouettes as the cast. */
  private readonly bossMesh: THREE.Mesh;
  private readonly bossArm: THREE.Mesh;

  private readonly dummy = new THREE.Object3D();
  private readonly col = new THREE.Color();

  /** Live instances after the last sync, for the debug overlay. */
  used = 0;

  constructor(parent: THREE.Object3D) {
    const ghostMat = new THREE.MeshLambertMaterial({ flatShading: true });
    for (const [shape, geo] of Object.entries(buildShapes())) {
      this.ghosts.set(shape as Shape, instanced(geo, ghostMat, MAX_PER_SHAPE, parent));
    }

    const propMat = new THREE.MeshLambertMaterial({ flatShading: true });
    // A cloud is the one thing that must not be solid: smoke and fire read as
    // volume only if you can see the lane through them.
    const airyMat = new THREE.MeshLambertMaterial({
      flatShading: true,
      transparent: true,
      opacity: 0.62,
    });
    const propGeo: Record<Prop, THREE.BufferGeometry> = {
      box: new THREE.BoxGeometry(1, 1, 1),
      slab: new THREE.BoxGeometry(1, 1, 1.4),
      lamp: new THREE.BoxGeometry(1, 1, 1),
      panel: new THREE.BoxGeometry(1, 1, 0.18),
      cloud: new THREE.DodecahedronGeometry(0.6, 0),
    };
    for (const p of Object.keys(propGeo) as Prop[]) {
      const mesh = instanced(propGeo[p], p === 'cloud' ? airyMat : propMat, 16, parent);
      if (p === 'cloud') mesh.castShadow = false;
      this.props.set(p, mesh);
    }

    this.shots = instanced(
      new THREE.DodecahedronGeometry(9, 0),
      new THREE.MeshLambertMaterial({ flatShading: true }),
      MAX_PROJECTILES,
      parent
    );

    // --- the fighter ---------------------------------------------------------
    const skin = new THREE.MeshLambertMaterial({ color: 0xd7a374, flatShading: true });
    const kit = new THREE.MeshLambertMaterial({ color: 0xe53935, flatShading: true });
    this.body = new THREE.Mesh(new THREE.BoxGeometry(26, 34, 20), skin);
    this.body.position.y = 41;
    this.head = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 18), skin);
    this.head.position.y = 68;
    const shorts = new THREE.Mesh(new THREE.BoxGeometry(28, 22, 22), kit);
    shorts.position.y = 14;
    const band = new THREE.Mesh(new THREE.BoxGeometry(22, 5, 20), kit);
    band.position.y = 79;
    for (const m of [this.body, this.head, shorts, band]) {
      m.castShadow = true;
      this.player.add(m);
    }
    // One glove per side, parked at the hip and thrown by `poseArms`.
    for (const side of [-1, 1]) {
      const fist = new THREE.Mesh(new THREE.BoxGeometry(15, 15, 15), kit);
      fist.position.set(side * 20, 44, 6);
      fist.castShadow = true;
      this.fists.push(fist);
      this.player.add(fist);
    }
    parent.add(this.player);

    const bossShapes = buildShapes();
    this.bossMesh = new THREE.Mesh(
      bossShapes.armour,
      new THREE.MeshLambertMaterial({ flatShading: true })
    );
    this.bossMesh.castShadow = true;
    this.bossMesh.visible = false;
    parent.add(this.bossMesh);
    /*
     * The telegraph, as a separate object.
     *
     * A boss whose tell is a colour change is a boss nobody reads at a glance.
     * This is a slab that swings out to the side the move is aimed at, well
     * before the window opens — the shape of the tell IS the information, so it
     * gets its own geometry rather than an animation curve on the body.
     */
    this.bossArm = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshLambertMaterial({ flatShading: true })
    );
    this.bossArm.castShadow = true;
    this.bossArm.visible = false;
    parent.add(this.bossArm);

    this.mountShapes = buildMountShapes();
    this.mountMesh = new THREE.Mesh(
      this.mountShapes.buffalo,
      new THREE.MeshLambertMaterial({ flatShading: true })
    );
    this.mountMesh.castShadow = true;
    this.mountMesh.visible = false;
    parent.add(this.mountMesh);
  }

  /** Colour the fighter for the chosen character. */
  applyCharacter(key: string): void {
    const c = character(key);
    (this.body.material as THREE.MeshLambertMaterial).color.setHex(c.col);
    (this.head.material as THREE.MeshLambertMaterial).color.setHex(c.col);
    for (const f of this.fists) (f.material as THREE.MeshLambertMaterial).color.setHex(c.accent);
  }

  /**
   * Draw the boss and its telegraph.
   *
   * Colour carries the state, and it is chosen so the two states that matter
   * are the two that look least alike: the tell is the boss's own colour, and
   * the open window is bright gold. A player who learns nothing else learns
   * "gold means now".
   */
  syncBoss(boss: BossView | null, time: number): void {
    if (!boss || boss.dead) {
      this.bossMesh.visible = false;
      this.bossArm.visible = false;
      return;
    }
    const cfg = boss.cfg;
    this.bossMesh.visible = true;
    // It breathes, so a boss between moves does not look like a statue.
    const breath = Math.sin(time * 2.2) * 3;
    /*
     * Set back from the play plane, and enlarged to pay for it.
     *
     * With a level camera, a figure further away has its FEET higher up the
     * screen — so standing the boss well behind the plane puts it above and
     * behind the fighter instead of inside them, which is the composition this
     * kind of fight has always used. The scale compensates for the perspective
     * shrink and then some, because a boss that is merely the player's height
     * is not a boss.
     */
    const z = Scene.PLAY_PLANE - BOSS_DEPTH;
    const perspective = (Scene.DIST + BOSS_DEPTH) / Scene.DIST;
    const size = cfg.h * perspective * BOSS_PRESENCE;
    this.bossMesh.position.set(0, Scene.FLOOR + breath, z);
    this.bossMesh.scale.setScalar(size);
    const body = this.bossMesh.material as THREE.MeshLambertMaterial;
    body.color.setHex(cfg.col);
    if (boss.flash > 0) body.color.lerp(WHITE, 0.7);
    // Phase is written on the body: the fight visibly changes gear.
    body.color.lerp(ANGRY_C, (boss.phase - 1) * 0.16);

    const telling = boss.state === 'tell' || boss.state === 'window';
    this.bossArm.visible = telling;
    if (telling) {
      const open = boss.state === 'window';
      // The arm rises through the tell and is fully out when the window opens.
      const reach = open ? 1 : 1 - Math.max(0, Math.min(1, boss.timer / Math.max(0.01, boss.tellLen)));
      const armScale = perspective * BOSS_PRESENCE;
      // Measured off the drawn body rather than off the config width, or the
      // arm floats in space next to a boss it is supposed to belong to.
      const x = boss.tellSide * (size * 0.32 + reach * 52);
      this.bossArm.position.set(x, Scene.FLOOR + size * 0.6 + breath, z);
      this.bossArm.scale.set((34 + reach * 52) * armScale, 26 * armScale, 26);
      const mat = this.bossArm.material as THREE.MeshLambertMaterial;
      mat.color.setHex(open ? 0xffd23f : cfg.accent);
      mat.emissive.setScalar(open ? 0.35 + Math.sin(time * 22) * 0.2 : 0);
    }
  }

  sync(arena: Arena, time: number): void {
    const counts = new Map<THREE.InstancedMesh, number>();
    for (const m of this.ghosts.values()) counts.set(m, 0);
    for (const m of this.props.values()) counts.set(m, 0);

    this.syncGhosts(arena, time, counts);
    this.syncProps(arena, time, counts);
    this.syncShots(arena);
    this.syncPlayer(arena, time);

    this.used = 0;
    for (const [mesh, n] of counts) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.used += n;
    }
  }

  private syncGhosts(arena: Arena, time: number, counts: Map<THREE.InstancedMesh, number>): void {
    for (const e of arena.enemies) {
      const mesh = this.ghosts.get(e.kind.shape);
      if (!mesh) continue;
      const n = counts.get(mesh) ?? 0;
      if (n >= MAX_PER_SHAPE) continue;

      const x = Scene.x(e.side, e.x);
      let y = Scene.FLOOR;
      let tilt = 0;

      if (e.dead) {
        // A ragdoll arc, from the velocity the simulation gave it. It flies
        // away from the player, which is the direction the punch went.
        const t = e.deadT;
        y = Scene.FLOOR - (e.vy * t + 900 * t * t) * -1;
        y = Scene.FLOOR + Math.max(-40, -(e.vy * t) - 700 * t * t);
        tilt = e.rot * t;
      } else if (e.kind.fly) {
        y = Scene.FLOOR + 54 + Math.sin(time * 6 + e.ph) * 6;
      } else {
        // A walk cycle from nothing but a bob, tied to distance travelled so a
        // slow ghost plods and a fast one scurries.
        y = Scene.FLOOR + Math.abs(Math.sin(e.x * 0.09 + e.ph)) * 3;
      }

      this.dummy.position.set(x, y, Scene.PLAY_PLANE);
      this.dummy.rotation.set(0, e.side > 0 ? Math.PI : 0, tilt);
      this.dummy.scale.setScalar(e.kind.h);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(n, this.dummy.matrix);

      this.col.setHex(e.kind.col);
      if (e.hurt > 0) this.col.lerp(WHITE, 0.75);
      if (e.hidden) this.col.multiplyScalar(0.35);
      if (e.illusion) this.col.lerp(CYAN, 0.4);
      if (e.dead) this.col.multiplyScalar(Math.max(0.2, 1 - e.deadT));
      mesh.setColorAt(n, this.col);
      counts.set(mesh, n + 1);
    }
  }

  private syncProps(arena: Arena, time: number, counts: Map<THREE.InstancedMesh, number>): void {
    for (const o of arena.obstacles) {
      const prop = PROP_OF[o.kind.rule];
      const mesh = this.props.get(prop);
      if (!mesh) continue;
      const n = counts.get(mesh) ?? 0;
      if (n >= 16) continue;

      const x = Scene.x(o.side, o.x);
      let y = Scene.FLOOR + o.kind.h / 2;
      let scaleY = o.kind.h;

      if (o.kind.family === 'falling') {
        // Falls from above the frame down to head height.
        y = Scene.FLOOR + 260 - o.fall * 200;
      }
      if (prop === 'slab') y = Scene.FLOOR + 4;
      if (o.dead) {
        // Furniture does not ragdoll; it drops and fades.
        y -= o.deadT * 60;
        scaleY *= Math.max(0, 1 - o.deadT * 1.4);
      }

      this.dummy.position.set(x, y, Scene.PLAY_PLANE);
      this.dummy.rotation.set(0, 0, o.kind.rule === 'cart' ? -time * 3 * o.side : 0);
      this.dummy.scale.set(o.kind.w, Math.max(0.01, scaleY), o.kind.w * 0.8);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(n, this.dummy.matrix);

      this.col.setHex(o.kind.col);
      // A hazard that is off is not a threat, and has to look like it.
      if (o.kind.family === 'hazard' && !o.on) this.col.multiplyScalar(0.4);
      if (o.kind.family === 'hazard' && o.on) this.col.lerp(WHITE, 0.15 + Math.sin(time * 9) * 0.12);
      mesh.setColorAt(n, this.col);
      counts.set(mesh, n + 1);
    }
  }

  private syncShots(arena: Arena): void {
    let n = 0;
    for (const p of arena.projectiles) {
      if (p.dead || n >= MAX_PROJECTILES) continue;
      this.dummy.position.set(Scene.x(p.side, p.x), Scene.FLOOR + 46, Scene.PLAY_PLANE);
      this.dummy.rotation.set(p.x * 0.05, p.x * 0.04, 0);
      this.dummy.scale.setScalar(p.returned ? 1.35 : 1);
      this.dummy.updateMatrix();
      this.shots.setMatrixAt(n, this.dummy.matrix);
      this.col.setHex(p.col);
      if (p.returned) this.col.lerp(WHITE, 0.4);
      this.shots.setColorAt(n, this.col);
      n++;
    }
    this.shots.count = n;
    this.shots.instanceMatrix.needsUpdate = true;
    if (this.shots.instanceColor) this.shots.instanceColor.needsUpdate = true;
  }

  private syncPlayer(arena: Arena, time: number): void {
    const mounted = arena.mounted;
    const cfg = arena.mountKind;

    // Riding lifts the fighter onto the animal's back. It is done here rather
    // than in core because it is purely how it looks: the strike box does not
    // move when you climb on a buffalo, only the reach rule does.
    const lift = mounted ? cfg.h * 0.82 : 0;

    let y = Scene.FLOOR + lift;
    // Landing a punch dips the whole body a little; a whiff staggers it.
    if (arena.atkT > 0) y -= 3;
    if (arena.stun > 0) y -= 5;

    this.player.position.set(0, y, Scene.PLAY_PLANE);
    // Face the side that was last struck, and lean into it.
    const lean = arena.atkT > 0 ? arena.atkSide * 0.16 : Math.sin(time * 2) * 0.02;
    this.player.rotation.set(0, 0, -lean);
    // Blink out for a frame or two while invulnerable, but never for long: the
    // one thing the player is steering must not go missing.
    const flashing = arena.inv > 0 && Math.floor(arena.inv * 14) % 2 === 0;
    const flash = flashing ? 0.9 : 0;
    (this.body.material as THREE.MeshLambertMaterial).emissive.setScalar(flash);
    (this.head.material as THREE.MeshLambertMaterial).emissive.setScalar(flash);

    this.poseArms(arena, time);

    this.mountMesh.visible = mounted;
    if (mounted) {
      if (this.mountKey !== cfg.key) {
        this.mountKey = cfg.key;
        this.mountMesh.geometry = this.mountShapes[cfg.key] ?? this.mountShapes.buffalo;
        (this.mountMesh.material as THREE.MeshLambertMaterial).color.setHex(cfg.col);
      }
      // A gallop: the animal rises and falls, and the rider goes with it.
      const gait = Math.abs(Math.sin(time * 7)) * 4;
      this.mountMesh.position.set(0, Scene.FLOOR + gait, Scene.PLAY_PLANE);
      this.mountMesh.scale.setScalar(cfg.h);
      this.mountMesh.rotation.set(0, arena.atkSide > 0 ? Math.PI : 0, 0);
      this.player.position.y += gait;
    }
  }

  /**
   * Throw the glove on the side that was struck.
   *
   * The reach of the punch is drawn from the real strike range, so what the
   * player sees a fist cover is what the simulation will actually hit. Getting
   * that wrong is how a game earns "the hitbox is off".
   */
  private poseArms(arena: Arena, time: number): void {
    const t = Math.max(0, arena.atkT) / 0.14;
    for (let i = 0; i < this.fists.length; i++) {
      const side = i === 0 ? -1 : 1;
      const fist = this.fists[i];
      const throwing = arena.atkT > 0 && arena.atkSide === side;
      const reach = throwing ? Math.sin(t * Math.PI) * arena.rangeOn(side as -1 | 1) * 0.62 : 0;
      fist.position.set(side * (20 + reach), 44 + (throwing ? 6 : Math.sin(time * 2 + i) * 1.5), 6);
      fist.scale.setScalar(throwing ? 1.25 : 1);
    }
  }

  /** Where the strike box edges are, for the guide the HUD draws. */
  static edge(arena: Arena, side: -1 | 1): number {
    return Scene.x(side, arena.rangeOn(side));
  }

  /** Logical field height, exposed so the UI can size itself the same way. */
  static get fieldHeight(): number {
    return FIELD.H;
  }

  /** The strike window in seconds, for the tutorial text. */
  static get missStun(): number {
    return T.MISS_STUN;
  }
}

const WHITE = new THREE.Color(0xffffff);
const CYAN = new THREE.Color(0x67e8f9);
const ANGRY_C = new THREE.Color(0xff2d55);
