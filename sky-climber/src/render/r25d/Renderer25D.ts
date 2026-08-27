import Phaser from 'phaser';
import { T, T25D } from '@/config/tuning';
import { BIOMES } from '@/config/biomes';
import { ITEMS } from '@/config/items';
import { traceJump } from '@/sim/aim';
import { launch } from '@/sim/physics';
import type { World } from '@/sim/world';
import type { Renderer } from '@/render/Renderer';
import { FOCAL, extrude, mix, shade, toScreen, type P2 } from '@/render/r25d/projection';
import { Particles, type BurstKind } from '@/render/r25d/particles';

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
  private lastTime = 0;
  /** Full-screen flash, used sparingly for power-ups and personal bests. */
  private flash = 0;
  private flashColor = 0xffffff;

  constructor(private scene: Phaser.Scene) {
    this.bg = scene.add.graphics().setDepth(0);
    this.mid = scene.add.graphics().setDepth(1);
    this.g = scene.add.graphics().setDepth(2);
    this.fx = scene.add.graphics().setDepth(3);
    this.buildDecor();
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
      // Far layers are few and huge (distant masses), near layers many and
      // small (drifting motes). That contrast is most of the depth illusion.
      const count = layer < 2 ? 6 + layer * 3 : 18 + layer * 8;
      for (let i = 0; i < count; i++) {
        items.push({
          x: rnd() * T.W,
          y: rnd() * T.H * 2,
          r: layer < 2 ? 40 + rnd() * 70 : 2 + rnd() * 7,
        });
      }
      this.decor.push(items);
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

  draw(world: World, timeMs: number): void {
    const t = timeMs / 1000;
    // Clamped so a dropped frame cannot teleport every particle off screen.
    const dt = Math.min(0.05, this.lastTime ? (timeMs - this.lastTime) / 1000 : 1 / 60);
    this.lastTime = timeMs;
    const pal = this.palette(world.maxMetres);
    this.drawSky(pal, world.camY, t);
    this.drawLava(world, pal, t);
    this.g.clear();
    this.drawPlatforms(world, pal);
    this.drawBoxes(world, t);
    this.drawPickups(world, t);
    this.drawEnemies(world, pal, t);
    this.drawPlayer(world, t);
    this.fx.clear();
    this.particles.draw(this.fx, world.camY, dt);
    this.drawTrajectory(world);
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

  private drawSky(pal: ReturnType<typeof this.palette>, camY: number, t: number): void {
    this.bg.clear();
    this.bg.fillGradientStyle(pal.sky0, pal.sky0, pal.sky1, pal.sky1, 1);
    this.bg.fillRect(0, 0, T.W, T.H);

    this.mid.clear();
    // Parallax decor: far layers barely move, near layers slide past quickly.
    for (let layer = 0; layer < this.decor.length; layer++) {
      const p = T25D.parallax[layer];
      const alpha = layer < 2 ? 0.05 + layer * 0.03 : 0.08 + layer * 0.04;
      this.mid.fillStyle(pal.fog, alpha);
      const tile = T.H * 2;
      const shift = ((camY * p) % tile + tile) % tile;
      for (const d of this.decor[layer]) {
        let y = ((d.y + shift) % tile + tile) % tile;
        // Draw the tile above as well so shapes never pop in at the edges.
        for (const oy of [y - tile, y]) {
          if (oy < -20 || oy > T.H + 20) continue;
          const wobble = Math.sin(t * 0.25 + d.x) * (layer + 1) * 0.6;
          this.mid.fillCircle(d.x + wobble, oy, d.r);
        }
      }
    }
  }

  private drawLava(world: World, pal: ReturnType<typeof this.palette>, t: number): void {
    const s = toScreen(0, world.lavaY, world.camY);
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
      const s = toScreen(p.x, p.y, world.camY);
      if (s.y < -60 || s.y > T.H + 60) continue;
      const h = 10;
      // Moving platforms read as a different material so they are never a surprise.
      const top = p.vx !== 0 ? shade(pal.top, 1.15) : pal.top;
      const side = p.vx !== 0 ? shade(pal.side, 1.1) : pal.side;
      this.slab(this.g, s.x, s.y - h, p.w, h, T25D.platformDepth, top, side);

      if (p.hasSpring) {
        const cx = s.x + p.w / 2;
        const base = extrude({ x: cx, y: s.y - h }, T25D.platformDepth);
        this.g.fillStyle(0x9bd44b, 1);
        this.g.fillRoundedRect(base.x - 9, base.y - 12, 18, 12, 4);
        this.g.fillStyle(0x5d8a2a, 1);
        this.g.fillRect(base.x - 9, base.y - 4, 18, 4);
      }
    }
  }

  private drawBoxes(world: World, t: number): void {
    for (const b of world.boxes) {
      const s = toScreen(b.x, b.y, world.camY);
      if (s.y < -40 || s.y > T.H + 40) continue;
      const bob = b.used ? 0 : Math.sin(t * 2 + b.id) * 2;
      const n = extrude({ x: s.x, y: s.y + bob }, T25D.platformDepth * 0.8);
      const body = b.used ? 0x6b5a4a : 0xd9873f;
      this.slab(this.g, n.x - 11, n.y - 11, 22, 22, 14, body, shade(body, 0.6));
      if (!b.used) {
        this.g.fillStyle(0xfff3b0, 1);
        // A simple "?" glyph built from two blocks and a dot.
        this.g.fillRect(n.x - 4, n.y - 7, 8, 3);
        this.g.fillRect(n.x + 1, n.y - 5, 3, 5);
        this.g.fillRect(n.x - 2, n.y - 1, 6, 3);
        this.g.fillRect(n.x - 2, n.y + 4, 3, 3);
      }
    }
  }

  private drawPickups(world: World, t: number): void {
    for (const it of world.pickups) {
      if (it.taken) continue;
      const s = toScreen(it.x, it.y, world.camY);
      if (s.y < -30 || s.y > T.H + 30) continue;
      const bob = Math.sin(t * 3 + it.phase) * 4;
      const n = extrude({ x: s.x, y: s.y + bob }, T25D.platformDepth * 0.9);
      const color = ITEMS[it.kind].color;
      this.g.fillStyle(0x000000, 0.18);
      this.g.fillEllipse(n.x, n.y + 12, 16, 5);
      this.g.fillStyle(shade(color, 0.7), 1);
      this.g.fillCircle(n.x, n.y + 1, it.kind === 'fruit' ? 6 : 8);
      this.g.fillStyle(color, 1);
      this.g.fillCircle(n.x - 1, n.y - 1, it.kind === 'fruit' ? 5 : 7);
      this.g.fillStyle(0xffffff, 0.65);
      this.g.fillCircle(n.x - 3, n.y - 3, 2);
    }
  }

  private drawEnemies(world: World, pal: ReturnType<typeof this.palette>, t: number): void {
    for (const e of world.enemies) {
      if (!e.alive) continue;
      const s = toScreen(e.x, e.y, world.camY);
      if (s.y < -40 || s.y > T.H + 40) continue;
      const n = extrude({ x: s.x, y: s.y }, T25D.platformDepth * 0.95);
      const base = e.unstompable ? 0xd7263d : pal.enemy;

      // Telegraph ring: an unstompable enemy must announce itself.
      if (e.telegraph > 0) {
        this.g.fillStyle(0xff3b30, 0.25 + Math.sin(t * 20) * 0.15);
        this.g.fillCircle(n.x, n.y, 22);
      }
      this.g.fillStyle(0x000000, 0.2);
      this.g.fillEllipse(n.x, n.y + e.h / 2 + 3, e.w + 4, 5);
      this.slab(this.g, n.x - e.w / 2, n.y - e.h / 2, e.w, e.h, 12, base, shade(base, 0.55));

      const top = n.y - e.h / 2;
      if (e.unstompable) {
        // Spikes say "do not land on me" before the player has to learn it.
        this.g.fillStyle(shade(base, 1.5), 1);
        for (let i = -1; i <= 1; i++) {
          this.g.fillTriangle(n.x + i * 6 - 3, top, n.x + i * 6 + 3, top, n.x + i * 6, top - 7);
        }
      } else if (e.kind === 'flyer') {
        // Beating wings, so an airborne threat reads differently from a walker.
        const flap = Math.sin(t * 14 + e.id) * 4;
        this.g.fillStyle(shade(base, 1.4), 0.9);
        this.g.fillTriangle(n.x - e.w / 2, n.y, n.x - e.w / 2 - 9, n.y - 3 + flap, n.x - e.w / 2, n.y + 5);
        this.g.fillTriangle(n.x + e.w / 2, n.y, n.x + e.w / 2 + 9, n.y - 3 + flap, n.x + e.w / 2, n.y + 5);
      }

      // Angry eyes: glowing pupils under a heavy brow, never the player's look.
      const look = e.vx >= 0 ? 2 : -2;
      const eyeY = n.y - e.h / 4;
      this.g.fillStyle(0xffe066, 1);
      this.g.fillCircle(n.x - 3.5 + look, eyeY, 2.4);
      this.g.fillCircle(n.x + 3.5 + look, eyeY, 2.4);
      this.g.fillStyle(shade(base, 0.4), 1);
      this.g.fillTriangle(n.x - 7, eyeY - 5, n.x - 0.5, eyeY - 5, n.x - 7, eyeY - 1);
      this.g.fillTriangle(n.x + 7, eyeY - 5, n.x + 0.5, eyeY - 5, n.x + 7, eyeY - 1);
    }

    for (const f of world.fireballs) {
      if (!f.alive) continue;
      const s = toScreen(f.x, f.y, world.camY);
      this.g.fillStyle(0xffd166, 0.9);
      this.g.fillCircle(s.x, s.y, 6);
      this.g.fillStyle(0xff5714, 1);
      this.g.fillCircle(s.x, s.y, 4);
    }
  }

  private drawPlayer(world: World, t: number): void {
    const p = world.player;
    const s = toScreen(p.x, p.y, world.camY);
    const n = extrude({ x: s.x, y: s.y }, T25D.platformDepth);

    // Invincibility flicker; never hide the player entirely or aiming breaks.
    const flick = p.invuln > 0 && Math.floor(t * 12) % 2 === 0;
    const alpha = flick ? 0.45 : 1;

    // Squash and stretch driven by vertical speed, the cheapest juice there is.
    const stretch = Math.max(0.75, Math.min(1.3, 1 + p.vy / 2600));
    const w = p.w * (2 - stretch);
    const h = p.h * stretch;

    this.g.fillStyle(0x000000, 0.22 * alpha);
    this.g.fillEllipse(n.x, n.y + p.h / 2 + T25D.shadowLift, p.w + 6, 5);

    if (p.orb > 0) {
      this.g.fillStyle(0xffd60a, 0.25 + Math.sin(t * 14) * 0.12);
      this.g.fillCircle(n.x, n.y, 20);
    }

    const body =
      p.power === 'chili' ? 0xff5714 : p.power === 'feather' ? 0x4ecdc4 : 0xf2b880;
    this.g.setAlpha(alpha);
    this.slab(this.g, n.x - w / 2, n.y - h / 2, w, h, 16, body, shade(body, 0.55));

    // Ears and tail: enough silhouette to read as a creature rather than a box,
    // and the tail leans against travel so motion is legible mid-air.
    const ear = shade(body, 0.8);
    this.g.fillStyle(ear, 1);
    this.g.fillTriangle(n.x - w / 2, n.y - h / 2 + 2, n.x - w / 2 + 6, n.y - h / 2 - 7, n.x - w / 2 + 8, n.y - h / 2 + 2);
    this.g.fillTriangle(n.x + w / 2, n.y - h / 2 + 2, n.x + w / 2 - 6, n.y - h / 2 - 7, n.x + w / 2 - 8, n.y - h / 2 + 2);
    const tailDir = -Math.sign(p.vx || p.facing);
    this.g.fillStyle(shade(body, 1.15), 1);
    this.g.fillEllipse(n.x + tailDir * (w / 2 + 4), n.y + h / 6, 12, 7);
    this.g.fillStyle(shade(body, 1.3), 1);
    this.g.fillEllipse(n.x, n.y + h / 5, w * 0.55, h * 0.35);

    // Face, always pointing where the next jump will go.
    const look = p.facing * 3;
    this.g.fillStyle(0xffffff, 1);
    this.g.fillCircle(n.x - 3 + look, n.y - h / 5, 3);
    this.g.fillCircle(n.x + 3 + look, n.y - h / 5, 3);
    this.g.fillStyle(0x241a12, 1);
    this.g.fillCircle(n.x - 3 + look * 1.5, n.y - h / 5, 1.5);
    this.g.fillCircle(n.x + 3 + look * 1.5, n.y - h / 5, 1.5);
    this.g.setAlpha(1);

    // Charge ring around the player, so the eye never leaves the character.
    if (p.charging && p.charge > 0.02) {
      const r = 15 + p.charge * 9;
      this.g.lineStyle(3, 0xffffff, 0.25);
      this.g.strokeCircle(n.x, n.y, r);
      this.g.lineStyle(3, p.charge > 0.95 ? 0xffd60a : 0x8ef0c8, 0.95);
      this.g.beginPath();
      this.g.arc(n.x, n.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.charge);
      this.g.strokePath();
    }
  }

  private drawTrajectory(world: World): void {
    const p = world.player;
    if (!p.charging || p.charge <= 0.02) return;
    const pal = this.palette(world.maxMetres);
    const { vx, vy } = launch(p.charge);
    const tr = traceJump(
      p.x, p.y, vx * p.facing, vy, p.w / 2, p.h / 2,
      world.platforms, 260, 1 / 60
    );
    const stop = tr.landedAt >= 0 ? tr.landedAt : tr.points.length - 1;
    // 12 evenly spaced dots, fading out along the arc (CLAUDE.md §1: signature).
    const dots = 12;
    for (let i = 1; i <= dots; i++) {
      const idx = Math.floor((stop * i) / dots);
      const pt = tr.points[idx];
      if (!pt) break;
      const s = toScreen(pt.x, pt.y, world.camY);
      const a = 0.85 - (i / dots) * 0.6;
      this.fx.fillStyle(pal.trajectory, a);
      this.fx.fillCircle(s.x, s.y, 3.2 - (i / dots) * 1.2);
    }
    if (tr.landedAt >= 0) {
      const pt = tr.points[tr.landedAt];
      const s = toScreen(pt.x, pt.y, world.camY);
      this.fx.lineStyle(2, pal.trajectory, 0.9);
      this.fx.strokeCircle(s.x, s.y, 7);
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
    this.particles.clear();
    this.bg.destroy();
    this.mid.destroy();
    this.g.destroy();
    this.fx.destroy();
    void this.scene;
  }
}

export { FOCAL };
