import Phaser from 'phaser';
import { fitCamera } from '@/render/resolution';
import { T } from '@/config/tuning';
import { starsFor, stageById } from '@/config/stages';
import { t } from '@/i18n';
import { dayKey } from '@kit/core/time';
import type { RunConfig } from '@/sim/types';
import type { World } from '@/sim/world';
import { showInterstitial, showRewarded, shouldShowInterstitial } from '@kit/core/ads';
import { getLeaderboard } from '@kit/core/leaderboard';
import { loadSave, updateSave } from '@/systems/save';
import { shareScoreCard } from '@/systems/shareCard';
import { recordRun } from '@kit/core/missions';
import { addXp } from '@kit/core/pass';
import { runXp } from '@/config/meta';
import { activeEvent } from '@/config/events';
import { FONT, UI } from '@kit/ui/theme';
import { button, panel, text, toast } from '@kit/ui/widgets';
import type { GameScene } from '@/scenes/GameScene';

export interface GameOverData {
  cfg: RunConfig;
  stageId?: number;
  world: World;
}

/** Results overlay. Persists the run, then offers revive / retry / share. */
export class GameOverScene extends Phaser.Scene {
  private data_!: GameOverData;
  private reviveTimer?: Phaser.Time.TimerEvent;
  /** Coins already banked for this run, so a double cannot be taken twice. */
  private doubled = false;
  private coinsText?: Phaser.GameObjects.Text;
  /** Coins actually banked, after any event multiplier. */
  private earned = 0;
  private doubleButton?: Phaser.GameObjects.Container;

  constructor() {
    super('GameOver');
  }

  init(data: GameOverData): void {
    this.data_ = data;
    this.doubled = false;
  }

  create(): void {
    fitCamera(this);
    const { world, cfg, stageId } = this.data_;
    const cleared = world.state === 'cleared';
    const metres = Math.floor(world.maxMetres);
    const prevBest = loadSave().best.infinity;
    const cx = T.W / 2;

    this.persist();

    const dim = this.add.graphics();
    dim.fillStyle(0x05070f, 0.82);
    dim.fillRect(0, 0, T.W, T.H);

    panel(this, cx, stageId !== undefined ? 250 : 238, 300, stageId !== undefined ? 240 : 205);
    text(this, cx, 160, cleared ? t('over.cleared') : t('over.title'), FONT.h2);
    if (!cleared) {
      text(this, cx, 184, world.cause === 'lava' ? t('over.byLava') : t('over.byEnemy'), FONT.small);
    }

    text(this, cx, 226, `${metres}`, { ...FONT.h1, fontSize: '52px' });
    text(this, cx, 258, t('over.height'), FONT.small);

    if (cfg.mode === 'infinity' && metres > prevBest) {
      text(this, cx, 284, t('over.newBest'), { ...FONT.body, color: '#ffd166' });
    } else {
      text(this, cx, 284, `${t('over.best')} ${Math.floor(prevBest)} m`, FONT.small);
    }
    const event = activeEvent();
    const label = event.id === 'none' || cfg.mode !== 'infinity'
      ? `${t('over.coins')} ◎ ${this.earned}`
      : `${t('over.coins')} ◎ ${this.earned}  (${t(event.nameKey)})`;
    this.coinsText = text(this, cx, 312, label, FONT.body);

    if (stageId !== undefined) this.drawStars(cx, 342, stageId, cleared, world);

    let y = 386;
    if (!cleared && world.canRevive) {
      const label = button(this, cx, y, `${t('over.revive')} (5)`, () => this.revive(), {
        width: 280, color: UI.gold,
      });
      let left = 5;
      this.reviveTimer = this.time.addEvent({
        delay: 1000,
        repeat: 4,
        callback: () => {
          left--;
          const txt = label.list[1] as Phaser.GameObjects.Text;
          if (left > 0) txt.setText(`${t('over.revive')} (${left})`);
          else label.destroy();
        },
      });
      y += 56;
    }

    // Doubling the run's coins is the highest-consent rewarded placement there
    // is: the player already earned them, the ad only multiplies.
    if (world.coins > 0 && !this.doubled) {
      this.doubleButton = button(this, cx, y, t('over.double'), () => this.doubleCoins(), {
        width: 280, height: 44, color: UI.gold,
      });
      y += 52;
    }

    button(this, cx, y, t('over.retry'), () => this.retry(), { width: 280 });
    button(this, cx - 72, y + 56, t('over.share'), () => this.share(metres), {
      width: 132, height: 42, color: 0x2c3860, textColor: UI.ink, fontSize: '15px',
    });
    button(this, cx + 72, y + 56, t('over.menu'), () => this.menu(), {
      width: 132, height: 42, color: 0x2c3860, textColor: UI.ink, fontSize: '15px',
    });
  }

