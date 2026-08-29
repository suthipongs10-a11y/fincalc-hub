import type { Biome } from '@/config/biomes';
import { T } from '@/config/tuning';

/**
 * The score, built out of oscillators and driven by where you are and how well
 * you are doing.
 *
 * Three things move the tempo, and they are deliberately different in kind.
 *
 * The BIOME sets the floor, which is the owner's request that the music go slow
 * and fast by turns rather than only climb. A shaft only points one way, so a
 * score that accelerates the whole way down has nothing left by the bottom; the
 * limestone cave at 72 exists so that the mine at 118 feels like the mine.
 *
 * DEPTH lifts it within a biome, so the last stretch before a rest room is
 * tighter than the first — the same place is a different place once the water
 * is close.
 *
 * The COMBO lifts it further, and drops it the instant the chain breaks. That
 * fall is the point: it tells the player they lost the chain through their
 * ears, while their eyes are busy watching the floor come up.
 *
 * Nothing here is a file. CLAUDE.md §2 rules out audio assets, and that is a
 * constraint worth having — a loop of samples cannot change tempo mid-bar, and
 * changing tempo mid-bar is the whole idea.
 */

/** A pentatonic-ish set, so any two notes together sound intentional. */
const SCALE = [0, 3, 5, 7, 10, 12, 15];

/** Layers arrive as the chain grows: the band assembles around a good run. */
const LAYER = { pulse: 0, bass: 4, lead: 10, shimmer: 20 } as const;

/** How far the combo and the depth can push the tempo above the biome's own. */
const COMBO_PUSH = 0.9;
const DEPTH_PUSH = 14;
const BPM_MAX = 170;

export class Music {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;

  private bpm = 96;
  private biomeBpm = 96;
  /** Root note of the current biome, so each place has its own key. */
  private root = 110;
  private beat = 0;
  private nextAt = 0;
  private running = false;

  muted = false;

  /**
   * Share the context the sound effects already opened.
   *
   * A second AudioContext is a second output device as far as the browser is
   * concerned, and on mobile it is the difference between music that ducks with
   * the effects and music that fights them.
   */
  attach(ctx: AudioContext | null): void {
    if (!ctx || this.ctx === ctx) return;
    this.ctx = ctx;
    this.bus = ctx.createGain();
    // Well under the effects. The score is the room, not the event.
    this.bus.gain.value = 0.32;
    this.bus.connect(ctx.destination);
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.bus) this.bus.gain.value = m ? 0 : 0.32;
  }

  /** Called on every biome change. This is where slow and fast alternate. */
  setBiome(biome: Biome): void {
    this.biomeBpm = biome.bpm;
    // Each biome gets its own key as well as its own tempo, so the six of them
    // are distinguishable with the eyes shut.
    this.root = 98 * Math.pow(2, (biome.index * 2) / 12);
  }

  start(): void {
    if (!this.ctx) return;
    this.running = true;
    this.nextAt = this.ctx.currentTime + 0.1;
    this.beat = 0;
  }

  stop(): void {
    this.running = false;
  }

  /** The tempo right now — the HUD pulses along with it. */
  get tempo(): number {
    return this.bpm;
  }

  get beatTime(): number {
    return 60 / this.bpm;
  }

  /**
   * Schedule whatever falls in the next slice of time.
   *
   * Web Audio is scheduled ahead rather than played on the frame it is wanted:
   * a beat placed by `requestAnimationFrame` inherits every hitch the renderer
   * has, and a score that stutters is worse than no score.
   *
   * `depth` is metres down, `combo` the current chain.
   */
  update(depth: number, combo: number): void {
    if (!this.running || !this.ctx || this.muted) return;

    // Where we are inside this zone, 0..1 — the pressure that builds toward a
    // rest room and resets at it.
    const intoZone = (depth % T.ZONE_M) / T.ZONE_M;
    this.bpm = Math.min(
      BPM_MAX,
      this.biomeBpm + intoZone * DEPTH_PUSH + Math.min(combo, 40) * COMBO_PUSH
    );

    const spb = 60 / this.bpm;
    const AHEAD = 0.3;
    const now = this.ctx.currentTime;
    // If the tab was away, do not try to catch up on a hundred beats.
    if (this.nextAt < now - 1) this.nextAt = now;

    while (this.nextAt < now + AHEAD) {
      this.playBeat(this.nextAt, this.beat, combo);
      this.beat++;
      this.nextAt += spb / 2; // eighths
    }
  }

  private playBeat(at: number, index: number, combo: number): void {
    const onBeat = index % 2 === 0;
    const bar = Math.floor(index / 8);

    // The pulse: a soft knock, always there. It is the pick against the rock.
    if (onBeat) {
      this.hit(at, index % 8 === 0 ? 150 : 210, 0.07, index % 8 === 0 ? 0.1 : 0.055);
    }

    // Bass: arrives on a small chain and holds the floor.
    if (combo >= LAYER.bass && index % 4 === 0) {
      const step = SCALE[(bar * 3) % SCALE.length];
      this.note(at, this.root * Math.pow(2, step / 12) * 0.5, 60 / this.bpm * 1.6, 'triangle', 0.09);
    }

    // Lead: the tune. Held back until the run is worth scoring.
    if (combo >= LAYER.lead && index % 2 === 0) {
      const step = SCALE[(index / 2 + bar) % SCALE.length];
      this.note(at, this.root * Math.pow(2, step / 12), 60 / this.bpm * 0.55, 'square', 0.045);
    }

    // Shimmer: for a player running hot. Cheap, and it says "keep going".
    if (combo >= LAYER.shimmer && index % 8 === 6) {
      const step = SCALE[(bar * 2) % SCALE.length];
      this.note(at, this.root * Math.pow(2, step / 12) * 4, 0.18, 'sine', 0.03);
    }
  }

  private note(at: number, freq: number, dur: number, wave: OscillatorType, vol: number): void {
    if (!this.ctx || !this.bus) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(this.bus);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  /** A pitched knock, for the pulse. Short enough to stay out of the way. */
  private hit(at: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.bus) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, at + dur);
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(this.bus);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }
}
