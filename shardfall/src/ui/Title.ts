import { getLang, LANGS, setLang, t, type Lang } from '@/i18n';

/**
 * The title screen.
 *
 * It is plain HTML on top of the canvas, per CLAUDE.md section 4. Every string
 * goes through `t()` — section 1 forbids a hardcoded string anywhere in the UI —
 * and the language buttons rebuild the text in place rather than reloading, so
 * a player can flip between Thai and English and see the difference instantly.
 *
 * The how-to lines are here rather than in a tutorial because the whole control
 * scheme is three sentences long; section 1's "one finger" pillar only holds if
 * the player never has to be taught it twice.
 */

export interface TitleOptions {
  onPlay: () => void;
  /** Called after a language switch so the rest of the UI can re-read `t()`. */
  onLang?: (lang: Lang) => void;
}

const HOWTO_KEYS = [
  'title.howto.move',
  'title.howto.fall',
  'title.howto.ammo',
  'title.howto.combo',
  'title.howto.water',
] as const;

export class Title {
  private readonly root: HTMLElement;
  private readonly name: HTMLElement;
  private readonly tagline: HTMLElement;
  private readonly play: HTMLButtonElement;
  private readonly langLabel: HTMLElement;
  private readonly langs: HTMLButtonElement[] = [];
  private readonly howto: HTMLElement[] = [];

  constructor(parent: HTMLElement, private readonly opts: TitleOptions) {
    this.root = document.createElement('section');
    this.root.className = 'title';

    const mark = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    mark.setAttribute('viewBox', '0 0 32 32');
    mark.setAttribute('class', 'title__mark');
    mark.setAttribute('aria-hidden', 'true');
    mark.innerHTML =
      '<path d="M16 2l8 10-8 20-8-20z" fill="#7c5cff"/>' +
      '<path d="M16 2l8 10-8 4z" fill="#b39bff"/>' +
      '<path d="M8 12l8 4v16z" fill="#4b34c9"/>';

    this.name = document.createElement('h1');
    this.name.className = 'title__name';

    this.tagline = document.createElement('p');
    this.tagline.className = 'title__tagline';

    this.play = document.createElement('button');
    this.play.className = 'title__play';
    this.play.type = 'button';
    this.play.addEventListener('click', () => this.leave());

    const list = document.createElement('ul');
    list.className = 'title__howto';
    for (const key of HOWTO_KEYS) {
      const li = document.createElement('li');
      li.dataset.i18n = key;
      list.append(li);
      this.howto.push(li);
    }

    const langs = document.createElement('div');
    langs.className = 'title__langs';
    this.langLabel = document.createElement('span');
    this.langLabel.className = 'title__langs-label';
    langs.append(this.langLabel);
    for (const lang of LANGS) {
      const btn = document.createElement('button');
      btn.className = 'lang';
      btn.type = 'button';
      btn.textContent = lang;
      btn.dataset.lang = lang;
      btn.addEventListener('click', () => this.pick(lang));
      langs.append(btn);
      this.langs.push(btn);
    }

    this.root.append(langs, mark, this.name, this.tagline, this.play, list);
    parent.append(this.root);
    this.refresh();
  }

  /** Re-read every string from the current language table. */
  refresh(): void {
    this.name.textContent = t('game.title');
    this.tagline.textContent = t('game.subtitle');
    this.play.textContent = t('title.play');
    this.langLabel.textContent = t('title.language');
    for (const li of this.howto) li.textContent = t(li.dataset.i18n ?? '');
    const current = getLang();
    for (const btn of this.langs) {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === current));
    }
  }

  private pick(lang: Lang): void {
    if (lang === getLang()) return;
    setLang(lang);
    this.refresh();
    this.opts.onLang?.(lang);
  }

  /** Fade out, then hand over. The fade is 250ms; see `.title` in main.css. */
  private leave(): void {
    this.root.classList.add('is-leaving');
    globalThis.setTimeout(() => {
      this.root.hidden = true;
      this.root.classList.remove('is-leaving');
      this.opts.onPlay();
    }, 250);
  }

  show(): void {
    this.root.hidden = false;
  }
}
