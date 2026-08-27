import { loadSave } from '@/systems/save';

/**
 * Procedural chiptune BGM, one track per biome.
 *
 * CLAUDE.md §2 asks for short looping BGM files, but buying or commissioning
 * audio before the market is proven is exactly what §2 also says not to do. So
 * the tracks are generated from note data with the same Web Audio synth the SFX
 * use: four distinct pieces, zero bytes downloaded, and each one is a few lines
 * of data to re-tune. Swapping in real ogg/m4a later means replacing this
 * class - the callers only ever say "play biome 2".
 */

interface Track {
  /** Beats per minute. */
  bpm: number;
  /** Root note in Hz. */
  root: number;
  /** Bass line as semitone offsets; -1 is a rest. */
  bass: number[];
  /** Arpeggio as semitone offsets, played at double the bass rate. */
  arp: number[];
  /** Waveform for the lead voice. */
  wave: OscillatorType;
  /** Overall level, so a busy track does not shout over a sparse one. */
  gain: number;
}

/**
 * Non-biome cues.
 *
 * A run ending under the same bright chiptune it was played to is the single
 * thing that most undercut the moment: the music kept going as if nothing had
 * happened. These are written to be unmistakably a DIFFERENT tonality, not the
 * same track slowed down — minor against the run's major, a falling line
 * against its climbing one, and a sine against its square wave.
 */
/**
 * The flight theme.
 *
 * Wings and a balloon turn the game from careful aiming into travel, and the
 * music was the one thing that did not notice. This is written to be the most
 * driving piece in the game: fastest tempo, a bass on every eighth instead of
 * every other beat, and an arpeggio that climbs rather than circles.
 *
 * One theme for both items, not two. What the player needs to hear is "you are
 * flying" — which item bought it is already obvious on screen.
 */
const FLIGHT_TRACK: Track = {
  bpm: 152, root: 262, wave: 'square', gain: 0.52,
  bass: [0, 0, 7, 0, 5, 5, 7, 7],
  arp: [12, 19, 24, 28, 24, 19, 16, 19, 14, 21, 26, 29, 26, 21, 17, 21],
};

const CUES: Record<'gameover' | 'clear', Track> = {
  // A lament. Descending tetrachord in the bass (G-F-Eb-D), half the pace of
  // any biome track, and the softest waveform the synth has.
  gameover: {
    bpm: 66, root: 98, wave: 'sine', gain: 0.5,
    bass: [12, -1, 10, -1, 8, -1, 7, -1],
    arp: [24, 22, 19, 15, 12, 15, 19, 22, 20, 19, 15, 12, 10, 12, 15, 19],
  },
  // Clearing a stage is the opposite feeling and gets the opposite shape:
  // major, rising, and quick.
  clear: {
    bpm: 126, root: 131, wave: 'triangle', gain: 0.5,
    bass: [0, -1, 7, -1, 12, -1, 7, -1],
    arp: [12, 16, 19, 24, 19, 24, 28, 31, 24, 28, 31, 36, 31, 28, 24, 19],
  },
};

/** One track per biome, in the same order as BIOMES. */
const TRACKS: Track[] = [
  // Monsoon forest: bright, walking pace, major pentatonic.
  {
    bpm: 104, root: 220, wave: 'square', gain: 0.5,
    bass: [0, -1, 7, -1, 5, -1, 7, -1],
    arp: [12, 16, 19, 16, 14, 17, 21, 17, 12, 16, 19, 24, 19, 16, 14, 12],
  },
  // Above the clouds: airy, slower, wide intervals.
  {
    bpm: 88, root: 262, wave: 'triangle', gain: 0.45,
    bass: [0, -1, -1, 5, -1, -1, 7, -1],
    arp: [12, 19, 24, 19, 14, 21, 26, 21, 16, 23, 28, 23, 14, 21, 19, 16],
  },
  // Outer space: cool and modal, minor sixth colour.
  {
    bpm: 96, root: 196, wave: 'sawtooth', gain: 0.36,
    bass: [0, -1, 3, -1, 7, -1, 10, -1],
    arp: [12, 15, 19, 22, 19, 15, 12, 15, 10, 14, 17, 22, 17, 14, 10, 7],
  },
  // Fire abyss: fast, tense, tritone leaning.
  {
    bpm: 132, root: 165, wave: 'square', gain: 0.5,
    bass: [0, 0, 6, 6, 5, 5, 6, 8],
    arp: [12, 13, 18, 13, 12, 15, 18, 20, 12, 13, 18, 20, 23, 20, 18, 15],
  },
];

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD = 0.12;

