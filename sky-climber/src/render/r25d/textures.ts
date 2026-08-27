import type Phaser from 'phaser';
import type { ItemKind } from '@/sim/types';
import { ITEMS } from '@/config/items';
import { CREATURES, drawCreature, drawPlayer, type PlayerState } from '@/render/r25d/creatures';
import { Pix, scale } from '@/render/r25d/pixel';

/**
 * Registers every sprite as a Phaser texture at boot.
 *
 * Art pixels are rendered at 3x so the 2.5D camera can scale sprites slightly
 * without them turning to mush, while the source art stays true 16x16 as
 * CLAUDE.md §2 specifies. Swapping in hand-drawn PNGs later means replacing the
 * body of this function - every key the renderer asks for stays the same.
 */

export const ART_SCALE = 3;

export const TEX = {
  player: (big: boolean, state: PlayerState, frame: 0 | 1) =>
    `pl_${big ? 'b' : 's'}_${state}_${frame}`,
  enemy: (defId: string, frame: 0 | 1) => `en_${defId}_${frame}`,
  item: (kind: ItemKind) => `it_${kind}`,
  box: (used: boolean) => `box_${used ? 1 : 0}`,
  spring: (compressed: boolean) => `spring_${compressed ? 1 : 0}`,
} as const;

function register(scene: Phaser.Scene, key: string, pix: Pix): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, pix.toCanvas(ART_SCALE));
}

/** Player sprites depend on the equipped skin, so they rebuild when it changes. */
export function buildPlayerTextures(scene: Phaser.Scene, color: number): void {
  for (const big of [false, true]) {
    for (const state of ['idle', 'air'] as PlayerState[]) {
      for (const frame of [0, 1] as const) {
        register(scene, TEX.player(big, state, frame), drawPlayer(color, big, state, frame));
      }
    }
  }
}

export function buildTextures(scene: Phaser.Scene, playerColor: number): void {
  buildPlayerTextures(scene, playerColor);

  for (const [id, spec] of Object.entries(CREATURES)) {
    for (const frame of [0, 1] as const) {
      register(scene, TEX.enemy(id, frame), drawCreature(spec, frame));
    }
  }

  for (const kind of Object.keys(ITEMS) as ItemKind[]) {
    register(scene, TEX.item(kind), drawItem(kind, ITEMS[kind].color));
  }
  register(scene, TEX.box(false), drawBox(false));
  register(scene, TEX.box(true), drawBox(true));
  register(scene, TEX.spring(false), drawSpring(false));
  register(scene, TEX.spring(true), drawSpring(true));
}

function drawItem(kind: ItemKind, color: number): Pix {
  const p = new Pix(14, 14);
  const cx = 6.5;
  switch (kind) {
    case 'mushroom':
      p.ellipse(cx, 6, 6, 4, color);
      p.ellipse(cx - 2.5, 5, 1.6, 1.2, 0xfff3e0);
      p.ellipse(cx + 2.5, 6, 1.4, 1, 0xfff3e0);
      p.rect(5, 9, 4, 4, 0xf3e0c0);
      break;
    case 'chili':
      p.ellipse(cx, 8, 3, 5, color);
      p.ellipse(cx - 1, 8, 1.4, 3, scale(color, 1.4));
      p.rect(6, 1, 2, 3, 0x4caf50);
      p.rect(4, 1, 5, 1, 0x4caf50);
      break;
    case 'feather':
      p.ellipse(cx, 7, 3.4, 6, color);
      p.ellipse(cx, 7, 1.6, 4.5, scale(color, 1.45));
      p.ellipse(cx, 4, 1.6, 1.6, 0x2f6f8f);
      p.rect(6, 10, 1, 3, 0xe8dcc0);
      break;
    case 'orb':
      p.ellipse(cx, 7, 5.5, 5.5, color);
      p.ellipse(cx - 1.5, 5, 1.8, 1.8, 0xffffff);
      p.ellipse(cx, 7, 3, 3, scale(color, 1.2));
      break;
    case 'heart':
      p.ellipse(cx - 2.5, 5, 3, 3, color);
      p.ellipse(cx + 2.5, 5, 3, 3, color);
      p.tri(cx - 5.5, 6, cx + 5.5, 6, cx, 12, color);
      p.ellipse(cx - 3, 4, 1.1, 1.1, 0xffd6e0);
      break;
    case 'magnet':
      // A horseshoe: two prongs, a bridge, and bright tips.
      p.rect(2, 2, 3.5, 8, color);
      p.rect(8.5, 2, 3.5, 8, color);
      p.ellipse(cx, 9, 5, 4.5, color);
      p.rect(2, 9, 10, 4, color);
      p.rect(2, 1, 3.5, 3, 0xe8eef7);
      p.rect(8.5, 1, 3.5, 3, 0xe8eef7);
      break;
    case 'fruit':
      p.ellipse(cx, 8, 4.5, 4.5, color);
      p.ellipse(cx - 1.5, 6.5, 1.4, 1.2, 0xfff3b0);
      p.rect(6, 2, 1, 3, 0x6b4a2a);
      p.ellipse(cx + 2.5, 2.5, 2.2, 1.2, 0x4caf50);
      break;
  }
  p.shadeVertical(1.1, 0.82);
  p.outline();
  return p;
}

/** A Thai clay jar rather than a brick block: same mechanic, no borrowed art. */
function drawBox(used: boolean): Pix {
  const p = new Pix(18, 18);
  const body = used ? 0x6b5a4a : 0xd9873f;
  p.ellipse(8.5, 10, 7.5, 7, body);
  p.rect(5, 1, 8, 3, scale(body, 0.75));
  p.rect(4, 3, 10, 2, scale(body, 0.9));
  if (!used) {
    p.rect(6, 8, 6, 2, 0xfff3b0);
    p.rect(10, 9, 2, 3, 0xfff3b0);
    p.rect(7, 11, 5, 2, 0xfff3b0);
    p.rect(7, 14, 2, 2, 0xfff3b0);
  } else {
    // Cracks, so a spent jar reads as spent without a colour change alone.
    p.rect(8, 5, 1, 5, scale(body, 0.5));
    p.rect(6, 9, 5, 1, scale(body, 0.5));
  }
  p.shadeVertical();
  p.outline();
  return p;
}

/** Bamboo shoot spring. */
function drawSpring(compressed: boolean): Pix {
  const p = new Pix(18, 12);
  const h = compressed ? 4 : 9;
  const top = 11 - h;
  p.ellipse(8.5, top + 1, 6, 2, 0x9bd44b);
  for (let i = 0; i < 3; i++) {
    const y = top + 2 + i * Math.max(1, Math.floor(h / 3));
    if (y > 11) break;
    p.rect(3, y, 12, 1, 0x5d8a2a);
  }
  p.rect(4, top + 2, 10, h - 1, 0x76a83a);
  p.rect(2, 10, 14, 2, 0x4a6b22);
  p.shadeVertical();
  p.outline();
  return p;
}
