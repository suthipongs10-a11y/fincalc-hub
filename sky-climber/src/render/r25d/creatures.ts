import { NONE, Pix, scale } from '@/render/r25d/pixel';

/**
 * Parametric pixel-art creatures.
 *
 * Twelve enemies drawn by hand would be twenty-four frames to author and
 * re-author every time the look changes. Instead each creature is a handful of
 * data - silhouette, ears, wings, eyes, palette - and one generator composes
 * them. Adding an enemy is four lines here, not a new sprite sheet.
 */

export type Silhouette =
  | 'round' | 'tall' | 'blob' | 'disc' | 'diamond' | 'flame' | 'ghost' | 'bomb';
export type Ears = 'tuft' | 'horn' | 'antenna' | 'none';
export type Wings = 'bee' | 'kite' | 'bat' | 'none';
export type Eyes = 'friendly' | 'angry' | 'glow';

export interface CreatureSpec {
  w: number;
  h: number;
  body: number;
  belly?: number;
  shape: Silhouette;
  ears?: Ears;
  wings?: Wings;
  eyes: Eyes;
  /** Shell colour, drawn as a dome on the back. */
  shell?: number;
  /** Glass dome over the head. */
  helmet?: boolean;
  /** Warning spikes along the top: this creature cannot be stomped. */
  spikes?: number;
  legs?: number;
  stripes?: number;
}

/** Visual identity per enemy id from `src/config/biomes.ts`. */
export const CREATURES: Record<string, CreatureSpec> = {
  // Monsoon forest
  centipede: { w: 16, h: 16, body: 0x7b3f9d, shape: 'blob', ears: 'antenna', eyes: 'angry', legs: 6 },
  frog: { w: 16, h: 16, body: 0x3f8f5a, belly: 0xd6f5b8, shape: 'round', eyes: 'angry', legs: 2 },
  bee: { w: 16, h: 16, body: 0xe8b23a, shape: 'round', wings: 'bee', eyes: 'angry', stripes: 3 },

  // Above the clouds
  snail: { w: 16, h: 16, body: 0x6f639e, shape: 'blob', shell: 0x453a75, eyes: 'friendly', ears: 'antenna' },
  cloudlet: { w: 16, h: 16, body: 0x8d9bc4, belly: 0xd8e2f5, shape: 'blob', eyes: 'angry', legs: 2 },
  kite: { w: 16, h: 16, body: 0xd94f6a, shape: 'diamond', wings: 'kite', eyes: 'glow' },

  // Outer space
  cometant: { w: 16, h: 16, body: 0x5ad0e0, shape: 'round', ears: 'antenna', eyes: 'glow', legs: 4 },
  spacefrog: { w: 16, h: 16, body: 0x6ec36e, belly: 0xd8f5c0, shape: 'round', eyes: 'friendly', helmet: true, legs: 2 },
  ufo: { w: 16, h: 16, body: 0x9b8cf0, shape: 'disc', eyes: 'glow', helmet: true },

  // Fire abyss
  preta: { w: 16, h: 32, body: 0x6b4a52, belly: 0x8f6a72, shape: 'tall', ears: 'horn', eyes: 'angry' },
  firespirit: { w: 16, h: 16, body: 0xff5a2a, shape: 'flame', eyes: 'glow', spikes: 3 },
  krasue: { w: 16, h: 16, body: 0xd46a8a, shape: 'ghost', eyes: 'glow', ears: 'none' },

  // Bombs — one per biome. All share the 'bomb' silhouette so the player only
  // has to learn the shape once: round body, fuse, and a lit spark on frame 1.
  seedpod: { w: 16, h: 16, body: 0x6b8f3f, shape: 'bomb', eyes: 'angry' },
  thunderjar: { w: 16, h: 16, body: 0x4a6fa8, shape: 'bomb', eyes: 'angry' },
  starmine: { w: 16, h: 16, body: 0x7a5fd6, shape: 'bomb', eyes: 'glow', spikes: 3 },
  emberjar: { w: 16, h: 16, body: 0x8a3520, shape: 'bomb', eyes: 'glow' },
};

