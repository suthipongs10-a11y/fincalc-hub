import type { GameEvent } from '@/core/types';
import type { Synth } from './Synth';

/**
 * The sounds the fight makes, one per event.
 *
 * GDD §6.1 asks for every punch to be a drum hit in the band's rhythm, so the
 * hits are pitched: they climb with the combo, which turns a long chain into a
 * rising line rather than the same click forty times. It is also the fastest
 * feedback the game has — CLAUDE.md §1 wants hit, whiff and mistake to be
 * distinguishable inside 50 ms, and the ear gets there before the eye does.
 */
export class Sfx {
  constructor(private synth: Synth) {}

  play(e: GameEvent, combo: number): void {
    if (!this.synth.ready) return;
    switch (e.kind) {
      case 'hit':
        // Skin on skin, plus a pitched knock that rises with the chain.
        this.synth.noise(0.05, { vol: 0.09, band: 1800, q: 0.8 });
        this.synth.tone(300 + Math.min(combo, 40) * 7, 0.05, { vol: 0.06, slideTo: 150 });
        break;
      case 'kill':
        this.synth.noise(0.12, { vol: 0.11, band: 900, q: 0.6 });
        this.synth.tone(520 + Math.min(combo, 30) * 12, 0.1, { vol: 0.08, slideTo: 220 });
        break;
      case 'whiff':
        // Deliberately unpleasant and pitched low, so it is never mistaken for
        // a hit in the middle of a fast exchange.
        this.synth.tone(170, 0.14, { type: 'triangle', vol: 0.06, slideTo: 90 });
        this.synth.noise(0.16, { vol: 0.04, band: 480, q: 0.5 });
        break;
      case 'hurt':
        this.synth.tone(110, 0.3, { type: 'sawtooth', vol: 0.12, slideTo: 55 });
        break;
      case 'friendly':
        // A wrong-note sound. It should make you wince.
        this.synth.tone(140, 0.35, { type: 'sawtooth', vol: 0.12, slideTo: 70 });
        this.synth.tone(148, 0.35, { type: 'sawtooth', vol: 0.1, slideTo: 74 });
        break;
      case 'heal':
        this.synth.tone(520, 0.12, { type: 'sine', vol: 0.08 });
        this.synth.tone(780, 0.18, { type: 'sine', vol: 0.07, at: this.synth.time + 0.08 });
        break;
      case 'parry':
        this.synth.tone(1400, 0.09, { type: 'square', vol: 0.07, slideTo: 700 });
        this.synth.noise(0.08, { vol: 0.07, band: 5200, q: 1.2, type: 'highpass' });
        break;
      case 'gong':
        // A real gong is a stack of inharmonic partials; three is enough to
        // stop it sounding like a bell.
        for (const [f, v] of [[196, 0.09], [293, 0.05], [431, 0.035]] as const) {
          this.synth.tone(f, 1.1, { type: 'sine', vol: v, attack: 0.01 });
        }
        this.synth.noise(0.5, { vol: 0.05, band: 2400, q: 0.5 });
        break;
      case 'break':
        this.synth.noise(0.18, { vol: 0.1, band: 2600, q: 0.5 });
        this.synth.tone(220, 0.12, { type: 'square', vol: 0.05, slideTo: 90 });
        break;
      case 'finisher':
        for (let i = 0; i < 3; i++) {
          this.synth.tone(440 * (1 + i * 0.5), 0.18, {
            type: 'square',
            vol: 0.07,
            at: this.synth.time + i * 0.05,
          });
        }
        break;
      case 'ult':
        this.synth.noise(0.7, { vol: 0.12, band: 1200, q: 0.4 });
        this.synth.tone(90, 0.7, { type: 'sawtooth', vol: 0.12, slideTo: 320 });
        break;
      case 'boon':
        // A rising arpeggio with a shimmer over it: unmistakably a good thing,
        // and long enough that it does not get lost inside a busy exchange.
        for (let i = 0; i < 5; i++) {
          this.synth.tone(392 * Math.pow(2, [0, 4, 7, 11, 14][i] / 12), 0.3, {
            type: 'triangle',
            vol: 0.08,
            at: this.synth.time + i * 0.06,
          });
        }
        this.synth.noise(0.5, { vol: 0.05, band: 6000, q: 0.8, type: 'highpass' });
        break;
      case 'mount':
        // A whinny-ish rising cry, and hooves.
        this.synth.tone(320, 0.3, { type: 'sawtooth', vol: 0.08, slideTo: 640 });
        for (let i = 0; i < 4; i++) {
          this.synth.noise(0.06, { vol: 0.07, band: 700, q: 1, at: this.synth.time + i * 0.07 });
        }
        break;
      case 'duelStart':
        this.synth.tone(660, 0.12, { type: 'square', vol: 0.08 });
        this.synth.tone(880, 0.16, { type: 'square', vol: 0.08, at: this.synth.time + 0.12 });
        break;
      case 'duelWin':
        for (let i = 0; i < 4; i++) {
          this.synth.tone(523 * Math.pow(2, i / 12), 0.14, {
            type: 'square',
            vol: 0.08,
            at: this.synth.time + i * 0.07,
          });
        }
        break;
      case 'duelFail':
        this.synth.tone(200, 0.25, { type: 'sawtooth', vol: 0.1, slideTo: 90 });
        break;
      case 'stageClear':
        for (let i = 0; i < 6; i++) {
          this.synth.tone(392 * Math.pow(2, [0, 4, 7, 12, 7, 12][i] / 12), 0.22, {
            type: 'triangle',
            vol: 0.09,
            at: this.synth.time + i * 0.11,
          });
        }
        break;
      case 'gameOver':
        this.synth.tone(220, 0.9, { type: 'sawtooth', vol: 0.12, slideTo: 60 });
        break;
      default:
        break;
    }
  }
}
