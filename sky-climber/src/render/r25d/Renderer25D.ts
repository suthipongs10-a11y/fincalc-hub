import Phaser from 'phaser';
import { EXTRA, T, T25D } from '@/config/tuning';
import { BIOMES, biomeIndexAt } from '@/config/biomes';
import { createTrace, traceJump } from '@/sim/aim';
import { launch } from '@/sim/physics';
import type { World } from '@/sim/world';
import type { Renderer } from '@/render/Renderer';
import { FOCAL, extrude, mix, shade, toScreen, type P2 } from '@/render/r25d/projection';
import { Particles, type BurstKind } from '@/render/r25d/particles';
import { Backdrop } from '@/render/r25d/backdrop';
import { Lava } from '@/render/r25d/lava';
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
  private backdrop = new Backdrop();
  private lavaFx = new Lava();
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
    const pal = this.palette(world.maxMetres);
    const kind = BIOMES[biomeIndexAt(world.maxMetres)].decor;
    this.bg.clear();
    this.backdrop.draw(this.bg, pal, this.camY, t, kind);
    this.mid.clear();
    // Proximity drives every part of the lava effect, so compute it once.
    const gap = world.player.y - world.lavaY;
    const proximity = Math.max(0, Math.min(1, 1 - gap / (T.H * 0.75)));
    this.lavaFx.draw(this.mid, world.lavaY, this.camY, t, dt, proximity);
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
      this.slab(this.g, sx, s.y - h, p.w, h, T25D.platformDepth, top, side);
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

    const state = p.onGround ? 'idle' : 'air';
    const frame: 0 | 1 = Math.floor(t * 4) % 2 === 0 ? 0 : 1;
    const img = this.sprite(TEX.player(p.level, state, frame), n.x, n.y);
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
