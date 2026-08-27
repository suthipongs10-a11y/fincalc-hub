import { loadSave } from '@kit/core/save';

/**
 * Web Audio synth for SFX.
 *
 * The kit owns the SYNTH — oscillators, envelopes, the settings check, the
 * unlock-on-first-touch dance. It does not own which sound a game plays for
 * which event: that mapping is the game's, and lives beside the game's own
 * event type. See the game's `systems/sfx.ts`.
 *
 * Synthesised rather than sampled: every sound is a short oscillator envelope,
 * which keeps the download at zero bytes, the latency at one frame, and the
 * asset budget at nothing until a game is worth buying audio for.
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
