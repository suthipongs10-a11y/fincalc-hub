import * as THREE from 'three';
import type { Scene as SceneCfg } from '@/config/stages';
import { FIELD } from '@/config/tuning';

/**
 * The camera, the lights and the room the fight happens in.
 *
 * The one rule that everything else depends on: **the play plane projects 1:1**.
 * The camera looks straight down -Z with no tilt, and sits exactly
 * `(H/2) / tan(fov/2)` away, which makes one logical pixel at z = 0 into one
 * CSS pixel on screen. That is what lets `core/` speak in the prototype's
 * numbers — a 72px strike box is 72px — while the picture is still genuinely 3D.
 *
 * The 3D comes from depth instead of from tilt: the ground runs away from the
 * camera, the fighters are solid boxes with real thickness, and the scenery
 * sits at a range of z. Tilting the camera would look 3D too, and would quietly
 * make the strike box on screen a different size from the strike box in the
 * simulation, which is the sort of bug that gets blamed on "feel".
 */

const FOV = 50;

export class Scene {
  /** Distance from the camera to the play plane. Everything gameplay is here. */
  static readonly DIST = FIELD.H / 2 / Math.tan((FOV / 2) * (Math.PI / 180));
  static readonly PLAY_PLANE = 0;
  /** World Y of the ground the fighters stand on. */
  static readonly FLOOR = FIELD.H / 2 - FIELD.GROUND;

  /** Logical (side, distance) to world X. */
  static x(side: number, dist: number): number {
    return side * dist;
  }

  /** Logical screen-space Y (0 at the top, as in the prototype) to world Y. */
  static y(screenY: number): number {
    return FIELD.H / 2 - screenY;
  }

  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  /** Everything that moves lives under here, so the shake can move all of it. */
  readonly world = new THREE.Group();

  private readonly key: THREE.DirectionalLight;
  private readonly ambient: THREE.AmbientLight;
  private readonly rim: THREE.DirectionalLight;
  private ground!: THREE.Mesh;
  private sky!: THREE.Mesh;
  private backdrop = new THREE.Group();
  private zones: THREE.Mesh[] = [];

