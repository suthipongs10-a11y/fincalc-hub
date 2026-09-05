import type { RunEvent } from '@/core/events';
import { materialOf, type SoundKind } from '@/config/materials';

/**
 * Sound, synthesised on the spot, in two layers.
 *
 * GDD section 3.2 is specific: an impact layer that says what the material was,
 * and a debris layer of scattering pieces at a random pitch within ten percent.
 * The reason two layers matter is that one alone is a beep — the impact tells
 * you what you hit and the scatter tells you it came apart, and a player learns
 * to hear the difference between dirt and rock without looking at either.
 *
 * The movement sounds are still the prototype's exact frequencies, because the
 * M1 gate was that the port feels like v3 and half of feel is sound.
 *
 * Everything reads the same event list the renderer does (ARCH.md section 4),
 * so a sound cannot drift out of step with the flash that caused it.
 */

type Wave = 'sine' | 'square' | 'sawtooth' | 'triangle';

/** The impact half of a material's voice. */
interface Impact {
  freq: number;
  dur: number;
  wave: Wave;
  vol: number;
  /** A second partial, which is what makes a crystal ring instead of beep. */
  harmonic?: number;
}

const IMPACTS: Record<SoundKind, Impact> = {
  dirt: { freq: 180, dur: 0.05, wave: 'triangle', vol: 0.05 },
  stone: { freq: 260, dur: 0.07, wave: 'square', vol: 0.06 },
  gravel: { freq: 210, dur: 0.06, wave: 'sawtooth', vol: 0.055 },
  crystal: { freq: 880, dur: 0.3, wave: 'sine', vol: 0.07, harmonic: 1.5 },
  wood: { freq: 400, dur: 0.06, wave: 'square', vol: 0.06 },
  tnt: { freq: 70, dur: 0.45, wave: 'sawtooth', vol: 0.13 },
  dud: { freq: 110, dur: 0.03, wave: 'square', vol: 0.04 },
};

/** How the debris layer is filtered, per material. Lower is duller. */
const SCATTER: Record<SoundKind, { hz: number; dur: number; vol: number }> = {
  dirt: { hz: 900, dur: 0.14, vol: 0.05 },
  stone: { hz: 2600, dur: 0.2, vol: 0.06 },
  gravel: { hz: 1900, dur: 0.22, vol: 0.07 },
  crystal: { hz: 5200, dur: 0.28, vol: 0.05 },
  wood: { hz: 1400, dur: 0.14, vol: 0.05 },
  tnt: { hz: 700, dur: 0.5, vol: 0.12 },
  dud: { hz: 1200, dur: 0.05, vol: 0.02 },
};

/**
 * A minor pentatonic ladder, in semitones from the root.
 *
 * The combo sound used to be `520 + combo * 80` Hz, which is a straight line
 * through frequency and therefore through no scale at all: by a chain of twenty
 * it was a 2.1 kHz whistle, and every step on the way there was a slightly
 * different amount of musically nothing. A pentatonic has no interval in it
 * that can sound wrong against another, so a chain climbing it sounds like a
 * phrase being played rather than a dial being turned.
 */
export const PENTATONIC = [0, 3, 5, 7, 10];
/** C4. Low enough that twelve steps up is still a note and not an alarm. */
const COMBO_ROOT = 262;
/** Where the ladder stops climbing. Past here the chain is loud, not shrill. */
export const COMBO_TOP = 12;

/** The `step`th rung of the ladder, in Hz. */
export function rung(step: number): number {
  const n = Math.max(0, Math.min(COMBO_TOP, step));
  return COMBO_ROOT * 2 ** (Math.floor(n / PENTATONIC.length) + PENTATONIC[n % PENTATONIC.length] / 12);
}

export class Sfx {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  muted = false;

  /**
   * The live context, for anything else that wants to make a sound.
   *
   * The music shares it rather than opening its own: a second AudioContext is a
   * second output as far as the browser is concerned, and on a phone that is
   * the difference between a score that sits under the effects and one that
   * fights them.
   */
  get context(): AudioContext | null {
    return this.ctx;
  }

