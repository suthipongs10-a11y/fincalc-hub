import Phaser from 'phaser';
import { fitCamera } from '@/render/resolution';
import { T } from '@/config/tuning';
import { t } from '@/i18n';
import {
  tierCount,
  claimTier,
  daysLeft,
  hasPremium,
  tierFromXp,
  tierTable,
  xpForTier,
  type PassReward,
} from '@kit/core/pass';
import { loadSave, writeSave } from '@/systems/save';
import { FONT, UI } from '@kit/ui/theme';
import { button, footer, panel, row, text, toast } from '@kit/ui/widgets';

/**
 * Season pass. Two tracks side by side so the value of unlocking premium is
 * visible without a sales pitch: the player can see exactly what they are not
 * collecting.
 */
export class PassScene extends Phaser.Scene {
  constructor() {
    super('Pass');
  }

  create(): void {
    fitCamera(this);
    const save = loadSave();
    const cx = T.W / 2;
    const premium = hasPremium(save);
    const reached = tierFromXp(save.pass.xp);
    this.cameras.main.setBackgroundColor('#0b1020');

    text(this, cx, 26, t('pass.title'), FONT.h2);
    text(this, cx, 50, t('pass.daysLeft', { n: Math.max(0, daysLeft()) }), FONT.small);

    // --- progress -----------------------------------------------------------
    const next = Math.min(tierCount(), reached + 1);
    const floor = xpForTier(reached);
    const ceil = xpForTier(next);
    const pct = ceil > floor ? Math.min(1, (save.pass.xp - floor) / (ceil - floor)) : 1;
    panel(this, cx, 84, 320, 40, 0x18203a, 0.9);
    text(this, 26, 76, t('pass.tier', { n: reached }), FONT.body).setOrigin(0, 0.5);
    text(this, T.W - 26, 76, t('pass.xp', { a: Math.floor(save.pass.xp), b: ceil }), FONT.small).setOrigin(1, 0.5);
    const bar = this.add.graphics();
    bar.fillStyle(0x0b1020, 0.9);
    bar.fillRoundedRect(26, 92, 308, 8, 4);
    if (pct > 0) {
      bar.fillStyle(UI.gold, 1);
      bar.fillRoundedRect(26, 92, Math.max(10, 308 * pct), 8, 4);
    }

    // --- tier list ----------------------------------------------------------
    const list = this.add.container(0, 0);
    const table = tierTable();
    // Start the view at the first tier the player has not collected.
    const firstUnclaimed = table.findIndex(
      (row_) => row_.tier <= reached && !save.pass.claimedFree.includes(row_.tier)
    );

    table.forEach((entry, i) => {
      const y = 132 + i * 52;
      const done = entry.tier <= reached;
      list.add(row(this, cx, y, 320, 46, done));
      list.add(
        text(this, 26, y, String(entry.tier), {
          ...FONT.body,
          color: done ? UI.ink : '#57607a',
        }).setOrigin(0, 0.5)
      );
      this.track(list, entry.free, 118, y, entry.tier, 'free', done, save.pass.claimedFree.includes(entry.tier), true);
      this.track(list, entry.premium, 246, y, entry.tier, 'premium', done && premium, save.pass.claimedPremium.includes(entry.tier), premium);
    });

    this.scroll(list, 132 + tierCount() * 52, Math.max(0, firstUnclaimed) * 52);

    footer(this, 104);
    if (!premium) {
      button(this, cx, T.H - 76, t('pass.unlock'), () => this.scene.start('Shop', { tab: 'deals' }), {
        width: 280, height: 40, color: 0x5a3fa8, textColor: UI.ink, fontSize: '15px',
      }).setDepth(10);
    } else {
      text(this, cx, T.H - 76, t('pass.unlocked'), { ...FONT.body, color: '#c7b3ff' }).setDepth(10);
    }
    button(this, cx, T.H - 30, t('common.back'), () => this.scene.start('Title'), {
      width: 160, height: 38, color: 0x2c3860, textColor: UI.ink,
    }).setDepth(10);
  }

  /** One reward cell on one track. */
  private track(
    list: Phaser.GameObjects.Container,
    reward: PassReward | null,
    x: number,
    y: number,
    tier: number,
    which: 'free' | 'premium',
    claimable: boolean,
    claimed: boolean,
    unlocked: boolean
  ): void {
    if (!reward) return;
    const label = this.rewardLabel(reward);
    const color = which === 'premium' ? 0x5a3fa8 : 0x2c3860;
    list.add(
      button(this, x + 44, y, claimed ? '✓' : label, () => this.claim(tier, which), {
        width: 96, height: 34, fontSize: '13px',
        enabled: claimable && !claimed,
        color: claimed ? 0x1c2540 : claimable ? UI.gold : color,
        textColor: claimed ? UI.inkDim : claimable ? UI.accentInk : unlocked ? UI.ink : UI.inkDim,
      })
    );
  }

  private rewardLabel(r: PassReward): string {
    if (r.kind === 'coins') return `◎ ${r.amount}`;
    if (r.kind === 'gems') return `◆ ${r.amount}`;
    if (r.kind === 'hearts') return `♥ ${r.amount}`;
    return '✦ skin';
  }

  private claim(tier: number, which: 'free' | 'premium'): void {
    const save = loadSave();
    const res = claimTier(save, tier, which);
    if (!res.ok || !res.reward) return;
    writeSave(save);
    toast(this, this.rewardLabel(res.reward));
    this.time.delayedCall(450, () => this.scene.restart());
  }

  private scroll(list: Phaser.GameObjects.Container, bottom: number, startAt: number): void {
    const maxScroll = Math.max(0, bottom - (T.H - 190));
    list.y = Phaser.Math.Clamp(-startAt, -maxScroll, 0);
    if (maxScroll === 0) return;
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      list.y = Phaser.Math.Clamp(list.y + p.velocity.y * 0.06, -maxScroll, 0);
    });
  }
}