  /** Set false on a slow device; CLAUDE.md §3 requires the escape hatch. */
  shadowsOn = true;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 10, 4000);
    this.camera.position.set(0, 0, Scene.DIST);
    this.camera.lookAt(0, 0, 0);

    this.scene.add(this.world);

    // Low fill on purpose: a high ambient flattens flat-shaded boxes into
    // silhouettes of one value, which is exactly the complaint this game
    // cannot afford — a ghost has to be readable in half a second.
    this.ambient = new THREE.AmbientLight(0xffffff, 0.42);
    this.scene.add(this.ambient);

    // One shadow-casting key light, angled so the fighters throw a shadow
    // toward the camera and the ground reads as a floor rather than a backdrop.
    this.key = new THREE.DirectionalLight(0xffffff, 2.1);
    this.key.position.set(180, 520, 340);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    const s = this.key.shadow.camera as THREE.OrthographicCamera;
    s.left = -400;
    s.right = 400;
    s.top = 400;
    s.bottom = -400;
    s.near = 10;
    s.far = 1400;
    this.scene.add(this.key);
    this.scene.add(this.key.target);

    // A cold counter-light from behind, which is what stops a flat-shaded
    // figure from turning into a silhouette against a dark stage.
    this.rim = new THREE.DirectionalLight(0x88aaff, 0.9);
    this.rim.position.set(-260, 180, -300);
    this.scene.add(this.rim);

    this.buildSky();
    this.buildGround();
    this.buildZones();
    this.world.add(this.backdrop);
  }

  /**
   * A graded sky, from one plane and a set of vertex colours.
   *
   * A flat background colour leaves the top third of a portrait screen as a
   * single dead block, which is most of what made the first build look empty.
   * CLAUDE.md §2 rules out textures, so the gradient is per-vertex on a plane
   * with a few rows — which costs one draw call and two triangles per row, and
   * looks like a sky at dusk rather than like a wall.
   */
  private buildSky(): void {
    const ROWS = 6;
    const geo = new THREE.PlaneGeometry(1, 1, 1, ROWS);
    geo.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3)
    );
    this.sky = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, depthWrite: false, fog: false })
    );
    // Behind everything, and big enough to cover the frustum out there.
    const z = -2600;
    const d = Scene.DIST - z;
    this.sky.position.set(0, 0, z);
    this.sky.scale.set((d / Scene.DIST) * FIELD.W * 4, (d / Scene.DIST) * FIELD.H * 1.2, 1);
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
  }

  /** Repaint the sky ramp: darker overhead, warmer down at the horizon. */
  private paintSky(cfg: SceneCfg): void {
    const geo = this.sky.geometry;
    const pos = geo.attributes.position;
    const col = geo.attributes.color as THREE.BufferAttribute;
    const top = new THREE.Color(cfg.fog);
    const horizon = new THREE.Color(cfg.sky).lerp(new THREE.Color(cfg.light), 0.28);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      // The plane runs -0.5..0.5 in y before scaling.
      const t = pos.getY(i) + 0.5;
      c.copy(horizon).lerp(top, Math.pow(t, 0.75));
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  private buildGround(): void {
    /*
     * A long slab running away from the camera.
     *
     * How far it runs TOWARD the camera is the part that is easy to get wrong.
     * With a level camera, a floor below eye level converges on the horizon at
     * screen centre, and wherever the slab stops, the screen below that point
     * is empty background. The first version ended just in front of the play
     * plane and left the bottom quarter of the frame as bare sky.
     *
     * The floor leaves the bottom of the frame at distance
     * `|FLOOR| * DIST / (H/2)` from the camera, so the slab has to reach past
     * that — hence the near edge well in front of z = 0.
     */
    const nearExit = Math.abs(Scene.FLOOR) * (Scene.DIST / (FIELD.H / 2));
    const near = Scene.DIST - nearExit + 120;
    const far = -1700;
    const depth = near - far;
    const geo = new THREE.BoxGeometry(FIELD.W * 6, 40, depth);
    const mat = new THREE.MeshLambertMaterial({ color: 0x4a3728, flatShading: true });
    this.ground = new THREE.Mesh(geo, mat);
    this.ground.position.set(0, Scene.FLOOR - 20, near - depth / 2);
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
  }

  /**
   * The strike box, painted on the floor.
   *
   * The prototype draws it, and it is not decoration: the one rule a new player
   * has to learn is that a tap only lands on something already inside the box,
   * and a game that keeps that rule invisible reads as unresponsive. Drawing it
   * on the ground rather than as an overlay means it grows when the elephant
   * does, so a mount that changes your reach shows you it changed your reach.
   */
  private buildZones(): void {
    const geo = new THREE.PlaneGeometry(1, 1);
    for (const side of [-1, 1]) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd23f,
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
      });
      const pad = new THREE.Mesh(geo, mat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(0, Scene.FLOOR + 1, 0);
      this.zones.push(pad);
      this.scene.add(pad);
      void side;
    }
  }

  /**
   * Resize the pads to the reach the simulation will actually use this frame.
   * `pulse` brightens them on the beat, so the floor keeps time with the band.
   */
  setZones(left: number, right: number, pulse: number): void {
    const depth = 150;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const reach = i === 0 ? left : right;
      const pad = this.zones[i];
      pad.scale.set(reach, depth, 1);
      pad.position.set((side * reach) / 2, Scene.FLOOR + 1, 0);
      (pad.material as THREE.MeshBasicMaterial).opacity = 0.1 + pulse * 0.09;
    }
  }

  /** Repaint for a scene. Called on every stage change. */
  applyScene(cfg: SceneCfg): void {
    this.scene.background = new THREE.Color(cfg.fog);
    this.paintSky(cfg);
    this.scene.fog = new THREE.Fog(cfg.fog, Scene.DIST * 0.9, Scene.DIST * 3.4);
    (this.ground.material as THREE.MeshLambertMaterial).color.setHex(cfg.ground);
    this.key.color.setHex(cfg.light);
    this.buildBackdrop(cfg);
  }

  /**
   * The scenery: a temple fair, seen from inside it.
   *
   * The first version was a field of dark boxes and it read as a city skyline
   * at night — technically depth, dramatically nothing. What makes a fairground
   * legible is not detail, it is the three things it always has: lit stalls
   * with roofs at ground level, strings of lanterns overhead, and something
   * tall in the middle distance. All three are here, and all three are the same
   * few boxes at different depths.
   *
   * Everything is instanced. Forty-odd separate meshes back here would spend
   * most of a fifty-call budget before a single ghost was drawn.
   */
  private buildBackdrop(cfg: SceneCfg): void {
    this.backdrop.clear();
    const rand = mulberry(cfg.index * 7717);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const tint = new THREE.Color(cfg.ground);

    /*
     * Stalls. A body and a roof, the roof a touch wider and canted, which is
     * the whole difference between "market stall" and "concrete block". They
     * are lit, so the eye reads them as part of the same world as the fighters
     * rather than as a painted flat.
     */
    const STALLS = 22;
    const bodies = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshLambertMaterial({ flatShading: true }),
      STALLS
    );
    const roofs = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshLambertMaterial({ flatShading: true }),
      STALLS
    );
    for (const m of [bodies, roofs]) {
      m.frustumCulled = false;
      m.userData.backdrop = true;
      m.receiveShadow = true;
    }

    for (let i = 0; i < STALLS; i++) {
      // Depth in bands rather than uniformly, so the crowd has rows.
      const band = i % 4;
      const z = -220 - band * 240 - rand() * 160;
      // Keep the middle clear: the fight happens there and the eye must not be
      // asked to separate a ghost from a stall directly behind it.
      const clear = 150 + -z * 0.12;
      const x = (rand() < 0.5 ? -1 : 1) * (clear + rand() * (300 + -z * 0.5));
      const w = 90 + rand() * 90;
      const h = 90 + rand() * 70;

      dummy.position.set(x, Scene.FLOOR + h / 2, z);
      dummy.scale.set(w, h, 70 + rand() * 50);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bodies.setMatrixAt(i, dummy.matrix);
      col.copy(tint).multiplyScalar(0.75 + rand() * 0.5);
      bodies.setColorAt(i, col);

      dummy.position.set(x, Scene.FLOOR + h + 12, z);
      dummy.scale.set(w * 1.22, 26, (70 + rand() * 50) * 1.3);
      dummy.rotation.set(0, 0, (rand() * 2 - 1) * 0.06);
      dummy.updateMatrix();
      roofs.setMatrixAt(i, dummy.matrix);
      // Awnings are the warm note in the scene; they carry the stage's light
      // colour so each scene's fair is a different colour of fair.
      col.setHex(cfg.light).multiplyScalar(0.5 + rand() * 0.35);
      roofs.setColorAt(i, col);
    }
    this.backdrop.add(bodies, roofs);

    /*
     * Something tall behind everything: a pagoda in the fair, a tree line in
     * the graveyard, a gate in hell. One silhouette, stepped, so it reads as
     * built rather than as a wall.
     */
    const TIERS = 7;
    const tower = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshLambertMaterial({ flatShading: true }),
      TIERS * 2
    );
    tower.frustumCulled = false;
    tower.userData.backdrop = true;
    // Two of them, and neither in the middle. A tall stepped silhouette dead
    // centre sits directly behind the fighter and turns every read of the
    // middle of the screen into a figure-ground problem.
    const towers = [
      { x: -340, z: -1250, scale: 1 },
      { x: 430, z: -1600, scale: 0.72 },
    ];
    towers.forEach((tw, t) => {
      for (let i = 0; i < TIERS; i++) {
        const w = (210 - i * 28) * tw.scale;
        dummy.position.set(tw.x, Scene.FLOOR + (40 + i * 62) * tw.scale, tw.z);
        dummy.scale.set(w, (i === TIERS - 1 ? 120 : 58) * tw.scale, w * 0.7);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        tower.setMatrixAt(t * TIERS + i, dummy.matrix);
        col.copy(tint).multiplyScalar(0.6 + i * 0.06);
        tower.setColorAt(t * TIERS + i, col);
      }
    });
    this.backdrop.add(tower);

    /*
     * Lantern strings.
     *
     * Hung from a wire rather than floating, because a lantern with nothing
     * holding it up is the single clearest way to tell a viewer that a scene
     * was assembled by a program. The wire is one long thin box per row; the
     * lanterns hang off it at intervals, unlit so they read as light sources.
     */
    const ROWS = 4;
    const PER_ROW = 9;
    const wires = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 2, 2),
      new THREE.MeshBasicMaterial({ color: 0x1a1520 }),
      ROWS
    );
    const lamps = new THREE.InstancedMesh(
      new THREE.BoxGeometry(20, 26, 20),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      ROWS * PER_ROW
    );
    const cords = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2, 1, 2),
      new THREE.MeshBasicMaterial({ color: 0x1a1520 }),
      ROWS * PER_ROW
    );
    for (const m of [wires, lamps, cords]) {
      m.frustumCulled = false;
      m.userData.backdrop = true;
    }

    const palette = [0xff5252, 0xffd23f, 0x4fc3f7, 0xff8a80, 0xa78bfa];
    let lamp = 0;
    for (let r = 0; r < ROWS; r++) {
      const z = -180 - r * 300;
      const y = 150 + r * 46;
      const span = 900 + -z * 1.1;

      dummy.position.set(0, y, z);
      dummy.scale.set(span, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      wires.setMatrixAt(r, dummy.matrix);

      for (let i = 0; i < PER_ROW; i++) {
        const x = (i / (PER_ROW - 1) - 0.5) * span;
        // A slack wire sags, and the lanterns hang lower toward the middle.
        const sag = Math.cos((i / (PER_ROW - 1) - 0.5) * Math.PI) * 18;
        const drop = 26 + rand() * 16;

        dummy.position.set(x, y - sag - drop / 2, z);
        dummy.scale.set(1, drop, 1);
        dummy.updateMatrix();
        cords.setMatrixAt(lamp, dummy.matrix);

        dummy.position.set(x, y - sag - drop - 13, z);
        dummy.scale.setScalar(0.85 + rand() * 0.5);
        dummy.updateMatrix();
        lamps.setMatrixAt(lamp, dummy.matrix);
        col.setHex(palette[(i + r) % palette.length]);
        lamps.setColorAt(lamp, col);
        lamp++;
      }
    }
    this.backdrop.add(wires, cords, lamps);
  }

  /** Turn the shadow map off wholesale, for the fps guard in CLAUDE.md §3. */
  setShadows(on: boolean): void {
    this.shadowsOn = on;
    this.renderer.shadowMap.enabled = on;
    this.key.castShadow = on;
  }

  resize(): void {
    // The canvas fills the window; the projection stays keyed to the logical
    // height so the 1:1 rule survives every aspect ratio.
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Widening the view must not change the vertical scale, or the strike box
    // stops being 72 px. Height stays authoritative; width just shows more room.
    this.camera.fov = FOV;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** For the debug overlay. */
  stats(): { calls: number; tris: number } {
    const info = this.renderer.info.render;
    return { calls: info.calls, tris: info.triangles };
  }
}

/** A tiny deterministic generator, so a scene's scenery is the same every time. */
function mulberry(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