function hz(root: number, semitones: number): number {
  return root * Math.pow(2, semitones / 12);
}

export class Music {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private track: Track = TRACKS[0];
  private trackId = 'biome0';
  private step = 0;
  private nextNoteTime = 0;
  private running = false;

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor =
      (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext ??
      (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
    } catch {
      return null;
    }
    return this.ctx;
  }

  /** Start (or switch to) a biome's track. Safe to call every frame. */
  play(biome: number): void {
    const index = Math.min(Math.max(0, biome), TRACKS.length - 1);
    // Cross-fade: a hard swap at a biome edge is jarring.
    this.start(`biome${index}`, TRACKS[index], 1.5);
  }

  /**
   * Play an end-of-run cue.
   *
   * Restarts the sequencer from the top rather than cross-fading, because the
   * point is a clean break: a run ending mid-phrase of its own climbing track
   * reads as the music not having noticed.
   */
  playCue(which: 'gameover' | 'clear'): void {
    this.start(which, CUES[which], 0.25, true);
  }

  /**
   * Switch to the flight theme.
   *
   * Restarts from the top: grabbing wings is a moment, and a phrase joined
   * halfway through does not read as one.
   */
  playFlight(): void {
    this.start('flight', FLIGHT_TRACK, 0.2, true);
  }

  /** True while the flight theme is the one playing. */
  get isFlight(): boolean {
    return this.running && this.trackId === 'flight';
  }

  private start(id: string, track: Track, fade: number, restart = false): void {
    if (this.running && id === this.trackId) {
      this.applyVolume();
      return;
    }
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const switching = this.running;
    this.track = track;
    this.trackId = id;
    if (!switching || restart) {
      this.step = 0;
      this.nextNoteTime = ctx.currentTime + 0.06;
      this.running = true;
      if (!this.timer) this.timer = setInterval(() => this.schedule(), LOOKAHEAD_MS);
    }
    this.applyVolume(switching && !restart ? fade : 0.5);
  }

  /** Re-read the settings toggle; call after Settings changes. */
  applyVolume(rampSeconds = 0.4): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const target = loadSave().settings.bgm ? this.track.gain * 0.16 : 0;
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setValueAtTime(this.master.gain.value, ctx.currentTime);
    this.master.gain.linearRampToValueAtTime(target, ctx.currentTime + rampSeconds);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.running = false;
    this.trackId = '';
    if (this.ctx && this.master) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.25);
    }
  }

  /** Lookahead scheduler: queue every note that falls inside the next window. */
  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || !this.running) return;
    const t = this.track;
    const stepDur = 60 / t.bpm / 2; // two arp steps per beat

    while (this.nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD) {
      const arpNote = t.arp[this.step % t.arp.length];
      this.note(hz(t.root, arpNote), this.nextNoteTime, stepDur * 0.9, t.wave, 0.22);

      // The bass moves at half the arpeggio's rate.
      if (this.step % 2 === 0) {
        const bassNote = t.bass[(this.step / 2) % t.bass.length];
        if (bassNote >= 0) {
          this.note(hz(t.root / 2, bassNote), this.nextNoteTime, stepDur * 1.7, 'triangle', 0.5);
        }
      }
      this.nextNoteTime += stepDur;
      this.step++;
    }
  }

  private note(
    freq: number,
    at: number,
    duration: number,
    wave: OscillatorType,
    level: number
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, at);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain).connect(this.master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }
}

export const music = new Music();
