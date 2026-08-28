import Phaser from 'phaser';
import { EXTRA, T, T25D } from '@/config/tuning';
import { BIOMES, biomeIndexAt, type DecorKind } from '@/config/biomes';
import { ASH_LEDGE_ID } from '@/sim/levelgen';
import { createTrace, traceJump } from '@/sim/aim';
import { windBandKind, windBandStrength } from '@/sim/wind';
import { FLIGHT } from '@/config/tuning';
import { launch } from '@/sim/physics';
import type { World } from '@/sim/world';
import type { BurstKind, Renderer } from '@/render/Renderer';
import { FOCAL, extrude, mix, shade, toScreen, type P2 } from '@/render/r25d/projection';
import { Particles } from '@/render/r25d/particles';
import { Backdrop } from '@/render/r25d/backdrop';
import { Lava } from '@/render/r25d/lava';
import {
  ART_SCALE,
  SPRITE_ZOOM,
  TEX,
  buildPlayerTextures,
  buildTextures,
} from '@/render/r25d/textures';

/**
 * Phaser types fillPoints as Vector2[], but it only reads `.x`/`.y` at runtime.
 * Allocating real Vector2s for every quad, every frame, would be pure garbage
 * pressure, so plain points go through this one cast instead.
 */
function poly(g: Phaser.GameObjects.Graphics, pts: P2[]): void {
  g.fillPoints(pts as unknown as Phaser.Math.Vector2[], true);
}

/**
 * The 2.5D renderer.
 *
 * Everything is drawn with vector primitives, so there are no art assets to
 * wait on and the whole look is data-driven from the biome table. Sprites can
 * replace individual draw calls later without touching layout or gameplay.
 */
export class Renderer25D implements Renderer {
  private bg: Phaser.GameObjects.Graphics;
  private mid: Phaser.GameObjects.Graphics;
  private g: Phaser.GameObjects.Graphics;
  private fx: Phaser.GameObjects.Graphics;
  private backdrop = new Backdrop();
  private lavaFx = new Lava();
  private particles = new Particles();
  /** Reused sprite pool; entities are positioned each frame, never recreated. */
  private sprites: Phaser.GameObjects.Image[] = [];
  private spriteCursor = 0;
  /** Art is baked at ART_SCALE texture px per art px, so undo that here. */
  private static readonly SPRITE_SCALE = SPRITE_ZOOM / ART_SCALE;
  private lastTime = 0;
  /** Full-screen flash, used sparingly for power-ups and personal bests. */
  private flash = 0;
  private flashColor = 0xffffff;
  /** Interpolation factor for the frame being drawn, in [0, 1). */
  private a = 0;
  /** Landing squash, 1 at touchdown decaying to 0. */
  private squash = 0;
  /** Interpolated camera position for the frame being drawn. */
  private camY = 0;
  /** Reused across frames: the preview re-traces every frame while charging. */
  private trace = createTrace();

  constructor(
    private scene: Phaser.Scene,
    playerColor = 0xf2b880
  ) {
    this.bg = scene.add.graphics().setDepth(0);
    this.mid = scene.add.graphics().setDepth(1);
    this.g = scene.add.graphics().setDepth(2);
    this.fx = scene.add.graphics().setDepth(3);
    buildTextures(scene, playerColor);
  }

  /** Re-render the player sprites after a skin change. */
  setPlayerColor(color: number): void {
    buildPlayerTextures(this.scene, color);
  }

  /**
   * Take the next sprite from the pool. Everything not claimed during a frame
   * is hidden at the end, which keeps the object count flat regardless of how
   * many entities are on screen.
   */
  private sprite(key: string, x: number, y: number, scaleMul = 1): Phaser.GameObjects.Image {
    let img = this.sprites[this.spriteCursor];
    if (!img) {
      img = this.scene.add.image(0, 0, key).setDepth(2.5);
      this.sprites.push(img);
    }
    this.spriteCursor++;
    if (img.texture.key !== key) img.setTexture(key);
    img.setPosition(x, y);
    img.setScale(Renderer25D.SPRITE_SCALE * scaleMul);
    img.setVisible(true).setAlpha(1).setFlipX(false).setAngle(0).setTint(0xffffff);
    img.setDepth(2.5);
    return img;
  }

  /**
   * Blend a value between its previous and current simulation state. Everything
   * that moves is drawn through this, which is what keeps motion even on a
   * display whose refresh rate is not a multiple of the simulation rate.
   */
  private ip(prev: number, cur: number): number {
    return prev + (cur - prev) * this.a;
  }

