import { T, BOSS } from '@/config/tuning';
import { initI18n } from '@/i18n';
import { randomSeed, daySeed } from '@/core/Rng';
import { Run, type RunMode } from '@/core/Run';
import type { StyleId } from '@/config/styles';
import { dayKey } from '@kit/core/time';
import { Scene } from '@/render/Scene';
import { GameRenderer } from '@/render/GameRenderer';
import { Input } from '@/systems/Input';
import { Music } from '@/audio/Music';
import { Sfx } from '@/audio/Sfx';
import { Debug } from '@/ui/Debug';
import { GameOver, type Best } from '@/ui/GameOver';
import { FloatText } from '@/ui/FloatText';
import { ComboBanner } from '@/ui/ComboBanner';
import { Announce } from '@/ui/Announce';
import { powerOf, type PowerId } from '@/config/powers';
import { mountOf, type MountId } from '@/config/mounts';
import { BIOMES } from '@/config/biomes';
import { BOSSES, bossNameOf, type BossKind } from '@/config/bosses';
import { Hud } from '@/ui/Hud';
import { RestRoom } from '@/ui/RestRoom';
import { Title } from '@/ui/Title';
import { configureMeta } from '@/config/meta';
import { finishRun, seedDemoBoard } from '@/systems/results';
import { equippedSkin } from '@/systems/save';
import { setPlayerSkin } from '@/render/pixel/atlas';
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
  // Before anything reads a reward table, a mission pool or the save. The kit
  // ships defaults that work, so a missed call here would boot a playable game
  // with somebody else's economy in it rather than crash — which is exactly
  // why it goes first and visibly.
  configureMeta();
  // The digger wears whatever was chosen last time, and the sheet is baked
  // from that when the renderer is built below.
  const skin = equippedSkin();
  setPlayerSkin({ base: skin.base, accent: skin.accent, accent2: skin.accent2 });
  // A ranking with nothing on it reads as broken; this fills an empty one with
  // rows that say they are examples. Not awaited — nothing on screen needs it.
  void seedDemoBoard();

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
  const music = new Music();
  const debug = Debug.enabled() ? new Debug(ui) : null;
  const hud = new Hud(ui);
  const combo = new ComboBanner(ui);
  const announce = new Announce(ui);
  /** `#rrggbb` for the announcement, which is CSS rather than three.js. */
  const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
  /*
   * A world announces itself in its own brightest colour.
   *
   * `palette.enemy` rather than a colour picked by eye: it is the one value in
   * a biome's palette that `tests/contrast.test.ts` already holds to a ratio
   * against that biome's own soil AND its own sky, which is exactly the pair of
   * backgrounds this word is read against.
   */
  const palette = (key: string): string =>
    hex(BIOMES.find((b) => b.key === key)?.palette.enemy ?? 0xffc247);
  /** And a boss in its own, which the contrast test already vouches for. */
  const bossTone = (key: string): string =>
    hex(BOSSES.find((b) => b.key === key)?.colour ?? 0xffc247);
  /*
   * Where the flying numbers land.
   *
   * A callback, not a coordinate: the HUD owns its own layout and measures the
   * counter itself, so nothing here has to know how tall a depth line is or
   * what happens to it when the font finishes loading.
   */
  floats.aimAt(() => hud.crystalAnchor());

  const best: Best = { depth: 0, gems: 0 };
  let run: Run | null = null;
  /** Which shape the next run takes. Set by whichever button on the title. */
  let mode: RunMode = 'classic';
  let style: StyleId = 'standard';
  let daily = false;

  const startRun = (): void => {
    sfx.unlock();
    // The context only exists after the gesture, so the music attaches here
    // rather than at construction.
    music.attach(sfx.context);
    music.start();
    input.clear();
    // The Daily Dive is today's seed under the standard rules, whatever is
    // picked elsewhere on the title: that is what makes it the same dive.
    run = daily
      ? new Run(daySeed(dayKey()), 'pistol', 'classic', 'standard', true)
      : new Run(randomSeed(), 'pistol', mode, style);
    rest.hide();
    floats.clear();
    combo.clear();
    announce.clear();
    hud.show();
    hud.invalidate();
  };

  const rest = new RestRoom(ui, () => run?.leaveRest());
  /*
   * A continue resumes the same run, so the HUD and the music have to be told:
   * the run object never changed, but everything that reacts to `state` did.
   */
  const over = new GameOver(ui, startRun, () => {
    input.clear();
    hud.invalidate();
    if (run) music.setBiome(run.biome);
  });
  const title = new Title(ui, {
    onPlay: (chosen, chosenStyle, isDaily) => {
      mode = chosen;
      style = chosenStyle;
      daily = isDaily;
      startRun();
    },
    // A new outfit has to reach the sheet the sprites are drawn from, and that
    // is one texture upload rather than a rebuilt renderer.
    onMetaChange: () => {
      const chosen = equippedSkin();
      setPlayerSkin({ base: chosen.base, accent: chosen.accent, accent2: chosen.accent2 });
      renderer.repaintSprites();
    },
    onLang: () => {
      debug?.retranslate();
      hud.invalidate();
      if (rest.visible && run) rest.open(run, run.restZone);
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
    /**
     * Drop the player just above a zone's rest room.
     *
     * A rest room is 122 m down and a crude scripted player dies long before
     * that, so without this the whole screen would only ever be checked by
     * hand. Dev builds only — it does not exist in anything shipped.
     */
    const toZone = (zone: number): void => {
      if (!run) return;
      const metres = zone * T.ZONE_M + 4;
      const row = Math.round((metres * T.PX_PER_M) / T.TILE);
      run.gen.to(run.grid, row + 30, run.enemies);
      run.enemies.length = 0;
      run.player.x = T.W / 2 - run.player.w / 2;
      run.player.y = row * T.TILE - run.player.h - 60;
      run.player.vy = 0;
      run.depth = metres;
      run.camY = run.player.y - T.H * 0.42;
      run.waterY = run.player.y - T.H * 0.6;
    };

    /**
     * Drop the player into a zone's boss band, with the fight about to start.
     *
     * The same reason as `toZone`, for the screen that carries the most at
     * once: a boss, its body segments, its bombs or its summons, and whatever
     * the biome was already spawning. That is the picture the section 3 budget
     * has to hold, and it is 120 m past where a scripted player ever gets.
     */
    const toBoss = (zone: number): void => {
      if (!run) return;
      const metres = (zone + 1) * T.ZONE_M - BOSS.bandM + 1;
      const row = Math.round((metres * T.PX_PER_M) / T.TILE);
      run.gen.to(run.grid, row + 40, run.enemies);
      run.player.x = T.W / 2 - run.player.w / 2;
      run.player.y = row * T.TILE - run.player.h - 60;
      run.player.vy = 0;
      run.depth = metres;
      run.camY = run.player.y - T.H * 0.42;
      run.waterY = run.player.y - T.H * 0.6;
    };

    (globalThis as unknown as Record<string, unknown>).__shardfall = {
      stage,
      renderer,
      // Exposed so the tempo can be read at a depth rather than taken on
      // trust: the whole point of the score is that it is different in each
      // biome, and that is a number, not an impression.
      music,
      startRun,
      toZone,
      toBoss,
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

      // The score follows where you are and how well you are doing: the biome
      // sets the tempo, the depth into the zone lifts it, the combo lifts it
      // further, and a broken chain drops it the moment it breaks.
      music.setBiome(run.biome);
      music.update(run.depth, run.player.combo);

      const events = run.drain();
      sfx.play(events);
      renderer.consume(events);
      for (const e of events) {
        if (e.t === 'rest') rest.open(run, e.zone);
        if (e.t === 'stomp') combo.hit(e.combo);
        /*
         * The three things worth stopping to read.
         *
         * A new world, a buff, and a machine — each says its own name in
         * English and its own rule underneath. Guns are deliberately NOT here:
         * a gun already announces itself by changing how the boots sound and
         * look, and a fourth thing competing for the same band of screen is
         * how a helpful announcement turns into noise.
         */
        if (e.t === 'biome') announce.show(e.key, `rule.${e.rule}`, palette(e.key), 'zone');
        // The lap condition, in the ore colour rather than a biome's: it is not
        // about the room you are in, it is about all of them from here down.
        if (e.t === 'lap') announce.show('lap.rule', `rule.${e.rule}`, '#ffc247', 'zone');
        if (e.t === 'power') {
          announce.show(`power.${e.id}`, `power.${e.id}.blurb`, hex(powerOf(e.id as PowerId).colour), 'buff');
        }
        // Two cards became one. Its own colour, warmer than a power-up's, so
        // the rarer thing does not read as another pod.
        if (e.t === 'evolve') announce.show(`evo.${e.id}.name`, `evo.${e.id}.desc`, '#ffd27f', 'buff');
        if (e.t === 'mount') {
          announce.show(`mount.${e.id}`, `mount.${e.id}.blurb`, hex(mountOf(e.id as MountId).colour), 'buff');
        }
        // A boss arriving is the loudest thing that happens in a zone, and the
        // deep ones arrive twice: once when they turn up, and again when one
        // you outran comes back down after the rest room.
        // The warning, then the arrival. Two separate moments on purpose: the
        // useful one is the first, and it is the one that was missing.
        if (e.t === 'bossWarn') {
          announce.show(e.name, 'boss.warn', bossTone(e.key), 'zone');
          renderer.juice.burst(0xff2d55);
          renderer.juice.shake(1);
        }
        if (e.t === 'bossIn') {
          announce.show(e.name, '', bossTone(e.key), 'zone');
          renderer.juice.burst(0xff2d55);
          renderer.juice.shake(2);
        }
        if (e.t === 'bossWaits') announce.show(bossNameOf(e.key as BossKind), 'boss.waits', bossTone(e.key), 'buff');
        if (e.t === 'gameover') {
          combo.clear();
          best.depth = Math.max(best.depth, run.depth);
          best.gems = Math.max(best.gems, run.gems);
          // Bank first, then show: the numbers on the game-over card are read
          // back out of the save, so a run that paid out after the card was
          // drawn would show the run before it.
          finishRun(run);
          over.show(run, e.reason, best);
        }
      }

      // Effects run on real time, so a freeze still decays and a shake still
      // ends while the simulation is held.
      renderer.draw(run, elapsed, acc / Run.DT);
      // Real time, like the rest of the effects: a freeze holds the simulation,
      // not the banner announcing what the freeze was for.
      combo.update(elapsed);
      announce.update(elapsed);
      hud.update(run);
    }

    stage.render();
    if (debug) {
      debug.frame(now, {
        ...stage.stats(),
        pool: renderer.pool(),
        particles: renderer.particles(),
      });
    }
  };
  globalThis.requestAnimationFrame(loop);
}

mount();
