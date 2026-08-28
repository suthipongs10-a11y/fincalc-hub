import Phaser from 'phaser';
import { fitCamera } from '@/render/resolution';
import { META, T } from '@/config/tuning';
import { t } from '@/i18n';
import { claimDaily, dailyTable, getStatus, monthlyChest, weeklyChest, type Reward } from '@kit/core/rewards';
import {
  claimMission,
  claimableCount,
  defById,
  ensureCurrent,
  isComplete,
  type MissionState,
} from '@kit/core/missions';
import { loadSave, writeSave } from '@/systems/save';
import { FONT, UI } from '@kit/ui/theme';
import { button, panel, row, text, toast } from '@kit/ui/widgets';

type Tab = 'login' | 'missions';

/**
 * Login rewards and missions share one screen and one badge, because they are
 * the same thing to a player: "what can I collect right now".
 */
export class RewardsScene extends Phaser.Scene {
  private tab: Tab = 'login';

  constructor() {
    super('Rewards');
  }

  init(data: { tab?: Tab }): void {
    if (data?.tab) this.tab = data.tab;
  }

  create(): void {
    fitCamera(this);
    const cx = this.scale.width / 2;
    this.cameras.main.setBackgroundColor('#0b1020');

    const claimable = claimableCount(loadSave());
    const tabs: Array<[Tab, string]> = [
      ['login', t('rewards.tabLogin')],
      ['missions', claimable > 0 ? `${t('rewards.tabMissions')} (${claimable})` : t('rewards.tabMissions')],
    ];
    tabs.forEach(([id, label], i) => {
      button(this, cx - 78 + i * 156, 36, label, () => this.scene.start('Rewards', { tab: id }), {
        width: 150, height: 34, fontSize: '14px',
        color: this.tab === id ? UI.accent : 0x2c3860,
        textColor: this.tab === id ? UI.accentInk : UI.ink,
      });
    });

    button(this, cx, this.scale.height - 34, t('common.back'), () => this.scene.start('Title'), {
      width: 160, height: 40, color: 0x2c3860, textColor: UI.ink,
    });

    if (this.tab === 'missions') this.buildMissions();
    else this.buildLogin();
  }

  // -- missions -------------------------------------------------------------

  private buildMissions(): void {
    const save = loadSave();
    const block = ensureCurrent(save);
    writeSave(save);
    const cx = T.W / 2;

    text(this, 24, 84, t('missions.daily'), FONT.body).setOrigin(0, 0.5);
    text(this, T.W - 24, 84, t('missions.resetIn'), FONT.small).setOrigin(1, 0.5);
    block.daily.forEach((m, i) => this.missionRow(m, cx, 124 + i * 62));

    if (block.weekly) {
      text(this, 24, 330, t('missions.weekly'), FONT.body).setOrigin(0, 0.5);
      this.missionRow(block.weekly, cx, 370);
    }
  }

  private missionRow(state: MissionState, cx: number, y: number): void {
    const def = defById(state.id);
    if (!def) return;
    const done = isComplete(state);
    row(this, cx, y, 316, 54, done && !state.claimed);

    text(this, 26, y - 11, t(`mission.${def.metric}`, { n: def.target }), FONT.body).setOrigin(0, 0.5);

    // Progress bar: seeing the bar move is most of why a mission works.
    const w = 180;
    const pct = Math.min(1, state.progress / def.target);
    const bar = this.add.graphics();
    bar.fillStyle(0x0b1020, 0.9);
    bar.fillRoundedRect(26, y + 4, w, 10, 5);
    // No stub at zero: an empty bar should read as empty, not as a glitch.
    if (pct > 0) {
      bar.fillStyle(done ? UI.accent : UI.gold, 1);
      bar.fillRoundedRect(26, y + 4, Math.max(12, w * pct), 10, 5);
    }
    text(this, 26 + w + 10, y + 9, `${Math.floor(Math.min(state.progress, def.target))}/${def.target}`, FONT.small)
      .setOrigin(0, 0.5);

    const label = state.claimed ? t('missions.claimed') : `◎ ${def.reward}`;
    button(this, 288, y - 8, state.claimed ? label : done ? t('missions.claim') : label, () => this.claimMissionReward(state.id), {
      width: 78, height: 30, fontSize: '13px',
      enabled: done && !state.claimed,
      color: done && !state.claimed ? UI.gold : 0x2c3860,
      textColor: done && !state.claimed ? UI.accentInk : UI.inkDim,
    });
  }

  private claimMissionReward(id: string): void {
    const save = loadSave();
    const paid = claimMission(save, id);
    if (!paid) return;
    writeSave(save);
    toast(this, `◎ +${paid}`);
    this.time.delayedCall(500, () => this.scene.start('Rewards', { tab: 'missions' }));
  }

  // -- login rewards --------------------------------------------------------

  private buildLogin(): void {
    const save = loadSave();
    const status = getStatus(save);
    const cx = T.W / 2;

    text(this, cx, 72, t('rewards.streak', { n: status.streak }), FONT.small);

    // --- daily: a 7-day escalating cycle -----------------------------------
    text(this, 24, 96, t('rewards.daily'), FONT.body).setOrigin(0, 0.5);
    dailyTable().forEach((reward: Reward, i: number) => {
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
    text(this, 34, 330, `${this.icon(weeklyChest().kind)} ${weeklyChest().amount}`, FONT.small).setOrigin(0, 0.5);
    text(this, T.W - 34, 320, `${status.streak % META.weeklyDays}/${META.weeklyDays}`, FONT.body).setOrigin(1, 0.5);

    panel(this, cx, 392, 316, 62);
    text(this, 34, 378, t('rewards.monthly'), FONT.body).setOrigin(0, 0.5);
    text(this, 34, 402, `${this.icon(monthlyChest().kind)} ${monthlyChest().amount}`, FONT.small).setOrigin(0, 0.5);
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
      () => this.claimLoginReward(),
      { width: 280, height: 50, enabled: status.canClaimDaily, color: UI.gold }
    );
  }

  private icon(kind: string): string {
    return kind === 'coins' ? '◎' : kind === 'heart' ? '♥' : kind === 'revive' ? '↻' : '✦';
  }

  private claimLoginReward(): void {
    const save = loadSave();
    const result = claimDaily(save);
    if (!result) return;
    writeSave(save);
    const summary = result.claimed
      .map((r) => `${this.icon(r.kind)} ${r.amount}`)
      .join('   ');
    toast(this, summary);
    this.time.delayedCall(700, () => this.scene.start('Rewards', { tab: 'login' }));
  }
}
