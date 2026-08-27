import Phaser from 'phaser';
import { T } from '@/config/tuning';
import { t } from '@/i18n';
import { FONT, UI } from '@/ui/theme';
import type { World } from '@/sim/world';

/**
 * In-run HUD. Deliberately sparse: hearts, height, coins. The charge meter is
 * drawn as a ring around the character by the renderer instead of living up
 * here, so the player's eyes never leave the character while aiming.
 */
export class HUD {
  private hearts: Phaser.GameObjects.Graphics;
  private metres: Phaser.GameObjects.Text;
  private coins: Phaser.GameObjects.Text;
  private combo: Phaser.GameObjects.Text;
  private goal?: Phaser.GameObjects.Text;
  private lastCombo = 0;

  constructor(scene: Phaser.Scene, goalM?: number, stageId?: number) {
    const d = 20;
    this.hearts = scene.add.graphics().setDepth(d);
    this.metres = scene.add
      .text(T.W / 2, 26, '0 m', { fontFamily: UI.font, fontSize: '26px', color: UI.ink })
      .setOrigin(0.5)
      .setAlpha(0.85)
      .setResolution(2)
      .setDepth(d);
    this.coins = scene.add
      .text(T.W - 12, 20, '0', { fontFamily: UI.font, ...FONT.body })
      .setOrigin(1, 0.5)
      .setResolution(2)
      .setDepth(d);
    this.combo = scene.add
      .text(T.W / 2, T.H * 0.34, '', { fontFamily: UI.font, fontSize: '30px', color: '#ffd166' })
      .setOrigin(0.5)
      .setResolution(2)
      .setAlpha(0)
      .setDepth(d);
    if (goalM !== undefined) {
      const label = stageId
        ? `${t('hud.stage', { n: stageId })} · ${t('hud.goal', { n: Math.round(goalM) })}`
        : t('hud.goal', { n: Math.round(goalM) });
      this.goal = scene.add
        .text(T.W / 2, 52, label, { fontFamily: UI.font, ...FONT.small })
        .setOrigin(0.5)
        .setResolution(2)
        .setDepth(d);
    }
  }

  update(world: World, scene: Phaser.Scene): void {
    this.metres.setText(t('hud.meters', { n: Math.floor(world.maxMetres) }));
    this.coins.setText(`◎ ${world.coins}`);

    this.hearts.clear();
    for (let i = 0; i < 3; i++) {
      const x = 22 + i * 20;
      const filled = i < world.player.hearts;
      this.hearts.fillStyle(filled ? 0xff4d6d : 0x3a4155, filled ? 1 : 0.6);
      // Two circles and a triangle read as a heart at 16px without an asset.
      this.hearts.fillCircle(x - 4, 20, 5);
      this.hearts.fillCircle(x + 4, 20, 5);
      this.hearts.fillTriangle(x - 9, 22, x + 9, 22, x, 32);
    }

    if (world.combo > 1 && world.combo !== this.lastCombo) {
      this.combo.setText(t('hud.combo', { n: world.combo })).setAlpha(1).setScale(1.4);
      scene.tweens.add({ targets: this.combo, scale: 1, duration: 180, ease: 'Back.out' });
      scene.tweens.add({ targets: this.combo, alpha: 0, delay: 500, duration: 400 });
    }
    this.lastCombo = world.combo;
  }

  destroy(): void {
    this.hearts.destroy();
    this.metres.destroy();
    this.coins.destroy();
    this.combo.destroy();
    this.goal?.destroy();
  }
}
