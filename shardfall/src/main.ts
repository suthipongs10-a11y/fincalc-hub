import { T } from '@/config/tuning';
import { initI18n } from '@/i18n';
import { randomSeed } from '@/core/Rng';
import { Run } from '@/core/Run';
import { Scene } from '@/render/Scene';
import { GameRenderer } from '@/render/GameRenderer';
import { Input } from '@/systems/Input';
import { Sfx } from '@/audio/Sfx';
import { Debug } from '@/ui/Debug';
import { GameOver, type Best } from '@/ui/GameOver';
import { FloatText } from '@/ui/FloatText';
import { Hud } from '@/ui/Hud';
import { Title } from '@/ui/Title';
import '@/styles/main.css';

/**
 * Bootstrap, resize, loop.
 *
 * The game is authored in a fixed 360x640 logical space and the whole frame is
 * scaled to fit, so nothing downstream ever asks how wide the screen is and the
 * renderer's 1:1 projection has a fixed size to be 1:1 against.
 *
 * The loop steps the simulation at a fixed rate and draws whatever is left
 * over, which is what keeps a seed meaning the same descent on a 60 Hz phone
 * and a 120 Hz one.
 */

/** Never simulate more than this much time after a stall — better to skip. */
const MAX_CATCHUP = 0.25;

function mount(): void {
  initI18n();

  const app = document.getElementById('app');
  const frame = document.getElementById('frame');
  const canvas = document.getElementById('stage');
  const ui = document.getElementById('ui');
  if (!app || !frame || !ui || !(canvas instanceof HTMLCanvasElement)) {
    throw new Error('main: index.html is missing #app, #frame, #stage or #ui');
  }

  const stage = new Scene(canvas);
  const floats = new FloatText(ui);
  const renderer = new GameRenderer(stage, floats);
  const input = new Input(frame);
  const sfx = new Sfx();
  const debug = Debug.enabled() ? new Debug(ui) : null;
  const hud = new Hud(ui);

  const best: Best = { depth: 0, gems: 0 };
  let run: Run | null = null;

  const startRun = (): void => {
    sfx.unlock();
    input.clear();
    run = new Run(randomSeed());
    floats.clear();
    hud.show();
    hud.invalidate();
  };

  const over = new GameOver(ui, startRun);
  const title = new Title(ui, {
    onPlay: startRun,
    onLang: () => {
      debug?.retranslate();
      hud.invalidate();
    },
  });
  title.show();

  const layout = (): void => {
    const box = app.getBoundingClientRect();
    const scale = Math.min(box.width / T.W, box.height / T.H);
    frame.style.setProperty('--s', String(scale));
    stage.resize(T.W * scale, T.H * scale);
  };

  layout();
  globalThis.addEventListener('resize', layout);
  globalThis.addEventListener('orientationchange', layout);
  globalThis.visualViewport?.addEventListener('resize', layout);

  // Dev-only handle for the projection guard (`npm run check:3d`) and for
  // poking at a live run from the console. Never present in a production build.
  if (import.meta.env.DEV) {
    (globalThis as unknown as Record<string, unknown>).__shardfall = {
      stage,
      renderer,
      startRun,
      get run() {
        return run;
      },
    };
  }

  let last = performance.now();
  let acc = 0;

  const loop = (now: number): void => {
    globalThis.requestAnimationFrame(loop);

    const elapsed = Math.min((now - last) / 1000, MAX_CATCHUP);
    last = now;

    if (run) {
      // Juice can freeze or slow the simulation. It scales how much time the
      // steps consume, never what a step does — a seed still produces the same
      // cave, which is the line ARCH.md draws.
      acc += elapsed * renderer.juice.timeScale();
      let first = true;
      while (acc >= Run.DT) {
        run.step(input.read(first));
        acc -= Run.DT;
        first = false;
      }

      const events = run.drain();
      sfx.play(events);
      renderer.consume(events);
      for (const e of events) {
        if (e.t !== 'gameover') continue;
        best.depth = Math.max(best.depth, run.depth);
        best.gems = Math.max(best.gems, run.gems);
        over.show(run, e.reason, best);
      }

      // Effects run on real time, so a freeze still decays and a shake still
      // ends while the simulation is held.
      renderer.draw(run, elapsed, acc / Run.DT);
      hud.update(run);
    }

    stage.render();
    if (debug) debug.frame(now, { ...stage.stats(), pool: renderer.pool() });
  };
  globalThis.requestAnimationFrame(loop);
}

mount();
