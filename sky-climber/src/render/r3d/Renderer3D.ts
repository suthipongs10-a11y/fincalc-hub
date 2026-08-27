import * as THREE from 'three';
import { EXTRA, FLIGHT, T } from '@/config/tuning';
import { BIOMES, biomeIndexAt, type DecorKind } from '@/config/biomes';
import { ASH_LEDGE_ID } from '@/sim/levelgen';
import { createTrace, traceJump } from '@/sim/aim';
import { launch } from '@/sim/physics';
import { windBandKind, windBandStrength } from '@/sim/wind';
import { mix, shade } from '@kit/core/colour';
import type { World } from '@/sim/world';
import type { BurstKind, Renderer } from '@/render/Renderer';
import { Stage } from '@/render/r3d/stage';
import { Pool } from '@/render/r3d/pool';
import {
  BOX,
  GEM,
  PEAK,
  PLANE,
  ROCK,
  SPHERE,
  disposeMaterials,
  flatMat,
  makeEnemy,
  makePickup,
  makePlatform,
  makePlayer,
  makeSpring,
  mat,
  paintEnemy,
  paintPickup,
  paintPlatform,
  setSpring,
  type PlayerModel,
} from '@/render/r3d/models';

/** Slab dimensions. Depth is what turns a 2D line into something to stand on. */
const SLAB_H = 18;
const SLAB_D = 92;

/** How far behind the play plane the sky sits. */
const SKY_Z = -1400;

/** Height of the repeating backdrop band, in world px. */
const RIDGE_SPAN = 1500;

/**
 * The depth every gameplay-relevant thing is drawn at.
 *
 * Not a style choice — a correctness one. The camera is placed so that at z=0
 * the projection is exactly 1:1: a point 300 world units above the camera's eye
 * lands 300 logical pixels above the middle of the screen, measured. Move
 * something toward the camera and perspective pushes it further from the screen
 * centre, so a marker at z=26 is drawn up to 10px HIGHER than the player will
 * ever be drawn at the same world height.
 *
 * That is what made the trajectory guide lie: the arc was drawn at z=26 while
 * the player flew at z=0, so every jump appeared to fall short of its own
 * guide, and appeared to fall further short the higher it went. Anything the
 * player is meant to compare against their own position — the guide, the charge
 * ring, the magnet reach — belongs on this plane and nowhere else.
 */
const PLAY_PLANE = 0;

/**
 * Where a slab's body sits relative to the play plane.
 *
 * Platforms are pushed BACK so their front face — the lit lip the player reads
 * as "the thing I land on" — lands exactly on the play plane, with the body
 * receding behind it. Centring the slab on the plane instead puts that lip
 * `SLAB_D/2` nearer the camera, where perspective draws it up to 18px higher
 * than the height the player will actually reach. Aiming at a lip drawn above
 * its own landing height is indistinguishable from a jump that falls short.
 */
const SLAB_BACK = -SLAB_D / 2;

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  spin: number;
  color: number;
}

interface Palette {
  sky0: number;
  sky1: number;
  fog: number;
  top: number;
  enemy: number;
  side: number;
  accent: number;
  trajectory: number;
  decor: DecorKind;
}

/**
 * The 3D renderer.
 *
 * Same contract as the 2.5D one, same simulation, same numbers — only the
 * drawing changes. Gameplay is authored on a flat 360x640 plane and that does
 * not move here: the camera looks straight down the Z axis at that plane from a
 * distance chosen so exactly 360x640 world units fill the screen. Everything
 * gained is depth *around* the play plane — slabs you stand on rather than
 * lines, a character with a back to it, a sky with real distance — and nothing
 * is gained that would change which jumps are possible.
 *
 * Every readability cue the 2.5D renderer earned is reproduced here, because
 * each one answers a question the player has to answer in a fraction of a
 * second: is that platform about to crumble, does it move, can I stomp that,
 * how much charge do I have, how close is the lava. Losing any of them to make
 * the picture prettier would be a downgrade wearing an upgrade's clothes.
 */
export class Renderer3D implements Renderer {
  private stage: Stage;
  private world3 = new THREE.Group();
  private skyGroup = new THREE.Group();

  private platforms: Pool<THREE.Mesh>;
  private ghosts: Pool<THREE.LineSegments>;
  private springs: Pool<THREE.Group>;
  private enemyPools = new Map<string, Pool<THREE.Group>>();
  private pickups: Pool<THREE.Mesh>;
  private boxes: Pool<THREE.Group>;
  private fireballs: Pool<THREE.Mesh>;
  private dots: Pool<THREE.Mesh>;
  private ringDots: Pool<THREE.Mesh>;
  private motes: Pool<THREE.Mesh>;
  private gusts: Pool<THREE.Mesh>;
  private embers: Pool<THREE.Mesh>;
  private bubbles: Pool<THREE.Mesh>;
  private particlePool: Pool<THREE.Mesh>;
  private ridges: Pool<THREE.Mesh>;

  private player: PlayerModel;
  private playerShadow: THREE.Mesh;
  private magnetRing: THREE.Mesh;
  private lava: THREE.Mesh;
  private lavaCrust: THREE.Mesh;
  private lavaGlow: THREE.PointLight;
  private sky: THREE.Mesh;
  private skyTex: THREE.CanvasTexture;
  private skyCanvas: HTMLCanvasElement;
  private flashPlane: THREE.Mesh;
  private dangerPlane: THREE.Mesh;
  private dangerTex: THREE.CanvasTexture;

  private key: THREE.DirectionalLight;
  private ambient: THREE.HemisphereLight;

  private particles: Particle[] = [];
  private trace = createTrace();
  private camY = 0;
  private a = 0;
  private lastTime = 0;
  private squash = 0;
  private flash = 0;
  private flashColor = 0xffffff;
  private kick = 0;
  private lastSkyKey = '';

