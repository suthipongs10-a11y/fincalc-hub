import type { Run } from '@/core/Run';
import { t } from '@/i18n';

/**
 * The end of a run.
 *
 * It shows the depth first and largest, because depth is the score — crystals
 * and combo are how you got there. The best-of-session line is kept in memory
 * only: persisting it is Save, which belongs to M6, and the prototype does the
 * same.
 */

export interface Best {
  depth: number;
  gems: number;
}

export class GameOver {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly depth: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly best: HTMLElement;
  private readonly again: HTMLButtonElement;
  /** Ignore taps for a moment so the tap that killed you does not restart. */
  private armAt = 0;

  constructor(parent: HTMLElement, private readonly onAgain: () => void) {
    this.root = document.createElement('section');
    this.root.className = 'over';
    this.root.hidden = true;
    this.root.innerHTML =
      '<h2 class="over__title"></h2><p class="over__depth"></p>' +
      '<p class="over__detail"></p><p class="over__best"></p>' +
      '<button class="over__again" type="button"></button>';

    this.title = this.root.querySelector('.over__title') as HTMLElement;
    this.depth = this.root.querySelector('.over__depth') as HTMLElement;
    this.detail = this.root.querySelector('.over__detail') as HTMLElement;
    this.best = this.root.querySelector('.over__best') as HTMLElement;
    this.again = this.root.querySelector('.over__again') as HTMLButtonElement;
    this.again.addEventListener('click', () => this.restart());
    this.root.addEventListener('pointerdown', () => this.restart());
    parent.append(this.root);
  }

  private restart(): void {
    if (performance.now() < this.armAt) return;
    this.root.hidden = true;
    this.onAgain();
  }

  show(run: Run, reason: 'water' | 'hearts', best: Best): void {
    const metres = Math.max(0, Math.floor(run.depth));
    this.title.textContent = t(reason === 'water' ? 'over.water' : 'over.hearts');
    this.depth.textContent = t('over.depth', { m: metres });
    this.detail.textContent =
      `${t('over.gems', { n: run.gems })} · ${t('over.combo', { n: run.player.comboBest })}`;
    this.best.textContent = t('over.best', { m: Math.floor(best.depth) });
    this.again.textContent = t('over.again');
    this.root.hidden = false;
    this.armAt = performance.now() + 600;
  }

  get visible(): boolean {
    return !this.root.hidden;
  }
}
