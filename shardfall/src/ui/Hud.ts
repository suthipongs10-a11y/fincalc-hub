import { RULES } from '@/config/tuning';
import { GUNS } from '@/config/guns';
import { powerOf, type PowerId } from '@/config/powers';
import type { Run } from '@/core/Run';
import { BOSSES } from '@/config/bosses';
import { bossHealth } from '@/core/Boss';
import { paletteAtM } from '@/render/palette';
import { toNextRestM } from '@/core/Zone';

/** How far out the rest room starts counting down, in metres. */
const REST_WARN_M = 40;
import { t } from '@/i18n';

/**
 * The heads-up display, in HTML on top of the canvas.
 *
 * It writes to the DOM only when a number actually changes. At 60 fps the
 * naive version would touch a dozen nodes every frame for values that change a
 * few times a second, and the layout work would come out of the frame budget
 * the game is being measured against.
 */

function bossNameOf(key: string): string {
  return BOSSES.find((b) => b.key === key)?.name ?? 'hud.boss';
}

export class Hud {
  private readonly root: HTMLElement;
  private readonly depth: HTMLElement;
  private readonly sub: HTMLElement;
  private readonly rest: HTMLElement;
  private readonly warn: HTMLElement;
  private readonly mount: HTMLElement;
  private readonly powers: HTMLElement;
  private readonly hearts: HTMLElement;
  private readonly shield: HTMLElement;
  private readonly ammo: HTMLElement;
  private readonly gun: HTMLElement;
  private readonly boss: HTMLElement;
  private readonly bossName: HTMLElement;
  private readonly bossBar: HTMLElement;
  private readonly air: HTMLElement;
  private readonly airBar: HTMLElement;

  private last = { depth: -1, gems: -1, hearts: -1, heartsMax: -1, ammo: -1, ammoMax: -1 };
  private lastGun = '';
  private lastPalette = '';
  private lastAir = Number.NaN;
  private lastShield = -1;
  private lastBoss = Number.NaN;
  private lastRest = -1;
  private lastMount = '';
  private lastPowers = '';
  /** Cached crystal-counter position; see `crystalAnchor()`. */
  private anchor: { x: number; y: number } | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.hidden = true;
    this.root.innerHTML =
      '<div class="hud__bar">' +
      '<div class="hud__left"><div class="hud__depth"></div><div class="hud__sub"></div>' +
      '<div class="hud__rest" hidden></div><div class="hud__warn" hidden></div>' +
      '<div class="hud__mount" hidden></div></div>' +
      '<div class="hud__right"><div class="hud__hearts"></div><div class="hud__shield"></div>' +
      '<div class="hud__ammo"></div><div class="hud__gun"></div></div>' +
      '</div>' +
      /*
       * The buffs you are carrying, across the top under the bar.
       *
       * It was a 10 px line of names squeezed into the left column beside the
       * depth, which is why the owner asked for this after already having it:
       * a status you cannot find is a status you do not have. Its own row, its
       * own chips, each in the buff's own colour so it matches the thing you
       * picked up off the floor.
       */
      '<div class="hud__powers"></div>' +
      '<div class="hud__boss" hidden><span></span><i></i></div>' +
      '<div class="hud__air" hidden><i></i></div>';