  /** Browsers only allow audio to start inside a gesture; call from the tap. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
      this.noiseBuffer = this.makeNoise(this.ctx);
    } catch {
      this.ctx = null;
    }
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private tone(freq: number, dur: number, wave: Wave = 'square', vol = 0.07): void {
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

  /** The scatter layer: filtered noise, which is what pieces actually sound like. */
  private scatter(hz: number, dur: number, vol: number): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    try {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      // GDD section 3.2: pitch varies within ten percent, so no two breaks in
      // a chain sound like a loop of the same sample.
      src.playbackRate.value = 1 + (Math.random() * 0.2 - 0.1);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = hz * (1 + (Math.random() * 0.2 - 0.1));
      filter.Q.value = 0.9;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter).connect(gain).connect(this.ctx.destination);
      src.start(t, Math.random() * 0.3, dur);
    } catch {
      /* see tone() */
    }
  }

  /** Both layers for one material. */
  private material(kind: SoundKind, pitch = 1): void {
    const imp = IMPACTS[kind];
    this.tone(imp.freq * pitch, imp.dur, imp.wave, imp.vol);
    if (imp.harmonic) {
      this.tone(imp.freq * imp.harmonic * pitch, imp.dur * 0.8, 'sine', imp.vol * 0.5);
    }
    const sc = SCATTER[kind];
    this.scatter(sc.hz, sc.dur, sc.vol);
  }

  play(events: readonly RunEvent[]): void {
    for (const e of events) {
      switch (e.t) {
        case 'jump':
          this.tone(330, 0.08);
          break;
        case 'land':
          this.tone(150, 0.06, 'triangle', 0.05);
          break;
        case 'shoot':
          if (e.gun === 'laser') this.tone(1200, 0.15, 'square', 0.05);
          else if (e.gun === 'shotgun') this.tone(220, 0.04, 'sawtooth', 0.05);
          else this.tone(700, 0.04, 'square', 0.05);
          break;
        case 'break':
          this.material(materialOf(e.tile)?.sound ?? 'dirt');
          break;
        case 'crack':
          // Held, not broken: a duller, quieter version of its own voice, so
          // "keep firing" is something you hear rather than guess.
          this.tone(140, 0.05, 'square', 0.04);
          break;
        case 'spark':
          this.material('dud');
          break;
        case 'reveal':
          this.tone(1500, 0.1, 'sine', 0.07);
          this.tone(2000, 0.14, 'sine', 0.05);
          break;
        case 'fuse':
          this.tone(1800, 0.06, 'square', 0.04);
          this.scatter(4000, 0.35, 0.03);
          break;
        case 'explode':
          this.material('tnt');
          this.tone(50, 0.5, 'sawtooth', 0.12);
          break;
        case 'chunk':
          this.tone(150, 0.1, 'sawtooth', 0.06);
          break;
        case 'crush':
          this.material('stone', 0.7);
          break;
        case 'kill':
          this.tone(420, 0.1);
          break;
        case 'stomp': {
          // Rising with the combo, so a long chain sounds like it is building —
          // up a pentatonic rather than up a straight line, and it stops
          // climbing before it starts hurting.
          const f = rung(e.combo - 2);
          this.tone(f, 0.15, 'square', 0.1);
          // The octave on top is the shine. It only joins once the chain is
          // worth noticing, so a chain of two and a chain of ten are different
          // sounds and not just different pitches.
          if (e.combo >= 4) this.tone(f * 2, 0.1, 'sine', 0.05);
          break;
        }
        case 'score':
          // The number flying to the counter has a voice: two notes up, bright,
          // short. A payout is the one thing in the game that should sound like
          // money, and it is deliberately not the pickup sound — a crystal
          // going into your hand and a chain paying out are different events.
          this.tone(1175, 0.06, 'sine', 0.07);
          this.tone(1760, 0.12, 'sine', 0.06);
          break;
        case 'bossShot':
          // Fire breathes; a round cracks. Two very different sounds on
          // purpose: they arrive from opposite sides of the screen and the
          // player has to know which is coming without looking away.
          if (e.fire) {
            this.tone(180, 0.22, 'sawtooth', 0.07);
            this.scatter(2400, 0.3, 0.06);
          } else {
            this.tone(940, 0.05, 'square', 0.06);
            this.tone(620, 0.09, 'square', 0.04);
          }
          break;
        case 'bossWarn':
          // A klaxon: two low notes alternating, the one sound in the game that
          // means "stop what you are doing". Nothing else uses this shape.
          this.tone(220, 0.18, 'square', 0.09);
          this.tone(165, 0.18, 'square', 0.09);
          this.scatter(400, 0.4, 0.04);
          break;
        case 'bossWaits':
          // Two notes down, held. It is not dead and the game is saying so.
          this.tone(180, 0.3, 'sawtooth', 0.08);
          this.tone(120, 0.5, 'sawtooth', 0.06);
          break;
        case 'hurt':
          this.tone(120, 0.25, 'sawtooth', 0.12);
          break;
        case 'reward':
          this.tone(700, 0.09, 'sine', 0.09);
          this.tone(1150, 0.16, 'sine', 0.07);
          break;
        case 'pickup':
          if (e.kind === 'gem') this.tone(1000, 0.08, 'sine', 0.06);
          if (e.kind === 'heart') this.tone(900, 0.15, 'sine');
          if (e.kind === 'ammo') this.tone(700, 0.1);
          if (e.kind === 'gun') {
            this.tone(600, 0.1);
            this.tone(900, 0.1);
          }
          break;
        case 'evolve':
          // The power figure with a fourth step on top: the same "something
          // good" family, one note more, because two cards just became one.
          this.tone(660, 0.08, 'sine', 0.08);
          this.tone(880, 0.08, 'sine', 0.08);
          this.tone(1320, 0.1, 'sine', 0.07);
          this.tone(1760, 0.28, 'sine', 0.07);
          break;
        case 'power':
          // A rising three-note figure — the one sound in the game that only
          // ever means something good, so it never has to be told apart from
          // anything else.
          this.tone(660, 0.08, 'sine', 0.08);
          this.tone(880, 0.1, 'sine', 0.07);
          this.tone(1320, 0.2, 'sine', 0.06);
          break;
        case 'powerEnd':
          // And its mirror, quieter: something you had has stopped.
          this.tone(520, 0.12, 'triangle', 0.05);
          this.tone(330, 0.18, 'triangle', 0.04);
          break;
        case 'hazard':
          // Each family sounds like what it does: steam hisses, a web is a
          // dull thud, mud is lower still, a column of bubbles rises.
          if (e.kind === 'steam' || e.kind === 'ember') {
            this.scatter(3200, 0.3, 0.05);
          } else if (e.kind === 'jet') {
            this.tone(300, 0.28, 'sine', 0.06);
            this.tone(520, 0.34, 'sine', 0.04);
          } else if (e.kind === 'web' || e.kind === 'mud') {
            this.tone(e.kind === 'mud' ? 90 : 150, 0.16, 'triangle', 0.07);
          } else {
            this.tone(200, 0.1, 'triangle', 0.06);
          }
          break;
        case 'mount':
          // Two notes up: something joined you.
          this.tone(520, 0.09, 'sine', 0.08);
          this.tone(780, 0.16, 'sine', 0.07);
          break;
        case 'dismount':
          // Two notes down, and lower still when it was a hit — the player has
          // to be able to tell "I swapped" from "I was hit" without looking.
          this.tone(e.hit ? 420 : 620, 0.1, 'triangle', 0.09);
          this.tone(e.hit ? 220 : 460, 0.2, 'triangle', 0.07);
          break;
        case 'gameover':
          this.tone(90, 0.5, 'sawtooth', 0.12);
          break;
        default:
          break;
      }
    }
  }
}