  /** Fire a particle burst at a world position. Called from GameScene events. */
  emit(kind: BurstKind, x: number, y: number, accent = 0xffd166): void {
    this.particles.burst(kind, x, y, accent);
  }

  /**
   * Kick off a landing squash.
   *
   * The velocity-driven stretch in `drawPlayer` snaps back to neutral the
   * instant the sim zeroes `vy`, so the moment of impact — the one frame the
   * eye is actually waiting for — has no deformation at all. This holds a
   * squash across the frames after touchdown and decays it out.
   */
  /**
   * No-op: this renderer draws into the Phaser scene, so the camera shake
   * GameScene already applies moves the world and the HUD together.
   */
  shake(): void {}

  land(impact: number): void {
    this.squash = Math.min(1, Math.max(this.squash, impact / T.VY_MAX));
  }

  /** Tint the whole screen briefly. */
  screenFlash(color: number, strength = 0.35): void {
    this.flash = strength;
    this.flashColor = color;
  }

  draw(world: World, timeMs: number): void {
    const t = timeMs / 1000;
    this.a = world.alpha;
    this.camY = this.ip(world.prevCamY, world.camY);
    // Clamped so a dropped frame cannot teleport every particle off screen.
    const dt = Math.min(0.05, this.lastTime ? (timeMs - this.lastTime) / 1000 : 1 / 60);
    this.lastTime = timeMs;
    this.squash = Math.max(0, this.squash - dt * 4.5);
    const pal = this.palette(world.maxMetres);
    const kind = BIOMES[biomeIndexAt(world.maxMetres)].decor;
    this.bg.clear();
    this.backdrop.draw(this.bg, pal, this.camY, t, kind);
    this.mid.clear();
    // Proximity drives every part of the lava effect, so compute it once.
    const gap = world.player.y - world.lavaY;
    const proximity = Math.max(0, Math.min(1, 1 - gap / (T.H * 0.75)));
    this.lavaFx.draw(this.mid, world.lavaY, this.camY, t, dt, proximity);
    this.drawWind(world, t);
    this.g.clear();
    this.spriteCursor = 0;
    this.drawPlatforms(world, pal, t);
    this.drawBoxes(world, t);
    this.drawPickups(world, t);
    this.drawEnemies(world, pal, t);
    this.drawPlayer(world, t);
    // Hide whatever the frame did not claim.
    for (let i = this.spriteCursor; i < this.sprites.length; i++) this.sprites[i].setVisible(false);

    this.fx.clear();
    this.particles.draw(this.fx, this.camY, dt);
    this.drawTrajectory(world, t);
    this.drawVignette(world, t);
    if (this.flash > 0) {
      this.fx.fillStyle(this.flashColor, this.flash);
      this.fx.fillRect(0, 0, T.W, T.H);
      this.flash = Math.max(0, this.flash - dt * 1.6);
    }
  }

  /**
   * Wind streaks.
   *
   * An invisible force that moves the player is indistinguishable from a bug,
   * so every band that does something is drawn doing it: horizontal streaks
   * that drift with a crosswind, rising chevrons in an updraft. Drawn into the
   * midground so they sit behind the platforms and never obscure a landing.
   */
  private drawWind(world: World, t: number): void {
    const g = this.mid;
    const top = this.camY + T.H;
    const first = Math.floor(this.camY / FLIGHT.windBand);
    const last = Math.floor(top / FLIGHT.windBand);
    for (let b = first; b <= last; b++) {
      const kind = windBandKind(b, world.seed);
      if (kind === 'calm') continue;
      const strength = windBandStrength(b, world.seed);
      const y0 = b * FLIGHT.windBand;

      if (kind === 'side') {
        const dir = Math.sign(strength);
        for (let i = 0; i < 9; i++) {
          const wy = y0 + ((i * 53) % FLIGHT.windBand);
          const sy = T.H - (wy - this.camY);
          if (sy < -20 || sy > T.H + 20) continue;
          // Each streak runs at its own speed so the band shears rather than
          // sliding as one sheet.
          const speed = 60 + (i % 4) * 34;
          const len = 26 + (i % 3) * 16;
          const sx = (((t * speed * dir + i * 97) % (T.W + 120)) + T.W + 120) % (T.W + 120) - 60;
          g.fillStyle(0xffffff, 0.1 + (i % 3) * 0.03);
          g.fillRect(sx, sy, len * Math.abs(strength), 1.6);
        }
      } else {
        for (let i = 0; i < 7; i++) {
          const x = 26 + ((i * 61) % (T.W - 52));
          // Chevrons march upward through the band and wrap at its top.
          const phase = ((t * 90 + i * 70) % FLIGHT.windBand);
          const wy = y0 + phase;
          const sy = T.H - (wy - this.camY);
          if (sy < -20 || sy > T.H + 20) continue;
          const a = 0.16 * (1 - phase / FLIGHT.windBand) + 0.05;
          g.lineStyle(2, 0x9fe8ff, a * Math.abs(strength) * 2);
          g.beginPath();
          g.moveTo(x - 7, sy + 6);
          g.lineTo(x, sy);
          g.lineTo(x + 7, sy + 6);
          g.strokePath();
        }
      }
    }
  }