    this.depth = this.root.querySelector('.hud__depth') as HTMLElement;
    this.sub = this.root.querySelector('.hud__sub') as HTMLElement;
    this.mount = this.root.querySelector('.hud__mount') as HTMLElement;
    this.powers = this.root.querySelector('.hud__powers') as HTMLElement;
    this.rest = this.root.querySelector('.hud__rest') as HTMLElement;
    this.warn = this.root.querySelector('.hud__warn') as HTMLElement;
    this.hearts = this.root.querySelector('.hud__hearts') as HTMLElement;
    this.shield = this.root.querySelector('.hud__shield') as HTMLElement;
    this.ammo = this.root.querySelector('.hud__ammo') as HTMLElement;
    this.gun = this.root.querySelector('.hud__gun') as HTMLElement;
    this.boss = this.root.querySelector('.hud__boss') as HTMLElement;
    this.bossName = this.boss.querySelector('span') as HTMLElement;
    this.bossBar = this.boss.querySelector('i') as HTMLElement;
    this.air = this.root.querySelector('.hud__air') as HTMLElement;
    this.airBar = this.air.querySelector('i') as HTMLElement;
    parent.append(this.root);
  }

  /**
   * One buff, in its own colour, with its clock.
   *
   * The colour is the same one the pickup was painted with in
   * `config/powers.ts` and the same one the guide shows, so the chip, the
   * thing on the floor and the page that explains it never disagree. A held
   * buff with no clock (a pocket bomb waits for a landing) shows no number
   * rather than a misleading one.
   */
  private powerChip(id: PowerId, left: number): HTMLElement {
    const el = document.createElement('span');
    el.className = 'hud__power';
    const dot = document.createElement('i');
    dot.style.background = `#${powerOf(id).colour.toString(16).padStart(6, '0')}`;
    const name = document.createElement('b');
    name.textContent = t(`power.${id}`);
    el.append(dot, name);
    if (Number.isFinite(left)) {
      const clock = document.createElement('u');
      clock.textContent = String(Math.ceil(left));
      el.append(clock);
    }
    return el;
  }

  /**
   * A boss is `metres` away, counting down. `-1` clears it.
   *
   * On the same line as the rest-room countdown and in the same units, because
   * they are the same question — what is at the bottom of this fall — and the
   * owner missed the boss entirely at 2,428 m: "ดูไม่ชัดว่าออกมาตอนไหน".
   */
  bossWarning(name: string, metres: number): void {
    const on = metres >= 0;
    this.warn.hidden = !on;
    // The unit comes from the table, like the depth readout two lines down.
    // Hardcoded here it read "40 ม." to an English player, which is the exact
    // thing CLAUDE.md forbids and the exact place nobody looks for it.
    if (on) {
      this.warn.textContent =
        `⚠ ${t(name)} · ${Math.max(0, Math.ceil(metres))} ${t('hud.depth')}`;
    }
  }

  show(): void {
    this.root.hidden = false;
    // A hidden element has no layout, so anything measured while the HUD was
    // down is meaningless. Drop it and measure again now that it is up.
    this.anchor = null;
    this.invalidate();
  }

  hide(): void {
    this.root.hidden = true;
  }

  /** Force every field to be rewritten — after a language switch or a new run. */
  invalidate(): void {
    this.last = { depth: -1, gems: -1, hearts: -1, heartsMax: -1, ammo: -1, ammoMax: -1 };
    this.lastGun = '';
    this.lastPalette = '';
    // NaN, not -1: -1 is the value meaning "no air meter", so starting there
    // would skip the first write and leave the bar however the markup left it.
    this.lastAir = Number.NaN;
    this.lastShield = -1;
    this.lastBoss = Number.NaN;
    this.lastRest = -1;
    // '\0' rather than '': '' is the value meaning "riding nothing", so a
    // language switch while on foot has to still count as a change.
    this.lastMount = '\0';
    this.lastPowers = '\0';
  }

  update(run: Run): void {
    const p = run.player;
    const metres = Math.max(0, Math.floor(run.depth));

    if (metres !== this.last.depth) {
      this.last.depth = metres;
      this.depth.textContent = `${metres} ${t('hud.depth')}`;
    }

    const palette = paletteAtM(Math.max(0, run.depth)).key;
    if (run.gems !== this.last.gems || palette !== this.lastPalette) {
      this.last.gems = run.gems;
      this.lastPalette = palette;
      this.sub.textContent = `◆ ${run.gems} · ${t(palette)}`;
    }

    /*
     * The rest room, announced before you are standing on it.
     *
     * Landing on one with no warning is what turned the first one the owner
     * reached into "ผมมาหยุดที่ตรงนี้ทำอะไรไม่ได้" — an unbreakable floor
     * appears, the dive stops, and nothing has said why. Counting it down for
     * the last stretch makes it a destination instead of an obstruction.
     */
    // The boss countdown wins the line when both are due: a rest room is a
    // destination, a boss is a problem, and only one of them can be prepared for.
    const coming = run.bossComing();
    this.bossWarning(coming ?? '', coming ? run.toBossM() : -1);

    const toRest = run.phase === 'diving' ? Math.ceil(toNextRestM(Math.max(0, run.depth))) : -1;
    const showRest = toRest >= 0 && toRest <= REST_WARN_M;
    if (showRest !== !this.rest.hidden || (showRest && toRest !== this.lastRest)) {
      this.lastRest = toRest;
      this.rest.hidden = !showRest;
      if (showRest) this.rest.textContent = t('hud.restIn', { n: toRest });
    }

    /*
     * What you are riding, and what it does.
     *
     * The rule is printed next to the name rather than left to be discovered,
     * because a creature is met once, mid-fall, with the water coming — there
     * is no menu to read it in and no second chance to work it out. One short
     * line, only while something is being ridden.
     */
    const riding = run.mount?.id ?? '';
    if (riding !== this.lastMount) {
      this.lastMount = riding;
      this.mount.hidden = riding === '';
      if (run.mount) {
        this.mount.textContent = `${t('hud.mount')} ${t(run.mount.name)} · ${t(run.mount.blurb)}`;
      }
    }

    /*
     * What is running, and how long is left of it.
     *
     * Written as name + seconds rather than as a bare icon: the owner's
     * complaint about the whole game was "ยัง งงๆ ว่าอะไรคืออะไร", and an
     * unlabelled icon on a bar is exactly the thing that produces it. The
     * clock is the part that changes a decision — a star with a second left
     * is not a star.
     */
    /*
     * Rebuilt only when the LIST changes, not when a clock ticks.
     *
     * The key is the ids and their whole seconds, so a chip's number updates
     * once a second and the row is otherwise untouched — rebuilding six
     * elements every frame at 120 Hz to redraw the same text is the kind of
     * thing that quietly eats the frame budget in section 3.
     */
    const running = [...run.powers.entries()].filter(([, left]) => left > 0);
    const key = running
      .map(([id, left]) => `${id}${Number.isFinite(left) ? Math.ceil(left) : ''}`)
      .join(',');
    if (key !== this.lastPowers) {
      this.lastPowers = key;
      this.powers.replaceChildren(...running.map(([id, left]) => this.powerChip(id, left)));
    }

    if (p.hearts !== this.last.hearts || p.heartsMax !== this.last.heartsMax) {
      this.last.hearts = p.hearts;
      this.last.heartsMax = p.heartsMax;
      const full = Math.max(0, p.hearts);
      this.hearts.textContent = '♥'.repeat(full) + '♡'.repeat(Math.max(0, p.heartsMax - full));
    }

    if (run.shield !== this.lastShield) {
      this.lastShield = run.shield;
      // Shown only while it is holding something back, so the bar does not
      // carry a permanent zero.
      this.shield.textContent = run.shield > 0 ? '◈'.repeat(Math.min(3, run.shield)) : '';
    }

    if (p.ammoMax !== this.last.ammoMax) {
      this.last.ammoMax = p.ammoMax;
      this.last.ammo = -1;
      this.ammo.replaceChildren(
        ...Array.from({ length: p.ammoMax }, () => document.createElement('i'))
      );
    }
    if (p.ammo !== this.last.ammo) {
      this.last.ammo = p.ammo;
      const pips = this.ammo.children;
      for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('is-spent', i >= p.ammo);
    }

    if (run.gunKey !== this.lastGun) {
      this.lastGun = run.gunKey;
      // The letter as well as the name: it is the same mark that was on the
      // pod, so what you picked up and what you are holding read as one thing.
      this.gun.textContent = `${GUNS[run.gunKey].mark} ${t(GUNS[run.gunKey].key)}`;
      this.ammo.style.setProperty('--ammo-col', GUNS[run.gunKey].col);
    }

    // A boss bar, only while there is a boss. It is the one thing on screen
    // that says how much longer this is going to take.
    const health = run.boss?.alive ? Math.round(bossHealth(run.boss) * 100) : -1;
    if (health !== this.lastBoss) {
      this.lastBoss = health;
      this.boss.hidden = health < 0;
      if (health >= 0 && run.boss) {
        this.bossBar.style.width = `${health}%`;
        this.bossName.textContent = t(bossNameOf(run.boss.key));
      }
    }

    // The air meter appears only where the player can drown, so the HUD never
    // shows a bar that does nothing.
    const drowning = run.biome.special === 'drowning';
    const air = drowning ? Math.max(0, Math.round((p.air / p.airMax) * 100)) : -1;
    if (air !== this.lastAir) {
      this.lastAir = air;
      this.air.hidden = !drowning;
      if (drowning) {
        this.airBar.style.width = `${air}%`;
        this.air.classList.toggle('is-low', p.air <= RULES.air.warnAt);
      }
    }

  }

  /**
   * Where the crystal counter is, in logical px, for numbers flying into it.
   *
   * Measured rather than written down: the counter sits under a depth line
   * whose height depends on the font, and a font loads when it loads. Asking
   * the element cannot be wrong; a constant can, and would be wrong silently.
   *
   * Cached, because `FloatText` asks every frame and the HUD writes to the DOM
   * in the same frame — reading a layout value after a write is the classic way
   * to buy a forced reflow 60 times a second. The bar does not move once it has
   * been laid out, so one measurement holds until the next `show()`. A height of
   * zero means it has not been laid out yet, so nothing is cached and the
   * fallback stands for one more frame.
   */
  crystalAnchor(): { x: number; y: number } {
    if (!this.anchor && this.sub.offsetHeight > 0) {
      this.anchor = {
        // The counter opens with the crystal glyph, which is what the number
        // should land on rather than the middle of the whole line.
        x: this.sub.offsetLeft + 8,
        y: this.sub.offsetTop + this.sub.offsetHeight / 2,
      };
    }
    return this.anchor ?? { x: 26, y: 46 };
  }
}
