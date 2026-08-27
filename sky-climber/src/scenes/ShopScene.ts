import Phaser from 'phaser';
import { T } from '@/config/tuning';
import { SKINS } from '@/config/skins';
import { getLang, t } from '@/i18n';
import { showRewarded } from '@/systems/ads';
import { loadSave, updateSave } from '@/systems/save';
import { FONT, UI } from '@/ui/theme';
import { button, footer, row, text, toast } from '@/ui/widgets';

/** Cosmetic-only skin shop. No skin changes a stat (CLAUDE.md §5). */
export class ShopScene extends Phaser.Scene {
  constructor() {
    super('Shop');
  }

  create(): void {
    const save = loadSave();
    const cx = T.W / 2;
    this.cameras.main.setBackgroundColor('#0b1020');
    text(this, cx, 36, t('shop.title'), FONT.h2);
    text(this, cx, 60, `◎ ${save.coins}`, FONT.body);

    const container = this.add.container(0, 0);

    // Remove-ads sits at the top of the shop because it is what players who
    // spend anything at all buy first in this genre (RESEARCH.md §2.4).
    const noAds = save.entitlements.noAds;
    container.add(row(this, cx, 100, 320, 42, noAds));
    container.add(text(this, 26, 100, `⛔  ${t('shop.noAds')}`, FONT.body).setOrigin(0, 0.5));
    container.add(
      button(this, 290, 100, noAds ? t('shop.owned') : t('common.soon'), () => undefined, {
        width: 86, height: 32, fontSize: '13px', enabled: false,
        color: 0x2c3860, textColor: UI.inkDim,
      })
    );

    SKINS.forEach((skin, i) => {
      const y = 152 + i * 50;
      const owned = save.skins.owned.includes(skin.id);
      const equipped = save.skins.equipped === skin.id;
      container.add(row(this, cx, y, 320, 42, equipped));

      const chip = this.add.graphics();
      chip.fillStyle(skin.color, owned ? 1 : 0.3);
      chip.fillCircle(36, y, 13);
      chip.lineStyle(1.5, 0xffffff, 0.3);
      chip.strokeCircle(36, y, 13);
      container.add(chip);

      container.add(
        text(this, 60, y - 7, getLang() === 'th' ? skin.nameTh : skin.nameEn, FONT.body).setOrigin(0, 0.5)
      );
      const sub = skin.adsRequired > 0
        ? t('shop.watchAd', { a: Math.min(save.stats.adsWatched, skin.adsRequired), b: skin.adsRequired })
        : skin.price > 0
          ? `◎ ${skin.price}`
          : '—';
      container.add(text(this, 60, y + 10, sub, FONT.small).setOrigin(0, 0.5));

      const label = equipped ? t('shop.equipped') : owned ? t('shop.equip') : t('shop.buy');
      container.add(
        button(this, 290, y, label, () => this.act(skin.id), {
          width: 86, height: 32, fontSize: '13px', enabled: !equipped,
          color: owned ? 0x2c3860 : UI.accent,
          textColor: owned ? UI.ink : UI.accentInk,
        })
      );
    });

    const maxScroll = Math.max(0, 152 + SKINS.length * 50 - (T.H - 150));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown || maxScroll === 0) return;
      container.y = Phaser.Math.Clamp(container.y + p.velocity.y * 0.06, -maxScroll, 0);
    });

    footer(this);
    button(this, cx, T.H - 34, t('common.back'), () => this.scene.start('Title'), {
      width: 160, height: 40, color: 0x2c3860, textColor: UI.ink,
    }).setDepth(10);
  }

  private async act(id: string): Promise<void> {
    const save = loadSave();
    const skin = SKINS.find((s) => s.id === id);
    if (!skin) return;

    if (save.skins.owned.includes(id)) {
      updateSave((s) => {
        s.skins.equipped = id;
      });
      this.scene.restart();
      return;
    }

    if (skin.adsRequired > 0) {
      if (save.stats.adsWatched >= skin.adsRequired) {
        updateSave((s) => s.skins.owned.push(id));
      } else {
        await showRewarded();
      }
      this.scene.restart();
      return;
    }

    if (save.coins < skin.price) {
      toast(this, t('shop.notEnough'));
      return;
    }
    updateSave((s) => {
      s.coins -= skin.price;
      s.skins.owned.push(id);
      s.skins.equipped = id;
    });
    this.scene.restart();
  }
}
