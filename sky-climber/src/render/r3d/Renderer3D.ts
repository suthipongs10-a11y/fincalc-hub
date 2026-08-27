import * as THREE from 'three';
import { FLIGHT, T } from '@/config/tuning';
import { BIOMES } from '@/config/biomes';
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
  SPHERE,
  disposeMaterials,
  makeEnemy,
  makePickup,
  makePlatform,
  makePlayer,
  mat,
  paintEnemy,
  paintPickup,
  paintPlatform,
  type PlayerModel,
} from '@/render/r3d/models';

/** Slab dimensions. Depth is what turns a 2D line into something to stand on. */
const SLAB_H = 18;
const SLAB_D = 92;

/** How far behind the play plane the sky sits. */
const SKY_Z = -1400;

/** Height of the repeating backdrop band, in world px. */
const RIDGE_SPAN = 1500;

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  spin: number;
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
 * That restraint is the point. A renderer that let the player see further, or
 * bent the walls, would silently rebalance a game that took a bot gate and four
 * phases of tuning to get right.
 */
export class Renderer3D implements Renderer {
  private stage: Stage;
  private world3 = new THREE.Group();
  private skyGroup = new THREE.Group();

  private platforms: Pool<THREE.Mesh>;
  private enemyPools = new Map<string, Pool<THREE.Group>>();
  private pickups: Pool<THREE.Mesh>;
  private boxes: Pool<THREE.Mesh>;
  private fireballs: Pool<THREE.Mesh>;
  private dots: Pool<THREE.Mesh>;
  private gusts: Pool<THREE.Mesh>;

  private player: PlayerModel;
  private lava: THREE.Mesh;
  private lavaGlow: THREE.PointLight;
  private sky: THREE.Mesh;
  private skyTex: THREE.CanvasTexture;
  private skyCanvas: HTMLCanvasElement;
  private flashPlane: THREE.Mesh;

  private key: THREE.DirectionalLight;
  private ambient: THREE.HemisphereLight;

  private particles: Particle[] = [];
  private particlePool: Pool<THREE.Mesh>;

  private trace = createTrace();
  private camY = 0;
  private a = 0;
  private lastTime = 0;
  private squash = 0;
  private flash = 0;
  private flashColor = 0xffffff;
  private lastSkyKey = '';