  private drawStars(cx: number, y: number, stageId: number, cleared: boolean, world: World): void {
    const stage = stageById(stageId);
    if (!stage) return;
    const stars = starsFor(stage, cleared, world.seconds, world.coins);
    for (let i = 0; i < 3; i++) {
      const filled = i < stars;
      text(this, cx - 34 + i * 34, y, filled ? '★' : '☆', {
        ...FONT.h2,
        color: filled ? '#ffd166' : '#57607a',
      });
    }
  }

  /** Write the run into the save and the ranking. Idempotent per run. */
  private persist(): void {
    const { world, cfg, stageId } = this.data_;
    const metres = Math.floor(world.maxMetres);
    const day = dayKey();

    // Events multiply what the run paid out, but only for Infinity runs.
    const event = activeEvent();
    const eventCoins = cfg.mode === 'infinity' ? Math.round(world.coins * event.coinMult) : world.coins;
    this.earned = eventCoins;

    const save = updateSave((s) => {
      s.coins += eventCoins;
      s.stats.runs++;
      s.stats.totalM += metres;
      s.stats.stomps += world.stomps;
      if (world.cause === 'lava') s.stats.deathsByLava++;
      if (world.cause === 'enemy') s.stats.deathsByEnemy++;

      if (cfg.mode === 'infinity' && metres > s.best.infinity) s.best.infinity = metres;
      if (cfg.mode === 'daily') {
        if (s.best.daily.date !== day) s.best.daily = { date: day, m: 0 };
        if (metres > s.best.daily.m) s.best.daily.m = metres;
      }
      let newStars = 0;
      if (stageId !== undefined) {
        const stage = stageById(stageId);
        const stars = stage ? starsFor(stage, world.state === 'cleared', world.seconds, world.coins) : 0;
        const key = String(stageId);
        const prev = s.stages[key];
        // Only stars the player did not already hold count toward a mission,
        // otherwise replaying stage 1 farms the star mission forever.
        newStars = Math.max(0, stars - (prev?.stars ?? 0));
        s.stages[key] = {
          stars: Math.max(prev?.stars ?? 0, stars),
          bestM: Math.max(prev?.bestM ?? 0, metres),
          bestSeconds:
            world.state === 'cleared'
              ? Math.min(prev?.bestSeconds ?? Infinity, world.seconds)
              : (prev?.bestSeconds ?? 0),
        };
      }

      // Season XP, scaled by the event, before missions so both see one run.
      const xpMult = cfg.mode === 'infinity' ? event.xpMult : 1;
      addXp(s, Math.round(runXp(metres, world.stomps, world.coins) * xpMult));

      // Mission progress is folded in here, once, alongside the rest of the run.
      // The keys are this game's mission metrics; `runs: 1` is what makes a
      // finished run count towards a run-count mission.
      recordRun(s, {
        metres,
        stomps: world.stomps,
        coins: world.coins,
        combo: world.maxCombo,
        items: world.items,
        stageStars: newStars,
        runs: 1,
      });
    });

    if (cfg.mode !== 'stage' && metres > 0) {
      void getLeaderboard().submit({
        playerId: save.profile.id,
        name: save.profile.name || t('rank.you'),
        country: save.profile.country,
        skin: save.skins.equipped,
        score: metres,
        day,
      });
    }
  }

  private async doubleCoins(): Promise<void> {
    if (this.doubled) return;
    const ok = await showRewarded();
    if (!ok) return;
    this.doubled = true;
    const bonus = this.earned;
    updateSave((s) => {
      s.coins += bonus;
    });
    this.doubleButton?.destroy();
    this.doubleButton = undefined;
    this.coinsText?.setText(`${t('over.coins')} ◎ ${bonus * 2}`).setColor('#ffd166');
    toast(this, `${t('over.doubled')}  ◎ +${bonus}`);
  }

  private async revive(): Promise<void> {
    this.reviveTimer?.remove();
    const ok = await showRewarded();
    if (!ok) return;
    const game = this.scene.get('Game') as GameScene;
    this.scene.stop();
    game.resumeAfterRevive();
  }

  private async retry(): Promise<void> {
    await this.maybeInterstitial();
    const { cfg, stageId } = this.data_;
    this.scene.stop();
    this.scene.stop('Game');
    this.scene.start('Game', { cfg, stageId });
  }

  private async menu(): Promise<void> {
    await this.maybeInterstitial();
    this.scene.stop();
    this.scene.stop('Game');
    this.scene.start(this.data_.stageId !== undefined ? 'Stages' : 'Title');
  }

  private async maybeInterstitial(): Promise<void> {
    if (shouldShowInterstitial()) await showInterstitial();
  }

  private async share(metres: number): Promise<void> {
    const res = await shareScoreCard(metres, t('social.inviteBody'));
    if (res.ok && !res.image) toast(this, t('social.copied'));
  }
}
