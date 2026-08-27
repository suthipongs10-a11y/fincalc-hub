import type Phaser from 'phaser';
import type { ItemKind } from '@/sim/types';
import { ITEMS } from '@/config/items';
import { GROWTH } from '@/config/tuning';
import { CREATURES, drawCreature, drawPlayer, type PlayerState } from '@/render/r25d/creatures';
import { Pix, scale } from '@/render/r25d/pixel';
import { RENDER_SCALE } from '@/render/resolution';

/**
 * Registers every sprite as a Phaser texture at boot.
 *
 * Art pixels are rendered at 3x so the 2.5D camera can scale sprites slightly
 * without them turning to mush, while the source art stays true 16x16 as
 * CLAUDE.md §2 specifies. Swapping in hand-drawn PNGs later means replacing the
 * body of this function - every key the renderer asks for stays the same.
 */

/** Logical px per art px on screen. The sprite's on-screen size. */
export const SPRITE_ZOOM = 1.3;

/**
 * Texture px per art px.
 *
 * Derived from the render scale rather than fixed, because the only value that
 * looks right is the one that matches how big the sprite actually lands on the
 * panel. A sprite occupies `SPRITE_ZOOM * RENDER_SCALE` device px per art px —
 * 3.9 on a DPR-3 phone. Baking at a flat 3 meant every sprite was upscaled 1.3x
 * with bilinear filtering, so once the canvas got sharp the sprites were the
 * only soft thing left on screen. Rounding up gives a slight DOWNscale instead,
 * which stays crisp.
 */
export const ART_SCALE = Math.ceil(SPRITE_ZOOM * RENDER_SCALE);

export const TEX = {
  player: (level: number, state: PlayerState, frame: 0 | 1) => `pl_${level}_${state}_${frame}`,
  enemy: (defId: string, frame: 0 | 1) => `en_${defId}_${frame}`,
  item: (kind: ItemKind) => `it_${kind}`,
  box: (used: boolean) => `box_${used ? 1 : 0}`,
  spring: (compressed: boolean) => `spring_${compressed ? 1 : 0}`,
} as const;

/**
 * Install a sprite as a texture, reusing the existing one where possible.
 *
 * Removing and re-adding is the obvious implementation and it is a crash:
 * changing the skin rebuilds every player texture, and any Image still holding
 * a frame from the removed texture renders with a null frame on the very next
 * draw (`Cannot read properties of null (reading 'resolution')`). Repainting
 * the existing canvas in place keeps the texture object — and therefore every
 * live frame reference — valid across a rebuild.
 */
function register(scene: Phaser.Scene, key: string, pix: Pix): void {
  const canvas = pix.toCanvas(ART_SCALE);
  if (scene.textures.exists(key)) {
    const tex = scene.textures.get(key);
    const dst = tex.source[0]?.image as HTMLCanvasElement | undefined;
    if (dst instanceof HTMLCanvasElement && dst.width === canvas.width && dst.height === canvas.height) {
      const ctx = dst.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, dst.width, dst.height);
        ctx.drawImage(canvas, 0, 0);
        tex.source[0].update();
        return;
      }
    }
    scene.textures.remove(key);
  }
  scene.textures.addCanvas(key, canvas);
}

/** Player sprites depend on the equipped skin, so they rebuild when it changes. */
export function buildPlayerTextures(scene: Phaser.Scene, color: number): void {
  for (let level = 1; level <= GROWTH.levels; level++) {
    for (const state of ['idle', 'air'] as PlayerState[]) {
      for (const frame of [0, 1] as const) {
        register(scene, TEX.player(level, state, frame), drawPlayer(color, level, state, frame));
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
    case 'aura':
      // A ring with a gap, orbited by a mote: a shield you can see turning.
      for (let a = 0; a < Math.PI * 2; a += 0.22) {
        if (a > 1.1 && a < 1.9) continue;
        p.set(Math.round(cx + Math.cos(a) * 5.6), Math.round(7 + Math.sin(a) * 5.6), color);
      }
      p.ellipse(cx, 7, 3, 3, 0xe8fbff);
      p.ellipse(cx + 5.5, 3, 1.6, 1.6, 0xffffff);
      break;
    case 'scope':
      // Crosshair over a lens.
      p.ellipse(cx, 7, 5.5, 5.5, color);
      p.ellipse(cx, 7, 3.4, 3.4, 0x1a1430);
      p.rect(Math.round(cx), 0, 1, 14, color);
      p.rect(0, 7, 14, 1, color);
      p.ellipse(cx, 7, 1.2, 1.2, 0xffffff);
      break;
    case 'slow':
      // An hourglass: two triangles pinched at the waist.
      p.tri(2, 1, 11, 1, cx, 7, color);
      p.tri(2, 13, 11, 13, cx, 7, color);
      p.rect(2, 0, 10, 2, 0xe8eef7);
      p.rect(2, 12, 10, 2, 0xe8eef7);
      p.ellipse(cx, 10, 2, 1.4, 0xfff3b0);
      break;
    case 'rocket':
      // Thai sky rocket: a slim body, fins and a flame.
      p.ellipse(cx, 6, 2.6, 5.5, 0xe8eef7);
      p.tri(cx - 3, 4, cx, -2, cx + 3, 4, color);
      p.tri(2, 12, 5, 6, 5, 12, color);
      p.tri(12, 12, 9, 6, 9, 12, color);
      p.ellipse(cx, 12, 2, 2.4, 0xffd166);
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
    case 'wings':
      // A pair of feathered wings, spread. Drawn as two mirrored fans so the
      // silhouette reads as "flight" at 14px rather than as a blob.
      for (let i = 0; i < 4; i++) {
        const len = 5 - i * 0.7;
        p.tri(cx - 1, 4 + i * 2, cx - 1 - len, 3 + i * 2, cx - 1 - len * 0.8, 7 + i * 2, color);
        p.tri(cx + 2, 4 + i * 2, cx + 2 + len, 3 + i * 2, cx + 2 + len * 0.8, 7 + i * 2, color);
      }
      p.rect(6, 3, 2, 8, 0xe8f4ff);
      p.ellipse(cx, 2.5, 1.6, 1.6, 0xfff3b0);
      break;
    case 'balloon':
      // Envelope, neck, basket — a shape the eye reads before the colour.
      p.ellipse(cx, 5, 5.5, 5, color);
      p.ellipse(cx - 2, 3.5, 1.6, 2.2, scale(color, 1.45));
      p.tri(cx - 3, 9, cx + 3, 9, cx, 11, scale(color, 0.75));
      p.rect(5, 11, 4, 3, 0x8a6a3a);
      p.set(5, 10, 0xe8dcc0);
      p.set(8, 10, 0xe8dcc0);
      break;
    case 'fruit':
      p.ellipse(cx, 8, 4.5, 4.5, color);
      p.ellipse(cx - 1.5, 6.5, 1.4, 1.2, 0xfff3b0);
      p.rect(6, 2, 1, 3, 0x6b4a2a);
      p.ellipse(cx + 2.5, 2.5, 2.2, 1.2, 0x4caf50);
      break;
  }
  p.shadeVertical(1.1, 0.82);
  // Pickups get a stronger rim than creatures: a floating collectable should
  // catch the light and pull the eye across the screen.
  p.rimLight(1.7, 0.72);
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
  p.rimLight();
  p.occlude();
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
  p.rimLight();
  p.occlude();
  p.outline();
  return p;
}