  constructor(scene: Phaser.Scene, playerColor = 0xf2b880) {
    const host = scene.game.canvas as HTMLCanvasElement;
    this.stage = new Stage(host);
    const s = this.stage.scene;
    s.add(this.world3);
    s.add(this.skyGroup);

    // --- lighting ---------------------------------------------------------
    // One key light with shadows plus a hemisphere fill. Two lights is enough
    // for readable form and cheap enough for a mid-range phone; more would cost
    // frame time the simulation needs.
    this.ambient = new THREE.HemisphereLight(0xbcd8ff, 0x2a2140, 1.5);
    s.add(this.ambient);

    /**
     * No shadow map, deliberately.
     *
     * Gameplay is one flat plane, so almost every shadow falls on a surface at
     * the same depth as its caster — onto platform TOPS, which this camera
     * barely sees. Measured on screen, a 1024x1024 map bought no visible depth
     * and cost frame time on exactly the phones this has to run on. Form comes
     * from the key/fill split and the stepped face colours instead.
     */
    this.key = new THREE.DirectionalLight(0xfff4e0, 2.3);
    s.add(this.key, this.key.target);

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
    this.buildSkyRidges();

    // --- entities ---------------------------------------------------------
    this.platforms = new Pool(this.world3, makePlatform);
    this.pickups = new Pool(this.world3, makePickup);
    this.boxes = new Pool(this.world3, () => {
      const m = new THREE.Mesh(BOX, mat(0xe6a23c));
      m.scale.set(22, 22, 22);
      return m;
    });
    this.fireballs = new Pool(this.world3, () => {
      const m = new THREE.Mesh(SPHERE, mat(0xff6b35, { emissive: 0x902000 }));
      m.scale.setScalar(11);
      return m;
    });
    this.dots = new Pool(this.world3, () => {
      const m = new THREE.Mesh(SPHERE, mat(0xfff3b0, { emissive: 0x776600 }));
      m.scale.setScalar(5);
      return m;
    });
    this.gusts = new Pool(this.world3, () => {
      const m = new THREE.Mesh(BOX, mat(0x9bb1ff));
      (m.material as THREE.Material).transparent = true;
      (m.material as THREE.Material).opacity = 0.16;
      return m;
    });
    this.particlePool = new Pool(this.world3, () => {
      const m = new THREE.Mesh(BOX, mat(0xffffff));
      m.scale.setScalar(4);
      return m;
    });

    this.player = makePlayer(playerColor);
    this.world3.add(this.player.group);

    // --- lava -------------------------------------------------------------
    this.lava = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 1400),
      new THREE.MeshBasicMaterial({ color: 0xff5722, fog: false })
    );
    this.lava.rotation.x = -Math.PI / 2;
    this.world3.add(this.lava);
    this.lavaGlow = new THREE.PointLight(0xff6a2a, 3.2, 900, 1.6);
    this.world3.add(this.lavaGlow);

    // --- full-screen flash ------------------------------------------------
    // Parented to the camera so it always covers the view without any maths.
    this.flashPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, fog: false })
    );
    this.flashPlane.position.z = -1.2;
    this.flashPlane.scale.set(1.2, 2.2, 1);
    this.flashPlane.renderOrder = 999;
    this.stage.camera.add(this.flashPlane);
    s.add(this.stage.camera);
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
      const tilt = (Math.random() - 0.5) * 1.4;
      const sp = cfg.speed * (0.55 + Math.random() * 0.7);
      this.particles.push({
        mesh: null as unknown as THREE.Mesh, // claimed from the pool at draw
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp + 40,
        vz: tilt * sp * 0.5,
        life: cfg.life,
        max: cfg.life,
        spin: (Math.random() - 0.5) * 12,
        ...{ x, y, color: cfg.color },
      } as Particle & { x: number; y: number; color: number });
    }
    // Cap so a chain of stomps cannot grow the array without bound.
    if (this.particles.length > 320) this.particles.splice(0, this.particles.length - 320);
  }

  land(impact: number): void {
    this.squash = Math.min(1, impact);
  }

  screenFlash(color: number, strength = 0.35): void {
    this.flash = Math.max(this.flash, strength);
    this.flashColor = color;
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

    const eye = this.camY + T.H / 2;
    this.stage.camera.position.set(0, eye, Stage.DIST);
    this.stage.camera.lookAt(0, eye, 0);

    // The key light travels with the camera so shading stays consistent as the
    // world scrolls; a fixed light would slide across every slab on the way up.
    this.key.position.set(-320, eye + 620, 700);
    this.key.target.position.set(0, eye, 0);
    this.key.target.updateMatrixWorld();

    this.drawSky(pal, t);
    this.drawWind(world);
    this.drawPlatforms(world, pal, t);
    this.drawBoxes(world);
    this.drawPickups(world, t);
    this.drawEnemies(world, pal, t);
    this.drawFireballs(world);
    this.drawPlayer(world, dt);
    this.drawLava(world, t);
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
    this.platforms.dispose();
    for (const pool of this.enemyPools.values()) pool.dispose();
    this.enemyPools.clear();
    this.pickups.dispose();
    this.boxes.dispose();
    this.fireballs.dispose();
    this.dots.dispose();
    this.gusts.dispose();
    this.particlePool.dispose();
    this.particles = [];
    this.skyTex.dispose();
    (this.sky.material as THREE.Material).dispose();
    this.sky.geometry.dispose();
    this.lava.geometry.dispose();
    (this.lava.material as THREE.Material).dispose();
    disposeMaterials();
    this.stage.destroy();
  }

  // ------------------------------------------------------------------ parts

  private drawSky(pal: Palette, t: number): void {
    // The whole backdrop rides with the camera, so the gradient never slides
    // off and the ridges only have to express their motion RELATIVE to it.
    this.skyGroup.position.y = this.camY + T.H / 2;

    // Backdrop colour is pulled almost all the way to the sky it sits in.
    //
    // This is a gameplay constraint, not a taste one. The first attempt drew
    // dark slabs at platform-ish contrast and they read as platforms — in a
    // game about judging whether a jump reaches, anything that looks landable
    // and is not is worse than having no backdrop at all. Low contrast plus a
    // silhouette that is not a slab is what keeps the two families separate.
    const near = mat(mix(pal.sky1, pal.fog, 0.22), { flat: false });
    const far = mat(mix(pal.sky1, pal.fog, 0.09), { flat: false });
    near.fog = false;
    far.fog = false;

    for (const child of this.skyGroup.children) {
      if (child === this.sky) continue;
      const d = child.userData as { depth: number; baseY: number; sway: number };
      (child as THREE.Mesh).material = d.depth > 0.2 ? near : far;
      // Wrapped into a repeating band so a climb of ten thousand metres never
      // runs out of scenery and never shows a seam.
      const drift = this.camY * d.depth;
      const span = RIDGE_SPAN;
      child.position.y = (((d.baseY - drift) % span) + span) % span - span * 0.42;
      child.position.x = d.sway + Math.sin(t * 0.09 + d.baseY) * 14;
    }
  }

  /**
   * Distant ranges behind the play plane, purely for depth.
   *
   * Four-sided pyramids, never boxes. Every landable thing in this game is a
   * rectangular slab, so the backdrop deliberately owns a different silhouette:
   * a shape the player can never have learned to stand on cannot be misread as
   * one, however dim the light gets or however far the biome palette drifts.
   */
  private buildSkyRidges(): void {
    const peak = new THREE.ConeGeometry(0.5, 1, 4, 1);
    for (let i = 0; i < 11; i++) {
      const far = i % 2 === 0;
      const m = new THREE.Mesh(peak, mat(0x101a33, { flat: false }));
      const w = far ? 300 + ((i * 97) % 220) : 210 + ((i * 61) % 150);
      const h = far ? 150 + ((i * 53) % 110) : 110 + ((i * 71) % 90);
      m.scale.set(w, h, w);
      m.rotation.y = Math.PI / 4; // present a face, not an edge
      m.position.set(
        -620 + ((i * 313) % 1240),
        (i * 211) % RIDGE_SPAN,
        far ? SKY_Z + 60 : SKY_Z + 340
      );
      m.userData = { depth: far ? 0.08 : 0.22, baseY: m.position.y, sway: m.position.x };
      (m.material as THREE.MeshLambertMaterial).fog = false;
      this.skyGroup.add(m);
    }
  }

  private drawPlatforms(world: World, pal: Palette, t: number): void {
    this.platforms.begin();
    const top = this.camY + T.H + 120;
    const bottom = this.camY - 160;
    for (const p of world.platforms) {
      if (p.gone || p.y > top || p.y < bottom) continue;
      const mesh = this.platforms.claim();
      const x = this.ip(p.px, p.x);
      // The ash ledge is the safety floor: wide, dark and obviously different,
      // so it never reads as a platform the level generator placed.
      const isLedge = p.id === ASH_LEDGE_ID;
      paintPlatform(
        mesh,
        isLedge ? 0x6b6b7a : pal.top,
        isLedge ? 0x35323f : pal.side
      );
      mesh.scale.set(p.w, SLAB_H, SLAB_D);
      // A crumbling platform shivers, which is the only warning the player gets.
      const shake = p.crumbling ? Math.sin(t * 46) * 2.4 : 0;
      mesh.position.set(x - T.W / 2 + shake, p.y - SLAB_H / 2, 0);
      mesh.rotation.z = p.crumbling ? Math.sin(t * 33) * 0.03 : 0;
      if (p.hasSpring) {
        // Springs get a bright cap rather than a separate mesh in the pool.
        mesh.scale.y = SLAB_H * 1.15;
      }
    }
    this.platforms.end();
  }

  private drawBoxes(world: World): void {
    this.boxes.begin();
    for (const b of world.boxes) {
      const mesh = this.boxes.claim();
      mesh.material = mat(b.used ? 0x6b5e4a : 0xe6a23c, { emissive: b.used ? 0x000000 : 0x3a2400 });
      mesh.position.set(b.x - T.W / 2, b.y, 0);
      mesh.rotation.y = b.used ? 0 : 0.4;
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
      pool = new Pool(this.world3, () => {
        const g = makeEnemy(kind as never);
        return g;
      });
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
      // A lit bomb and a telegraphing enemy both go bright: the player needs to
      // read "about to hurt you" without reading anything else on screen.
      const hot = e.fuse >= 0 || e.telegraph > 0;
      paintEnemy(g, hot && Math.sin(t * 30) > 0 ? 0xff4d4d : pal.enemy);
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

  private drawPlayer(world: World, dt: number): void {
    const p = world.player;
    const g = this.player.group;
    g.position.set(this.ip(p.px, p.x) - T.W / 2, this.ip(p.py, p.y), 0);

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
    const flick = p.invuln > 0 || p.orb > 0;
    g.visible = !flick || Math.sin(this.lastTime * 40) > -0.4;

    // Wings and balloon are read from the sim rather than tracked here, so the
    // model can never disagree with what the physics is doing.
    g.children.forEach((c) => {
      if (c.name === 'wingsL' || c.name === 'wingsR') c.visible = p.wings > 0;
    });
  }

  private drawLava(world: World, t: number): void {
    this.lava.position.set(0, world.lavaY + Math.sin(t * 2) * 3, -SLAB_D * 0.1);
    this.lavaGlow.position.set(0, world.lavaY + 40, 120);
    // The glow only reaches when the lava is close, so it reads as a warning
    // rather than as constant orange wash on every platform in the level.
    const near = Math.max(0, 1 - (world.player.y - world.lavaY) / 520);
    this.lavaGlow.intensity = 0.4 + near * near * 5;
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
        const g = this.gusts.claim();
        const y = y0 + (i + 0.5) * (FLIGHT.windBand / 5);
        if (y < this.camY - 40 || y > this.camY + T.H + 40) {
          g.visible = false;
          continue;
        }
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
      if (stop > 0) {
        const dots = 22;
        const flow = (t * 0.55) % 1;
        for (let i = 0; i < dots; i++) {
          const f = (i + flow) / dots;
          if (f <= 0 || f > 1) continue;
          const pos = stop * f;
          const i0 = Math.min(stop, Math.floor(pos));
          const i1 = Math.min(stop, i0 + 1);
          const frac = pos - i0;
          const a = tr.points[i0];
          const b = tr.points[i1];
          const x = a.x + (b.x - a.x) * frac;
          const y = a.y + (b.y - a.y) * frac;
          const dot = this.dots.claim();
          dot.material = mat(pal.trajectory, { emissive: shade(pal.trajectory, 0.4) });
          // Dots shrink along the arc so the near end reads as "here" and the
          // far end as "there", which is the direction cue in 3D.
          dot.scale.setScalar(6 * (1 - f * 0.55));
          dot.position.set(x - T.W / 2, y, 26);
        }
      }
    }
    this.dots.end();
  }

  private stepParticles(dt: number): void {
    this.particlePool.begin();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const q = this.particles[i] as Particle & { x: number; y: number; z?: number; color: number };
      q.life -= dt;
      if (q.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z = (q.z ?? 0) + q.vz * dt;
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
    if (key !== this.lastSkyKey) {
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
      // Fog matched to the biome so distance fades into the sky rather than
      // into a colour that belongs to a different part of the climb.
      this.stage.scene.fog = new THREE.Fog(pal.fog, Stage.DIST * 0.7, Stage.DIST * 3.4);
      this.ambient.color.setHex(mix(pal.sky0, 0xffffff, 0.75));
      // Bounce colour, not black: a platform seen from below is still lit by
      // the world, and pitch-black undersides made the level look like holes.
      this.ambient.groundColor.setHex(mix(pal.fog, 0xffffff, 0.25));
    }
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
    };
  }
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
}

export { GEM };
