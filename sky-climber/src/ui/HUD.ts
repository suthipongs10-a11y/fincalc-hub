import Phaser from 'phaser';
import { FLIGHT, GROWTH, T } from '@/config/tuning';
import { t } from '@/i18n';
import { FONT, UI } from '@kit/ui/theme';
import type { World } from '@/sim/world';

/**
 * In-run HUD. Deliberately sparse: hearts, height, coins. The charge meter is
 * drawn as a ring around the character by the renderer instead of living up
 * here, so the player's eyes never leave the character while aiming.
 */
export class HUD {
  private hearts: Phaser.GameObjects.Graphics;
  private buffs: Phaser.GameObjects.Graphics;
  private metres: Phaser.GameObjects.Text;
  private coins: Phaser.GameObjects.Text;
  private combo: Phaser.GameObjects.Text;
  private goal?: Phaser.GameObjects.Text;
  private lastCombo = 0;

  constructor(scene: Phaser.Scene, goalM?: number, stageId?: number) {
    const d = 20;
    this.hearts = scene.add.graphics().setDepth(d);
    this.buffs = scene.add.graphics().setDepth(d);
    // A dark outline, not just a colour: the HUD has to stay legible over a
    // near-white cloud sky and a near-black abyss without changing per biome.
    this.metres = scene.add
      .text(T.W / 2, 26, '0 m', {
        fontFamily: UI.font, fontSize: '27px', color: UI.ink,
        stroke: '#0b1020', strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setAlpha(0.95)
      .setResolution(2)
      .setDepth(d);
    this.metres.setShadow(0, 2, '#00000066', 4, false, true);
    this.coins = scene.add
      .text(T.W - 12, 20, '0', {
        fontFamily: UI.font, ...FONT.body, stroke: '#0b1020', strokeThickness: 3,
      })
      .setOrigin(1, 0.5)
      .setResolution(2)
      .setDepth(d);
    this.combo = scene.add
      .text(T.W / 2, T.H * 0.34, '', {
        fontFamily: UI.font, fontSize: '32px', color: '#ffd166',
        stroke: '#5a2d00', strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setAlpha(0)
      .setDepth(d);
    if (goalM !== undefined) {
      const label = stageId
        ? `${t('hud.stage', { n: stageId })} · ${t('hud.goal', { n: Math.round(goalM) })}`
        : t('hud.goal', { n: Math.round(goalM) });
      this.goal = scene.add
        .text(T.W / 2, 52, label, {
          fontFamily: UI.font, ...FONT.small, stroke: '#0b1020', strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setResolution(2)
        .setDepth(d);
    }
  }

  update(world: World, scene: Phaser.Scene): void {
    this.metres.setText(t('hud.meters', { n: Math.floor(world.maxMetres) }));
    this.coins.setText(`◎ ${world.coins}`);

    this.hearts.clear();
    // Spacing derived from the count, not a constant: the row was hardcoded to
    // three and ran off the left edge the moment a run started with five.
    const n = world.maxHearts;
    const step = n > 4 ? 17 : 20;
    for (let i = 0; i < n; i++) {
      const x = 20 + i * step;
      const filled = i < world.player.hearts;
      // Dark backing first so hearts hold their shape over a bright sky.
      this.hearts.fillStyle(0x0b1020, 0.35);
      this.hearts.fillCircle(x - 3.6, 20, 6);
      this.hearts.fillCircle(x + 3.6, 20, 6);
      this.hearts.fillTriangle(x - 9.6, 22, x + 9.6, 22, x, 33);

      this.hearts.fillStyle(filled ? 0xff4d6d : 0x3a4155, filled ? 1 : 0.55);
      // Two circles and a triangle read as a heart at 16px without an asset.
      this.hearts.fillCircle(x - 3.6, 20, 4.6);
      this.hearts.fillCircle(x + 3.6, 20, 4.6);
      this.hearts.fillTriangle(x - 8.2, 22, x + 8.2, 22, x, 31);
      if (filled) {
        this.hearts.fillStyle(0xffd6e0, 0.85);
        this.hearts.fillCircle(x - 5, 18, 1.6);
      }
    }

    this.drawStatus(world);

    if (world.combo > 1 && world.combo !== this.lastCombo) {
      this.combo.setText(t('hud.combo', { n: world.combo })).setAlpha(1).setScale(1.4);
      scene.tweens.add({ targets: this.combo, scale: 1, duration: 180, ease: 'Back.out' });
      scene.tweens.add({ targets: this.combo, alpha: 0, delay: 500, duration: 400 });
    }
    this.lastCombo = world.combo;
  }

  /**
   * Growth pips and active buffs, under the hearts.
   *
   * The player's own sprite already grows with the level, so the pips are a
   * confirmation rather than the primary read — kept small and quiet.
   */
  private drawStatus(world: World): void {
    const p = world.player;
    this.buffs.clear();

    for (let i = 0; i < GROWTH.levels; i++) {
      const x = 16 + i * 9;
      const filled = i < p.level;
      this.buffs.fillStyle(0x0b1020, 0.4);
      this.buffs.fillRoundedRect(x - 3.5, 38, 7, 5, 2);
      this.buffs.fillStyle(filled ? 0x9bd44b : 0x3a4155, filled ? 1 : 0.5);
      this.buffs.fillRoundedRect(x - 3, 38.5, 6, 4, 2);
    }

    // One chip per running buff, in a fixed order so their positions are stable.
    const active: Array<[number, number]> = [];
    // Flight first: it is the buff whose remaining time changes what the
    // player should be doing right now, so it gets the leftmost, steadiest slot.
    if (p.wings > 0) active.push([0xa8e6ff, p.wings / FLIGHT.wingTime]);
    if (p.balloon > 0) active.push([0xff8fab, p.balloon / FLIGHT.balloonTime]);
    if (p.aura > 0) active.push([0x64dfdf, p.aura]);
    if (p.scope > 0) active.push([0xb388ff, p.scope / 10]);
    if (p.slow > 0) active.push([0x8ecae6, p.slow / 7]);
    if (p.magnet > 0) active.push([0xef476f, p.magnet / 9]);
    if (p.orb > 0) active.push([0xffd60a, p.orb / 8]);
    active.forEach(([color, k], i) => {
      const x = 18 + i * 20;
      const y = 56;
      this.buffs.fillStyle(0x0b1020, 0.5);
      this.buffs.fillCircle(x, y, 9);
      this.buffs.fillStyle(color, 0.9);
      this.buffs.fillCircle(x, y, 7);
      // A shrinking arc doubles as the timer.
      this.buffs.lineStyle(2, 0xffffff, 0.85);
      this.buffs.beginPath();
      this.buffs.arc(x, y, 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, k));
      this.buffs.strokePath();
    });
  }

  /** Flash a perfect-landing call-out just above the character. */
  perfect(scene: Phaser.Scene, streak: number): void {
    const label = scene.add
      .text(T.W / 2, T.H * 0.5, t('hud.perfect', { n: streak }), {
        fontFamily: UI.font, fontSize: '20px', color: '#8ef0c8',
        stroke: '#0b3a2e', strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(22);
    scene.tweens.add({ targets: label, y: T.H * 0.44, alpha: 0, duration: 700, ease: 'Quad.out',
      onComplete: () => label.destroy() });
  }

  /** Slide a banner in when the biome changes, so the world reads as chaptered. */
  announceBiome(scene: Phaser.Scene, name: string): void {
    const y = T.H * 0.22;
    const label = scene.add
      .text(T.W / 2, y, name, {
        fontFamily: UI.font, fontSize: '24px', color: UI.ink,
        stroke: '#0b1020', strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(21)
      .setAlpha(0);
    const rule = scene.add.graphics().setDepth(20).setAlpha(0);
    rule.fillStyle(0x0b1020, 0.5);
    rule.fillRect(T.W / 2 - 110, y - 20, 220, 40);
    rule.fillStyle(0xffd166, 0.9);
    rule.fillRect(T.W / 2 - 110, y + 20, 220, 2);

    scene.tweens.add({ targets: [label, rule], alpha: 1, duration: 260 });
    scene.tweens.add({
      targets: [label, rule], alpha: 0, delay: 1500, duration: 500,
      onComplete: () => { label.destroy(); rule.destroy(); },
    });
  }

  destroy(): void {
    this.hearts.destroy();
    this.buffs.destroy();
    this.metres.destroy();
    this.coins.destroy();
    this.combo.destroy();
    this.goal?.destroy();
  }
}
