import * as THREE from 'three';
import { T } from '@/config/tuning';
import type { GameEvent } from '@/core/types';
import { Scene } from './Scene';

/**
 * Hit-stop, shake, punch-in and slow motion — the four things in GDD §6.5 that
 * make a tap feel like a punch.
 *
 * They all work the same way: an event sets a timer, and the timer bends either
 * the clock or the camera for a fraction of a second. Hit-stop is the important
 * one and the least obvious — freezing the simulation for 40 ms on contact is
 * what makes a hit land rather than merely happen. It costs nothing and it is
 * the single biggest difference between this and the prototype.
 */
export class Juice {
  /** Seconds of frozen simulation still owed. */
  private stop = 0;
  /** Shake strength, 0..1, decaying. */
  private shake = 0;
  /** Punch-in progress toward the last struck side. */
  private punch = 0;
  private punchSide = 1;
  /** Slow motion left, in seconds. */
  private slow = 0;

  private readonly base = new THREE.Vector3(0, 0, Scene.DIST);

  /** Read the frame's events and set the timers. */
  feed(events: readonly GameEvent[]): void {
    for (const e of events) {
      switch (e.kind) {
        case 'hit':
        case 'break':
          this.stop = Math.max(this.stop, T.JUICE.hitStopMs.hit / 1000);
          this.shake = Math.max(this.shake, T.JUICE.shake[1]);
          this.punchTo(e.side ?? 1, 0.6);
          break;
        case 'kill':
          this.stop = Math.max(this.stop, T.JUICE.hitStopMs.hit / 1000);
          this.shake = Math.max(this.shake, T.JUICE.shake[1]);
          this.punchTo(e.side ?? 1, 1);
          break;
        case 'finisher':
          this.stop = Math.max(this.stop, T.JUICE.hitStopMs.finisher / 1000);
          this.slow = Math.max(this.slow, T.JUICE.slowMoS);
          this.shake = Math.max(this.shake, T.JUICE.shake[2]);
          break;
        case 'ult':
        case 'duelWin':
          this.stop = Math.max(this.stop, T.JUICE.hitStopMs.boss / 1000);
          this.slow = Math.max(this.slow, T.JUICE.slowMoS);
          this.shake = 1;
          break;
        case 'hurt':
        case 'friendly':
          this.shake = 1;
          this.stop = Math.max(this.stop, T.JUICE.hitStopMs.boss / 1000);
          break;
        case 'whiff':
          // A whiff gets a shove rather than a shake: the punishment is that
          // the world lurches and you are not in control of it for a moment.
          this.punchTo(e.side ?? 1, 0.35);
          break;
        case 'parry':
        case 'gong':
          this.shake = Math.max(this.shake, T.JUICE.shake[1]);
          this.punchTo(e.side ?? 1, 0.8);
          break;
        case 'boon':
          this.stop = Math.max(this.stop, T.JUICE.hitStopMs.boss / 1000);
          this.slow = Math.max(this.slow, T.JUICE.slowMoS);
          this.shake = 1;
          break;
        case 'mount':
          this.shake = Math.max(this.shake, T.JUICE.shake[2]);
          break;
        default:
          break;
      }
    }
  }

  private punchTo(side: number, strength: number): void {
    this.punchSide = side;
    this.punch = Math.max(this.punch, strength);
  }

  /**
   * How much simulation time a real frame is worth.
   *
   * Returns zero while hit-stop is running, which is what makes the freeze a
   * freeze: the renderer keeps drawing at full rate and the fight does not move.
   */
  simScale(dtReal: number): number {
    if (this.stop > 0) {
      this.stop -= dtReal;
      return 0;
    }
    return this.slow > 0 ? 0.35 : 1;
  }

  /** Decay the timers and move the camera. Called once a frame, after simScale. */
  update(dtReal: number, camera: THREE.PerspectiveCamera, world: THREE.Group): void {
    if (this.slow > 0) this.slow -= dtReal;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dtReal * 3.2);
    if (this.punch > 0) this.punch = Math.max(0, this.punch - dtReal * 3.6);

    // Punch-in: a small push toward the side that was hit. Capped at the 2% in
    // CLAUDE.md §3, because more than that starts to break the 1:1 rule the
    // strike box depends on.
    const zoom = 1 - this.punch * T.JUICE.punchIn;
    camera.position.set(this.punchSide * this.punch * 14, this.punch * 4, this.base.z * zoom);
    camera.lookAt(this.punchSide * this.punch * 8, 0, 0);

    // Shake moves the world, not the camera, so it cannot fight the punch-in.
    const s = this.shake * this.shake * 9;
    world.position.set((Math.random() * 2 - 1) * s, (Math.random() * 2 - 1) * s, 0);
  }

  /** True while the simulation is frozen — the HUD dims its animations too. */
  get frozen(): boolean {
    return this.stop > 0;
  }
}
