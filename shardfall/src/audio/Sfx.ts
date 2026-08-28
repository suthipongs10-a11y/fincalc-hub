import type { RunEvent } from '@/core/events';

/**
 * Sound, synthesised on the spot.
 *
 * These are the prototype's beeps at the prototype's frequencies. That is
 * deliberate and it is not laziness: the M1 gate is that the port feels like
 * v3, and a game's feel is half sound — a landing that thuds a tone lower than
 * you remember reads as a different game even when the physics are identical.
 * The two-layer material sounds GDD section 3.2 asks for are M2's work.
 *
 * Everything here reads the same event list the renderer does (ARCH.md section
 * 4), so a sound cannot drift out of step with the flash that caused it.
 */

type Wave = 'sine' | 'square' | 'sawtooth' | 'triangle';

export class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;

  /** Browsers only allow audio to start inside a gesture; call from the tap. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
    } catch {
      this.ctx = null;
    }
  }

  private beep(freq: number, dur: number, wave: Wave = 'square', vol = 0.07): void {
    if (this.muted || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start();
      osc.stop(t + dur);
    } catch {
      /* a browser that refuses to make a noise is not a reason to stop playing */
    }
  }

  play(events: readonly RunEvent[]): void {
    for (const e of events) {
      switch (e.t) {
        case 'jump':
          this.beep(330, 0.08);
          break;
        case 'land':
          this.beep(150, 0.06, 'triangle', 0.05);
          break;
        case 'shoot':
          if (e.gun === 'laser') this.beep(1200, 0.15, 'square', 0.05);
          else if (e.gun === 'shotgun') this.beep(220, 0.04, 'sawtooth', 0.05);
          else this.beep(700, 0.04, 'square', 0.05);
          break;
        case 'break':
          this.beep(180, 0.05, 'triangle', 0.05);
          break;
        case 'kill':
          this.beep(420, 0.1);
          break;
        case 'stomp':
          // Rising with the combo, so a long chain sounds like it is building.
          this.beep(520 + e.combo * 80, 0.15, 'square', 0.1);
          break;
        case 'hurt':
          this.beep(120, 0.25, 'sawtooth', 0.12);
          break;
        case 'reward':
          this.beep(700, 0.09, 'sine', 0.09);
          this.beep(1150, 0.16, 'sine', 0.07);
          break;
        case 'pickup':
          if (e.kind === 'gem') this.beep(1000, 0.08, 'sine', 0.06);
          if (e.kind === 'heart') this.beep(900, 0.15, 'sine');
          if (e.kind === 'ammo') this.beep(700, 0.1);
          if (e.kind === 'gun') {
            this.beep(600, 0.1);
            this.beep(900, 0.1);
          }
          break;
        case 'gameover':
          this.beep(90, 0.5, 'sawtooth', 0.12);
          break;
        default:
          break;
      }
    }
  }
}
