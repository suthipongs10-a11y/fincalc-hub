import Phaser from 'phaser';
import { fitCamera } from '@/render/resolution';
import { META, T } from '@/config/tuning';
import { skinById } from '@/config/skins';
import { t } from '@/i18n';
import { claimableCount } from '@kit/core/missions';
import { claimablePass } from '@kit/core/pass';
import { activeEvent } from '@/config/events';
import { DEMO_SEEDS } from '@/config/demo';
import { getStatus } from '@kit/core/rewards';
import { loadSave, updateSave } from '@/systems/save';
import { synth } from '@kit/core/audio';
import { load3d } from '@/render/lazy3d';
import { dailyRun, infinityRun } from '@/systems/run';
import { Backdrop } from '@/render/r25d/backdrop';
import { TEX, buildTextures } from '@/render/r25d/textures';
import { FONT, UI } from '@kit/ui/theme';
import { button, panel, text, toast } from '@kit/ui/widgets';

/**
 * Main menu.
 *
 * The backdrop is the same one the game uses, scrolling slowly, so the menu
 * looks like the world it opens into rather than a settings screen bolted onto
 * a gradient. The character stands on a plinth in whichever skin is equipped,
 * which is also the only preview the shop needs.
 */
/** Mid-ladder body for the menu portrait: tall enough to read, short enough
 *  to sit clear of the title above it. */
const PREVIEW_LEVEL = 3;

export class TitleScene extends Phaser.Scene {
  private bg!: Phaser.GameObjects.Graphics;
  private backdrop = new Backdrop();
  private scroll = 0;

  constructor() {
    super('Title');
  }