  constructor(scene: Phaser.Scene, playerColor = 0xf2b880) {
    const host = scene.game.canvas as HTMLCanvasElement;
    this.stage = new Stage(host);
    const s = this.stage.scene;
    s.add(this.world3, this.skyGroup);

    // --- lighting ---------------------------------------------------------
    // A key and a hemisphere fill, no shadow map. Gameplay is one plane, so
    // shadows land almost entirely on platform TOPS, which a camera looking
    // straight ahead barely sees: measured, they bought no visible depth for
    // real frame cost. Form comes from the light split and stepped faces.
    this.ambient = new THREE.HemisphereLight(0xbcd8ff, 0x2a2140, 1.5);
    this.key = new THREE.DirectionalLight(0xfff4e0, 2.3);
    s.add(this.ambient, this.key, this.key.target);

    // --- sky --------------------------------------------------------------
    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = 4;
    this.skyCanvas.height = 256;
    this.skyTex = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTex.colorSpace = THREE.SRGBColorSpace;
    this.sky = new THREE.Mesh(
      new THREE.PlaneGeometry(2600, 3000),
      new THREE.MeshBasicMaterial({ map: this.skyTex, depthWrite: false, fog: false })
    );
    this.sky.position.z = SKY_Z;
    this.skyGroup.add(this.sky);
    this.ridges = new Pool(this.skyGroup, () => new THREE.Mesh(PEAK, flatMat(0x101a33)));

    // --- entities ---------------------------------------------------------
    this.platforms = new Pool(this.world3, makePlatform);
    this.springs = new Pool(this.world3, makeSpring);
    this.ghosts = new Pool(this.world3, () => {
      const geo = new THREE.EdgesGeometry(BOX);
      const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.35 }));
      return m;
    });
    this.pickups = new Pool(this.world3, makePickup);
    this.boxes = new Pool(this.world3, () => {
      const g = new THREE.Group();
      const cube = new THREE.Mesh(BOX, mat(0xe6a23c, { emissive: 0x3a2400 }));
      cube.name = 'cube';
      cube.scale.setScalar(22);
      // A mark on the face, so a box that still holds something says so.
      const mark = new THREE.Mesh(BOX, mat(0x3a2a12));
      mark.name = 'mark';
      mark.scale.set(7, 7, 2);
      mark.position.z = 11;
      g.add(cube, mark);
      return g;
    });
    this.fireballs = new Pool(this.world3, () => {
      const m = new THREE.Mesh(SPHERE, mat(0xff6b35, { emissive: 0x902000 }));
      m.scale.setScalar(11);
      return m;
    });
    // Guides sit ON the play plane and draw over whatever is in front of them.
    // Depth is turned off rather than the mesh being nudged toward the camera:
    // see PLAY_PLANE below for why a nudge is not a free way to win a z-fight.
    this.dots = new Pool(this.world3, () => this.overlayDot(0xfff3b0, 0x776600, 10));
    this.ringDots = new Pool(this.world3, () => this.overlayDot(0x8ef0c8, 0x2a6650, 11));
    this.motes = new Pool(this.world3, () => new THREE.Mesh(SPHERE, mat(0xe8fbff, { emissive: 0x64dfdf })));
    this.gusts = new Pool(this.world3, () => {
      const m = new THREE.Mesh(BOX, mat(0x9bb1ff));
      const mm = m.material as THREE.MeshLambertMaterial;
      mm.transparent = true;
      mm.opacity = 0.16;
      return m;
    });
    this.embers = new Pool(this.world3, () => new THREE.Mesh(BOX, mat(0xff8c42, { emissive: 0xff5a00 })));
    this.bubbles = new Pool(this.world3, () => new THREE.Mesh(ROCK, mat(0xffb03a, { emissive: 0xff6a00 })));
    this.particlePool = new Pool(this.world3, () => new THREE.Mesh(BOX, mat(0xffffff)));

    // --- player -----------------------------------------------------------
    this.player = makePlayer(playerColor);
    this.world3.add(this.player.group);

    // Contact shadow. Only drawn when the player is standing on something, so
    // it grounds the character without inventing a floor that is not there.
    this.playerShadow = new THREE.Mesh(
      PLANE,
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false, fog: false })
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.visible = false;
    this.world3.add(this.playerShadow);

    // Magnet reach, so the pull radius is learnable rather than guessed at.
    this.magnetRing = new THREE.Mesh(
      new THREE.RingGeometry(EXTRA.magnetRadius * 0.70, EXTRA.magnetRadius * 0.74, 48),
      new THREE.MeshBasicMaterial({ color: 0xef476f, transparent: true, opacity: 0.3, side: THREE.DoubleSide, fog: false })
    );
    this.magnetRing.visible = false;
    this.world3.add(this.magnetRing);

    // --- lava -------------------------------------------------------------
    // A solid mass, not a plane. A horizontal plane at the lava line is seen
    // edge-on by a camera that looks straight ahead and all but disappears;
    // what the player has to see is a wall of it climbing the screen.
    // Faces, not one colour. A camera looking straight ahead sees a horizontal
    // surface below it at a grazing angle, which fills a large part of the
    // screen — so whatever colour the TOP face carries is what the lava reads
    // as. A single bright fill turned the bottom third of the screen into flat
    // yellow sand; the molten surface has to be the deep end of the range and
    // the bright crust has to be a line, not a field.
    this.lava = new THREE.Mesh(BOX, [
      mat(0x8f1e00, { emissive: 0x4a0c00, flat: false }),
      mat(0x8f1e00, { emissive: 0x4a0c00, flat: false }),
      mat(0xe0450d, { emissive: 0x8a1f00, flat: false }), // molten surface
      mat(0x3a0a00, { flat: false }),
      mat(0xb52f05, { emissive: 0x6a1400, flat: false }), // the wall that rises
      mat(0x8f1e00, { emissive: 0x4a0c00, flat: false }),
    ]);
    this.lava.scale.set(900, 1400, 700);
    this.world3.add(this.lava);
    // The crust: a bright lip along the near edge only, where the surface turns
    // into the wall. One line does more for reading the lava's height than any
    // amount of fill, exactly as the lit lip does for a platform.
    this.lavaCrust = new THREE.Mesh(BOX, mat(0xffb03a, { emissive: 0xff7a00, flat: false }));
    this.lavaCrust.scale.set(900, 9, 14);
    this.world3.add(this.lavaCrust);
    this.lavaGlow = new THREE.PointLight(0xff6a2a, 3.2, 900, 1.6);
    this.world3.add(this.lavaGlow);

    // --- camera-attached overlays ----------------------------------------
    this.flashPlane = this.overlay(0xffffff, 0);
    this.flashPlane.scale.set(1.3, 2.4, 1);

    // Danger vignette: a red gradient rising from the bottom edge as the lava
    // closes. Bottom only — a band across the top would sit behind the HUD and
    // read as grime rather than as a warning.
    this.dangerTex = new THREE.CanvasTexture(this.makeDangerCanvas());
    this.dangerPlane = this.overlay(0xffffff, 0);
    (this.dangerPlane.material as THREE.MeshBasicMaterial).map = this.dangerTex;
    this.dangerPlane.scale.set(1.3, 2.4, 1);

    this.stage.camera.add(this.flashPlane, this.dangerPlane);
    s.add(this.stage.camera);
  }

  /**
   * A marker that draws on the play plane, over anything in front of it.
   *
   * Guides have to be BOTH on the play plane and visible over the platforms
   * they cross, and those two pull in opposite directions: the obvious way to
   * win the z-fight is to move the marker toward the camera, which is exactly
   * the bug this replaces. Turning depth testing off buys the same visibility
   * for free and leaves the geometry where the maths says it belongs.
   */
  private overlayDot(color: number, emissive: number, order: number): THREE.Mesh {
    const m = new THREE.Mesh(SPHERE, mat(color, { emissive }));
    m.renderOrder = order;
    return m;
  }

  private overlay(color: number, opacity: number): THREE.Mesh {
    const m = new THREE.Mesh(
      PLANE,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, fog: false })
    );
    m.position.z = -1.2;
    m.renderOrder = 999;
    m.visible = false;
    return m;
  }

  private makeDangerCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, c.height);
      g.addColorStop(0, 'rgba(255,32,0,0)');
      g.addColorStop(0.55, 'rgba(255,32,0,0)');
      g.addColorStop(1, 'rgba(255,40,0,0.85)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, c.width, c.height);
    }
    return c;
  }

  // ---------------------------------------------------------------- effects

  emit(kind: BurstKind, x: number, y: number, accent = 0xffd166): void {
    const spec: Record<BurstKind, { n: number; speed: number; color: number; life: number }> = {
      land: { n: 8, speed: 90, color: 0xffffff, life: 0.4 },
      stomp: { n: 14, speed: 150, color: accent, life: 0.55 },
      coin: { n: 6, speed: 110, color: 0xffd166, life: 0.45 },
      wall: { n: 6, speed: 100, color: accent, life: 0.35 },
      power: { n: 18, speed: 165, color: accent, life: 0.7 },
      hurt: { n: 12, speed: 130, color: 0xff4d6d, life: 0.5 },
    };
    const cfg = spec[kind];
    for (let i = 0; i < cfg.n; i++) {
      const ang = (i / cfg.n) * Math.PI * 2 + Math.random();
      const sp = cfg.speed * (0.55 + Math.random() * 0.7);
      this.particles.push({
        x, y, z: 0,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp + 40,
        vz: (Math.random() - 0.5) * sp * 0.7,
        life: cfg.life,
        max: cfg.life,
        spin: (Math.random() - 0.5) * 12,
        color: cfg.color,
      });
    }
    // Capped so a long stomp chain cannot grow the array without bound.
    if (this.particles.length > 320) this.particles.splice(0, this.particles.length - 320);
  }

  land(impact: number): void {
    this.squash = Math.min(1, impact);
  }

  screenFlash(color: number, strength = 0.35): void {
    this.flash = Math.max(this.flash, strength);
    this.flashColor = color;
  }

  shake(intensity: number): void {
    this.kick = Math.max(this.kick, intensity);
  }

  accentAt(metres: number): number {
    return this.palette(metres).accent;
  }

  setPlayerColor(color: number): void {
    this.player.recolour(color);
  }

  // ------------------------------------------------------------------ frame

  draw(world: World, timeMs: number): void {
    const t = timeMs / 1000;
    const dt = this.lastTime ? Math.min(0.05, t - this.lastTime) : 0;
    this.lastTime = t;
    this.a = world.alpha;
    this.camY = this.ip(world.prevCamY, world.camY);
    this.stage.sync();

    const pal = this.palette(world.maxMetres);
    this.applyPalette(pal);

    // Shake decays fast and is applied to the camera, not the world, so nothing
    // in the scene has to know it is happening.
    this.kick = Math.max(0, this.kick - dt * 26);
    const jx = this.kick > 0 ? (Math.random() - 0.5) * this.kick * 0.9 : 0;
    const jy = this.kick > 0 ? (Math.random() - 0.5) * this.kick * 0.9 : 0;

    const eye = this.camY + T.H / 2;
    this.stage.camera.position.set(jx, eye + jy, Stage.DIST);
    this.stage.camera.lookAt(jx, eye + jy, 0);

    // The key light travels with the camera so shading stays consistent as the
    // world scrolls; a fixed light would slide across every slab on the way up.
    this.key.position.set(-320, eye + 620, 700);
    this.key.target.position.set(0, eye, 0);
    this.key.target.updateMatrixWorld();

    this.drawSky(pal, t);
    this.drawWind(world);
    this.drawPlatforms(world, pal, t);
    this.drawBoxes(world, t);
    this.drawPickups(world, t);
    this.drawEnemies(world, pal, t);
    this.drawFireballs(world);
    this.drawPlayer(world, t, dt);
    this.drawLava(world, t, dt);
    this.drawTrajectory(world, pal, t);
    this.stepParticles(dt);

    // Flash decays fast: it is punctuation, not lighting.
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.6);
    const fm = this.flashPlane.material as THREE.MeshBasicMaterial;
    fm.opacity = this.flash;
    fm.color.setHex(this.flashColor);
    this.flashPlane.visible = this.flash > 0.001;

    this.stage.render();
  }

  resize(): void {
    this.stage.sync();
  }

  destroy(): void {
    for (const pool of [
      this.platforms, this.ghosts, this.springs, this.pickups, this.boxes,
      this.fireballs, this.dots, this.ringDots, this.motes, this.gusts,
      this.embers, this.bubbles, this.particlePool, this.ridges,
    ]) {
      (pool as Pool<THREE.Object3D>).dispose();
    }
    for (const pool of this.enemyPools.values()) pool.dispose();
    this.enemyPools.clear();
    this.particles = [];
    this.skyTex.dispose();
    this.dangerTex.dispose();
    for (const m of [this.sky, this.playerShadow, this.magnetRing, this.flashPlane, this.dangerPlane]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    for (const m of this.guideMats.values()) m.dispose();
    this.guideMats.clear();
    disposeMaterials();
    this.stage.destroy();
  }

  // ------------------------------------------------------------------ parts

  private drawSky(pal: Palette, t: number): void {
    // The whole backdrop rides with the camera, so the gradient never slides
    // off and the ranges only have to express their motion RELATIVE to it.
    this.skyGroup.position.y = this.camY + T.H / 2;

    // Backdrop colour is pulled almost all the way to the sky it sits in.
    //
    // This is a gameplay constraint, not a taste one. A first attempt drew dark
    // slabs at platform-ish contrast and they read as platforms — in a game
    // about judging whether a jump reaches, anything that looks landable and is
    // not is worse than having no backdrop at all. Low contrast plus a
    // silhouette that is never a slab is what keeps the two families apart.
    // Unlit and close to the sky it sits in. Two ranges, two depths.
    const near = flatMat(mix(pal.sky1, pal.fog, 0.34));
    const far = flatMat(mix(pal.sky1, pal.fog, 0.17));

    // Shape follows the biome, so the sky above the clouds is not the same sky
    // as the one over the forest.
    const geo = pal.decor === 'clouds' ? SPHERE : pal.decor === 'rocks' ? ROCK : pal.decor === 'stars' ? GEM : PEAK;
    const starry = pal.decor === 'stars';

    this.ridges.begin();
    for (let i = 0; i < (starry ? 26 : 11); i++) {
      const m = this.ridges.claim();
      m.geometry = geo;
      const isFar = i % 2 === 0;
      m.material = starry ? flatMat(0xdfe8ff) : isFar ? far : near;

      const depth = isFar ? 0.08 : 0.22;
      const baseY = (i * 211) % RIDGE_SPAN;
      const w = starry ? 7 + ((i * 31) % 8) : isFar ? 300 + ((i * 97) % 220) : 210 + ((i * 61) % 150);
      const h = starry ? w : isFar ? 150 + ((i * 53) % 110) : 110 + ((i * 71) % 90);
      m.scale.set(w, h, w);
      m.rotation.y = pal.decor === 'hills' ? Math.PI / 4 : t * 0.05 * (i % 3);

      const span = RIDGE_SPAN;
      m.position.set(
        -620 + ((i * 313) % 1240) + Math.sin(t * 0.09 + baseY) * 14,
        (((baseY - this.camY * depth) % span) + span) % span - span * 0.42,
        isFar ? SKY_Z + 60 : SKY_Z + 340
      );
    }
    this.ridges.end();
  }

  private drawPlatforms(world: World, pal: Palette, t: number): void {
    this.platforms.begin();
    this.ghosts.begin();
    this.springs.begin();
    this.embers.begin();
    const top = this.camY + T.H + 120;
    const bottom = this.camY - 160;
    const p0 = world.player;

    for (const p of world.platforms) {
      if (p.y > top || p.y < bottom) continue;
      // `p.x` is the platform's LEFT edge — the simulation puts a landing
      // player at `p.x + p.w / 2` — while a box mesh is positioned by its
      // CENTRE. Feeding one to the other draws every platform half a width to
      // the left of where it can actually be stood on.
      const cx = this.ip(p.px, p.x) + p.w / 2 - T.W / 2;

      if (p.gone) {
        // Ghost outline: says both where it was and that it is coming back. A
        // platform that simply vanished would look like a hole in the level.
        const g = this.ghosts.claim();
        g.scale.set(p.w, SLAB_H, SLAB_D);
        g.position.set(cx, p.y - SLAB_H / 2, SLAB_BACK);
        (g.material as THREE.LineBasicMaterial).color.setHex(pal.top);
        continue;
      }

      const mesh = this.platforms.claim();

      if (p.id === ASH_LEDGE_ID) {
        // The crust on the lava. Deliberately not in the biome palette: a
        // full-width slab that looked like ground would invite standing on it,
        // and standing on it is exactly what the lava punishes.
        paintPlatform(mesh, 0x2b1410, 0x54302a);
        mesh.scale.set(p.w, SLAB_H, SLAB_D);
        mesh.position.set(cx + this.wobble(t), p.y - SLAB_H / 2, SLAB_BACK);
        mesh.rotation.z = 0;
        for (let i = 0; i < 9; i++) {
          const e = this.embers.claim();
          e.scale.set(2.6, 9, 2.6);
          e.position.set(-170 + i * 42 + Math.sin(t * 0.6 + i) * 8, p.y - 5, PLAY_PLANE + 2);
          (e.material as THREE.MeshLambertMaterial).opacity = 1;
        }
        continue;
      }

      // Moving platforms read as a different material, so a mover is never a
      // surprise the player only discovers after committing to the jump.
      let topC = p.vx !== 0 ? shade(pal.top, 1.18) : pal.top;
      let sideC = p.vx !== 0 ? shade(pal.side, 1.12) : pal.side;
      let shift = 0;

      if (p.crumble > 0) {
        // Darkened from the start so it is identifiable BEFORE it is stood on,
        // then shaking and reddening as the countdown runs out.
        topC = shade(topC, 0.82);
        sideC = shade(sideC, 0.78);
        if (p.crumbling) {
          const left = Math.max(0, p.crumble / EXTRA.crumbleTime);
          shift = Math.sin(t * 42) * (1 - left) * 2.6;
          topC = mix(topC, 0xff6b6b, (1 - left) * 0.6);
          sideC = mix(sideC, 0xb03030, (1 - left) * 0.6);
        }
      }

      paintPlatform(mesh, topC, sideC);
      mesh.scale.set(p.w, SLAB_H, SLAB_D);
      mesh.position.set(cx + shift, p.y - SLAB_H / 2, SLAB_BACK);
      mesh.rotation.z = p.crumbling ? Math.sin(t * 33) * 0.02 : 0;

      if (p.hasSpring) {
        const s = this.springs.claim();
        const squashed = p0.standingOn === p.id && p0.onGround;
        setSpring(s, squashed ? 1 : 0);
        s.position.set(cx + shift, p.y, PLAY_PLANE);
      }
    }

    this.platforms.end();
    this.ghosts.end();
    this.springs.end();
    // Embers are shared with the lava, so they are closed there, not here.
  }

  /** Tiny drift so the ash ledge is never perfectly still. */
  private wobble(t: number): number {
    return Math.sin(t * 0.8) * 1.5;
  }

  private drawBoxes(world: World, t: number): void {
    this.boxes.begin();
    for (const b of world.boxes) {
      if (b.y > this.camY + T.H + 60 || b.y < this.camY - 60) continue;
      const g = this.boxes.claim();
      const cube = g.getObjectByName('cube') as THREE.Mesh;
      const mark = g.getObjectByName('mark') as THREE.Mesh;
      cube.material = mat(b.used ? 0x6b5e4a : 0xe6a23c, { emissive: b.used ? 0x000000 : 0x3a2400 });
      mark.visible = !b.used;
      g.position.set(b.x - T.W / 2, b.y + (b.used ? 0 : Math.sin(t * 2 + b.id) * 2), 0);
      g.rotation.y = b.used ? 0 : Math.sin(t * 1.4 + b.id) * 0.25;
    }
    this.boxes.end();
  }

  private drawPickups(world: World, t: number): void {
    this.pickups.begin();
    const top = this.camY + T.H + 80;
    for (const it of world.pickups) {
      if (it.taken || it.y > top || it.y < this.camY - 80) continue;
      const mesh = this.pickups.claim();
      paintPickup(mesh, it.kind);
      mesh.scale.setScalar(20);
      mesh.position.set(it.x - T.W / 2, it.y + Math.sin(t * 3 + it.phase) * 4, 0);
      mesh.rotation.y = t * 1.8 + it.phase;
      mesh.rotation.x = Math.sin(t + it.phase) * 0.25;
    }
    this.pickups.end();
  }

  private enemyPool(kind: string): Pool<THREE.Group> {
    let pool = this.enemyPools.get(kind);
    if (!pool) {
      pool = new Pool(this.world3, () => makeEnemy(kind as never));
      this.enemyPools.set(kind, pool);
    }
    return pool;
  }

  private drawEnemies(world: World, pal: Palette, t: number): void {
    for (const pool of this.enemyPools.values()) pool.begin();
    const top = this.camY + T.H + 80;
    for (const e of world.enemies) {
      if (!e.alive || e.y > top || e.y < this.camY - 80) continue;
      const g = this.enemyPool(e.kind).claim();
      // A lit bomb and a telegraphing enemy both flash: the player has to read
      // "about to hurt you" without reading anything else on the screen.
      const hot = e.fuse >= 0 || e.telegraph > 0;
      paintEnemy(g, hot && Math.sin(t * 30) > 0 ? 0xff4d4d : e.unstompable ? shade(pal.enemy, 1.5) : pal.enemy);
      g.position.set(this.ip(e.px, e.x) - T.W / 2, this.ip(e.py, e.y), 0);
      g.scale.set(e.w / 16, e.h / 14, 1);
      g.rotation.y = e.vx >= 0 ? 0.35 : -0.35;
      if (e.kind === 'flyer') {
        const flap = Math.sin(t * 14) * 0.8;
        const wl = g.getObjectByName('wingL');
        const wr = g.getObjectByName('wingR');
        if (wl) wl.rotation.z = flap;
        if (wr) wr.rotation.z = -flap;
      }
      if (e.kind === 'bomb') {
        const fuse = g.getObjectByName('fuse');
        if (fuse) fuse.scale.setScalar(e.fuse >= 0 ? 5 + Math.sin(t * 40) * 2 : 5);
      }
    }
    for (const pool of this.enemyPools.values()) pool.end();
  }

  private drawFireballs(world: World): void {
    this.fireballs.begin();
    for (const f of world.fireballs) {
      if (!f.alive) continue;
      const mesh = this.fireballs.claim();
      mesh.position.set(this.ip(f.px, f.x) - T.W / 2, this.ip(f.py, f.y), 0);
    }
    this.fireballs.end();
  }

  private drawPlayer(world: World, t: number, dt: number): void {
    const p = world.player;
    const g = this.player.group;
    const px = this.ip(p.px, p.x) - T.W / 2;
    const py = this.ip(p.py, p.y);
    g.position.set(px, py, 0);

    // Turn to face travel rather than snapping, so a direction change reads.
    const want = p.facing === 1 ? 0.5 : -0.5;
    g.rotation.y += (want - g.rotation.y) * Math.min(1, dt * 12);

    // Squash on landing, stretch while rising: the whole feel of the jump.
    this.squash = Math.max(0, this.squash - dt * 4.5);
    const rise = Math.max(-1, Math.min(1, p.vy / 700));
    const sx = 1 + this.squash * 0.35 - rise * 0.12;
    const sy = 1 - this.squash * 0.4 + rise * 0.18;
    const grow = 0.82 + p.level * 0.09;
    g.scale.set(sx * grow, sy * grow, sx * grow);

    // Invincibility flickers, but never all the way out: a player who cannot
    // see themselves cannot aim, and aiming is the whole game.
    g.visible = p.invuln <= 0 || Math.floor(t * 12) % 2 === 0;

    // The power tints rather than replaces, so the chosen skin survives it.
    this.player.tint(
      p.orb > 0 ? 0xfff0a0 : p.power === 'chili' ? 0xff9060 : p.power === 'feather' ? 0x9fe8e0 : -1
    );

    // Star power.
    this.player.halo.visible = p.orb > 0;
    if (p.orb > 0) {
      const hm = this.player.halo.material as THREE.MeshLambertMaterial;
      hm.opacity = 0.2 + Math.sin(t * 14) * 0.1;
      this.player.halo.scale.setScalar(28 + Math.sin(t * 9) * 3);
    }

    // Wings, beaten off the flap cooldown so the downstroke lands on the frame
    // the simulation actually grants height.
    const hasWings = p.wings > 0;
    this.player.wingL.visible = hasWings;
    this.player.wingR.visible = hasWings;
    if (hasWings) {
      const beat = p.flapCooldown > 0 ? p.flapCooldown / FLIGHT.wingFlapCooldown : 0;
      // Blinks out as the timer runs down, so it expires with warning.
      const fading = p.wings < 3 && Math.floor(t * 16) % 2 === 0;
      this.player.wingL.visible = !fading;
      this.player.wingR.visible = !fading;
      // Positive tilts the tips down, so the downstroke peaks on the frame
      // right after a flap — the frame the simulation grants height on.
      const down = beat * 0.7 - 0.22;
      this.player.wingL.rotation.z = Math.PI * 0.5 + down;
      this.player.wingR.rotation.z = -Math.PI * 0.5 - down;
    }

    const hasBalloon = p.balloon > 0;
    this.player.balloon.visible = hasBalloon && !(p.balloon < 2 && Math.floor(t * 18) % 2 === 0);
    if (hasBalloon) this.player.balloon.rotation.z = Math.sin(t * 2.2) * 0.12;

    // Aura: one orbiting mote per charge, so the shield's strength is
    // countable at a glance rather than being a number on a bar.
    this.motes.begin();
    if (p.aura > 0) {
      const r = 22 + p.h * 0.3;
      for (let i = 0; i < p.aura; i++) {
        const a = t * 2.6 + (i * Math.PI * 2) / p.aura;
        const m = this.motes.claim();
        m.material = mat(0xe8fbff, { emissive: 0x64dfdf });
        m.scale.setScalar(10);
        // A near-flat orbit in the plane the camera faces, so all of them stay
        // countable; a steeply tilted ring hides half the charges behind the
        // character and the shield's strength stops being readable.
        m.position.set(px + Math.cos(a) * r, py + Math.sin(a) * r, Math.cos(a) * r * 0.3);
      }
    }
    // Slow: a countdown arc built from the same motes, so time left is visible
    // without another HUD element.
    if (p.slow > 0) {
      const left = p.slow / EXTRA.slowTime;
      const n = Math.max(1, Math.round(left * 12));
      for (let i = 0; i < n; i++) {
        const a = Math.PI / 2 - (i / 12) * Math.PI * 2;
        const m = this.motes.claim();
        m.material = mat(0x8ecae6, { emissive: 0x2a5a75 });
        m.scale.setScalar(5.5);
        m.position.set(px + Math.cos(a) * 30, py + Math.sin(a) * 30, PLAY_PLANE);
      }
    }
    this.motes.end();

    this.magnetRing.visible = p.magnet > 0;
    if (p.magnet > 0) {
      this.magnetRing.position.set(px, py, PLAY_PLANE);
      (this.magnetRing.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(t * 5) * 0.1;
    }

    // Contact shadow, only while actually standing on something.
    const standing = p.onGround
      ? world.platforms.find((pl) => pl.id === p.standingOn)
      : undefined;
    this.playerShadow.visible = !!standing;
    if (standing) {
      this.playerShadow.scale.set(p.w + 10, p.w + 6, 1);
      this.playerShadow.position.set(px, standing.y + 0.6, PLAY_PLANE);
    }

    this.drawChargeRing(world, px, py);
  }

  /**
   * The charge meter, drawn on the character.
   *
   * The HUD has a bar, but the eye is on the squirrel while aiming, so the
   * meter has to be there too — and it has to show DIRECTION, because the meter
   * runs back down and a player who misses that overshoots every jump.
   */
  private drawChargeRing(world: World, px: number, py: number): void {
    this.ringDots.begin();
    const p = world.player;
    if (p.charging && p.charge > 0.02) {
      const locked = p.scope > 0 && world.aimCharge >= 0;
      const shown = locked ? world.aimCharge : p.charge;
      const colour = p.chargeDir < 0 ? 0xffb703 : shown > 0.95 ? 0xffd60a : 0x8ef0c8;
      const r = 20 + shown * 10;
      const total = 26;
      const lit = Math.max(1, Math.round(shown * total));
      for (let i = 0; i < lit; i++) {
        // Starts at the top and fills clockwise. The sign is flipped from the
        // 2D version on purpose: screen space has Y down, this world has Y up,
        // so reusing the 2D angle put the meter's zero at the bottom.
        const a = Math.PI / 2 - (i / total) * Math.PI * 2;
        const d = this.ringDots.claim();
        d.material = this.guideMat(colour);
        // The head of the arc is bigger, which is what makes the direction of
        // travel readable rather than just the amount.
        d.scale.setScalar(i === lit - 1 ? 8 : 4.4);
        d.position.set(px + Math.cos(a) * r, py + Math.sin(a) * r, PLAY_PLANE);
      }
    }
    this.ringDots.end();
  }

  private drawLava(world: World, t: number, dt: number): void {
    const y = world.lavaY + Math.sin(t * 2) * 2;
    // Top of the mass sits exactly on the lava line; the rest hangs below.
    this.lava.position.set(0, y - 700, -SLAB_D * 0.1);
    // On the play plane, not out in front: this line IS the height that ends
    // the run, so it has to be drawn where that height actually projects. The
    // body still reaches toward the camera, which is what fills the screen
    // below the line rather than above it.
    this.lavaCrust.position.set(0, y + 2, PLAY_PLANE);
    this.lavaGlow.position.set(0, y + 40, 140);

    // The glow only reaches when the lava is close, so it reads as a warning
    // rather than as a permanent orange wash over the whole level.
    const gap = world.player.y - world.lavaY;
    const near = Math.max(0, 1 - gap / 520);
    this.lavaGlow.intensity = 0.4 + near * near * 5;

    // Bubbles at the surface and embers carrying heat up into the play area.
    this.bubbles.begin();
    for (let i = 0; i < 10; i++) {
      const b = this.bubbles.claim();
      const phase = (t * (0.4 + (i % 4) * 0.12) + i * 0.37) % 1;
      const s = 9 + (i % 5) * 5;
      b.scale.setScalar(s * (0.4 + phase * 0.9));
      // Kept near the front edge so they break the surface where the camera can
      // actually see it, rather than far back where the grazing angle hides them.
      b.position.set(-170 + ((i * 83) % 350), y - 8 + phase * 16, 10 + ((i * 29) % 140));
    }
    this.bubbles.end();

    for (let i = 0; i < 12; i++) {
      const e = this.embers.claim();
      const phase = (t * (0.25 + (i % 5) * 0.06) + i * 0.29) % 1;
      e.scale.setScalar(2 + (i % 3));
      e.position.set(
        -170 + ((i * 137) % 350) + Math.sin(t * 1.5 + i) * 12,
        y + phase * 260,
        20 + ((i * 41) % 70)
      );
      const em = e.material as THREE.MeshLambertMaterial;
      em.transparent = true;
      em.opacity = 1 - phase;
    }
    this.embers.end();

    // Danger vignette rises with proximity.
    const dm = this.dangerPlane.material as THREE.MeshBasicMaterial;
    const k = gap > 260 ? 0 : Math.max(0, Math.min(1, (260 - gap) / 260));
    dm.opacity = k * (0.75 + Math.sin(t * 7) * 0.25);
    this.dangerPlane.visible = k > 0.01;
    void dt;
  }

  private drawWind(world: World): void {
    this.gusts.begin();
    const from = FLIGHT.windFromM * T.PX_PER_M;
    const first = Math.floor(this.camY / FLIGHT.windBand);
    for (let b = first; b <= first + 2; b++) {
      const y0 = b * FLIGHT.windBand;
      if (y0 < from) continue;
      const kind = windBandKind(b, world.seed);
      if (kind === 'calm') continue;
      const strength = windBandStrength(b, world.seed);
      for (let i = 0; i < 5; i++) {
        const y = y0 + (i + 0.5) * (FLIGHT.windBand / 5);
        if (y < this.camY - 40 || y > this.camY + T.H + 40) continue;
        const g = this.gusts.claim();
        if (kind === 'up') {
          g.scale.set(4, 60 * strength, 4);
          g.position.set(-150 + i * 75, y, -60);
        } else {
          g.scale.set(90 * strength, 4, 4);
          g.position.set(-140 + ((i * 70) % 280), y, -60);
        }
      }
    }
    this.gusts.end();
  }

  private drawTrajectory(world: World, pal: Palette, t: number): void {
    this.dots.begin();
    const p = world.player;
    if (p.charging && p.charge > 0.02) {
      const locked = p.scope > 0 && world.aimCharge >= 0;
      const { vx, vy } = launch(locked ? world.aimCharge : p.charge);
      const tr = traceJump(
        this.ip(p.px, p.x), this.ip(p.py, p.y),
        vx * p.facing, vy, p.w / 2, p.h / 2,
        world.platforms, 260, 1 / 60,
        this.trace, 0, world.seed
      );
      const stop = tr.landedAt >= 0 ? tr.landedAt : tr.count - 1;
      if (tr.landedAt >= 0) {
        // Where the jump ends. The arc says the shape, this says the answer —
        // and it breathes so the eye is pulled to it rather than tracing the
        // whole line every time.
        const end = tr.points[tr.landedAt];
        const pulse = 9 + Math.sin(t * 6) * 1.6;
        const ring = 14;
        for (let i = 0; i < ring; i++) {
          const a = (i / ring) * Math.PI * 2;
          const d = this.dots.claim();
          d.material = this.guideMat(locked ? 0xb388ff : pal.trajectory);
          d.scale.setScalar(4);
          d.position.set(
            end.x - T.W / 2 + Math.cos(a) * pulse,
            end.y + Math.sin(a) * pulse,
            PLAY_PLANE
          );
        }
      }
      if (stop > 0) {
        const dots = 22;
        const flow = (t * 0.55) % 1;
        const colour = locked ? 0x8ef0c8 : pal.trajectory;
        for (let i = 0; i < dots; i++) {
          const f = (i + flow) / dots;
          if (f <= 0 || f > 1) continue;
          const pos = stop * f;
          const i0 = Math.min(stop, Math.floor(pos));
          const i1 = Math.min(stop, i0 + 1);
          const frac = pos - i0;
          const a = tr.points[i0];
          const b = tr.points[i1];
          const dot = this.dots.claim();
          dot.material = this.guideMat(colour);
          // Dots shrink along the arc so the near end reads as "here" and the
          // far end as "there", which is the depth cue the 2D guide never had.
          dot.scale.setScalar(6 * (1 - f * 0.55));
          dot.position.set(
            a.x + (b.x - a.x) * frac - T.W / 2,
            a.y + (b.y - a.y) * frac,
            PLAY_PLANE
          );
        }
      }
    }
    this.dots.end();
  }

  private stepParticles(dt: number): void {
    this.particlePool.begin();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const q = this.particles[i];
      q.life -= dt;
      if (q.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      q.vy -= 620 * dt;
      const mesh = this.particlePool.claim();
      mesh.material = mat(q.color, { emissive: shade(q.color, 0.3) });
      const k = q.life / q.max;
      mesh.scale.setScalar(2 + k * 4);
      mesh.position.set(q.x - T.W / 2, q.y, q.z);
      mesh.rotation.x += q.spin * dt;
      mesh.rotation.y += q.spin * dt;
    }
    this.particlePool.end();
  }

  // ----------------------------------------------------------------- shared

  private applyPalette(pal: Palette): void {
    const key = `${pal.sky0}|${pal.sky1}|${pal.fog}`;
    if (key === this.lastSkyKey) return;
    this.lastSkyKey = key;
    const ctx = this.skyCanvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, this.skyCanvas.height);
      grad.addColorStop(0, `#${pal.sky0.toString(16).padStart(6, '0')}`);
      grad.addColorStop(1, `#${pal.sky1.toString(16).padStart(6, '0')}`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.skyCanvas.width, this.skyCanvas.height);
      this.skyTex.needsUpdate = true;
    }
    this.stage.renderer.setClearColor(pal.sky1, 1);
    // Fog matched to the biome so distance fades into the sky rather than into
    // a colour that belongs to a different part of the climb.
    this.stage.scene.fog = new THREE.Fog(pal.fog, Stage.DIST * 0.7, Stage.DIST * 3.4);
    this.ambient.color.setHex(mix(pal.sky0, 0xffffff, 0.75));
    // Bounce colour, not black: a platform seen from below is still lit by the
    // world, and pitch-black undersides made the level look like holes.
    this.ambient.groundColor.setHex(mix(pal.fog, 0xffffff, 0.25));
  }

  /**
   * Guide colour, always depth-free so the arc reads over the level.
   *
   * Its own cache, not the shared one: `mat` hands out a single material per
   * colour, so switching depth testing off there would silently do it for every
   * other mesh that happens to want the same colour.
   */
  private guideMats = new Map<number, THREE.MeshLambertMaterial>();

  private guideMat(colour: number): THREE.MeshLambertMaterial {
    let m = this.guideMats.get(colour);
    if (!m) {
      m = new THREE.MeshLambertMaterial({
        color: colour,
        emissive: shade(colour, 0.4),
        flatShading: true,
        depthTest: false,
        fog: false,
      });
      this.guideMats.set(colour, m);
    }
    return m;
  }

  /** Interpolate a value between the previous tick and this one. */
  private ip(prev: number, cur: number): number {
    return prev + (cur - prev) * this.a;
  }

  private palette(metres: number): Palette {
    let i = 0;
    for (let k = 0; k < BIOMES.length; k++) if (metres >= BIOMES[k].fromM) i = k;
    const cur = BIOMES[i];
    const nxt = BIOMES[Math.min(i + 1, BIOMES.length - 1)];
    const span = nxt.fromM - cur.fromM;
    const fadeStart = span > 0 ? nxt.fromM - 25 : Infinity;
    const t = span > 0 ? Math.max(0, Math.min(1, (metres - fadeStart) / 25)) : 0;
    return {
      sky0: mix(cur.sky[0], nxt.sky[0], t),
      sky1: mix(cur.sky[1], nxt.sky[1], t),
      fog: mix(cur.fog, nxt.fog, t),
      top: mix(cur.platformTop, nxt.platformTop, t),
      enemy: mix(cur.enemyBody, nxt.enemyBody, t),
      side: mix(cur.platformSide, nxt.platformSide, t),
      accent: mix(cur.accent, nxt.accent, t),
      trajectory: t > 0.5 ? nxt.trajectory : cur.trajectory,
      decor: BIOMES[biomeIndexAt(metres)].decor,
    };
  }
}
