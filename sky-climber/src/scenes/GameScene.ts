import Phaser from 'phaser';
import { clearBackground, fitCamera } from '@/render/resolution';
import { T } from '@/config/tuning';
import { BIOMES } from '@/config/biomes';
import { DEMO_SEEDS } from '@/config/demo';
import { t } from '@/i18n';
import { World } from '@/sim/world';
import type { Input as SimInput, RunConfig, SimEvent } from '@/sim/types';
import { Renderer25D } from '@/render/r25d/Renderer25D';
import { get3d, load3d } from '@/render/lazy3d';
import type { Renderer } from '@/render/Renderer';
import { InputSystem } from '@/systems/input';
import { Bot, EXPERT } from '@/sim/bot';
import { synth } from '@kit/core/audio';
import { playEvent } from '@/systems/sfx';
import { music } from '@/systems/music';
import { loadSave, updateSave } from '@/systems/save';
import { skinById } from '@/config/skins';
import { FONT, UI } from '@kit/ui/theme';
import { HUD } from '@/ui/HUD';

export interface GameSceneData {
  cfg: RunConfig;
  stageId?: number;
  /**
   * Hand the run to the bot and watch. Nothing is saved, no score is submitted
   * and no ad is shown — a demo run is not a run.
   */
  demo?: boolean;
}

/**
 * Drives one run: read input, step the simulation, draw, react to events.
 *
 * Note how little lives here. All rules are in `src/sim`, all pixels are in the
 * renderer, so this scene stays a thin coordinator — which is what makes the
 * renderer swappable and the rules testable.
 */
export class GameScene extends Phaser.Scene {
  private world!: World;
  private view!: Renderer;
  private fx!: Renderer;
  private input_!: InputSystem;
  private hud!: HUD;
  private data_!: GameSceneData;
  private tutorial?: Phaser.GameObjects.Container;
  private tutorialStep = 0;
  private tutorialTime = 0;
  private ending = false;
  private bot?: Bot;
  /** Bound once: `step` is called up to 120 times a second. */
  private botPoll = (): SimInput => this.bot!.step(this.world);
  private demoUi?: Phaser.GameObjects.Container;
  private demoIntent?: Phaser.GameObjects.Text;
  /** Runs the demo has played, so it can roll on to a fresh seed on death. */
  private demoRun = 0;
  /**
   * Whether the flight theme is currently what should be playing.
   *
   * Tracked as STATE rather than driven by events, because flight ends three
   * different ways — the timer running out, wings torn off by a hit, a balloon
   * popped by one — and only two of those emit anything. Comparing the flag
   * against the player each frame catches all three with no event plumbing.
   */
  private flying = false;

  constructor() {
    super('Game');
  }

  init(data: GameSceneData): void {
    this.data_ = data;
    this.ending = false;
    // Phaser reuses the scene instance across restarts, so field initialisers
    // do not run again: every piece of per-run state has to be reset here.
    this.flying = false;
    this.tutorialStep = 0;
    this.tutorialTime = 0;
  }

  create(): void {
    fitCamera(this);
    const save = loadSave();
    const best = this.data_.cfg.mode === 'infinity' ? save.best.infinity : 0;
    this.world = new World(this.data_.cfg, best);
    // The one line the whole renderer-swap architecture exists for. Everything
    // above and below this point — the simulation, the input, the HUD, the
    // scoring — is identical whichever branch runs.
    const skin = skinById(save.skins.equipped).color;
    // `get3d` is non-null whenever the 3D chunk has already been fetched, which
    // Boot and Title both arrange before a run can start. If it somehow has not
    // arrived — a cold load on a bad connection — the run happens in 2.5D
    // rather than stalling, and the fetch is kicked off for next time.
    const Renderer3D = save.flags.render3d ? get3d() : null;
    if (save.flags.render3d && !Renderer3D) void load3d().catch(() => {});
    this.fx = Renderer3D ? new Renderer3D(this, skin) : new Renderer25D(this, skin);
    this.view = this.fx;
    // The 3D renderer draws on its own canvas behind Phaser's, so this scene
    // has to stop painting over it.
    if (Renderer3D) clearBackground(this);
    this.input_ = new InputSystem(this);
    this.hud = new HUD(this, this.data_.cfg.goalM, this.data_.stageId);

    // Audio needs a user gesture; the first touch of the run is that gesture.
    this.input.once('pointerdown', () => {
      synth.unlock();
      music.play(this.world.biome);
    });

    if (this.data_.demo) {
      this.bot = new Bot(EXPERT);
      this.showDemoUi();
    } else if (!save.flags.tutorialDone && this.data_.cfg.mode === 'infinity') {
      this.showTutorial(1);
    }

    this.events.once('shutdown', () => this.teardown());
  }

