import Phaser from 'phaser';
import { fitCamera } from '@/render/resolution';
import { T } from '@/config/tuning';
import { SKINS } from '@/config/skins';
import { PRODUCTS, SKIN_GEM_PRICE, type Product } from '@/config/products';
import { getLang, t } from '@/i18n';
import { showRewarded } from '@/systems/ads';
import { buy, getPurchases, owned, restoreAll } from '@/systems/iap';
import { loadSave, updateSave } from '@/systems/save';
import { seasonKey } from '@/systems/pass';
import { FONT, UI } from '@/ui/theme';
import { button, footer, row, text, toast } from '@/ui/widgets';

type Tab = 'skins' | 'gems' | 'deals';

/**
 * Shop: cosmetics on one tab, currency and entitlements on the others.
 *
 * Skins are still cosmetic-only (CLAUDE.md §5) whichever currency buys them, so
 * nothing here touches the leaderboard's comparability.
 */
export class ShopScene extends Phaser.Scene {
  private tab: Tab = 'skins';

  constructor() {
    super('Shop');
  }

  init(data: { tab?: Tab }): void {
    if (data?.tab) this.tab = data.tab;
  }

  create(): void {
    fitCamera(this);
    const save = loadSave();
    const cx = T.W / 2;
    this.cameras.main.setBackgroundColor('#0b1020');

    text(this, cx, 26, t('shop.title'), FONT.h2);
    text(this, cx, 50, `◎ ${save.coins}      ◆ ${save.gems}`, FONT.body);

    const tabs: Array<[Tab, string]> = [
      ['skins', t('shop.tabSkins')],
      ['gems', t('shop.tabGems')],
      ['deals', t('shop.tabDeals')],
    ];
    tabs.forEach(([id, label], i) => {
      button(this, 62 + i * 118, 80, label, () => this.scene.start('Shop', { tab: id }), {
        width: 110, height: 32, fontSize: '14px',
        color: this.tab === id ? UI.accent : 0x2c3860,
        textColor: this.tab === id ? UI.accentInk : UI.ink,
      });
    });

    if (this.tab === 'skins') this.buildSkins();
    else this.buildProducts(this.tab === 'gems' ? 'gems' : 'deals');

    footer(this);
    button(this, cx, T.H - 34, t('common.back'), () => this.scene.start('Title'), {
      width: 160, height: 40, color: 0x2c3860, textColor: UI.ink,
    }).setDepth(10);
  }

  // -- skins ---------------------------------------------------------------

  private buildSkins(): void {
    const save = loadSave();
    const cx = T.W / 2;
    const list = this.add.container(0, 0);

    SKINS.forEach((skin, i) => {
      const y = 118 + i * 50;
      const isOwned = save.skins.owned.includes(skin.id);
      const equipped = save.skins.equipped === skin.id;
      list.add(row(this, cx, y, 320, 42, equipped));

      const chip = this.add.graphics();
      chip.fillStyle(skin.color, isOwned ? 1 : 0.35);
      chip.fillCircle(36, y, 13);
      chip.lineStyle(1.5, 0xffffff, 0.3);
      chip.strokeCircle(36, y, 13);
      list.add(chip);

      list.add(
        text(this, 60, y - 7, getLang() === 'th' ? skin.nameTh : skin.nameEn, FONT.body).setOrigin(0, 0.5)
      );
      // Every locked skin has a gem price as well as its own unlock path, so a
      // player who would rather pay than grind is never stuck behind ad counts.
      const sub = isOwned
        ? '—'
        : skin.adsRequired > 0
          ? `${t('shop.watchAd', { a: Math.min(save.stats.adsWatched, skin.adsRequired), b: skin.adsRequired })}   ◆ ${SKIN_GEM_PRICE}`
          : `◎ ${skin.price}   ◆ ${SKIN_GEM_PRICE}`;
      list.add(text(this, 60, y + 10, sub, FONT.small).setOrigin(0, 0.5));

      const label = equipped ? t('shop.equipped') : isOwned ? t('shop.equip') : t('shop.buy');
      list.add(
        button(this, 290, y, label, () => this.actSkin(skin.id), {
          width: 86, height: 32, fontSize: '13px', enabled: !equipped,
          color: isOwned ? 0x2c3860 : UI.accent,
          textColor: isOwned ? UI.ink : UI.accentInk,
        })
      );
    });

    this.scrollable(list, 118 + SKINS.length * 50);
  }

