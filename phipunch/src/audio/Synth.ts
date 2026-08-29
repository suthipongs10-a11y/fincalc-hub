/**
 * A very small Web Audio wrapper.
 *
 * CLAUDE.md §2 rules out audio files, so everything the game makes — the punch,
 * the gong, the whole muay band — is synthesised here from oscillators and
 * noise. That is a constraint worth having: it keeps the app under its size
 * budget and it means the music can change tempo mid-bar, which a loop of audio
 * files could not do.
 */
export class Synth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  /**
   * Browsers refuse to start audio until the player has touched the page, so
   * the context is created on the first interaction rather than at load.
   */
  resume(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  get time(): number {
    return this.ctx?.currentTime ?? 0;
  }

  get ready(): boolean {
    return this.ctx !== null && !this.muted;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.55;
  }

  /** A pitched blip, optionally sliding — the workhorse for hits and UI. */
  tone(
    freq: number,
    dur: number,
    opts: { type?: OscillatorType; vol?: number; slideTo?: number; at?: number; attack?: number } = {}
  ): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = opts.at ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = opts.type ?? 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.slideTo), t + dur);
    const vol = opts.vol ?? 0.08;
    const attack = opts.attack ?? 0.004;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Filtered noise: skin, cloth, cymbals, breaking pots. */
  noise(
    dur: number,
    opts: { vol?: number; at?: number; band?: number; q?: number; type?: BiquadFilterType } = {}
  ): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = opts.at ?? this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = opts.vol ?? 0.08;
    if (opts.band) {
      const f = this.ctx.createBiquadFilter();
      f.type = opts.type ?? 'bandpass';
      f.frequency.value = opts.band;
      f.Q.value = opts.q ?? 1;
      src.connect(f).connect(gain).connect(this.master);
    } else {
      src.connect(gain).connect(this.master);
    }
    src.start(t);
  }
}