export function drawCreature(spec: CreatureSpec, frame: 0 | 1): Pix {
  const p = new Pix(spec.w, spec.h);
  const cx = spec.w / 2 - 0.5;
  const bob = frame === 1 ? 1 : 0;

  // Wings sit behind the body.
  if (spec.wings && spec.wings !== 'none') drawWings(p, spec, frame);

  switch (spec.shape) {
    case 'round': {
      // A winged body is drawn narrower so the wings stay outside its outline.
      const rx = spec.wings && spec.wings !== 'none' ? 4.6 : 5.5;
      p.ellipse(cx, 9 + bob, rx, 4.8, spec.body);
      if (spec.belly) p.ellipse(cx, 10 + bob, rx - 2, 3, spec.belly);
      break;
    }
    case 'tall': {
      // Distended belly over a thin ribcage: the classic hungry-ghost read.
      const headY = 7;
      p.ellipse(cx, spec.h - 9, 6, 8, spec.body);
      if (spec.belly) p.ellipse(cx, spec.h - 8, 4, 5.5, spec.belly);
      p.rect(Math.round(cx - 2), headY + 4, 5, spec.h - 20, scale(spec.body, 0.85));
      p.ellipse(cx, headY, 5, 5, scale(spec.body, 1.1));
      // Long arms that swing with the frame.
      const swing = frame === 1 ? 1 : -1;
      p.rect(Math.round(cx - 7), headY + 6 + swing, 2, 9, scale(spec.body, 0.75));
      p.rect(Math.round(cx + 6), headY + 6 - swing, 2, 9, scale(spec.body, 0.75));
      break;
    }
    case 'blob':
      p.ellipse(cx, 9 + bob, 6.5, 4.5, spec.body);
      if (spec.belly) p.ellipse(cx, 10 + bob, 4, 2.5, spec.belly);
      break;
    case 'disc':
      p.ellipse(cx, 10, 7.5, 3, spec.body);
      p.ellipse(cx, 7, 4, 3.5, scale(spec.body, 1.25));
      break;
    case 'diamond':
      p.tri(cx, 1, 1, 8, spec.w - 2, 8, spec.body);
      p.tri(1, 8, spec.w - 2, 8, cx, 14, scale(spec.body, 0.85));
      break;
    case 'flame': {
      const lick = frame === 1 ? 1 : 0;
      p.ellipse(cx, 12, 5.5, 4, spec.body);
      p.tri(cx - 5, 12, cx + 5, 12, cx + (lick ? 1 : -1), 2, spec.body);
      p.tri(cx - 3, 12, cx + 3, 12, cx - (lick ? 1 : -1), 5, scale(spec.body, 1.5));
      p.ellipse(cx, 12, 2.5, 2.2, 0xffe066);
      break;
    }
    case 'bomb': {
      // Round body with a fuse. Frame 1 lights the spark, so a bomb reads as
      // live even before anybody stomps it.
      p.ellipse(cx, 10, 5.5, 5.2, spec.body);
      p.ellipse(cx - 2, 8, 2, 1.6, scale(spec.body, 1.4));
      // Collar and fuse, curling away from the body.
      p.rect(Math.round(cx - 1), 3, 3, 2, scale(spec.body, 0.6));
      p.set(cx + 1, 2, 0x8a6a3a);
      p.set(cx + 2, 1, 0x8a6a3a);
      if (frame === 1) {
        p.ellipse(cx + 3, 0.5, 1.8, 1.8, 0xffd166);
        p.set(cx + 3, 0, 0xffffff);
      } else {
        p.set(cx + 3, 0, 0xff8c42);
      }
      break;
    }
    case 'ghost':
      p.ellipse(cx, 5 + bob, 5.5, 4.5, spec.body);
      // Trailing viscera, swaying per frame so it reads as drifting.
      for (let i = 0; i < 6; i++) {
        const y = 9 + i + bob;
        const r = 4.2 - i * 0.6;
        const sway = Math.sin((i + (frame === 1 ? 1.5 : 0)) * 0.9) * 1.8;
        p.ellipse(cx + sway, y, Math.max(0.8, r), 0.9, scale(spec.body, 0.95 - i * 0.1));
      }
      break;
  }

  if (spec.stripes) {
    for (let i = 0; i < spec.stripes; i++) {
      p.rect(3, 6 + i * 3 + bob, spec.w - 6, 1, scale(spec.body, 0.5));
    }
  }
  if (spec.shell) {
    p.ellipse(cx + 1, 7 + bob, 4.5, 4, spec.shell);
    p.ellipse(cx + 1, 7 + bob, 2.5, 2.2, scale(spec.shell, 1.35));
  }
  if (spec.legs) drawLegs(p, spec, frame);
  if (spec.ears && spec.ears !== 'none') drawEars(p, spec, frame);
  if (spec.spikes) drawSpikes(p, spec);
  if (spec.helmet) {
    const top = spec.shape === 'disc' ? 5 : 7;
    for (let x = 3; x < spec.w - 3; x++) {
      for (let y = top - 4; y <= top + 2; y++) {
        const dx = (x - cx) / 5;
        const dy = (y - top) / 4.5;
        if (dx * dx + dy * dy <= 1 && p.px[y]?.[x] === NONE) p.set(x, y, 0x9fe8ff);
      }
    }
  }

  drawEyes(p, spec, frame);
  // Volume, then a light direction, then a contact shadow, then the outline.
  // The order matters: rimLight reads the silhouette, so it has to run before
  // outline() fills the border pixels in and there is no silhouette left.
  p.shadeVertical();
  p.rimLight();
  p.occlude();
  p.outline();
  return p;
}

