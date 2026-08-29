import { GUNS, GUN_KEYS } from '@/config/guns';
import { MOUNTS } from '@/config/mounts';
import { POWERS } from '@/config/powers';
import { HAZARD_TILES, hazardOf, materialOf } from '@/config/materials';
import { t } from '@/i18n';

/**
 * What everything in the shaft is.
 *
 * The owner played a version with creatures, obstacles, power-ups and six guns
 * in it and said the honest thing: "ยัง งงๆ ว่าอะไรคืออะไร". Naming a thing as
 * it is picked up helps, and that is done — but a name that flashes past once
 * mid-fall is not something you can go and look up, and by then the player has
 * met four systems and can hold none of them.
 *
 * So this is the place to look. Every row is one thing, its own colour, its
 * name and the one line that says what it does — the same `blurb` the HUD
 * shows, because a thing described two ways is two things to learn.
 *
 * It is built from the config tables themselves rather than a written list, so
 * a creature or a gun added later cannot be forgotten here. Nothing in it is
 * hand-maintained except the section headings.
 */

export interface Row {
  colour: string;
  /** The letter on a gun's pod. Nothing else has one. */
  mark?: string;
  /** i18n keys, not strings: see `sections()`. */
  name: string;
  blurb: string;
  vars?: Record<string, number>;
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/**
 * The four families of obstacle, in the order a player meets them.
 *
 * The family line carries the obstacle's own number where it has one, because
 * two obstacles in the same family are otherwise the same sentence twice: mud
 * and a web both hold you, and "it slows your fall" said about both is exactly
 * the confusion this panel exists to end. Read off the rule rather than typed
 * out, so a retune moves the panel with it.
 */
function hazardBlurb(tile: number): { blurb: string; vars?: Record<string, number> } {
  const rule = hazardOf(tile);
  if (!rule) return { blurb: '' };
  if (rule.harm) {
    return rule.period === undefined
      ? { blurb: 'guide.harm' }
      : { blurb: 'guide.harmCycle', vars: { n: rule.period } };
  }
  if (rule.hold !== undefined) return { blurb: 'guide.hold', vars: { n: rule.hold } };
  if (rule.lift !== undefined) return { blurb: 'guide.lift', vars: { n: rule.lift } };
  return { blurb: 'guide.fake' };
}

/**
 * The rows, as data — i18n keys rather than sentences.
 *
 * Exported so a test can read them without a document, and holding keys rather
 * than translated text so the test can check them against both language files.
 * `t()` answers a missing English string with the Thai one, which is right on
 * screen and useless in a test: a check on the rendered words would have passed
 * with `mount.otter.blurb` missing from `en.json` and shipped a half-Thai panel
 * to English players. What can actually go wrong here is a ninth creature added
 * to `config/mounts.ts` with no line written for it, and only the keys show it.
 */
export function sections(): Array<{ title: string; rows: Row[] }> {
  return [
    {
      title: 'guide.guns',
      rows: GUN_KEYS.map((k) => ({
        colour: GUNS[k].col,
        mark: GUNS[k].mark,
        name: GUNS[k].key,
        blurb: `${GUNS[k].key}.blurb`,
      })),
    },
    {
      title: 'guide.powers',
      rows: POWERS.map((p) => ({
        colour: hex(p.colour),
        name: p.name,
        blurb: p.blurb,
      })),
    },
    {
      title: 'guide.mounts',
      rows: MOUNTS.map((m) => ({
        colour: hex(m.colour),
        name: m.name,
        blurb: m.blurb,
      })),
    },
    {
      title: 'guide.hazards',
      rows: HAZARD_TILES.map((tile) => ({
        colour: hex(typeof materialOf(tile)?.paint === 'number'
          ? (materialOf(tile)?.paint as number)
          : 0xb9b2cc),
        name: `hazard.${materialOf(tile)?.name}`,
        ...hazardBlurb(tile),
      })),
    },
  ];
}

export class Guide {
  private readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private readonly title: HTMLElement;
  private readonly close: HTMLButtonElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('section');
    this.root.className = 'guide';
    this.root.hidden = true;

    this.title = document.createElement('h2');
    this.title.className = 'guide__title';

    this.body = document.createElement('div');
    this.body.className = 'guide__body';

    this.close = document.createElement('button');
    this.close.className = 'guide__close';
    this.close.type = 'button';
    this.close.addEventListener('click', () => this.hide());

    this.root.append(this.title, this.body, this.close);
    parent.append(this.root);
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(): void {
    this.refresh();
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  /** Rebuild every string. Called on open and on a language switch. */
  refresh(): void {
    this.title.textContent = t('guide.title');
    this.close.textContent = t('guide.close');
    this.body.replaceChildren();
    for (const section of sections()) {
      const h = document.createElement('h3');
      h.className = 'guide__section';
      h.textContent = t(section.title);
      this.body.append(h);
      for (const row of section.rows) {
        const el = document.createElement('div');
        el.className = 'guide__row';

        const chip = document.createElement('span');
        chip.className = 'guide__chip';
        chip.style.background = row.colour;
        chip.textContent = row.mark ?? '';

        const text = document.createElement('div');
        const name = document.createElement('div');
        name.className = 'guide__name';
        name.textContent = t(row.name);
        const blurb = document.createElement('div');
        blurb.className = 'guide__blurb';
        blurb.textContent = t(row.blurb, row.vars);
        text.append(name, blurb);

        el.append(chip, text);
        this.body.append(el);
      }
    }
  }
}
