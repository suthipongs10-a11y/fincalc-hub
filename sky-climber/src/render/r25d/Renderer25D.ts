import Phaser from 'phaser';
import { T, T25D } from '@/config/tuning';
import { BIOMES, biomeIndexAt, type DecorKind } from '@/config/biomes';
import { createTrace, traceJump } from '@/sim/aim';
import { launch } from '@/sim/physics';
import type { World } from '@/sim/world';
import type { Renderer } from '@/render/Renderer';
import { FOCAL, extrude, mix, shade, toScreen, type P2 } from '@/render/r25d/projection';
import { Particles, type BurstKind } from '@/render/r25d/particles';
import { ART_SCALE, TEX, buildPlayerTextures, buildTextures } from '@/render/r25d/textures';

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
  /** Deterministic decor, generated once and scrolled with parallax. */
  private decor: Array<Array<{ x: number; y: number; r: number }>> = [];
  private particles = new Particles();
  /** Reused sprite pool; entities are positioned each frame, never recreated. */
  private sprites: Phaser.GameObjects.Image[] = [];
  private spriteCursor = 0;
  /** Art is rendered at ART_SCALE device px per art px, so undo that here. */
  private static readonly SPRITE_SCALE = 1.3 / ART_SCALE;
  private lastTime = 0;
  /** Full-screen flash, used sparingly for power-ups and personal bests. */
  private flash = 0;
  private flashColor = 0xffffff;
  /** Interpolation factor for the frame being drawn, in [0, 1). */
  private a = 0;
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
    this.buildDecor();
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

  private buildDecor(): void {
    // A fixed pseudo-random field per parallax layer, tiled vertically.
    let s = 12345;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let layer = 0; layer < T25D.parallax.length; layer++) {
      const items = [];
      // Far layers are few and large, near layers many and small. That contrast
      // is most of the depth illusion.
      const count = layer < 2 ? 7 + layer * 4 : 16 + layer * 7;
      for (let i = 0; i < count; i++) {
        items.push({
          x: rnd() * T.W,
          y: rnd() * T.H * 2,
          r: layer < 2 ? 26 + rnd() * 46 : 2 + rnd() * 7,
        });
      }
      this.decor.push(items);
    }
  }

  /**
   * One decor shape. The silhouette carries the biome far more than colour
   * does - a hill and a cloud at the same tint still read as different places.
   */
  private decorShape(
    kind: DecorKind,
    x: number,
    y: number,
    r: number,
    layer: number,
    t: number
  ): void {
    const g = this.mid;
    switch (kind) {
      case 'hills':
        if (layer < 2) {
          g.fillEllipse(x, y + r * 0.55, r * 2.4, r * 1.5);
        } else {
          // Distant treetops: a crown and a trunk is enough at this size.
          g.fillEllipse(x, y, r * 1.4, r * 1.7);
          g.fillRect(x - r * 0.18, y, r * 0.36, r * 1.2);
        }
        break;
      case 'clouds':
        g.fillEllipse(x, y, r * 2.2, r * 1.1);
        g.fillEllipse(x - r * 0.6, y + r * 0.2, r * 1.3, r * 0.9);
        g.fillEllipse(x + r * 0.7, y + r * 0.15, r * 1.1, r * 0.8);
        break;
      case 'stars':
        if (layer < 2) {
          // A distant planet, with a ring on the larger ones.
          g.fillCircle(x, y, r * 0.7);
          if (r > 50) g.fillEllipse(x, y, r * 2.2, r * 0.28);
        } else {
          const twinkle = 0.6 + Math.abs(Math.sin(t * 1.5 + x)) * 0.6;
          g.fillCircle(x, y, r * 0.5 * twinkle);
        }
        break;
      case 'rocks':
        if (layer < 2) {
          g.fillTriangle(x - r, y + r, x + r, y + r, x + r * 0.2, y - r * 1.1);
        } else {
          g.fillTriangle(x - r, y + r, x + r, y + r, x, y - r);
        }
        break;
    }
  }

  /** Fire a particle burst at a world position. Called from GameScene events. */
  emit(kind: BurstKind, x: number, y: number, accent = 0xffd166): void {
    this.particles.burst(kind, x, y, accent);
  }

  /** Tint the whole screen briefly. */
  screenFlash(color: number, strength = 0.35): void {
    this.flash = strength;
    this.flashColor = color;
  }

  /**
   * Blend a value between its previous and current simulation state. Everything
   * that moves is drawn through this, which is what keeps motion even on a
   * display whose refresh rate is not a multiple of the simulation rate.
   */
  private ip(prev: number, cur: number): number {
    return prev + (cur - prev) * this.a;
  }

  draw(world: World, timeMs: number): void {
    const t = timeMs / 1000;
    this.a = world.alpha;
    this.camY = this.ip(world.prevCamY, world.camY);
    // Clamped so a dropped frame cannot teleport every particle off screen.
    const dt = Math.min(0.05, this.lastTime ? (timeMs - this.lastTime) / 1000 : 1 / 60);
    this.lastTime = timeMs;
    const pal = this.palette(world.maxMetres);
    this.drawSky(pal, this.camY, t, BIOMES[biomeIndexAt(world.maxMetres)].decor);
    this.drawLava(world, pal, t);
    this.g.clear();
    this.spriteCursor = 0;
    this.drawPlatforms(world, pal);
    this.drawBoxes(world, t);
    this.drawPickups(world, t);
    this.drawEnemies(world, pal, t);
    this.drawPlayer(world, t);
    // Hide whatever the frame did not claim.
    for (let i = this.spriteCursor; i < this.sprites.length; i++) this.sprites[i].setVisible(false);

    this.fx.clear();
    this.particles.draw(this.fx, this.camY, dt);
    this.drawTrajectory(world, t);
    this.drawVignette(world, pal);
    if (this.flash > 0) {
      this.fx.fillStyle(this.flashColor, this.flash);
      this.fx.fillRect(0, 0, T.W, T.H);
      this.flash = Math.max(0, this.flash - dt * 1.6);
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

  private drawSky(
    pal: ReturnType<typeof this.palette>,
    camY: number,
    t: number,
    kind: DecorKind
  ): void {
    this.bg.clear();
    this.bg.fillGradientStyle(pal.sky0, pal.sky0, pal.sky1, pal.sky1, 1);
    this.bg.fillRect(0, 0, T.W, T.H);

    this.mid.clear();
    // Parallax decor: far layers barely move, near layers slide past quickly.
    for (let layer = 0; layer < this.decor.length; layer++) {
      const p = T25D.parallax[layer];
      const alpha = layer < 2 ? 0.06 + layer * 0.04 : 0.1 + layer * 0.05;
      this.mid.fillStyle(pal.fog, alpha);
      const tile = T.H * 2;
      const shift = ((camY * p) % tile + tile) % tile;
      for (const d of this.decor[layer]) {
        const y = ((d.y + shift) % tile + tile) % tile;
        // Draw the tile above as well so shapes never pop in at the edges.
        for (const oy of [y - tile, y]) {
          if (oy < -120 || oy > T.H + 120) continue;
          const wobble = Math.sin(t * 0.25 + d.x) * (layer + 1) * 0.6;
          this.decorShape(kind, d.x + wobble, oy, d.r, layer, t);
        }
      }
    }
  }

  private drawLava(world: World, pal: ReturnType<typeof this.palette>, t: number): void {
    const s = toScreen(0, world.lavaY, this.camY);
    if (s.y < -40) return;
    const top = Math.max(-40, s.y);

    // Glow above the surface, strongest when the lava is close.
    const proximity = Math.max(0, Math.min(1, (T.H - top) / T.H));
    this.mid.fillStyle(0xff3b00, 0.1 + proximity * 0.18);
    this.mid.fillRect(0, top - 60, T.W, 60);

    this.mid.fillStyle(0xff5a1f, 1);
    this.mid.fillRect(0, top, T.W, T.H - top + 40);
    this.mid.fillStyle(0xffd166, 0.9);
    // Wavy crest so the surface reads as liquid, not a coloured rectangle.
    const pts: P2[] = [{ x: 0, y: T.H + 40 }];
    for (let x = 0; x <= T.W; x += 12) {
      pts.push({ x, y: top + Math.sin(x * 0.06 + t * 3) * 3 + Math.sin(x * 0.02 - t * 2) * 2 });
    }
    pts.push({ x: T.W, y: T.H + 40 });
    poly(this.mid, pts);
    void pal;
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

  private drawPlatforms(world: World, pal: ReturnType<typeof this.palette>): void {
    for (const p of world.platforms) {
      const s = toScreen(this.ip(p.px, p.x), p.y, this.camY);
      if (s.y < -60 || s.y > T.H + 60) continue;
      const h = 10;
      // Moving platforms read as a different material so they are never a surprise.
      const top = p.vx !== 0 ? shade(pal.top, 1.15) : pal.top;
      const side = p.vx !== 0 ? shade(pal.side, 1.1) : pal.side;
      this.slab(this.g, s.x, s.y - h, p.w, h, T25D.platformDepth, top, side);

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
      const img = this.sprite(TEX.enemy(e.defId, frame), n.x, n.y);
      if (e.vx < 0) img.setFlipX(true);
      if (e.telegraph > 0) img.setTint(0xffaaaa);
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

    const state = p.onGround ? 'idle' : 'air';
    const frame: 0 | 1 = Math.floor(t * 4) % 2 === 0 ? 0 : 1;
    const img = this.sprite(TEX.player(p.size === 'big', state, frame), n.x, n.y);
    img.setDepth(2.6);
    img.setFlipX(p.facing < 0);
    img.setAlpha(alpha);

    // Squash and stretch driven by vertical speed, the cheapest juice there is.
    const stretch = Math.max(0.78, Math.min(1.28, 1 + p.vy / 2600));
    img.scaleY *= stretch;
    img.scaleX *= 2 - stretch;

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
    const { vx, vy } = launch(p.charge);
    // Traced from the interpolated position so the guide sits on the character
    // rather than a tick behind it, and into a reused buffer so charging does
    // not allocate every frame.
    const tr = traceJump(
      this.ip(p.px, p.x), this.ip(p.py, p.y),
      vx * p.facing, vy, p.w / 2, p.h / 2,
      world.platforms, 260, 1 / 60,
      this.trace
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
      this.fx.lineStyle(2.5, pal.trajectory, 1);
      this.fx.strokeCircle(s.x, s.y, pulse);
      this.fx.fillStyle(pal.trajectory, 0.35);
      this.fx.fillCircle(s.x, s.y, pulse * 0.5);
    }
  }

  /** Red edge pulse when the lava is closing in — the main tension cue. */
  private drawVignette(world: World, pal: ReturnType<typeof this.palette>): void {
    const dist = world.player.y - world.lavaY;
    if (dist > 220) return;
    const a = Math.max(0, Math.min(0.55, (220 - dist) / 220)) * 0.6;
    // Bottom-only: a strip across the top would sit behind the HUD and read as
    // a dirty band rather than danger.
    this.fx.fillStyle(0xff2000, a);
    this.fx.fillRect(0, T.H - 70, T.W, 70);
    this.fx.fillStyle(0xff2000, a * 0.5);
    this.fx.fillRect(0, T.H - 110, T.W, 40);
    void pal;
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