function drawEars(p: Pix, spec: CreatureSpec, frame: 0 | 1): void {
  const cx = spec.w / 2 - 0.5;
  const top = spec.shape === 'tall' ? 3 : 3;
  const c = scale(spec.body, 0.8);
  const lean = frame === 1 ? 1 : 0;
  switch (spec.ears) {
    case 'tuft':
      p.tri(cx - 5, top + 2, cx - 2, top + 2, cx - 4 - lean, top - 3, c);
      p.tri(cx + 5, top + 2, cx + 2, top + 2, cx + 4 + lean, top - 3, c);
      break;
    case 'horn':
      p.tri(cx - 4, top, cx - 2, top, cx - 3, top - 4, 0xf0d9b5);
      p.tri(cx + 4, top, cx + 2, top, cx + 3, top - 4, 0xf0d9b5);
      break;
    case 'antenna':
      p.rect(Math.round(cx - 3), top - 3 + lean, 1, 4, c);
      p.rect(Math.round(cx + 3), top - 3 - lean, 1, 4, c);
      p.set(Math.round(cx - 3), top - 4 + lean, 0xffe066);
      p.set(Math.round(cx + 3), top - 4 - lean, 0xffe066);
      break;
  }
}

function drawWings(p: Pix, spec: CreatureSpec, frame: 0 | 1): void {
  const cx = spec.w / 2 - 0.5;
  const flap = frame === 1 ? -2 : 0;
  const c = spec.wings === 'kite' ? scale(spec.body, 1.3) : 0xe8f4ff;
  if (spec.wings === 'kite') {
    // A cut kite streams a tail rather than beating wings.
    for (let i = 0; i < 5; i++) p.set(Math.round(cx + (i % 2 ? 1 : -1)), 13 + i, c);
    return;
  }
  // High and outside the body: wings tucked against a same-sized body just
  // disappear at 16px.
  p.ellipse(cx - 5, 4 + flap, 2.8, 1.7, c);
  p.ellipse(cx + 5, 4 + flap, 2.8, 1.7, c);
}

function drawLegs(p: Pix, spec: CreatureSpec, frame: 0 | 1): void {
  const c = scale(spec.body, 0.6);
  const base = spec.shape === 'blob' ? 13 : 13;
  const n = spec.legs ?? 2;
  for (let i = 0; i < n; i++) {
    const x = Math.round(2 + (i * (spec.w - 5)) / Math.max(1, n - 1));
    const len = (i + (frame === 1 ? 1 : 0)) % 2 === 0 ? 2 : 3;
    p.rect(x, base, 1, len, c);
  }
}

function drawSpikes(p: Pix, spec: CreatureSpec): void {
  const cx = spec.w / 2 - 0.5;
  const n = spec.spikes ?? 3;
  for (let i = 0; i < n; i++) {
    const x = cx + (i - (n - 1) / 2) * 5;
    p.tri(x - 2, 9, x + 2, 9, x, 4, 0xfff3b0);
  }
}

