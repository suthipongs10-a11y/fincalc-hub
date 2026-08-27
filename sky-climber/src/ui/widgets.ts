import Phaser from 'phaser';
import { FONT, UI } from '@/ui/theme';
import { shade } from '@/render/r25d/projection';

/**
 * Minimal widget kit. Menus are built from these three helpers so that adding a
 * screen later (battle pass, clans, events) is layout work, not plumbing.
 */

export interface ButtonOpts {
  width?: number;
  height?: number;
  color?: number;
  textColor?: string;
  fontSize?: string;
  enabled?: boolean;
}

export function text(
  scene: Phaser.Scene,
  x: number,
  y: number,
  content: string,
  style: Partial<Phaser.Types.GameObjects.Text.TextStyle> = FONT.body
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, content, { fontFamily: UI.font, ...style })
    .setOrigin(0.5)
    .setResolution(2);
}

export function panel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number = UI.panel,
  alpha = 0.92
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(color, alpha);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, h, UI.radius);
  g.lineStyle(1, UI.panelEdge, 0.9);
  g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, UI.radius);
  return g;
}

/**
 * A raised, glossy button.
 *
 * Five passes make it read as a physical control rather than a coloured
 * rectangle: a drop shadow that sets it above the page, a gloss over the top
 * half, a shade across the bottom, a bright inner line along the top edge, and
 * a border. Pressing sinks it into its own shadow, which is the whole reason
 * the shadow is there.
 */
export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  opts: ButtonOpts = {}
): Phaser.GameObjects.Container {
  const w = opts.width ?? 220;
  const h = opts.height ?? 46;
  const color = opts.color ?? UI.accent;
  const enabled = opts.enabled !== false;
  const r = UI.radius;
  const lift = 4;

  const c = scene.add.container(x, y);
  const g = scene.add.graphics();

  const paint = (pressed: boolean, hovered: boolean) => {
    g.clear();
    const dim = enabled ? 1 : 0.42;
    const drop = pressed ? 1 : lift;
    const top = pressed ? 1.5 : 0;

    // Shadow first, so the body sits on top of it.
    if (enabled) {
      g.fillStyle(0x000000, 0.34);
      g.fillRoundedRect(-w / 2, -h / 2 + drop, w, h, r);
    }

    const base = hovered && enabled ? shade(color, 1.08) : color;
    g.fillStyle(shade(base, dim), 1);
    g.fillRoundedRect(-w / 2, -h / 2 + top, w, h - drop, r);

    // Gloss over the top half; its rounded bottom corners read as a soft falloff.
    g.fillStyle(0xffffff, enabled ? 0.16 : 0.06);
    g.fillRoundedRect(-w / 2 + 2, -h / 2 + top + 2, w - 4, (h - drop) * 0.46, r - 3);

    // Shade along the bottom, so the surface curves away from the light.
    g.fillStyle(0x000000, enabled ? 0.16 : 0.08);
    g.fillRoundedRect(-w / 2 + 2, -h / 2 + top + (h - drop) * 0.62, w - 4, (h - drop) * 0.36, r - 3);

    // Bright edge along the very top: the single strongest cue that it is raised.
    g.fillStyle(0xffffff, enabled ? 0.42 : 0.12);
    g.fillRoundedRect(-w / 2 + r * 0.6, -h / 2 + top + 1.5, w - r * 1.2, 1.6, 1);

    g.lineStyle(1.5, shade(base, 0.55), enabled ? 0.9 : 0.4);
    g.strokeRoundedRect(-w / 2, -h / 2 + top, w, h - drop, r);
  };
  paint(false, false);

  const label_ = scene.add
    .text(0, -1, label, {
      fontFamily: UI.font,
      fontSize: opts.fontSize ?? '17px',
      color: opts.textColor ?? UI.accentInk,
    })
    .setOrigin(0.5)
    .setResolution(2)
    .setAlpha(enabled ? 1 : 0.55);
  // A hairline under the glyphs keeps them legible on a bright fill.
  label_.setShadow(0, 1, '#00000055', 2, false, true);

  // Hit target: an invisible Rectangle child rather than the Container itself.
  // Phaser 4 resolves a Container's custom hit area against a different space
  // than its children are drawn in, which put the clickable region tens of
  // pixels away from the button. A Rectangle's origin-based bounds are exact.
  const hit = scene.add.rectangle(0, 0, w, h, 0x000000, 0);

  c.add([g, label_, hit]);
  c.setSize(w, h);

  if (enabled) {
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => paint(false, true));
    hit.on('pointerout', () => {
      paint(false, false);
      label_.setY(-1);
    });
    hit.on('pointerdown', () => {
      paint(true, true);
      label_.setY(1.5);
    });
    hit.on('pointerup', () => {
      paint(false, true);
      label_.setY(-1);
      onClick();
    });
  }
  return c;
}

/** A full-width row used by the ranking, shop and stage lists. */
export function row(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  highlight = false
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(highlight ? UI.accent : UI.panel, highlight ? 0.22 : 0.72);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 10);
  if (highlight) {
    g.lineStyle(1.5, UI.accent, 0.9);
    g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 10);
  }
  return g;
}

/** Opaque strip behind a fixed footer, so scrolling content cannot bleed under it. */
export function footer(scene: Phaser.Scene, height = 62): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(9);
  g.fillStyle(0x0b1020, 0.96);
  g.fillRect(0, scene.scale.height - height, scene.scale.width, height);
  g.lineStyle(1, UI.panelEdge, 0.6);
  g.lineBetween(0, scene.scale.height - height, scene.scale.width, scene.scale.height - height);
  return g;
}

/** Short-lived message at the bottom of the screen. */
export function toast(scene: Phaser.Scene, message: string): void {
  const y = scene.scale.height - 90;
  const t = text(scene, scene.scale.width / 2, y, message, FONT.body).setDepth(100);
  const bg = scene.add.graphics().setDepth(99);
  const w = t.width + 28;
  bg.fillStyle(0x000000, 0.72);
  bg.fillRoundedRect(scene.scale.width / 2 - w / 2, y - 16, w, 32, 10);
  scene.tweens.add({
    targets: [t, bg],
    alpha: 0,
    delay: 1200,
    duration: 400,
    onComplete: () => {
      t.destroy();
      bg.destroy();
    },
  });
}