  override update(_time: number, delta: number): void {
    if (this.ending) return;
    const dt = Math.min(delta, 100) / 1000;
    // The bot reads the same World and returns the same two-field Input a
    // finger produces, so a demo run is played under exactly the rules a human
    // plays under — no extra reach, no extra speed. It is passed as a callback
    // so the world polls it once per simulation tick rather than once per
    // rendered frame; a finger is sampled per frame, which is correct for it.
    if (this.bot) this.world.step(dt, this.botPoll);
    else this.world.step(dt, this.input_.read());

    for (const e of this.world.drainEvents()) {
      playEvent(e);
      this.spark(e);
      if (e.t === 'gameover' || e.t === 'goal') {
        // Switch the music the instant the run ends, not when the results
        // screen appears 450ms later — the gap is exactly long enough for the
        // climbing track to keep playing over the death and undercut it.
        music.playCue(e.t === 'goal' ? 'clear' : 'gameover');
        this.finish();
      }
      if (e.t === 'stomp' || e.t === 'heartLost') this.shake(e.t === 'stomp' ? 2 : 6);
      if (e.t === 'biome') {
        // Not while flying: the biome change would cut the flight theme off
        // mid-phrase. The new biome's track is picked up when flight ends.
        if (!this.flying) music.play(e.index);
        this.hud.announceBiome(this, t(BIOMES[e.index].nameKey));
      }
    }

    this.updateFlightMusic();
    this.view.draw(this.world, this.time.now);
    this.hud.update(this.world, this);
    if (this.bot && this.demoIntent) {
      this.demoIntent.setText(t(`demo.intent.${this.bot.status.intent}`));
    }
    if (this.tutorial) this.updateTutorial(dt);
  }

  /**
   * Raise the music while the player is airborne on wings or a balloon, and
   * put the biome track back the moment it ends.
   */
  private updateFlightMusic(): void {
    // `update` checks `ending` at the top of the frame, but `finish()` sets it
    // partway through — so on the frame a run ends this still runs. Without
    // this guard, wings expiring on the same frame as the death would put the
    // biome track back over the game-over cue that had just started.
    if (this.ending) return;
    const p = this.world.player;
    const flying = p.wings > 0 || p.balloon > 0;
    if (flying === this.flying) return;
    this.flying = flying;
    if (flying) music.playFlight();
    else music.play(this.world.biome);
  }

  /** Translate a simulation event into screen feedback. */
  private spark(e: SimEvent): void {
    const p = this.world.player;
    const accent = this.fx.accentAt(this.world.maxMetres);
    switch (e.t) {
      case 'land': {
        // Everything here scales with how hard the landing was, so a gentle hop
        // onto the next platform and a full-height drop do not feel identical.
        const f = Math.min(1, e.impact / 900);
        this.fx.emit('land', p.x, p.y - p.h / 2, accent);
        this.fx.land(e.impact);
        if (f > 0.45) this.shake(1 + f * 3);
        break;
      }
      case 'grow':
        this.fx.emit('power', p.x, p.y, 0x9bd44b);
        this.fx.screenFlash(0xffffff, 0.2);
        break;
      case 'shrink':
        this.fx.emit('hurt', p.x, p.y, 0xffb703);
        break;
      case 'auraBreak':
        this.fx.emit('power', p.x, p.y, 0x64dfdf);
        this.fx.screenFlash(0x64dfdf, 0.3);
        break;
      case 'flap':
        this.fx.emit('land', p.x, p.y - p.h / 2, 0xa8e6ff);
        break;
      case 'balloonPop':
        this.fx.emit('power', p.x, p.y + 26, 0xff8fab);
        this.fx.screenFlash(0xff8fab, 0.24);
        this.shake(3);
        break;
      case 'explode':
        // The blast is drawn where the bomb was, not where the player is: the
        // point of the cue is to show what got cleared.
        this.fx.emit('stomp', e.x, e.y, 0xff8c42);
        this.fx.emit('power', e.x, e.y, 0xffd166);
        this.fx.screenFlash(0xffb703, 0.4);
        this.shake(9);
        break;
      case 'rocket':
        this.fx.emit('power', p.x, p.y - p.h / 2, 0xff6b35);
        this.shake(5);
        break;
      case 'perfect':
        this.fx.emit('power', p.x, p.y - p.h / 2, 0x8ef0c8);
        this.hud.perfect(this, e.streak);
        break;
      case 'crumble':
        this.fx.emit('hurt', p.x, p.y - p.h / 2, 0x8a6a4a);
        break;
      case 'spring':
        this.fx.emit('power', p.x, p.y - p.h / 2, accent);
        break;
      case 'wall':
        this.fx.emit('wall', p.x, p.y, accent);
        break;
      case 'stomp':
        this.fx.emit('stomp', p.x, p.y - p.h / 2, accent);
        break;
      case 'coin':
        this.fx.emit('coin', p.x, p.y, accent);
        break;
      case 'powerUp':
        this.fx.emit('power', p.x, p.y, accent);
        this.fx.screenFlash(0xffffff, 0.28);
        break;
      case 'hurt':
      case 'heartLost':
        this.fx.emit('hurt', p.x, p.y, accent);
        this.fx.screenFlash(0xff4d6d, 0.3);
        break;
      case 'newBest':
        this.fx.screenFlash(0xffd166, 0.3);
        break;
      default:
        break;
    }
  }