  /** Biome colours, cross-faded so a transition never pops. */
  private palette(metres: number) {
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

  /**
   * Deterministic 0..1 noise from a platform id and a slot index.
   *
   * Surface detail has to be stable: derived from `Math.random()` it would
   * crawl every frame, and derived from time it would shimmer. Hashing the id
   * means a platform keeps the same grass tufts for its whole life.
   */
  private static hash(id: number, slot: number): number {
    let h = (id * 374761393 + slot * 668265263) >>> 0;
    h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /**
   * Material detail on the surface the player lands on.
   *
   * A platform is the thing the eye is on for the whole run, and a flat slab of
   * one colour is the flattest thing on screen. Each biome gets a surface that
   * says what it is made of — turf, vapour, crystal, cooling rock — drawn into
   * the projected cap quad so it sits in the same perspective as the slab.
   */
  private surface(
    x: number, y: number, w: number, depth: number,
    kind: DecorKind, id: number, top: number, accent: number
  ): void {
    const g = this.g;
    const fL = { x, y };
    const nL = extrude(fL, depth);
    const nR = extrude({ x: x + w, y }, depth);
    // The cap quad is only visible when the platform sits below the eye line.
    const capH = nL.y - fL.y;
    if (capH <= 0.5) return;
    const inset = 3;
    const span = Math.max(1, nR.x - nL.x);
    const count = Math.max(2, Math.min(9, Math.round(w / 22)));

    switch (kind) {
      case 'hills': {
        // Turf: blades leaning off the back lip, and a lighter mown band.
        g.fillStyle(shade(top, 1.3), 0.9);
        g.fillRect(nL.x + inset, nL.y - capH * 0.5, span - inset * 2, Math.max(1, capH * 0.22));
        for (let i = 0; i < count; i++) {
          const f = (i + 0.5) / count + (Renderer25D.hash(id, i) - 0.5) * 0.06;
          const bx = nL.x + span * f;
          const lean = (Renderer25D.hash(id, i + 40) - 0.5) * 3;
          g.fillStyle(shade(top, 1.45), 0.95);
          poly(g, [
            { x: bx - 1.6, y: fL.y + 1 },
            { x: bx + 1.6, y: fL.y + 1 },
            { x: bx + lean, y: fL.y - 3.4 - Renderer25D.hash(id, i + 80) * 2.6 },
          ]);
        }
        break;
      }
      case 'clouds': {
        // Vapour: soft lobes along the back lip so the edge is never a hard line.
        for (let i = 0; i < count; i++) {
          const f = (i + 0.5) / count;
          const r = 3 + Renderer25D.hash(id, i) * 2.6;
          g.fillStyle(shade(top, 1.32), 0.85);
          g.fillCircle(nL.x + span * f, fL.y + 0.5, r);
        }
        g.fillStyle(shade(top, 1.18), 0.6);
        g.fillRect(nL.x + inset, fL.y + capH * 0.35, span - inset * 2, Math.max(1, capH * 0.3));
        break;
      }
      case 'stars': {
        // Crystal: bright facets and a seam that catches the accent colour.
        g.fillStyle(accent, 0.35);
        g.fillRect(nL.x + inset, nL.y - capH * 0.42, span - inset * 2, 1.2);
        for (let i = 0; i < count; i++) {
          const f = (i + 0.5) / count;
          const cxp = nL.x + span * f;
          const cyp = fL.y + capH * (0.3 + Renderer25D.hash(id, i) * 0.4);
          const r = 1.8 + Renderer25D.hash(id, i + 40) * 1.8;
          g.fillStyle(shade(top, 1.5), 0.9);
          poly(g, [
            { x: cxp, y: cyp - r },
            { x: cxp + r * 0.7, y: cyp },
            { x: cxp, y: cyp + r },
            { x: cxp - r * 0.7, y: cyp },
          ]);
        }
        break;
      }
      case 'rocks': {
        // Cooling basalt: charred plates split by seams that still glow.
        for (let i = 0; i < count; i++) {
          const f = (i + 0.5) / count;
          const sx2 = nL.x + span * f;
          g.fillStyle(0xff6b1a, 0.32 + Renderer25D.hash(id, i) * 0.3);
          g.fillRect(sx2, fL.y + 1, 1.2, Math.max(1, capH - 2));
        }
        g.fillStyle(shade(top, 0.62), 0.55);
        g.fillRect(nL.x + inset, fL.y + capH * 0.55, span - inset * 2, Math.max(1, capH * 0.35));
        break;
      }
    }
  }

  /** Draw one extruded slab: near face, plus whichever side/cap faces show. */
  private slab(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    depth: number,
    topColor: number,
    sideColor: number
  ): void {
    const fTL = { x, y };
    const fTR = { x: x + w, y };
    const fBL = { x, y: y + h };
    const fBR = { x: x + w, y: y + h };
    const nTL = extrude(fTL, depth);
    const nTR = extrude(fTR, depth);
    const nBL = extrude(fBL, depth);
    const nBR = extrude(fBR, depth);

    // Cap face: the top if we are looking down on it, the underside if not.
    if (nTL.y > fTL.y) {
      g.fillStyle(shade(topColor, 1.25), 1);
      poly(g, [fTL, fTR, nTR, nTL]);
    } else {
      g.fillStyle(shade(sideColor, 0.7), 1);
      poly(g, [fBL, fBR, nBR, nBL]);
    }
    // Side face: whichever side points back toward the screen centre.
    if (nTL.x > fTL.x) {
      g.fillStyle(shade(sideColor, 0.85), 1);
      poly(g, [fTL, fBL, nBL, nTL]);
    } else if (nTR.x < fTR.x) {
      g.fillStyle(shade(sideColor, 0.85), 1);
      poly(g, [fTR, fBR, nBR, nTR]);
    }
    // Near face last so it sits on top of the extrusion.
    g.fillStyle(topColor, 1);
    poly(g, [nTL, nTR, nBR, nBL]);
  }

  private drawPlatforms(world: World, pal: ReturnType<typeof this.palette>, t: number): void {
    const decor = BIOMES[biomeIndexAt(world.maxMetres)].decor;
    for (const p of world.platforms) {
      const s = toScreen(this.ip(p.px, p.x), p.y, this.camY);
      if (s.y < -60 || s.y > T.H + 60) continue;
      const h = 10;
      if (p.gone) {
        // Ghost outline: shows where it will reform, and that it will.
        this.g.lineStyle(1.5, pal.top, 0.28);
        this.g.strokeRect(s.x, s.y - h, p.w, h);
        continue;
      }
      if (p.id === ASH_LEDGE_ID) {
        // The crust on the lava. Drawn as its own thing — a full-width slab in
        // the biome palette would read as solid ground and invite standing on
        // it, and standing on it is exactly what the lava punishes.
        const glow = 0.5 + Math.sin(t * 3) * 0.12;
        this.g.fillStyle(0xff6b1a, 0.22 * glow);
        this.g.fillRect(0, s.y - 16, T.W, 20);
        this.g.fillStyle(0x2b1410, 0.95);
        this.g.fillRect(0, s.y - h, T.W, h);
        for (let i = 0; i < 11; i++) {
          const cx2 = ((i * 71 + Math.sin(t * 0.6 + i) * 6) % T.W + T.W) % T.W;
          this.g.fillStyle(0xff8c42, 0.5 + Math.sin(t * 4 + i) * 0.3);
          this.g.fillRect(cx2, s.y - h + 1, 2.2, h - 2);
        }
        this.g.fillStyle(0x54302a, 1);
        this.g.fillRect(0, s.y - h, T.W, 2);
        continue;
      }
      // Moving platforms read as a different material so they are never a surprise.
      let top = p.vx !== 0 ? shade(pal.top, 1.15) : pal.top;
      let side = p.vx !== 0 ? shade(pal.side, 1.1) : pal.side;
      let sx = s.x;
      if (p.crumble > 0) {
        // Cracked from the start, then shaking and reddening as it runs out.
        top = shade(top, 0.82);
        side = shade(side, 0.78);
        if (p.crumbling) {
          const left = Math.max(0, p.crumble / EXTRA.crumbleTime);
          sx += Math.sin(t * 42) * (1 - left) * 2.6;
          top = mix(top, 0xff6b6b, (1 - left) * 0.6);
          side = mix(side, 0xb03030, (1 - left) * 0.6);
        }
      }
      // Cast shadow first, so every slab sits on the world instead of floating
      // in front of it. Offset toward the light's opposite corner.
      const nb = extrude({ x: sx, y: s.y }, T25D.platformDepth);
      const nbR = extrude({ x: sx + p.w, y: s.y }, T25D.platformDepth);
      this.g.fillStyle(0x000000, 0.16);
      poly(this.g, [
        { x: nb.x + 5, y: nb.y + 1 },
        { x: nbR.x + 7, y: nbR.y + 1 },
        { x: nbR.x + 7, y: nbR.y + 7 },
        { x: nb.x + 5, y: nb.y + 7 },
      ]);

      this.slab(this.g, sx, s.y - h, p.w, h, T25D.platformDepth, top, side);
      this.surface(sx, s.y - h, p.w, T25D.platformDepth, decor, p.id, top, pal.accent);

      // The lit lip where the surface turns into the front face. This single
      // bright line does more for readability than any amount of fill colour:
      // it is what tells the player exactly where the landing plane is.
      const lipL = extrude({ x: sx, y: s.y - h }, T25D.platformDepth);
      const lipR = extrude({ x: sx + p.w, y: s.y - h }, T25D.platformDepth);
      this.g.lineStyle(1.6, shade(top, 1.55), 0.85);
      this.g.lineBetween(lipL.x, lipL.y, lipR.x, lipR.y);
      // ...and a shadowed line where the front face meets the drop, so the
      // slab has a bottom as well as a top.
      this.g.lineStyle(1.4, shade(side, 0.5), 0.7);
      this.g.lineBetween(nb.x, nb.y, nbR.x, nbR.y);

      if (p.crumble > 0) {
        // Two cracks, so a crumbling platform is identifiable before it moves.
        this.g.fillStyle(shade(side, 0.5), 0.9);
        this.g.fillRect(sx + p.w * 0.32, s.y - h, 1.5, h);
        this.g.fillRect(sx + p.w * 0.66, s.y - h + 2, 1.5, h - 2);
      }

      if (p.hasSpring) {
        const base = extrude({ x: s.x + p.w / 2, y: s.y - h }, T25D.platformDepth);
        // Compressed frame while the player is standing on it.
        const squashed = world.player.standingOn === p.id && world.player.onGround;
        this.sprite(TEX.spring(squashed), base.x, base.y - 7);
      }
    }
  }

  private drawBoxes(world: World, t: number): void {
    for (const b of world.boxes) {
      const s = toScreen(b.x, b.y, this.camY);
      if (s.y < -40 || s.y > T.H + 40) continue;
      const bob = b.used ? 0 : Math.sin(t * 2 + b.id) * 2;
      const n = extrude({ x: s.x, y: s.y + bob }, T25D.platformDepth * 0.8);
      this.sprite(TEX.box(b.used), n.x, n.y, 1.15);
    }
  }

  private drawPickups(world: World, t: number): void {
    for (const it of world.pickups) {
      if (it.taken) continue;
      const s = toScreen(it.x, it.y, this.camY);
      if (s.y < -30 || s.y > T.H + 30) continue;
      const bob = Math.sin(t * 3 + it.phase) * 4;
      const n = extrude({ x: s.x, y: s.y + bob }, T25D.platformDepth * 0.9);
      this.g.fillStyle(0x000000, 0.18);
      this.g.fillEllipse(n.x, n.y + 12, 16, 5);
      // A slow horizontal squeeze reads as a spin without extra frames.
      const spin = 0.75 + Math.abs(Math.cos(t * 2 + it.phase)) * 0.35;
      const img = this.sprite(TEX.item(it.kind), n.x, n.y);
      img.scaleX *= spin;
    }
  }

  private drawEnemies(world: World, pal: ReturnType<typeof this.palette>, t: number): void {
    for (const e of world.enemies) {
      if (!e.alive) continue;
      const s = toScreen(this.ip(e.px, e.x), this.ip(e.py, e.y), this.camY);
      if (s.y < -40 || s.y > T.H + 40) continue;
      const n = extrude({ x: s.x, y: s.y }, T25D.platformDepth * 0.95);

      // Telegraph ring: an unstompable enemy must announce itself.
      if (e.telegraph > 0) {
        this.g.fillStyle(0xff3b30, 0.25 + Math.sin(t * 20) * 0.15);
        this.g.fillCircle(n.x, n.y, 22);
      }
      this.g.fillStyle(0x000000, 0.2);
      this.g.fillEllipse(n.x, n.y + e.h / 2 + 3, e.w + 4, 5);

      // Flyers flap fast, walkers step to their own pace, hoppers hold a frame
      // while airborne so the anticipation before a jump is readable.
      const rate = e.kind === 'flyer' ? 9 : e.kind === 'walker' ? 5 : 3;
      const frame: 0 | 1 = Math.floor(t * rate + e.id) % 2 === 0 ? 0 : 1;
      // A lit fuse: a growing hot ring plus a whitening tint, so the beat of
      // anticipation before the blast is unmistakable.
      if (e.fuse >= 0) {
        const k = 1 - e.fuse / 0.55;
        this.g.fillStyle(0xff9a3c, 0.25 + k * 0.35);
        this.g.fillCircle(n.x, n.y, 16 + k * 22);
        this.g.lineStyle(2, 0xffd166, 0.5 + k * 0.5);
        this.g.strokeCircle(n.x, n.y, 18 + k * 26);
      }
      const img = this.sprite(TEX.enemy(e.defId, frame), n.x, n.y);
      if (e.vx < 0) img.setFlipX(true);
      if (e.telegraph > 0) img.setTint(0xffaaaa);
      if (e.fuse >= 0) img.setTint(0xfff0d0);
      void pal;
    }

    for (const f of world.fireballs) {
      if (!f.alive) continue;
      const s = toScreen(this.ip(f.px, f.x), this.ip(f.py, f.y), this.camY);
      this.g.fillStyle(0xffd166, 0.9);
      this.g.fillCircle(s.x, s.y, 6);
      this.g.fillStyle(0xff5714, 1);
      this.g.fillCircle(s.x, s.y, 4);
    }
  }

  private drawPlayer(world: World, t: number): void {
    const p = world.player;
    const s = toScreen(this.ip(p.px, p.x), this.ip(p.py, p.y), this.camY);
    const n = extrude({ x: s.x, y: s.y }, T25D.platformDepth);

    // Invincibility flicker; never hide the player entirely or aiming breaks.
    const flick = p.invuln > 0 && Math.floor(t * 12) % 2 === 0;
    const alpha = flick ? 0.45 : 1;

    this.g.fillStyle(0x000000, 0.22 * alpha);
    this.g.fillEllipse(n.x, n.y + p.h / 2 + T25D.shadowLift, p.w + 6, 5);

    if (p.orb > 0) {
      this.g.fillStyle(0xffd60a, 0.25 + Math.sin(t * 14) * 0.12);
      this.g.fillCircle(n.x, n.y, 22);
    }
    if (p.aura > 0) {
      // One orbiting mote per charge: the shield's strength is countable.
      const r = 20 + p.h * 0.3;
      this.g.lineStyle(2, 0x64dfdf, 0.28 + Math.sin(t * 3) * 0.08);
      this.g.strokeCircle(n.x, n.y, r);
      for (let i = 0; i < p.aura; i++) {
        const a = t * 2.6 + (i * Math.PI * 2) / p.aura;
        this.g.fillStyle(0xe8fbff, 0.9);
        this.g.fillCircle(n.x + Math.cos(a) * r, n.y + Math.sin(a) * r, 3.4);
        this.g.fillStyle(0x64dfdf, 0.35);
        this.g.fillCircle(n.x + Math.cos(a) * r, n.y + Math.sin(a) * r, 6);
      }
    }
    if (p.slow > 0) {
      // A slow sweep, so the remaining time is visible without a HUD bar.
      this.g.lineStyle(2, 0x8ecae6, 0.5);
      this.g.beginPath();
      this.g.arc(n.x, n.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.slow / 7));
      this.g.strokePath();
    }
    if (p.magnet > 0) {
      // Shows the pull radius, so its reach is learnable rather than guessed.
      this.g.lineStyle(1.5, 0xef476f, 0.22 + Math.sin(t * 5) * 0.1);
      this.g.strokeCircle(n.x, n.y, EXTRA.magnetRadius * 0.72);
      this.g.lineStyle(1, 0xef476f, 0.35);
      this.g.strokeCircle(n.x, n.y, 26 + Math.sin(t * 4) * 3);
    }

    // Balloon: drawn behind and above, tethered to the player. It has to be
    // big and obvious — it is the most forgiving thing in the game and the
    // player should always know they are carrying one.
    if (p.balloon > 0) {
      const sway = Math.sin(t * 2.2) * 4;
      const by = n.y - 34;
      this.g.lineStyle(1.5, 0xffd9e4, 0.7);
      this.g.lineBetween(n.x, n.y - p.h / 2, n.x + sway * 0.4, by + 12);
      const fade = p.balloon < 2 ? 0.5 + Math.sin(t * 18) * 0.3 : 1;
      this.g.fillStyle(0xff8fab, 0.92 * fade);
      this.g.fillEllipse(n.x + sway, by, 30, 34);
      this.g.fillStyle(0xffc2d4, 0.85 * fade);
      this.g.fillEllipse(n.x + sway - 6, by - 6, 10, 12);
      this.g.fillStyle(0xd45a7a, 0.9 * fade);
      poly(this.g, [
        { x: n.x + sway - 7, y: by + 15 },
        { x: n.x + sway + 7, y: by + 15 },
        { x: n.x + sway, y: by + 21 },
      ]);
    }

    // Wings: a beating pair either side, timed off the flap cooldown so the
    // downstroke lands on the frame the player actually gains height.
    if (p.wings > 0) {
      const beat = p.flapCooldown > 0 ? p.flapCooldown / 0.32 : 0;
      const spread = 12 + (1 - beat) * 8;
      const lift = beat * 9;
      const fade = p.wings < 3 ? 0.45 + Math.sin(t * 16) * 0.3 : 0.95;
      for (const side of [-1, 1] as const) {
        this.g.fillStyle(0xe8f8ff, fade);
        poly(this.g, [
          { x: n.x + side * 4, y: n.y - 4 },
          { x: n.x + side * (4 + spread), y: n.y - 10 - lift },
          { x: n.x + side * (6 + spread * 0.8), y: n.y + 4 - lift * 0.4 },
        ]);
        this.g.fillStyle(0xa8e6ff, fade * 0.8);
        poly(this.g, [
          { x: n.x + side * 4, y: n.y - 2 },
          { x: n.x + side * (3 + spread * 0.7), y: n.y - 6 - lift * 0.7 },
          { x: n.x + side * (5 + spread * 0.55), y: n.y + 5 - lift * 0.3 },
        ]);
      }
    }

    const state = p.onGround ? 'idle' : 'air';
    const frame: 0 | 1 = Math.floor(t * 4) % 2 === 0 ? 0 : 1;
    const img = this.sprite(TEX.player(p.level, state, frame), n.x, n.y);
    img.setDepth(2.6);
    img.setFlipX(p.facing < 0);
    img.setAlpha(alpha);

    // Squash and stretch driven by vertical speed, the cheapest juice there is,
    // plus the landing squash that outlives the impact frame itself.
    const stretch = Math.max(0.78, Math.min(1.28, 1 + p.vy / 2600));
    const land = 1 - this.squash * 0.34;
    img.scaleY *= stretch * land;
    img.scaleX *= (2 - stretch) / land;

    // The power tints the sprite instead of replacing it, so the character stays
    // recognisable as the skin the player chose.
    if (p.power === 'chili') img.setTint(0xff9060);
    else if (p.power === 'feather') img.setTint(0x9fe8e0);
    if (p.orb > 0) img.setTint(0xfff0a0);

    // Charge ring around the player, so the eye never leaves the character.
    if (p.charging && p.charge > 0.02) {
      const r = 15 + p.charge * 9;
      this.g.lineStyle(3, 0xffffff, 0.25);
      this.g.strokeCircle(n.x, n.y, r);
      // Filling reads green, running back down reads amber, so the player can
      // see the meter reverse without looking away from the character.
      const ringColor = p.chargeDir < 0 ? 0xffb703 : p.charge > 0.95 ? 0xffd60a : 0x8ef0c8;
      this.g.lineStyle(3, ringColor, 0.95);
      this.g.beginPath();
      this.g.arc(n.x, n.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.charge);
      this.g.strokePath();
      // A tick at the head of the arc marks which way the meter is travelling.
      const head = -Math.PI / 2 + Math.PI * 2 * p.charge;
      this.g.fillStyle(ringColor, 1);
      this.g.fillCircle(n.x + Math.cos(head) * r, n.y + Math.sin(head) * r, 3.4);
    }
  }

  private drawTrajectory(world: World, t: number): void {
    const p = world.player;
    if (!p.charging || p.charge <= 0.02) return;
    const pal = this.palette(world.maxMetres);
    // With the aim assist up, the preview must show the jump that will actually
    // happen, not the one the meter is displaying.
    const locked = p.scope > 0 && world.aimCharge >= 0;
    const { vx, vy } = launch(locked ? world.aimCharge : p.charge);
    // Traced from the interpolated position so the guide sits on the character
    // rather than a tick behind it, and into a reused buffer so charging does
    // not allocate every frame.
    const tr = traceJump(
      this.ip(p.px, p.x), this.ip(p.py, p.y),
      vx * p.facing, vy, p.w / 2, p.h / 2,
      world.platforms, 260, 1 / 60,
      this.trace,
      0,
      // The guide must feel the wind the jump will, or it points at a landing
      // the crosswind will carry the player straight past.
      world.seed
    );
    const stop = tr.landedAt >= 0 ? tr.landedAt : tr.count - 1;
    if (stop <= 0) return;

    // Dots travel along the arc toward the landing point, which reads as
    // direction rather than a static dotted line (CLAUDE.md §1: signature).
    // Dense enough to read as a line rather than scattered specks, and slow
    // enough that the drift reads as direction instead of flicker.
    const dots = 22;
    const flow = (t * 0.55) % 1;
    for (let i = 0; i < dots; i++) {
      const f = (i + flow) / dots;
      if (f <= 0 || f > 1) continue;
      // Sample between samples so the dots slide smoothly instead of snapping.
      const pos = stop * f;
      const i0 = Math.min(stop, Math.floor(pos));
      const i1 = Math.min(stop, i0 + 1);
      const frac = pos - i0;
      const a0 = tr.points[i0];
      const b0 = tr.points[i1];
      if (!a0 || !b0) continue;
      const s = toScreen(a0.x + (b0.x - a0.x) * frac, a0.y + (b0.y - a0.y) * frac, this.camY);
      const fade = 0.95 - f * 0.35;
      this.fx.fillStyle(pal.trajectory, fade);
      this.fx.fillCircle(s.x, s.y, 3.8 - f * 1.5);
    }

    if (tr.landedAt >= 0) {
      const pt = tr.points[tr.landedAt];
      const s = toScreen(pt.x, pt.y, this.camY);
      // The marker breathes so the eye is drawn to where the jump ends.
      const pulse = 8 + Math.sin(t * 6) * 1.5;
      const color = locked ? 0xb388ff : pal.trajectory;
      this.fx.lineStyle(2.5, color, 1);
      this.fx.strokeCircle(s.x, s.y, pulse);
      this.fx.fillStyle(color, 0.35);
      this.fx.fillCircle(s.x, s.y, pulse * 0.5);
      if (locked) {
        // Crosshair ticks, so "locked on" is unmistakable.
        this.fx.lineStyle(2, color, 0.95);
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          this.fx.lineBetween(
            s.x + dx * (pulse + 3), s.y + dy * (pulse + 3),
            s.x + dx * (pulse + 9), s.y + dy * (pulse + 9)
          );
        }
      }
    }
  }

  /** Red edge pulse when the lava is closing in — the main tension cue. */
  private drawVignette(world: World, t: number): void {
    const dist = world.player.y - world.lavaY;
    if (dist > 260) return;
    // Bottom-only: a strip across the top would sit behind the HUD and read as
    // a dirty band rather than danger.
    const k = Math.max(0, Math.min(1, (260 - dist) / 260));
    const pulse = 0.75 + Math.sin(t * 7) * 0.25 * k;
    for (let i = 3; i >= 1; i--) {
      this.fx.fillStyle(0xff2000, k * 0.16 * i * pulse);
      this.fx.fillRect(0, T.H - 42 * i, T.W, 42 * i);
    }
  }

  resize(): void {
    /* Phaser's Scale.FIT handles the letterboxing; the logical size is fixed. */
  }

  /** Accent colour for the current biome, so bursts match the palette. */
  accentAt(metres: number): number {
    return this.palette(metres).accent;
  }

  destroy(): void {
    for (const s of this.sprites) s.destroy();
    this.sprites = [];
    this.particles.clear();
    this.bg.destroy();
    this.mid.destroy();
    this.g.destroy();
    this.fx.destroy();
    void this.scene;
  }
}

export { FOCAL };
