import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorage, setStorage } from '@kit/core/storage';
import { clearSaveCache } from '@/systems/save';

/**
 * The music system talks to Web Audio, which vitest has no implementation of.
 * Rather than mock the module under test, this stands up a fake AudioContext
 * that records every oscillator frequency scheduled — so the assertions are
 * about the notes that actually come out, not about which method was called.
 */
interface Scheduled {
  freq: number;
  wave: string;
}

/**
 * Installed once, not per test.
 *
 * `music` is a singleton that caches its AudioContext on first use, so a fresh
 * fake per test is silently ignored — the second test records into a recorder
 * nothing is wired to and every assertion reads an empty array.
 */
const notes: Scheduled[] = [];
let now = 0;

function installFakeAudio(): { notes: Scheduled[]; advance: (seconds: number) => void } {

  class FakeParam {
    value = 0;
    setValueAtTime(v: number): this {
      // Must actually store it: the synth sets pitch through this call, so a
      // no-op here records every note as 0 Hz and the assertions test nothing.
      this.value = v;
      return this;
    }
    linearRampToValueAtTime(v: number): this {
      this.value = v;
      return this;
    }
    exponentialRampToValueAtTime(): this {
      return this;
    }
    cancelScheduledValues(): this {
      return this;
    }
  }
  class FakeNode {
    gain = new FakeParam();
    frequency = new FakeParam();
    type = '';
    connect(next: unknown): unknown {
      return next;
    }
    start(): void {
      notes.push({ freq: this.frequency.value, wave: this.type });
    }
    stop(): void {}
  }
  class FakeCtx {
    state = 'running';
    destination = {};
    get currentTime(): number {
      return now;
    }
    createGain(): FakeNode {
      return new FakeNode();
    }
    createOscillator(): FakeNode {
      return new FakeNode();
    }
    resume(): Promise<void> {
      return Promise.resolve();
    }
  }
  (globalThis as unknown as { AudioContext: unknown }).AudioContext = FakeCtx;
  return { notes, advance: (s) => { now += s; } };
}

const audio = installFakeAudio();

/** Let the lookahead scheduler run for `seconds` of fake audio time. */
function pump(seconds: number): void {
  for (let i = 0; i < Math.ceil(seconds / 0.05); i++) {
    audio.advance(0.05);
    vi.advanceTimersByTime(30);
  }
}

describe('music', () => {
  beforeEach(() => {
    setStorage(new MemoryStorage());
    clearSaveCache();
    vi.useFakeTimers();
  });

  it('plays a different set of notes once the run ends', async () => {
    const { music } = await import('@/systems/music');

    notes.length = 0;
    music.play(0);
    pump(1);
    const duringRun = notes.map((n) => Math.round(n.freq)).filter((f) => f > 0);
    expect(duringRun.length).toBeGreaterThan(0);

    notes.length = 0;
    music.playCue('gameover');
    pump(1);
    const afterDeath = notes.map((n) => Math.round(n.freq)).filter((f) => f > 0);
    expect(afterDeath.length).toBeGreaterThan(0);

    // The whole point of the change: the run's music must not keep playing
    // through the death. Not one pitch in common is a strong form of that.
    const shared = afterDeath.filter((f) => duringRun.includes(f));
    expect(shared).toEqual([]);

    music.stop();
    vi.runOnlyPendingTimers();
  });

  it('uses a softer waveform for the death cue than for the run', async () => {
    const { music } = await import('@/systems/music');

    notes.length = 0;
    music.play(0);
    pump(0.6);
    // Biome 0 leads on a square wave — the brightest thing the synth has.
    expect(notes.some((n) => n.wave === 'square')).toBe(true);

    notes.length = 0;
    music.playCue('gameover');
    pump(0.6);
    expect(notes.some((n) => n.wave === 'square')).toBe(false);
    expect(notes.some((n) => n.wave === 'sine')).toBe(true);

    music.stop();
    vi.runOnlyPendingTimers();
  });

  it('lifts to a faster, higher theme while flying', async () => {
    const { music } = await import('@/systems/music');

    notes.length = 0;
    music.play(0);
    pump(1);
    const run = notes.map((n) => Math.round(n.freq)).filter((f) => f > 0);

    notes.length = 0;
    music.playFlight();
    pump(1);
    const flying = notes.map((n) => Math.round(n.freq)).filter((f) => f > 0);

    // Denser: the flight track is the fastest in the game and puts a bass note
    // on every eighth, so the same second of audio carries more notes.
    expect(flying.length).toBeGreaterThan(run.length);
    // And higher: it climbs rather than circling around the biome's root.
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(avg(flying)).toBeGreaterThan(avg(run));

    music.stop();
    vi.runOnlyPendingTimers();
  });

  it('returns to the run track when flight ends', async () => {
    const { music } = await import('@/systems/music');

    notes.length = 0;
    music.play(2);
    pump(0.8);
    const before = new Set(notes.map((n) => Math.round(n.freq)));

    music.playFlight();
    pump(0.8);
    expect(music.isFlight).toBe(true);

    // However flight ended — timer, torn wings, popped balloon — the scene
    // asks for the biome track back, and it has to actually come back.
    notes.length = 0;
    music.play(2);
    pump(0.8);
    expect(music.isFlight).toBe(false);
    const after = notes.map((n) => Math.round(n.freq)).filter((f) => f > 0);
    expect(after.length).toBeGreaterThan(0);
    expect(after.some((f) => before.has(f))).toBe(true);

    music.stop();
    vi.runOnlyPendingTimers();
  });

  it('does not restart the flight theme while it is already playing', async () => {
    const { music } = await import('@/systems/music');

    music.play(0);
    pump(0.3);
    music.playFlight();
    pump(0.3);
    notes.length = 0;
    // Picking up a second set of wings mid-flight must not re-trigger the
    // phrase from the top, which would read as a stutter.
    music.playFlight();
    pump(0.6);
    expect(music.isFlight).toBe(true);
    expect(notes.length).toBeGreaterThan(0);

    music.stop();
    vi.runOnlyPendingTimers();
  });

  it('goes back to the run track after a revive', async () => {
    const { music } = await import('@/systems/music');

    notes.length = 0;
    music.play(0);
    pump(0.6);
    const runNotes = new Set(notes.map((n) => Math.round(n.freq)));

    music.playCue('gameover');
    pump(0.6);

    notes.length = 0;
    music.play(0);
    pump(0.6);
    const revived = notes.map((n) => Math.round(n.freq)).filter((f) => f > 0);
    expect(revived.some((f) => runNotes.has(f))).toBe(true);

    music.stop();
    vi.runOnlyPendingTimers();
  });
});
