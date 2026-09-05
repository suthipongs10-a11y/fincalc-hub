import { KIT } from '@kit/core/config';
import type { Run } from '@/core/Run';
import { t } from '@/i18n';
import { loadSave, updateSave } from '@/systems/save';

/**
 * The end of a run.
 *
 * It shows the depth first and largest, because depth is the score — crystals
 * and combo are how you got there. The best line now comes out of the save, so
 * it survives a reload rather than resetting with the tab.
 *
 * And it offers the run back. A continue is the one thing besides an outfit
 * that crystals buy (CLAUDE.md section 1): it costs what a good run earns, so
 * taking it is a decision rather than a reflex, and the free ones from the
 * login streak and the season pass are spent first — a gift the player has to
 * remember to use is a gift they lose.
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
  private readonly cont: HTMLButtonElement;
  private onContinue: (() => void) | null = null;
  /** Ignore taps for a moment so the tap that killed you does not restart. */
  private armAt = 0;

  constructor(
    parent: HTMLElement,
    private readonly onAgain: () => void,
    private readonly onRevive: () => void = () => {}
  ) {
    this.root = document.createElement('section');
    this.root.className = 'over';
    this.root.hidden = true;
    this.root.innerHTML =
      '<h2 class="over__title"></h2><p class="over__depth"></p>' +
      '<p class="over__detail"></p><p class="over__best"></p>' +
      '<button class="over__continue" type="button"></button>' +
      '<button class="over__again" type="button"></button>';

    this.title = this.root.querySelector('.over__title') as HTMLElement;
    this.depth = this.root.querySelector('.over__depth') as HTMLElement;
    this.detail = this.root.querySelector('.over__detail') as HTMLElement;
    this.best = this.root.querySelector('.over__best') as HTMLElement;
    this.again = this.root.querySelector('.over__again') as HTMLButtonElement;
    this.cont = this.root.querySelector('.over__continue') as HTMLButtonElement;
    this.again.addEventListener('click', () => this.restart());
    this.cont.addEventListener('click', () => this.revive());
    /*
     * Tap anywhere to play again — except on a button.
     *
     * The card is one big restart target, which is right for the common case
     * and exactly wrong now that there is something else on it: a tap on
     * "continue" bubbles up here too, and a continue that also restarts is a
     * continue that charges you and throws the run away. The same shape of bug
     * shut a player in the rest room two sessions ago.
     */
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target instanceof Element && e.target.closest('button')) return;
      this.restart();
    });
    parent.append(this.root);
  }

  /** Pay for the run and hand it back. Cost checked here, not in the core. */
  private revive(): void {
    if (performance.now() < this.armAt) return;
    const save = loadSave();
    const free = save.freeContinues > 0;
    if (!free && save.coins < KIT.coinsPerRevive) return;
    updateSave((s) => {
      if (free) s.freeContinues -= 1;
      else s.coins -= KIT.coinsPerRevive;
      s.continues += 1;
    });
    this.root.hidden = true;
    this.onContinue?.();
    this.onRevive();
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
    const save = loadSave();
    this.best.textContent = t('over.best', { m: Math.floor(Math.max(best.depth, save.bestDepth)) });
    this.again.textContent = t('over.again');

    // Offered only when it can be paid for; a button that refuses every tap
    // reads as broken rather than as locked.
    const free = save.freeContinues > 0;
    const affordable = free || save.coins >= KIT.coinsPerRevive;
    // The Daily Dive is one life: no continue, offered or bought.
    this.cont.hidden = !affordable || run.daily;
    this.cont.textContent = free
      ? t('over.continueFree')
      : t('over.continueCost', { n: KIT.coinsPerRevive });
    this.onContinue = run.daily ? null : () => run.revive();
    if (run.daily) this.detail.textContent = `${t('over.daily')} · ${this.detail.textContent}`;
    this.root.hidden = false;
    this.armAt = performance.now() + 600;
  }

  get visible(): boolean {
    return !this.root.hidden;
  }
}
