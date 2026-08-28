import type { Scene } from '@/config/stages';
import { T } from '@/config/tuning';
import type { Synth } from './Synth';

/**
 * The band: ching, klong khaek, pi and chap, playing at a tempo the fight sets.
 *
 * Two things decide the tempo, and both were asked for.
 *
 * The stage sets the floor. The owner wanted slow and fast stages to alternate
 * ("ดนตรี มีช้า เร็ว สลับกับด่าน"), so the graveyard genuinely plays at 76 BPM
 * and the market at 118, and walking from one into the other is meant to feel
 * like changing rooms.
 *
 * The combo lifts it from there, per GDD §6.1 — up to `bpmMax`, and dropping
 * back the instant a combo breaks. That fall is the point: it tells the player
 * they lost the chain through their ears, while their eyes are busy.
 *
 * Layers come in as the combo climbs, so the band assembles itself around a
 * player who is doing well: ching always, then the drum, the pi, the cymbals.
 */

/** A pentatonic-ish set, so any two notes together sound intentional. */
const SCALE = [0, 2, 4, 7, 9, 12, 14];

export class MuayBand {
  private bpm: number = T.MUSIC.bpmBase;
  private stageBpm: number = T.MUSIC.bpmBase;
  private beat = 0;
  private nextAt = 0;
  private root = 220;
  private running = false;

  constructor(private synth: Synth) {}

  /** Called on every stage change: this is where slow and fast stages differ. */
  setScene(scene: Scene): void {
    this.stageBpm = scene.bpm;
    // Each scene gets its own key as well as its own tempo, so the six of them
    // are distinguishable with the eyes shut.
    this.root = 165 * Math.pow(2, ((scene.index - 1) * 2) / 12);
  }

  start(at: number): void {
    this.running = true;
    this.nextAt = at + 0.1;
    this.beat = 0;
  }

  stop(): void {
    this.running = false;
  }

  /** The tempo right now, which the HUD pulses along with. */
  get tempo(): number {
    return this.bpm;
  }

  /** Seconds per beat, for anything that wants to land on one. */
  get beatTime(): number {
    return 60 / this.bpm;
  }

  /**
   * Schedule any beats that fall in the next slice of time.
   *
   * Web Audio is scheduled ahead rather than played on the frame it is wanted:
   * a beat placed by `requestAnimationFrame` inherits every hitch the renderer
   * has, and a band that stutters is worse than no band.
   */
  update(now: number, combo: number): void {
    if (!this.running || !this.synth.ready) return;

    this.bpm = Math.min(T.MUSIC.bpmMax, this.stageBpm + combo * T.MUSIC.bpmPerCombo);
    const spb = 60 / this.bpm;
    const AHEAD = 0.25;

    while (this.nextAt < now + AHEAD) {
      this.playBeat(this.nextAt, this.beat, combo);
      this.beat++;
      this.nextAt += spb / 2; // eighth notes: the ching plays on the off-beat
    }
  }

  private playBeat(at: number, index: number, combo: number): void {
    const layers = T.MUSIC.layers;
    const onBeat = index % 2 === 0;
    const bar = Math.floor(index / 8) % 4;

    // Ching: the pulse, always there. Closed on the beat, open off it — which
    // is the actual ching pattern and the reason it does not sound like a clock.
    this.synth.noise(onBeat ? 0.04 : 0.12, {
      vol: onBeat ? 0.05 : 0.075,
      at,
      band: 7200,
      q: 1.4,
      type: 'highpass',
    });

    // Klong khaek: the drum. Comes in once the player has a small chain going.
    if (combo >= layers.drum && onBeat) {
      const heavy = index % 8 === 0;
      this.synth.tone(heavy ? 88 : 132, heavy ? 0.2 : 0.11, {
        type: 'sine',
        vol: heavy ? 0.15 : 0.09,
        at,
        slideTo: heavy ? 52 : 80,
      });
    }

    // Pi muay: the reed. It is the sound people actually picture, so it is held
    // back until the player has earned a run worth scoring.
    if (combo >= layers.pi && index % 4 === 0) {
      const step = SCALE[(bar * 2 + Math.floor(index / 4)) % SCALE.length];
      const f = this.root * Math.pow(2, step / 12);
      this.synth.tone(f, 60 / this.bpm * 0.9, {
        type: 'sawtooth',
        vol: 0.045,
        at,
        attack: 0.05,
      });
      this.synth.tone(f * 2.01, 60 / this.bpm * 0.6, { type: 'triangle', vol: 0.02, at, attack: 0.06 });
    }

    // Chap: the crash on top, for a player who is running hot.
    if (combo >= layers.cymbal && index % 8 === 4) {
      this.synth.noise(0.3, { vol: 0.05, at, band: 4200, q: 0.7, type: 'highpass' });
    }
  }
}
