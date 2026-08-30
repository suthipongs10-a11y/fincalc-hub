import { t } from '@/i18n';
import { T } from '@/config/tuning';

/**
 * HIT COMBO ×3, across the middle of the screen.
 *
 * The owner asked for it by name — "มีบอก Hit Combo x2 x3 … ด้วย มันจะเพิ่ม
 * ความตื่นเต้นให้ผู้เล่นได้" — and it is doing a job the floating numbers
 * cannot. A `×3` lifting off the creature you just stomped says what that one
 * stomp was worth; this says what the CHAIN is worth, in one place, in one
 * colour that changes as the chain grows. You can watch it climb without
 * looking away from where you are falling.
 *
 * It is deliberately not in the HUD. The HUD is the state you consult — depth,
 * hearts, ammunition — and this is a thing that happens: it arrives, it is
 * loud for a moment, and it goes. Putting it in the bar would make it another
 * number to read rather than an event to feel.
 */

/**
 * The neon ladder. Cyan for a chain that is merely going, up through the warm
 * end, and hot coral-white once it is something to talk about.
 *
 * The last rung was a deep red, which looked right written down and measured as
 * the DIMMEST colour on the ladder — the loudest moment in the game arriving
 * darker than the gold two rungs below it. Saturated red cannot be as bright as
 * yellow, so the top of a heat ladder has to do what an overdriven neon tube
 * does and burn toward white. Not all the way: a near-white top rung rendered
 * as a smear with no hue left in the aura, which is a different way of losing
 * the climax. This one is pale enough to read as overdriven and coral enough to
 * still be the hot end of the ladder.
 *
 * Six steps rather than a smooth ramp because the point is to be able to tell
 * at a glance which band you are in — a colour that creeps is a colour nobody
 * notices changing.
 *
 * Three of the six are the payout thresholds from `T.COMBO`, read from there
 * rather than written down again. That is the difference between a colour that
 * is pretty and a colour that is information: when the banner turns, the chain
 * has just bought something. The two steps below them exist because chains of
 * two and four are the common case, and a ladder whose first rung is eight
 * would spend most of a run showing one colour.
 */
const TIERS: Array<{ from: number; colour: string }> = [
  { from: 2, colour: '#5ef0d8' },
  { from: 4, colour: '#7cff6b' },
  { from: T.COMBO.gems, colour: '#ffe14d' },
  { from: T.COMBO.ammo, colour: '#ff9a3c' },
  { from: T.COMBO.heart, colour: '#ff5ecb' },
  { from: T.COMBO.heart * 2, colour: '#ffb3c1' },
];

export function comboColour(combo: number): string {
  let out = TIERS[0].colour;
  for (const tier of TIERS) if (combo >= tier.from) out = tier.colour;
  return out;
}

/** Seconds it stays up after the last hit. */
const HOLD = 1.1;
/** Seconds of the punch-in on each new hit. */
const PUNCH = 0.18;

export class ComboBanner {
  private readonly root: HTMLElement;
  private readonly label: HTMLElement;
  private readonly count: HTMLElement;
  private life = 0;
  private punch = 0;
  private shown = -1;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'combo';
    this.root.hidden = true;
    this.root.innerHTML = '<b class="combo__label"></b><span class="combo__count"></span>';
    this.label = this.root.querySelector('.combo__label') as HTMLElement;
    this.count = this.root.querySelector('.combo__count') as HTMLElement;
    parent.append(this.root);
  }

  /** A hit landed and the chain is now this long. */
  hit(combo: number): void {
    if (combo < 2) return;
    this.life = HOLD;
    this.punch = PUNCH;
    this.root.hidden = false;
    if (combo !== this.shown) {
      this.shown = combo;
      this.label.textContent = t('combo.hit');
      this.count.textContent = `×${combo}`;
      const colour = comboColour(combo);
      this.root.style.setProperty('--combo', colour);
      // Bigger as the chain grows, up to a point: past twenty it would start
      // covering the shaft the player is trying to fall down.
      const scale = Math.min(1.6, 1 + (combo - 2) * 0.045);
      this.root.style.setProperty('--combo-scale', scale.toFixed(3));
    }
  }

  update(dt: number): void {
    if (this.life <= 0) return;
    this.life -= dt;
    if (this.life <= 0) {
      this.root.hidden = true;
      this.shown = -1;
      return;
    }
    // The punch is a quick overshoot on each new hit; the tail is a fade.
    let k = 1;
    if (this.punch > 0) {
      this.punch -= dt;
      k = 1 + Math.max(0, this.punch / PUNCH) * 0.22;
    }
    this.root.style.transform = `translate(-50%, 0) scale(${k.toFixed(3)})`;
    this.root.style.opacity = String(Math.min(1, this.life / 0.35));
  }

  clear(): void {
    this.life = 0;
    this.punch = 0;
    this.shown = -1;
    this.root.hidden = true;
  }
}
