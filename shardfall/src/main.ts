import { T } from '@/config/tuning';
import { initI18n } from '@/i18n';
import { Scene } from '@/render/Scene';
import { Debug } from '@/ui/Debug';
import { Title } from '@/ui/Title';
import '@/styles/main.css';

/**
 * Bootstrap, resize, loop.
 *
 * Two decisions here shape everything after them.
 *
 * First, the game is authored in a fixed 360x640 logical space and the whole
 * frame is scaled to fit the device. Nothing downstream ever asks how wide the
 * screen is, so a layout cannot look right on one phone and wrong on another,
 * and the renderer's 1:1 projection (see `render/Scene.ts`) has a fixed size to
 * be 1:1 against.
 *
 * Second, the loop renders and nothing else. The fixed-timestep accumulator
 * that the simulation needs arrives in M1 together with the simulation; writing
 * it now would be a stepper with nothing to step.
 */

function mount(): void {
  initI18n();

  const app = document.getElementById('app');
  const frame = document.getElementById('frame');
  const canvas = document.getElementById('stage');
  const ui = document.getElementById('ui');
  if (!app || !frame || !ui || !(canvas instanceof HTMLCanvasElement)) {
    throw new Error('main: index.html is missing #app, #frame, #stage or #ui');
  }

  const scene = new Scene(canvas);
  const debug = Debug.enabled() ? new Debug(ui) : null;

  const title = new Title(ui, {
    onPlay: () => {
      // M0 has no simulation to start; pressing play reveals the placeholder
      // scene. M1 replaces this with the run.
    },
    onLang: () => debug?.retranslate(),
  });
  title.show();

  /** Fit the logical stage into whatever space the safe area leaves. */
  const layout = (): void => {
    const box = app.getBoundingClientRect();
    const scale = Math.min(box.width / T.W, box.height / T.H);
    frame.style.setProperty('--s', String(scale));
    // The canvas keeps its 360x640 CSS box and is scaled with the frame, so the
    // drawing buffer must be sized to what that box actually measures on
    // screen — otherwise the render is sharp on one device and soft on another.
    scene.resize(T.W * scale, T.H * scale);
  };

  layout();
  globalThis.addEventListener('resize', layout);
  globalThis.addEventListener('orientationchange', layout);
  globalThis.visualViewport?.addEventListener('resize', layout);

  const loop = (now: number): void => {
    scene.render();
    // Pools arrive with the debris and actor renderers in M2; reporting 0/0
    // until then is honest, and the row is already wired to the budget.
    if (debug) debug.frame(now, { ...scene.stats(), pool: { used: 0, size: 0 } });
    globalThis.requestAnimationFrame(loop);
  };
  globalThis.requestAnimationFrame(loop);
}

mount();
