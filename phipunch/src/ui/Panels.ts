import { CHARACTERS, character } from '@/config/characters';
import { MOUNTS, mount } from '@/config/mounts';
import { t } from '@/i18n';
import type { SaveData } from '@/systems/Save';

/**
 * The screens either side of the fight: title, the picker, and the result.
 *
 * The picker is where the two systems the owner asked for get explained. Every
 * card carries the single line that says what that character or animal changes
 * — a mount whose rule you cannot read before you pick it is just a
 * differently-coloured horse, and the whole reason for building mounts was that
 * they are not that.
 */

export type PanelChoice = { characterKey: string; mountKey: string };

function hex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

export class Panels {
  private el: HTMLElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'panel hidden';
    parent.appendChild(this.el);
  }

  hide(): void {
    this.el.classList.add('hidden');
    this.el.innerHTML = '';
  }

  /** The title card. Resolves when the player asks to start. */
  title(onLang: () => void): Promise<void> {
    return new Promise((resolve) => {
      this.el.classList.remove('hidden');
      this.el.innerHTML = `
        <h1 class="panel__title">${t('app.title')}</h1>
        <p class="panel__sub">${t('app.subtitle')}</p>
        <p class="panel__hint">${t('title.hint')}</p>
        <button class="btn" data-go>${t('title.play')}</button>
        <button class="btn btn--ghost" data-lang>${t('title.lang')}</button>`;
      (this.el.querySelector('[data-go]') as HTMLElement).onclick = () => resolve();
      (this.el.querySelector('[data-lang]') as HTMLElement).onclick = () => onLang();
    });
  }

  /** Character and mount picker. Resolves with what was chosen. */
  select(data: SaveData): Promise<PanelChoice> {
    return new Promise((resolve) => {
      let charKey = data.characterKey;
      let mountKey = data.mountKey;

      const locked = (u: (typeof CHARACTERS)[number]['unlock']): boolean => {
        if (!u) return false;
        if ('kills' in u) return data.kills < u.kills;
        if ('combo' in u) return data.bestCombo < u.combo;
        return true; // paid, and there is no store yet
      };

      const draw = (): void => {
        this.el.innerHTML = `
          <h1 class="panel__title" style="font-size:30px">${t('select.start')}</h1>
          <div class="pick">
            <p class="pick__label">${t('select.character')}</p>
            <div class="pick__row" data-chars></div>
          </div>
          <div class="pick">
            <p class="pick__label">${t('select.mount')}</p>
            <div class="pick__row" data-mounts></div>
          </div>
          <button class="btn" data-go>${t('select.start')}</button>`;

        const chars = this.el.querySelector('[data-chars]') as HTMLElement;
        for (const c of CHARACTERS) {
          const off = locked(c.unlock);
          const card = document.createElement('div');
          card.className = `card ${c.key === charKey ? 'card--on' : ''} ${off ? 'card--locked' : ''}`;
          card.innerHTML = `
            <div class="card__swatch" style="background:linear-gradient(135deg,${hex(c.col)},${hex(
              c.accent
            )})"></div>
            <div class="card__name">${t('char.' + c.key)}</div>
            <div class="card__rule">${off ? t('select.locked') : ''}</div>`;
          if (!off) {
            card.onclick = () => {
              charKey = c.key;
              draw();
            };
          }
          chars.appendChild(card);
        }

        const mounts = this.el.querySelector('[data-mounts]') as HTMLElement;
        for (const m of MOUNTS) {
          const off = locked(m.unlock);
          const card = document.createElement('div');
          card.className = `card ${m.key === mountKey ? 'card--on' : ''} ${off ? 'card--locked' : ''}`;
          card.innerHTML = `
            <div class="card__swatch" style="background:linear-gradient(135deg,${hex(m.col)},${hex(
              m.accent
            )})"></div>
            <div class="card__name">${t('mount.' + m.key)}</div>
            <div class="card__rule">${off ? t('select.locked') : t('mount.rule.' + m.rule)}</div>`;
          if (!off) {
            card.onclick = () => {
              mountKey = m.key;
              draw();
            };
          }
          mounts.appendChild(card);
        }

        (this.el.querySelector('[data-go]') as HTMLElement).onclick = () => {
          // Never start with something the player cannot actually use.
          const c = locked(character(charKey).unlock) ? 'boxer' : charKey;
          const mk = locked(mount(mountKey).unlock) ? 'buffalo' : mountKey;
          resolve({ characterKey: c, mountKey: mk });
        };
      };

      this.el.classList.remove('hidden');
      draw();
    });
  }

  /** Stage cleared, or knocked out. Resolves when the player taps on. */
  result(opts: {
    cleared: boolean;
    score: number;
    kills: number;
    combo: number;
    stars: number;
  }): Promise<void> {
    return new Promise((resolve) => {
      this.el.classList.remove('hidden');
      const stars = opts.cleared ? '★'.repeat(opts.stars) + '☆'.repeat(3 - opts.stars) : '';
      this.el.innerHTML = `
        <h1 class="panel__title">${opts.cleared ? t('clear.title') : t('over.title')}</h1>
        <p class="panel__sub" style="font-size:28px;color:#ffd23f">${stars}</p>
        <p class="panel__sub">${t('over.score', { n: Math.floor(opts.score) })}</p>
        <p class="panel__sub">${t('over.kills', { n: opts.kills })} · ${t('over.combo', {
          n: opts.combo,
        })}</p>
        <button class="btn" data-go>${opts.cleared ? t('clear.next') : t('over.retry')}</button>`;
      (this.el.querySelector('[data-go]') as HTMLElement).onclick = () => resolve();
    });
  }
}
