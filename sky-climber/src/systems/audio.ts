import { loadSave } from '@/systems/save';
import type { SimEvent } from '@/sim/types';

/**
 * Web Audio synth for SFX — no audio assets, per CLAUDE.md §2 ("don't buy
 * assets before the market is proven"). Every sound is a short oscillator
 * envelope, which keeps the download at zero bytes and the latency at one frame.
 */
class Synth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor =
      (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext ??
      (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;
      this.master.connect(this.ctx.destination);
    } catch {
      return null;
    }
    return this.ctx;
  }

  /** Browsers block audio until a gesture; call this from the first tap. */
  unlock(): void {
    const ctx = this.ensure();
    if (ctx?.state === 'suspended') void ctx.resume();
  }

  tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.5,
    slideTo?: number
  ): void {
    if (!loadSave().settings.sfx) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + duration);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noise(duration: number, volume = 0.3): void {
    if (!loadSave().settings.sfx) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const frames = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.buffer = buf;
    src.connect(gain).connect(this.master);
    src.start();
  }
}

export const synth = new Synth();

/** Map simulation events to sound. One place, so audio never leaks into the sim. */
export function playEvent(e: SimEvent): void {
  switch (e.t) {
    case 'jump':
      synth.tone(220 + e.power * 260, 0.12, 'square', 0.4, 420 + e.power * 420);
      break;
    case 'land':
      synth.tone(150, 0.07, 'triangle', 0.3, 90);
      break;
    case 'wall':
      synth.tone(300, 0.05, 'sawtooth', 0.22, 180);
      break;
    case 'stomp':
      synth.tone(400 + Math.min(e.combo, 12) * 70, 0.1, 'square', 0.45, 900);
      break;
    case 'grow':
      synth.tone(392, 0.18, 'square', 0.42, 784 + e.level * 60);
      break;
    case 'shrink':
      synth.tone(520, 0.18, 'square', 0.35, 240);
      break;
    case 'auraBreak':
      synth.tone(880, 0.22, 'sine', 0.45, 300);
      synth.noise(0.14, 0.18);
      break;
    case 'flap':
      // Short and airy. It fires several times a second while wings are up, so
      // anything with a tail would turn into a drone.
      synth.noise(0.07, 0.12);
      synth.tone(420, 0.06, 'sine', 0.16, 620);
      break;
    case 'balloonPop':
      synth.noise(0.12, 0.3);
      synth.tone(900, 0.09, 'square', 0.3, 180);
      break;
    case 'explode':
      synth.noise(0.55, 0.45);
      synth.tone(90, 0.45, 'sawtooth', 0.45, 34);
      break;
    case 'rocket':
      synth.noise(0.5, 0.3);
      synth.tone(180, 0.5, 'sawtooth', 0.4, 1400);
      break;
    case 'perfect':
      // Rises with the streak, so a run of them builds audibly.
      synth.tone(720 + Math.min(e.streak, 8) * 80, 0.09, 'triangle', 0.4, 1500);
      break;
    case 'crumble':
      synth.noise(0.2, 0.25);
      synth.tone(150, 0.22, 'sawtooth', 0.3, 60);
      break;
    case 'spring':
      synth.tone(260, 0.18, 'sine', 0.5, 1100);
      break;
    case 'coin':
      synth.tone(880, 0.07, 'square', 0.25, 1320);
      break;
    case 'item':
      synth.tone(520, 0.14, 'triangle', 0.4, 1040);
      break;
    case 'powerUp':
      synth.tone(392, 0.22, 'square', 0.45, 1568);
      break;
    case 'box':
      synth.tone(180, 0.08, 'square', 0.35, 260);
      break;
    case 'hurt':
      synth.tone(240, 0.18, 'sawtooth', 0.4, 90);
      break;
    case 'heartLost':
      synth.tone(180, 0.3, 'sawtooth', 0.45, 60);
      break;
    case 'newBest':
      synth.tone(660, 0.3, 'square', 0.4, 1320);
      break;
    case 'goal':
      synth.tone(523, 0.4, 'square', 0.5, 1046);
      break;
    case 'gameover':
      synth.noise(0.5, 0.35);
      synth.tone(200, 0.6, 'sawtooth', 0.4, 50);
      break;
    default:
      break;
  }
}
