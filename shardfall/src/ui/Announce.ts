import { t, tEn } from '@/i18n';

/**
 * The big word across the screen: where you are, and what you just picked up.
 *
 * The owner, after playing the twelve-biome build: "เวลาเปลี่ยนพื้นที่ ได้รับบัฟ
 * อะไร ให้มีตัวหนังสือลอยมาหรือขึ้นมาบอกด้วยให้ชัดเจนครับ เน้นภาษาอังกฤษ".
 *
 * The complaint underneath it is real and older than this component. Twelve
 * worlds went into the game and none of them ever said its own name: the
 * palette changed, gravity changed, the soil started growing back, and the
 * player was left to infer all of it. A buff was worse — a small coloured word
 * lifting off the floor for less than a second, in the middle of a fall, which
 * is the one moment nobody is reading small text.
 *
 * Two lines, and the split is the whole design:
 *
 *   the NAME, in English, big          which thing this is
 *   the RULE, in your language, small  what it does to you
 *
 * English on top is the arcade convention the owner asked for, not a
 * translation gap. A game shouting AMETHYST VOID at you is doing something a
 * translated equivalent does not, and the line under it — the part you actually
 * have to understand — is in the language you chose.
 *
 * It never draws a panel behind itself. A band across the middle of a game
 * about falling down a shaft is a band across the hazard you are falling into.
 */

/** Seconds it holds, then the seconds it takes to go. */
const HOLD = 2.1;
const FADE = 0.5;
/** Seconds of the slide-in. */
const IN = 0.22;

export class Announce {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly sub: HTMLElement;
  private life = 0;
  private age = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'announce';
    this.root.hidden = true;
    this.root.innerHTML = '<b class="announce__title"></b><span class="announce__sub"></span>';
    this.title = this.root.querySelector('.announce__title') as HTMLElement;
    this.sub = this.root.querySelector('.announce__sub') as HTMLElement;
    parent.append(this.root);
  }

  /**
   * `nameKey` is shown in English, `ruleKey` in the player's language.
   *
   * `tone` colours it, and it is the pickup's or the biome's own colour, so the
   * word on screen matches the thing that caused it — the same rule the buff
   * chips and the floating names already follow.
   */
  show(nameKey: string, ruleKey: string, tone: string, kind: 'zone' | 'buff'): void {
    this.title.textContent = tEn(nameKey);
    const rule = ruleKey ? t(ruleKey) : '';
    this.sub.textContent = rule === ruleKey ? '' : rule;
    this.sub.hidden = this.sub.textContent === '';
    this.root.dataset.kind = kind;
    this.root.style.setProperty('--tone', tone);
    this.root.hidden = false;
    this.life = HOLD + FADE;
    this.age = 0;
  }

  update(dt: number): void {
    if (this.life <= 0) return;
    this.life -= dt;
    this.age += dt;
    if (this.life <= 0) {
      this.root.hidden = true;
      return;
    }
    // In from below and settling, out by fading in place. Sliding out again
    // would pull the eye back to something it has finished reading.
    const k = Math.min(1, this.age / IN);
    const lift = (1 - k) * 14;
    this.root.style.transform = `translate(-50%, ${lift.toFixed(1)}px)`;
    this.root.style.opacity = String(Math.min(k, this.life / FADE, 1));
  }

  clear(): void {
    this.life = 0;
    this.root.hidden = true;
  }
}
