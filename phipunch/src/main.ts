import './styles/main.css';
import * as THREE from 'three';
import { MuayBand } from '@/audio/MuayBand';
import { Sfx } from '@/audio/Sfx';
import { Synth } from '@/audio/Synth';
import { T } from '@/config/tuning';
import { TOTAL_STAGES } from '@/config/stages';
import { Run } from '@/core/Run';
import type { Side } from '@/core/types';
import { initLang, lang, setLang, t } from '@/i18n';
import { ActorRenderer } from '@/render/ActorRenderer';
import { Fx } from '@/render/Fx';
import { HealthBars } from '@/render/HealthBars';
import { Juice } from '@/render/Juice';
import { Scene } from '@/render/Scene';
import { Input } from '@/systems/Input';
import { load, save, type SaveData } from '@/systems/Save';
import { Hud } from '@/ui/Hud';
import { Panels } from '@/ui/Panels';

/**
 * Boot, and the one frame that everything hangs off.
 *
 * The order inside a frame is deliberate:
 *   1. the juice decides how much simulation time this frame is worth (this is
 *      where hit-stop happens — it returns zero and the fight freezes while the
 *      renderer keeps running at full rate)
 *   2. the run advances by that much, in fixed steps
 *   3. events go out to the effects, the sound and the HUD
 *   4. everything is drawn
 *
 * Input is not in that list on purpose. A tap is applied the moment it arrives,
 * from inside the pointer handler, because CLAUDE.md §3 asks for one frame of
 * latency and anything that waits for the top of the loop has already spent it.
 */

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;

initLang();

const data: SaveData = load();
const scene = new Scene(canvas);
const actors = new ActorRenderer(scene.world);
const fx = new Fx(scene.world);
const bars = new HealthBars(scene.world);
const juice = new Juice();
const hud = new Hud(ui);
const panels = new Panels(ui);
const synth = new Synth();
const band = new MuayBand(synth);
const sfx = new Sfx(synth);

synth.setMuted(data.muted);

let run: Run | null = null;
/** Set while a panel is up, so the loop does not advance a paused fight. */
let paused = true;

const input = new Input(canvas);
input.onAnyInput = () => synth.resume();
input.onStrike = (side: Side) => {
  if (!run || paused) return;
  hud.countTap();
  run.strike(side);
  drainAndReact();
};
input.onUlt = (side: Side) => {
  if (!run || paused) return;
  run.fireUlt(side);
  drainAndReact();
};

/**
 * Hand the frame's events to everything that reacts to them.
 *
 * Called from the loop and also straight after a strike, so that the sound of a
 * punch is scheduled in the same tick the punch happened rather than up to a
 * frame later — which is audible, and is the difference between a game that
 * feels tight and one that feels soggy.
 */
function drainAndReact(): void {
  if (!run) return;
  const events = run.drainEvents();
  if (events.length === 0) return;
  juice.feed(events);
  fx.feed(events);
  hud.feed(events);
  for (const e of events) sfx.play(e, run.arena.combo);
}