  private shake(intensity: number): void {
    // Phaser's camera carries the HUD. The renderer is told separately because
    // it may be drawing the world on a different canvas entirely.
    this.cameras.main.shake(120, intensity / 1000);
    this.fx.shake(intensity);
  }

  // -- tutorial -------------------------------------------------------------

  private showTutorial(step: number): void {
    this.tutorial?.destroy();
    this.tutorialStep = step;
    const c = this.add.container(T.W / 2, T.H * 0.7).setDepth(30);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.62);
    g.fillRoundedRect(-150, -26, 300, 52, 12);
    const label = this.add
      .text(0, 0, t(`tutorial.step${step}`), {
        fontFamily: UI.font,
        ...FONT.body,
        align: 'center',
        wordWrap: { width: 280 },
      })
      .setOrigin(0.5)
      .setResolution(2);
    c.add([g, label]);
    this.tweens.add({ targets: c, alpha: { from: 0, to: 1 }, duration: 200 });
    this.tutorial = c;
  }

  private updateTutorial(dt: number): void {
    this.tutorialTime += dt;
    const p = this.world.player;
    const advance =
      (this.tutorialStep === 1 && p.charging && p.charge > 0.35) ||
      (this.tutorialStep === 2 && !p.onGround) ||
      (this.tutorialStep === 3 && this.world.maxMetres >= 15);

    if (advance) {
      if (this.tutorialStep >= 3) return this.endTutorial();
      this.showTutorial(this.tutorialStep + 1);
    } else if (this.tutorialTime > 20) {
      this.endTutorial();
    }
  }

  private endTutorial(): void {
    this.tutorial?.destroy();
    this.tutorial = undefined;
    updateSave((s) => {
      s.flags.tutorialDone = true;
    });
  }

  // -- end of run -----------------------------------------------------------

  /**
   * The results screen runs as an OVERLAY on a paused run rather than replacing
   * it, so a rewarded revive can drop the player straight back into the same
   * world with its lava, level and score intact.
   */
  /**
   * The demo banner: what the bot is doing, and how to leave.
   *
   * The intent line is the point of it. Watching a bot climb tells you nothing
   * about WHY it took the platform it took — naming the decision turns the demo
   * into an explanation of the game's options rather than a screensaver.
   */
  private showDemoUi(): void {
    const c = this.add.container(0, 0).setDepth(60).setScrollFactor(0);
    const g = this.add.graphics();
    g.fillStyle(0x0b1020, 0.72);
    g.fillRoundedRect(T.W / 2 - 92, T.H - 62, 184, 44, 10);
    g.lineStyle(1.5, 0x4ecdc4, 0.5);
    g.strokeRoundedRect(T.W / 2 - 92, T.H - 62, 184, 44, 10);
    const badge = this.add
      .text(T.W / 2, T.H - 50, t('demo.badge'), { ...FONT.small, color: '#4ecdc4' })
      .setOrigin(0.5);
    this.demoIntent = this.add
      .text(T.W / 2, T.H - 34, '', { ...FONT.small, color: '#e8eef7' })
      .setOrigin(0.5)
      .setAlpha(0.85);
    const hint = this.add
      .text(T.W / 2, T.H - 78, t('demo.exit'), { ...FONT.small, color: '#8fa3c8' })
      .setOrigin(0.5)
      .setAlpha(0.7);
    c.add([g, badge, this.demoIntent, hint]);
    this.demoUi = c;

    // Any touch leaves. A demo the viewer cannot escape is a trap, and this
    // scene otherwise reads every touch as a charge.
    this.input.once('pointerdown', () => {
      if (this.data_.demo) this.scene.start('Title');
    });
  }

  private finish(): void {
    if (this.ending) return;
    this.ending = true;
    this.input_.release();
    if (this.data_.demo) {
      // A demo run is not a run: no score, no save, no ad, no game-over screen.
      // Roll on to the next showcase seed so the reel keeps playing.
      this.demoRun++;
      this.time.delayedCall(1400, () => {
        if (!this.scene.isActive()) return;
        this.scene.restart({
          cfg: { ...this.data_.cfg, seed: DEMO_SEEDS[this.demoRun % DEMO_SEEDS.length] },
          demo: true,
        });
      });
      return;
    }
    this.time.delayedCall(450, () => {
      this.scene.pause();
      this.scene.launch('GameOver', {
        cfg: this.data_.cfg,
        stageId: this.data_.stageId,
        world: this.world,
      });
    });
  }

  /** Called by GameOverScene when a rewarded revive is granted. */
  resumeAfterRevive(): void {
    if (!this.world.revive()) return;
    // Back into the run, so back to the run's music. The flag is cleared so a
    // player revived while still holding wings gets the flight theme again.
    this.flying = false;
    music.play(this.world.biome);
    this.ending = false;
    this.input_.release();
    this.scene.resume();
  }

  private teardown(): void {
    music.stop();
    this.view?.destroy();
    this.input_?.destroy();
    this.hud?.destroy();
    this.tutorial?.destroy();
    this.demoUi?.destroy();
  }
}