  create(): void {
    fitCamera(this);
    // Top up the 3D chunk if the setting was turned on after boot, so the
    // first run after switching is already in 3D rather than one run behind.
    if (loadSave().flags.render3d) void load3d().catch(() => {});
    const save = loadSave();
    const cx = T.W / 2;
    const skin = skinById(save.skins.equipped);

    this.cameras.main.setBackgroundColor('#0b1020');
    this.bg = this.add.graphics().setDepth(0);
    this.scroll = 0;
    buildTextures(this, skin.color);

    // --- title ------------------------------------------------------------
    const logo = text(this, cx, 70, t('app.title'), {
      ...FONT.h1,
      fontSize: '52px',
      color: '#ffffff',
      stroke: '#123',
      strokeThickness: 7,
    }).setDepth(3);
    logo.setShadow(0, 5, '#00000070', 10, false, true);
    this.tweens.add({
      targets: logo, y: 66, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.inOut',
    });
    text(this, cx, 100, t('app.subtitle'), {
      ...FONT.small, fontSize: '13px', color: '#cfe3ff',
    })
      .setDepth(3)
      .setAlpha(0.9);

    // --- character plinth ---------------------------------------------------
    const plinth = this.add.graphics().setDepth(2);
    plinth.fillStyle(0x0b1020, 0.35);
    plinth.fillEllipse(cx, 192, 76, 13);
    plinth.fillStyle(skin.color, 0.14);
    plinth.fillCircle(cx, 156, 32);
    // The texture is already ART_SCALE (3x), so this is the on-screen multiple.
    const hero = this.add
      .image(cx, 154, TEX.player(PREVIEW_LEVEL, 'idle', 0))
      .setScale(1.2)
      .setDepth(3);
    this.tweens.add({
      targets: hero, y: 148, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut',
    });
    // Two-frame idle, driven by the same cadence the game uses.
    this.time.addEvent({
      delay: 250,
      loop: true,
      callback: () => {
        const f = hero.texture.key.endsWith('_0') ? 1 : 0;
        hero.setTexture(TEX.player(PREVIEW_LEVEL, 'idle', f as 0 | 1));
      },
    });

    // --- wallet -------------------------------------------------------------
    panel(this, cx, 214, 300, 38, 0x0b1020, 0.6).setDepth(2);
    text(this, cx - 132, 214, `★ ${Math.floor(save.best.infinity)} m`, FONT.body)
      .setOrigin(0, 0.5)
      .setDepth(3);
    text(this, cx + 132, 214, `◎ ${save.coins}   ◆ ${save.gems}`, FONT.body)
      .setOrigin(1, 0.5)
      .setDepth(3);

    this.input.once('pointerdown', () => synth.unlock());

    // --- play ----------------------------------------------------------------
    this.at(button(this, cx, 288, t('title.infinity'), () => this.scene.start('Game', { cfg: infinityRun() }), {
      width: 288, height: 54, fontSize: '19px',
    }));
    this.at(button(this, cx - 73, 342, t('title.stages'), () => this.scene.start('Stages'), this.sub()));
    this.at(button(this, cx + 73, 342, t('title.daily'), () => this.scene.start('Game', { cfg: dailyRun() }), this.sub()));
    this.at(button(this, cx - 73, 390, t('title.rank'), () => this.scene.start('Rank'), this.sub()));
    this.at(button(this, cx + 73, 390, t('title.shop'), () => this.scene.start('Shop'), this.sub()));
    this.at(button(this, cx - 73, 438, t('title.settings'), () => this.scene.start('Settings'), this.sub()));
    this.at(
      button(
        this,
        cx + 73,
        438,
        `${t('title.buyHeart')} (${save.inventory.hearts})`,
        () => this.buyHeart(),
        { ...this.sub(), fontSize: '13px', enabled: save.coins >= META.coinsPerHeart }
      )
    );

    // --- collectables badge --------------------------------------------------
    const status = getStatus(save);
    const pending = (status.canClaimDaily ? 1 : 0) + claimableCount(save);
    this.at(
      button(this, cx, 492, t('title.rewards'), () => this.scene.start('Rewards'), {
        width: 288, height: 44,
        color: pending > 0 ? UI.gold : 0x2c3860,
        textColor: pending > 0 ? UI.accentInk : UI.ink,
      })
    );
    if (pending > 0) this.badge(cx + 132, 476, pending);

    this.at(button(this, cx, 542, t('title.pass'), () => this.scene.start('Pass'), {
      width: 288, height: 40, color: 0x5a3fa8, textColor: UI.ink, fontSize: '15px',
    }));
    const passReady = claimablePass(save);
    if (passReady > 0) this.badge(cx + 132, 528, passReady);

    // Watch the bot. Seeded from a shortlist of runs the expert policy is
    // measured to play deep, so the showcase reliably reaches the upper biomes
    // instead of showing a median run that dies in the forest.
    this.at(
      button(this, cx, 582, t('title.watch'), () => this.scene.start('Game', {
        cfg: { ...infinityRun(), seed: DEMO_SEEDS[(Math.random() * DEMO_SEEDS.length) | 0] },
        demo: true,
      }), { width: 288, height: 36, color: 0x1f3350, textColor: UI.ink, fontSize: '14px' })
    );

    // A live event is the reason to play right now, so it sits above the fold.
    const event = activeEvent();
    if (event.id !== 'none') {
      const banner = this.add.graphics().setDepth(2);
      banner.fillStyle(0xffd166, 0.16);
      banner.fillRoundedRect(cx - 150, 238, 300, 21, 8);
      text(this, cx, 248, t('event.active', { n: t(event.nameKey) }), {
        ...FONT.small, color: '#ffd166',
      }).setDepth(3);
    }

    text(this, cx, T.H - 18, `${t('social.inviteCode')}: ${save.profile.inviteCode}`, FONT.small)
      .setDepth(3)
      .setAlpha(0.75);
  }

  /** Shared style for the secondary button grid. */
  private sub() {
    return { width: 138, height: 42, color: 0x2c3860, textColor: UI.ink, fontSize: '15px' };
  }

  /** Menu chrome sits above the backdrop. */
  private at(c: Phaser.GameObjects.Container): Phaser.GameObjects.Container {
    return c.setDepth(3);
  }

  private badge(x: number, y: number, n: number): void {
    const g = this.add.graphics().setDepth(4);
    g.fillStyle(0xff4d6d, 1);
    g.fillCircle(x, y, 10);
    g.lineStyle(2, 0x0b1020, 1);
    g.strokeCircle(x, y, 10);
    text(this, x, y, String(n), { ...FONT.small, color: '#ffffff' }).setDepth(5);
  }

  override update(_time: number, delta: number): void {
    // A slow climb, so the menu is always moving upward like the game does.
    this.scroll += delta * 0.012;
    this.bg.clear();
    this.backdrop.draw(
      this.bg,
      { sky0: 0x16305c, sky1: 0x2a1a4a, fog: 0x7fa6d9, accent: 0x4ecdc4 },
      this.scroll,
      this.time.now / 1000,
      'stars',
      // Low and to the left: high and centred puts the planet through the logo.
      { x: 0.2, y: 0.72 }
    );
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
    this.time.delayedCall(400, () => this.scene.restart());
  }
}
