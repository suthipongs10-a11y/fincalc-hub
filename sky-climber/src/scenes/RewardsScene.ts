import Phaser from 'phaser';
import { META, T } from '@/config/tuning';
import { t } from '@/i18n';
import { DAILY_TABLE, MONTHLY_CHEST, WEEKLY_CHEST, claimDaily, getStatus } from '@/systems/rewards';
import { loadSave, writeSave } from '@/systems/save';
import { FONT, UI } from '@/ui/theme';
import { button, panel, row, text, toast } from '@/ui/widgets';

/** Daily / weekly / monthly login rewards. */
export class RewardsScene extends Phaser.Scene {
  constructor() {
    super('Rewards');
  }

  create(): void {
    const save = loadSave();
    const status = getStatus(save);
    const cx = T.W / 2;
    this.cameras.main.setBackgroundColor('#0b1020');

    text(this, cx, 40, t('rewards.title'), FONT.h2);
    text(this, cx, 64, t('rewards.streak', { n: status.streak }), FONT.small);

    // --- daily: a 7-day escalating cycle -----------------------------------
    text(this, 24, 96, t('rewards.daily'), FONT.body).setOrigin(0, 0.5);
    DAILY_TABLE.forEach((reward, i) => {
      const day = i + 1;
      const col = i % 4;
      const line = Math.floor(i / 4);
      const x = 62 + col * 80;
      const y = 140 + line * 74;
      const done = status.canClaimDaily ? day < status.nextCycleDay : day <= save.rewards.cycleDay;
      const isNext = status.canClaimDaily && day === status.nextCycleDay;

      row(this, x, y, 70, 62, isNext);
      text(this, x, y - 18, t('rewards.day', { n: day }), FONT.small);
      text(this, x, y + 2, this.icon(reward.kind), { ...FONT.h2, fontSize: '22px' });
      text(this, x, y + 22, `${reward.amount}`, {
        ...FONT.small,
        color: done ? '#57607a' : UI.ink,
      });
    });

    // --- weekly + monthly chests -------------------------------------------
    panel(this, cx, 320, 316, 62);
    text(this, 34, 306, t('rewards.weekly'), FONT.body).setOrigin(0, 0.5);
    text(this, 34, 330, `${this.icon(WEEKLY_CHEST.kind)} ${WEEKLY_CHEST.amount}`, FONT.small).setOrigin(0, 0.5);
    text(this, T.W - 34, 320, `${status.streak % META.weeklyDays}/${META.weeklyDays}`, FONT.body).setOrigin(1, 0.5);

    panel(this, cx, 392, 316, 62);
    text(this, 34, 378, t('rewards.monthly'), FONT.body).setOrigin(0, 0.5);
    text(this, 34, 402, `${this.icon(MONTHLY_CHEST.kind)} ${MONTHLY_CHEST.amount}`, FONT.small).setOrigin(0, 0.5);
    text(
      this,
      T.W - 34,
      392,
      t('rewards.progress', { a: status.monthDays, b: status.monthNeeded }),
      FONT.body
    ).setOrigin(1, 0.5);

    button(
      this,
      cx,
      470,
      status.canClaimDaily ? t('rewards.claim') : t('rewards.comeBack'),
      () => this.claim(),
      { width: 280, height: 50, enabled: status.canClaimDaily, color: UI.gold }
    );

    button(this, cx, T.H - 34, t('common.back'), () => this.scene.start('Title'), {
      width: 160, height: 40, color: 0x2c3860, textColor: UI.ink,
    });
  }

  private icon(kind: string): string {
    return kind === 'coins' ? '◎' : kind === 'heart' ? '♥' : kind === 'revive' ? '↻' : '✦';
  }

  private claim(): void {
    const save = loadSave();
    const result = claimDaily(save);
    if (!result) return;
    writeSave(save);
    const summary = result.claimed
      .map((r) => `${this.icon(r.kind)} ${r.amount}`)
      .join('   ');
    toast(this, summary);
    this.time.delayedCall(700, () => this.scene.restart());
  }
}
