import Phaser from 'phaser';
import { T } from '@/config/tuning';
import { META } from '@/config/tuning';
import { t } from '@/i18n';
import { getStatus } from '@/systems/rewards';
import { claimableCount } from '@/systems/missions';
import { loadSave, updateSave } from '@/systems/save';
import { synth } from '@/systems/audio';
import { FONT, UI } from '@/ui/theme';
import { button, panel, text, toast } from '@/ui/widgets';
import { dailyRun, infinityRun } from '@/systems/run';

/** Main menu: mode select plus every meta entry point. */
export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    const save = loadSave();
    const cx = T.W / 2;

    this.cameras.main.setBackgroundColor('#0b1020');
    const g = this.add.graphics();
    g.fillGradientStyle(0x16305c, 0x16305c, 0x0b1020, 0x0b1020, 1);
    g.fillRect(0, 0, T.W, T.H);

    text(this, cx, 92, t('app.title'), { ...FONT.h1, fontSize: '44px' });
    text(this, cx, 126, t('app.subtitle'), FONT.small);

    panel(this, cx, 172, 300, 46);
    text(this, cx - 130, 172, `★ ${Math.floor(save.best.infinity)} m`, FONT.body).setOrigin(0, 0.5);
    text(this, cx + 130, 172, `◎ ${save.coins}`, FONT.body).setOrigin(1, 0.5);

    this.input.once('pointerdown', () => synth.unlock());

    button(this, cx, 232, t('title.infinity'), () => this.startInfinity(), { width: 280, height: 52 });
    button(this, cx, 292, t('title.stages'), () => this.scene.start('Stages'), {
      width: 280, color: 0x2c3860, textColor: UI.ink,
    });
    button(this, cx, 346, t('title.daily'), () => this.startDaily(), {
      width: 280, color: 0x2c3860, textColor: UI.ink,
    });

    button(this, cx - 72, 410, t('title.rank'), () => this.scene.start('Rank'), {
      width: 132, height: 42, color: 0x2c3860, textColor: UI.ink, fontSize: '15px',
    });
    button(this, cx + 72, 410, t('title.shop'), () => this.scene.start('Shop'), {
      width: 132, height: 42, color: 0x2c3860, textColor: UI.ink, fontSize: '15px',
    });
    button(this, cx - 72, 460, t('title.settings'), () => this.scene.start('Settings'), {
      width: 132, height: 42, color: 0x2c3860, textColor: UI.ink, fontSize: '15px',
    });
    button(
      this,
      cx + 72,
      460,
      `${t('title.buyHeart')} (${save.inventory.hearts})`,
      () => this.buyHeart(),
      {
        width: 132, height: 42, color: 0x2c3860, textColor: UI.ink, fontSize: '14px',
        enabled: save.coins >= META.coinsPerHeart,
      }
    );

    // The login-reward button carries a dot when something is claimable, which
    // is the single highest-leverage retention cue in a game this small.
    const status = getStatus(save);
    const missionsReady = claimableCount(save);
    const pending = (status.canClaimDaily ? 1 : 0) + missionsReady;
    button(this, cx, 522, t('title.rewards'), () => this.scene.start('Rewards'), {
      width: 280, height: 46, color: pending > 0 ? UI.gold : 0x2c3860,
      textColor: pending > 0 ? UI.accentInk : UI.ink,
    });
    if (pending > 0) {
      const dot = this.add.graphics().setDepth(5);
      dot.fillStyle(0xff4d6d, 1);
      dot.fillCircle(cx + 128, 506, 9);
      text(this, cx + 128, 506, String(pending), { ...FONT.small, color: '#ffffff' }).setDepth(6);
    }
    if (status.streak > 0) {
      text(this, cx, 556, t('rewards.streak', { n: status.streak }), FONT.small);
    }

    text(this, cx, T.H - 22, `${t('social.inviteCode')}: ${save.profile.inviteCode}`, FONT.small);
  }

  private startInfinity(): void {
    this.scene.start('Game', { cfg: infinityRun() });
  }

  private startDaily(): void {
    this.scene.start('Game', { cfg: dailyRun() });
  }

  private buyHeart(): void {
    const save = loadSave();
    if (save.coins < META.coinsPerHeart) {
      toast(this, t('shop.notEnough'));
      return;
    }
    updateSave((s) => {
      s.coins -= META.coinsPerHeart;
      s.inventory.hearts++;
    });
    toast(this, `${t('title.buyHeart')} ✓`);
    this.scene.restart();
  }
}