  private actSkin(id: string): void {
    const save = loadSave();
    const skin = SKINS.find((s) => s.id === id);
    if (!skin) return;

    if (save.skins.owned.includes(id)) {
      updateSave((s) => {
        s.skins.equipped = id;
      });
      this.scene.start('Shop', { tab: 'skins' });
      return;
    }

    // Coins first, then the ad path, then gems: always spend the cheapest thing
    // the player already has rather than pushing them at the paid currency.
    if (skin.price > 0 && save.coins >= skin.price) {
      updateSave((s) => {
        s.coins -= skin.price;
        s.skins.owned.push(id);
        s.skins.equipped = id;
      });
      this.scene.start('Shop', { tab: 'skins' });
      return;
    }
    if (skin.adsRequired > 0 && save.stats.adsWatched >= skin.adsRequired) {
      updateSave((s) => s.skins.owned.push(id));
      this.scene.start('Shop', { tab: 'skins' });
      return;
    }
    if (save.gems >= SKIN_GEM_PRICE) {
      updateSave((s) => {
        s.gems -= SKIN_GEM_PRICE;
        s.skins.owned.push(id);
        s.skins.equipped = id;
      });
      this.scene.start('Shop', { tab: 'skins' });
      return;
    }
    if (skin.adsRequired > 0) {
      void showRewarded().then(() => this.scene.start('Shop', { tab: 'skins' }));
      return;
    }
    toast(this, t('shop.notEnough'));
  }

  // -- paid products --------------------------------------------------------

  private buildProducts(kind: 'gems' | 'deals'): void {
    const cx = T.W / 2;
    const list = this.add.container(0, 0);
    const items = PRODUCTS.filter((p) => (kind === 'gems' ? p.kind === 'gems' : p.kind !== 'gems'));

    if (!getPurchases().real) {
      list.add(text(this, cx, 108, t('iap.sandbox'), { ...FONT.small, color: '#ffb703' }));
    }

    items.forEach((p, i) => {
      const y = 142 + i * 62;
      const isOwned = p.once === true && owned(p.id);
      list.add(row(this, cx, y, 320, 54, p.featured === true));

      list.add(text(this, 24, y - 12, t(p.nameKey), FONT.body).setOrigin(0, 0.5));
      list.add(
        text(this, 24, y + 10, t(p.descKey), { ...FONT.small, wordWrap: { width: 200 } }).setOrigin(0, 0.5)
      );
      if (p.bonus) {
        const badge = this.add.graphics();
        badge.fillStyle(0xff4d6d, 1);
        badge.fillRoundedRect(cx + 78, y - 26, 52, 18, 9);
        list.add(badge);
        list.add(text(this, cx + 104, y - 17, t('iap.bonus', { n: p.bonus }), { ...FONT.small, color: '#ffffff' }));
      }
      list.add(
        button(this, 290, y + 6, isOwned ? t('iap.owned') : p.price, () => this.actProduct(p), {
          width: 86, height: 32, fontSize: '13px', enabled: !isOwned,
          color: isOwned ? 0x2c3860 : UI.gold,
          textColor: isOwned ? UI.inkDim : UI.accentInk,
        })
      );
    });

    const bottom = 142 + items.length * 62;
    list.add(
      button(this, cx, bottom + 10, t('iap.restore'), () => this.restore(), {
        width: 200, height: 36, fontSize: '14px', color: 0x2c3860, textColor: UI.ink,
      })
    );
    this.scrollable(list, bottom + 40);
  }

  private async actProduct(p: Product): Promise<void> {
    const res = await buy(p.id);
    if (!res.ok) {
      toast(this, res.error === 'already-owned' ? t('iap.owned') : t('common.soon'));
      return;
    }
    // The pass entitlement is per season, so it is stamped rather than a flag.
    if (p.id === 'sky.pass') {
      updateSave((s) => {
        s.entitlements.seasonPremium = seasonKey();
      });
    }
    toast(this, `${t(p.nameKey)} ✓`);
    this.time.delayedCall(600, () => this.scene.start('Shop', { tab: this.tab }));
  }

  private async restore(): Promise<void> {
    const n = await restoreAll();
    toast(this, t('iap.restored', { n }));
  }

  // -- shared ---------------------------------------------------------------

  private scrollable(list: Phaser.GameObjects.Container, contentBottom: number): void {
    const maxScroll = Math.max(0, contentBottom - (T.H - 150));
    if (maxScroll === 0) return;
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      list.y = Phaser.Math.Clamp(list.y + p.velocity.y * 0.06, -maxScroll, 0);
    });
  }
}
