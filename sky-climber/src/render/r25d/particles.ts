import type { BurstKind } from '@/render/Renderer';
import { T25D } from '@/config/tuning';
import { extrude, toScreen } from '@/render/r25d/projection';
import type Phaser from 'phaser';

/**
 * Pooled vector particles.
 *
 * Impact feedback is what makes a jump feel like it landed rather than stopped.
 * The pool is fixed-size and reused, so a long run never allocates - which is
 * the difference between steady 60fps and a stutter every few seconds on a mid
 * range phone.
 */

export type { BurstKind };

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  gravity: number;
}

const POOL = 140;

export class Particles {
  private pool: Particle[] = [];
  private cursor = 0;

  constructor() {
    for (let i = 0; i < POOL; i++) {
      this.pool.push({
        active: false, x: 0, y: 0, vx: 0, vy: 0,
        life: 0, maxLife: 1, size: 2, color: 0xffffff, gravity: 0,
      });
    }
  }

  /** Spawn a burst in WORLD (Y-up) coordinates. */
  burst(kind: BurstKind, x: number, y: number, accent: number): void {
    switch (kind) {
      case 'land':
        this.emit(6, x, y, { spread: 70, up: 40, life: 0.32, size: 3, color: 0xffffff, gravity: -180 });
        break;
      case 'stomp':
        this.emit(12, x, y, { spread: 150, up: 120, life: 0.45, size: 3.5, color: accent, gravity: -400 });
        break;
      case 'coin':
        this.emit(5, x, y, { spread: 45, up: 140, life: 0.5, size: 2.5, color: 0xffd166, gravity: -260 });
        break;
      case 'wall':
        this.emit(5, x, y, { spread: 90, up: 60, life: 0.28, size: 2.5, color: 0xffffff, gravity: -220 });
        break;
      case 'power':
        this.emit(18, x, y, { spread: 190, up: 190, life: 0.6, size: 4, color: accent, gravity: -120 });
        break;
      case 'hurt':
        this.emit(10, x, y, { spread: 130, up: 100, life: 0.4, size: 3, color: 0xff4d6d, gravity: -380 });
        break;
    }
  }

  private emit(
    count: number,
    x: number,
    y: number,
    o: { spread: number; up: number; life: number; size: number; color: number; gravity: number }
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % POOL;
      const angle = (i / count) * Math.PI * 2;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * o.spread * (0.5 + Math.abs(Math.sin(i * 12.9898)) );
      p.vy = Math.sin(angle) * o.up * 0.6 + o.up * 0.5;
      p.life = o.life;
      p.maxLife = o.life;
      p.size = o.size;
      p.color = o.color;
      p.gravity = o.gravity;
    }
  }

  /** Advance and draw. `dt` is clamped by the caller. */
  draw(g: Phaser.GameObjects.Graphics, camY: number, dt: number): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const s = extrude(toScreen(p.x, p.y, camY), T25D.platformDepth);
      const t = p.life / p.maxLife;
      g.fillStyle(p.color, t * 0.9);
      g.fillCircle(s.x, s.y, p.size * (0.4 + t * 0.6));
    }
  }

  clear(): void {
    for (const p of this.pool) p.active = false;
  }
}
