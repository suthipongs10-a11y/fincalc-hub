import Phaser from 'phaser';
import { fitCamera } from '@/render/resolution';
import { T } from '@/config/tuning';
import { STAGES } from '@/config/stages';
import { t } from '@/i18n';
import { isStageUnlocked, stageRun, totalStars } from '@/systems/run';
import { loadSave } from '@/systems/save';
import { FONT, UI } from '@kit/ui/theme';
import { button, footer, row, text } from '@kit/ui/widgets';

/** Stage select. Stage mode and Infinity share one engine and one save file. */
export class StagesScene extends Phaser.Scene {
  constructor() {
    super('Stages');
  }

  create(): void {
    fitCamera(this);
    const save = loadSave();
    const cx = T.W / 2;
    this.cameras.main.setBackgroundColor('#0b1020');

    text(this, cx, 40, t('title.stages'), FONT.h2);
    text(this, cx, 64, `★ ${totalStars()} / ${STAGES.length * 3}`, FONT.small);

    // A scrollable column: 12 stages now, more worlds later without a rewrite.
    const container = this.add.container(0, 0);
    STAGES.forEach((stage, i) => {
      const y = 100 + i * 52;
      const unlocked = isStageUnlocked(stage.id);
      const rec = save.stages[String(stage.id)];
      container.add(row(this, cx, y, 316, 44, (rec?.stars ?? 0) > 0));

      container.add(
        text(this, 34, y, String(stage.id), { ...FONT.h2, color: unlocked ? UI.ink : '#57607a' })
      );
      container.add(
        text(this, 64, y, `${stage.goalM} m`, FONT.body).setOrigin(0, 0.5)
      );
      const stars = rec?.stars ?? 0;
      container.add(
        text(this, 150, y, '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars), {
          ...FONT.body,
          color: stars > 0 ? '#ffd166' : '#57607a',
        }).setOrigin(0, 0.5)
      );
      container.add(
        button(this, 288, y, unlocked ? t('title.play') : t('stage.locked'), () => this.play(stage.id), {
          width: 96, height: 32, fontSize: '13px', enabled: unlocked,
          color: unlocked ? UI.accent : 0x2c3860,
          textColor: unlocked ? UI.accentInk : UI.inkDim,
        })
      );
    });

    // Drag to scroll the list; clamped so it can never be flung off screen.
    const maxScroll = Math.max(0, 100 + STAGES.length * 52 - (T.H - 150));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown || maxScroll === 0) return;
      container.y = Phaser.Math.Clamp(container.y + p.velocity.y * 0.06, -maxScroll, 0);
    });

    footer(this);
    button(this, cx, T.H - 34, t('common.back'), () => this.scene.start('Title'), {
      width: 160, height: 40, color: 0x2c3860, textColor: UI.ink,
    }).setDepth(10);
  }

  private play(id: number): void {
    this.scene.start('Game', { cfg: stageRun(id), stageId: id });
  }
}
