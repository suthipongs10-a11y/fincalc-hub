import { getLang, LANGS, setLang, t, type Lang } from '@/i18n';
import { STYLES, nextStyle, styleOf, type StyleId } from '@/config/styles';
import { loadSave, updateSave } from '@/systems/save';
import { dayKey } from '@kit/core/time';
import { Guide } from '@/ui/Guide';
import { Meta } from '@/ui/Meta';
import type { RunMode } from '@/core/Run';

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
 *
 * What the how-to lines cannot carry is the cast: six guns, eight power-ups,
 * eight creatures and eight obstacles, which is far past three sentences. Those
 * live behind the guide button, so the title stays a title and the player who
 * wants to know what a green pod was has somewhere to go.
 */

export interface TitleOptions {
  onPlay: (mode: RunMode, style: StyleId, daily: boolean) => void;
  /** Called when the shop changes the wallet or the equipped outfit. */
  onMetaChange?: () => void;
  /** Called after a language switch so the rest of the UI can re-read `t()`. */
  onLang?: (lang: Lang) => void;
}

const HOWTO_KEYS = [
  'title.howto.move',
  'title.howto.fall',
  'title.howto.ammo',
  'title.howto.combo',
  'title.howto.water',
  'title.howto.endless',
  'title.howto.daily',
] as const;

export class Title {
  private readonly root: HTMLElement;
  private readonly name: HTMLElement;
  private readonly tagline: HTMLElement;
  private readonly play: HTMLButtonElement;
  private readonly endless: HTMLButtonElement;
  private readonly guideBtn: HTMLButtonElement;
  private readonly guide: Guide;
  private readonly menuBtn: HTMLButtonElement;
  private readonly badge: HTMLElement;
  private readonly meta: Meta;
  private readonly langLabel: HTMLElement;
  private readonly styles: HTMLElement;
  private readonly daily: HTMLButtonElement;
  private readonly styleNote: HTMLElement;
  private readonly styleLabel: HTMLElement;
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
    this.play.addEventListener('click', () => this.leave('classic'));

    /*
     * The second way to play, asked for by name: "ขอโหมดที่ไม่มีห้องพัก เล่นยาว
     * เลย". Its own button rather than a toggle, because a toggle is a setting
     * you have to notice and a button is a thing you can press.
     */
    this.endless = document.createElement('button');
    this.endless.className = 'title__endless';
    this.endless.type = 'button';
    this.endless.addEventListener('click', () => this.leave('endless'));

    /*
     * The Daily Dive, GDD section 8.4: one seed for everyone today, standard
     * rules, one life, one attempt. Its own button because it is its own
     * promise — and once today's attempt is spent the button says how deep it
     * went and waits for tomorrow, rather than vanishing.
     */
    this.daily = document.createElement('button');
    this.daily.className = 'title__daily';
    this.daily.type = 'button';
    this.daily.addEventListener('click', () => this.leave('classic', true));

    /*
     * Styles, GDD section 8.1: the rules the next run is played under. Five
     * chips, the locked ones greyed with the depth that opens them, and one
     * line under the row saying what the chosen one does. On the title rather
     * than behind the menu because a rule you pick before you fall is a
     * decision about the run, not a setting.
     */
    this.styleLabel = document.createElement('span');
    this.styleLabel.className = 'title__styles-label';
    this.styles = document.createElement('div');
    this.styles.className = 'title__styles';
    this.styles.append(this.styleLabel);
    this.styleNote = document.createElement('p');
    this.styleNote.className = 'title__stylenote';

    this.guide = new Guide(parent);
    this.guideBtn = document.createElement('button');
    this.guideBtn.className = 'title__guide';
    this.guideBtn.type = 'button';
    this.guideBtn.addEventListener('click', () => this.guide.show());

    this.meta = new Meta(parent, {
      onChange: () => {
        this.refresh();
        this.opts.onMetaChange?.();
      },
    });
    this.menuBtn = document.createElement('button');
    this.menuBtn.className = 'title__menu';
    this.menuBtn.type = 'button';
    this.badge = document.createElement('span');
    this.badge.className = 'title__badge';
    this.menuBtn.addEventListener('click', () => this.meta.show());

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

    this.root.append(
      langs, mark, this.name, this.tagline, this.play, this.endless, this.daily,
      this.styles, this.styleNote,
      this.menuBtn, this.guideBtn, list
    );
    parent.append(this.root);
    this.refresh();
  }

  /** Re-read every string from the current language table. */
  refresh(): void {
    this.name.textContent = t('game.title');
    this.tagline.textContent = t('game.subtitle');
    this.play.textContent = t('title.play');
    this.endless.textContent = t('title.endless');
    this.refreshDaily();
    this.guideBtn.textContent = t('title.guide');
    if (this.guide.visible) this.guide.refresh();

    /*
     * The badge is the whole reason anybody opens this menu. A screen with
     * three unclaimed rewards behind it and no sign of them on the outside
     * pays out nothing, so the count comes out to where the player is.
     */
    this.menuBtn.textContent = t('title.menu');
    const owed = Meta.owed();
    if (owed > 0) {
      this.badge.textContent = String(owed);
      this.menuBtn.append(this.badge);
    } else {
      this.badge.remove();
    }
    if (this.meta.visible) this.meta.refresh();
    this.langLabel.textContent = t('title.language');
    this.refreshStyles();
    for (const li of this.howto) li.textContent = t(li.dataset.i18n ?? '');
    const current = getLang();
    for (const btn of this.langs) {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === current));
    }
  }

  /** Today's dive: open, or already taken and saying how it went. */
  private refreshDaily(): void {
    const save = loadSave();
    const done = save.dailyDay === dayKey();
    this.daily.disabled = done;
    this.daily.textContent = done
      ? t('title.dailyDone', { m: Math.floor(save.dailyDepth) })
      : t('title.daily');
  }

  /** The style chips, from the save: what is open, what is chosen, what is next. */
  private refreshStyles(): void {
    const save = loadSave();
    this.styleLabel.textContent = t('title.styles');
    for (const el of [...this.styles.querySelectorAll('.style')]) el.remove();
    for (const st of STYLES) {
      const btn = document.createElement('button');
      btn.className = 'style';
      btn.type = 'button';
      const open = st.unlockM <= save.totalDepth;
      btn.disabled = !open;
      btn.setAttribute('aria-pressed', String(save.style === st.id));
      btn.textContent = t(st.name);
      btn.addEventListener('click', () => {
        updateSave((s) => {
          s.style = st.id;
        });
        this.refresh();
      });
      this.styles.append(btn);
    }
    const chosen = styleOf(save.style as StyleId);
    const next = nextStyle(save.totalDepth);
    this.styleNote.textContent = next
      ? `${t(chosen.desc)} · ${t('title.styleNext', { name: t(next.name), m: next.unlockM, now: Math.floor(save.totalDepth) })}`
      : t(chosen.desc);
  }

  private pick(lang: Lang): void {
    if (lang === getLang()) return;
    setLang(lang);
    this.refresh();
    this.opts.onLang?.(lang);
  }

  /** Fade out, then hand over. The fade is 250ms; see `.title` in main.css. */
  private leave(mode: RunMode, daily = false): void {
    this.guide.hide();
    this.meta.hide();
    this.root.classList.add('is-leaving');
    globalThis.setTimeout(() => {
      this.root.hidden = true;
      this.root.classList.remove('is-leaving');
      this.opts.onPlay(mode, loadSave().style as StyleId, daily);
    }, 250);
  }

  show(): void {
    this.root.hidden = false;
  }
}