function resize(): void {
  scene.resize();
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------------------
// the debug overlay from CLAUDE.md §3
// ---------------------------------------------------------------------------
const debugOn = new URLSearchParams(location.search).get('debug') === '1';
let debugEl: HTMLElement | null = null;
if (debugOn) {
  debugEl = document.createElement('div');
  debugEl.className = 'debug';
  ui.appendChild(debugEl);
}

/*
 * With `?debug=1`, hand the live objects to the page.
 *
 * `scripts/check-3d.mjs` reads this to prove the play plane really does project
 * 1:1, which is a claim no screenshot can settle. It is also the only sane way
 * to find out why something is drawn where it is: ask it, rather than squint.
 */
if (debugOn) {
  // THREE goes along with it: the guard has to do its own projection maths,
  // and importing a second copy of three into the page would use a different
  // camera class than the one the game is actually drawing with.
  (window as unknown as Record<string, unknown>).__pp = {
    scene,
    actors,
    fx,
    THREE,
    get run() {
      return run;
    },
  };
}

let fpsSamples: number[] = [];
let shadowCheckDone = false;
let bootAt = 0;

function updateDebug(dt: number): void {
  fpsSamples.push(1 / Math.max(dt, 0.0001));
  if (fpsSamples.length > 45) fpsSamples.shift();
  const fps = fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length;

  /*
   * The escape hatch CLAUDE.md §3 asks for: if the first three seconds cannot
   * hold 50 fps, drop the shadow map rather than ship a game that stutters on
   * the phone it was written for.
   */
  if (!shadowCheckDone && bootAt > 0 && performance.now() - bootAt > 3000) {
    shadowCheckDone = true;
    if (fps < 50) scene.setShadows(false);
  }

  if (!debugEl) return;
  const s = scene.stats();
  const latency = input.latency();
  debugEl.textContent =
    `${t('debug.fps')} ${fps.toFixed(0)}\n` +
    `${t('debug.draws')} ${s.calls}/${T.BUDGET.drawCalls}\n` +
    `${t('debug.tris')} ${(s.tris / 1000).toFixed(1)}k/${T.BUDGET.tris / 1000}k\n` +
    `${t('debug.latency')} ${latency < 0 ? '-' : latency.toFixed(1) + 'ms'}\n` +
    `actors ${actors.used}/${T.BUDGET.enemies}  fx ${fx.used}  bars ${bars.used}\n` +
    `bpm ${band.tempo.toFixed(0)}  shadows ${scene.shadowsOn ? 'on' : 'off'}`;
}

// ---------------------------------------------------------------------------
// the loop
// ---------------------------------------------------------------------------
let last = performance.now();

function frame(now: number): void {
  const dtReal = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (run && !paused) {
    // 1. hit-stop and slow motion live here, ahead of everything.
    const scale = juice.simScale(dtReal);
    // 2. advance the fight
    run.advance(dtReal * scale);
    // 3. react
    drainAndReact();

    band.update(synth.time, run.arena.combo);
    const beatPhase = (run.time % band.beatTime) / band.beatTime;
    hud.sync(run, beatPhase);

    // The floor pads track the real reach, so a mount that changes it shows it.
    scene.setZones(run.arena.rangeOn(-1), run.arena.rangeOn(1), 1 - beatPhase);
    actors.sync(run.arena, run.time);
    actors.syncBoss(run.boss, run.time);
    bars.sync(run.arena);
    if (run.phase !== 'fighting') void finishStage();
  }

  fx.update(dtReal);
  juice.update(dtReal, scene.camera, scene.world);
  scene.render();
  input.update();
  updateDebug(dtReal);

  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// flow
// ---------------------------------------------------------------------------

let finishing = false;

async function finishStage(): Promise<void> {
  if (!run || finishing) return;
  finishing = true;
  paused = true;
  band.stop();

  const cleared = run.phase === 'cleared';
  const a = run.arena;

  // Persist what the unlocks are keyed off before anything can go wrong.
  data.kills += a.kills;
  data.bestCombo = Math.max(data.bestCombo, run.bestCombo);
  data.bestScore = Math.max(data.bestScore, Math.floor(run.totalScore + a.score));
  if (cleared) {
    data.stage = Math.max(data.stage, run.stage);
    data.stars[run.stage] = Math.max(data.stars[run.stage] ?? 0, run.stars());
  }
  save(data);

  await panels.result({
    cleared,
    score: run.totalScore + a.score,
    kills: a.kills,
    combo: run.bestCombo,
    stars: run.stars(),
  });
  panels.hide();

  if (cleared && run.stage < TOTAL_STAGES) {
    run.nextStage();
    scene.applyScene(run.scene);
    band.setScene(run.scene);
    band.start(synth.time);
    paused = false;
    finishing = false;
    return;
  }

  finishing = false;
  void mainMenu();
}

async function mainMenu(): Promise<void> {
  paused = true;
  hud.show(false);
  await panels.title(() => {
    setLang(lang() === 'th' ? 'en' : 'th');
    void mainMenu();
  });
  const choice = await panels.select(data);
  data.characterKey = choice.characterKey;
  data.mountKey = choice.mountKey;
  save(data);
  panels.hide();
  startRun();
}

function startRun(): void {
  run = new Run({
    seed: (Math.random() * 0xffffffff) >>> 0,
    characterKey: data.characterKey,
    mountKey: data.mountKey,
    mode: 'story',
    // Pick up where the player got to, but never past the end.
    stage: Math.min(TOTAL_STAGES, Math.max(1, data.stage + 1)),
  });
  actors.applyCharacter(data.characterKey);
  scene.applyScene(run.scene);
  band.setScene(run.scene);
  synth.resume();
  band.start(synth.time);
  hud.show(true);
  paused = false;
  bootAt = performance.now();
}

// A menu is a menu even before the player has touched anything, so the scene
// behind it needs a look. Stage one's is the one they will see first anyway.
scene.applyScene(new Run({ seed: 1, characterKey: 'boxer', mountKey: 'buffalo', mode: 'story' }).scene);
void mainMenu();
requestAnimationFrame(frame);