function drawEyes(p: Pix, spec: CreatureSpec, frame: 0 | 1): void {
  const cx = spec.w / 2 - 0.5;
  const y = spec.shape === 'tall' ? 7 : spec.shape === 'disc' ? 7 : 7 + (frame === 1 ? 1 : 0);
  const lx = Math.round(cx - 2);
  const rx = Math.round(cx + 2);
  if (spec.eyes === 'glow') {
    p.set(lx, y, 0xffe066);
    p.set(rx, y, 0xffe066);
    p.set(lx, y - 1, scale(0xffe066, 0.6));
    p.set(rx, y - 1, scale(0xffe066, 0.6));
    return;
  }
  p.rect(lx - 1, y - 1, 2, 2, 0xffffff);
  p.rect(rx, y - 1, 2, 2, 0xffffff);
  p.set(lx, y, 0x1a1420);
  p.set(rx, y, 0x1a1420);
  if (spec.eyes === 'angry') {
    // A heavy brow is the whole difference between "creature" and "threat".
    p.rect(lx - 1, y - 2, 2, 1, 0x1a1420);
    p.rect(rx, y - 2, 2, 1, 0x1a1420);
  }
}

export type PlayerState = 'idle' | 'air';

/**
 * The player: a flying squirrel with tufted ears and a broad tail.
 *
 * `level` is the growth level, 1..5. The body gets taller and the tail fuller
 * with each step, so the player can read their own buffer at a glance without
 * looking at the HUD.
 */
export function drawPlayer(color: number, level: number, state: PlayerState, frame: 0 | 1): Pix {
  const step = Math.max(0, Math.min(4, level - 1));
  const w = 16 + (step >= 3 ? 2 : 0);
  const h = 16 + step * 3;
  const p = new Pix(w, h);
  const cx = w / 2 - 0.5;
  const cy = h - 7 - step;
  const bob = state === 'idle' && frame === 1 ? 1 : 0;
  const belly = scale(color, 1.3);
  const dark = scale(color, 0.7);

  // Tail first so the body overlaps it. It fills out as the player grows.
  const tailY = state === 'air' ? cy - 2 : cy + 1 + bob;
  const tailR = 3.2 + step * 0.35;
  p.ellipse(cx - 5.5, tailY, tailR, tailR * 0.75, dark);
  p.ellipse(cx - 5.5, tailY, tailR * 0.6, tailR * 0.45, scale(color, 0.9));

  // Glide membrane only when airborne: it explains the feather power-up.
  if (state === 'air') {
    p.tri(cx - 5, cy - 3, cx - 8, cy + 3, cx - 4, cy + 3, scale(color, 0.8));
    p.tri(cx + 5, cy - 3, cx + 8, cy + 3, cx + 4, cy + 3, scale(color, 0.8));
  }

  const bodyRy = 5.5 + step * 1.5;
  p.ellipse(cx, cy, 5.5, bodyRy, color);
  p.ellipse(cx, cy + 1 + step * 0.4, 3.5, bodyRy * 0.62, belly);

  // Ears: pinned back in the air, upright on the ground.
  const earTop = Math.round(cy - bodyRy);
  const lean = state === 'air' ? 2 : frame === 1 ? 1 : 0;
  p.tri(cx - 5, earTop + 2, cx - 2, earTop + 2, cx - 4 - lean, earTop - 3, dark);
  p.tri(cx + 5, earTop + 2, cx + 2, earTop + 2, cx + 4 + lean, earTop - 3, dark);

  const eyeY = Math.round(cy - bodyRy * 0.42);
  p.rect(Math.round(cx - 3), eyeY - 1, 2, 2, 0xffffff);
  p.rect(Math.round(cx + 2), eyeY - 1, 2, 2, 0xffffff);
  p.set(Math.round(cx - 2), eyeY, 0x241a12);
  p.set(Math.round(cx + 3), eyeY, 0x241a12);
  p.set(Math.round(cx), eyeY + 2, scale(color, 0.5));

  p.shadeVertical();
  p.rimLight();
  p.occlude();
  p.outline();
  return p;
}
